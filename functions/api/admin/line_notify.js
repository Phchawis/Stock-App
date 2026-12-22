import { json, logActivity, nowStr } from '../_lib.js';

// Pushes the critical-expiry summary to the lab's LINE group. Two callers:
//   GET   the external scheduler (cron-job.org, daily at 08:00). No session,
//         so anyone who knows the URL can call it: it therefore sends only
//         between 07:30 and 09:00 Bangkok time, and only once a day.
//   POST  the "send now" button, any time, by a signed-in user (the session
//         and CSRF token are checked in _middleware.js).
// Every call is written to the activity log, including the refused ones.
const WINDOW_START = '07:30';
const WINDOW_END = '09:00';
const SENT_KEY = 'line_auto_sent_on';
// Refused calls stop being logged after this many a day, so a bot hammering
// the public URL cannot fill the database.
const MAX_BLOCKED_LOGS = 50;

// Where a call with no session came from, in enough detail to recognise it.
function callerOf(request) {
  const ua = (request.headers.get('User-Agent') || 'ไม่ระบุ').slice(0, 200);
  const country = (request.cf && request.cf.country) || '';
  return `${request.method}${country ? ` · ประเทศ ${country}` : ''} · ${ua}`;
}

async function logBlocked(context, reason) {
  try {
    const { n } = await context.env.DB.prepare(
      "SELECT COUNT(*) AS n FROM activity_log WHERE action = 'LINE_BLOCKED' AND at >= ?"
    ).bind(nowStr().slice(0, 10)).first();
    if (n >= MAX_BLOCKED_LOGS) return;
  } catch (e) { return; }
  await logActivity(context, { category: 'SYSTEM', action: 'LINE_BLOCKED', detail: `${reason} · ${callerOf(context.request)}` });
}

// Takes today's one automatic send, or returns false when it is already taken.
// A single upsert, so two calls arriving together cannot both win.
async function claimToday(env, today) {
  const res = await env.DB.prepare(
    `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES (?, ?, 'system', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at
      WHERE app_settings.value <> excluded.value`
  ).bind(SENT_KEY, today, nowStr()).run();
  return !!(res.meta && res.meta.changes > 0);
}
// Gives the claim back when nothing reached LINE, so a retry can still send.
async function releaseToday(env, today) {
  try { await env.DB.prepare('DELETE FROM app_settings WHERE key = ? AND value = ?').bind(SENT_KEY, today).run(); } catch (e) { /* best effort */ }
}

export async function onRequest(context) {
  const { env, request } = context;
  const manual = request.method === 'POST';
  if (!manual && request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  // _middleware.js already refuses this; kept here so the handler is safe alone.
  if (manual && !(context.data && context.data.auth)) return json({ error: 'ต้องเข้าสู่ระบบก่อน' }, 401);

  const [today, time] = nowStr().split(' ');
  if (!manual && (time < WINDOW_START || time > WINDOW_END)) {
    await logBlocked(context, `นอกช่วงเวลา ${WINDOW_START}–${WINDOW_END} น.`);
    return json({ error: 'อยู่นอกช่วงเวลาส่งแจ้งเตือนอัตโนมัติ' }, 403);
  }

  const channelAccessToken = env.LINE_CHANNEL_ACCESS_TOKEN;
  const groupId = env.LINE_GROUP_ID;

  if (!channelAccessToken || !groupId) {
    // Do NOT enumerate env var / secret names back to the caller.
    return json({ error: 'ยังไม่ได้ตั้งค่าการเชื่อมต่อ LINE ในระบบ กรุณาแจ้งผู้ดูแลระบบ' }, 500);
  }

  let claimed = false;
  try {
    if (!manual) {
      claimed = await claimToday(env, today);
      if (!claimed) {
        await logBlocked(context, 'วันนี้ส่งอัตโนมัติไปแล้ว');
        return json({ success: true, message: 'วันนี้ส่งแจ้งเตือนอัตโนมัติไปแล้ว' });
      }
    }
    const action = manual ? 'LINE_SENT_MANUAL' : 'LINE_SENT_AUTO';
    const from = manual ? '' : ` · ${callerOf(request)}`;

    // คิวรีดึงข้อมูลล็อตทั้งหมดที่ใกล้หมดอายุหรือหมดอายุแล้ว
    const query = `
      SELECT r.th AS name, l.lot, l.expiry, l.qty, r.unit,
             CAST(JULIANDAY(l.expiry) - JULIANDAY(?) AS INTEGER) AS days_left
      FROM lots l
      JOIN reagents r ON l.rid = r.id
      WHERE l.qty > 0 AND l.status = 'ACTIVE'
        AND (JULIANDAY(l.expiry) - JULIANDAY(?)) <= 60
      ORDER BY days_left ASC
    `;
    const { results } = await env.DB.prepare(query).bind(today, today).all();

    // กรองเอาเฉพาะกลุ่มสีแดง (วิกฤต: หมดอายุแล้ว หรืออายุเหลือ <= 15 วัน)
    const redAlerts = results.filter(item => item.days_left <= 15);

    if (redAlerts.length === 0) {
      await logActivity(context, { category: 'SYSTEM', action: 'LINE_NOTHING_TO_SEND', detail: `ไม่มีน้ำยาวิกฤต จึงไม่ได้ส่งข้อความ${from}` });
      return json({ success: true, message: 'ไม่มีน้ำยาเคมีระดับวิกฤต (สีแดง) ในสต็อกขณะนี้' });
    }

    // ประกอบเท็กซ์ข้อความภาษาไทย
    let messageText = `🚨 [แจ้งเตือนด่วน] น้ำยาเคมีวิกฤตใกล้หมดอายุ! (สีแดง: ≤ 15 วัน)\n`;
    messageText += `ห้องปฏิบัติการ CMTL Laboratory\n`;
    messageText += `──────────────────\n\n`;

    // LINE rejects a push whose text exceeds 5000 characters, and it rejects the
    // whole message — so on a bad week (dozens of critical lots at once) the
    // daily alert would fail outright, exactly when it matters most. Fill up to
    // a safe budget, listing the most urgent first, then say how many were cut.
    const FOOTER = `⚠️ โปรดเข้าตรวจสอบระบบ CMTL Reagent Inventory เพื่อตัดจำหน่ายหรือทำเรื่องจัดซื้อโดยเร็วครับ`;
    const BUDGET = 4600;   // headroom for the footer + the "and N more" line
    let listed = 0;
    for (const item of redAlerts) {
      const dayLabel = item.days_left < 0
        ? `หมดอายุแล้ว (ผ่านมา ${Math.abs(item.days_left)} วัน)`
        : (item.days_left === 0 ? 'หมดอายุวันนี้!' : `เหลือเวลาอีก ${item.days_left} วัน`);

      const entry =
        `${listed + 1}. 🧪 ${item.name}\n` +
        `   · Lot: ${item.lot}\n` +
        `   · คงเหลือ: ${item.qty} ${item.unit}\n` +
        `   · วันหมดอายุ: ${item.expiry} (${dayLabel})\n\n`;

      if (messageText.length + entry.length > BUDGET) break;
      messageText += entry;
      listed++;
    }

    const omitted = redAlerts.length - listed;
    if (omitted > 0) {
      messageText += `…และอีก ${omitted} รายการที่ยังไม่ได้แสดง (รวมทั้งหมด ${redAlerts.length} รายการ)\n\n`;
    }
    messageText += FOOTER;

    // ส่งข้อความไปที่ LINE Bot
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${channelAccessToken}`
      },
      body: JSON.stringify({
        to: groupId,
        messages: [{ type: 'text', text: messageText.trim() }]
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`LINE API returned ${res.status}: ${errText}`);
    }

    await logActivity(context, { category: 'SYSTEM', action, detail: `${redAlerts.length} รายการ${from}` });
    return json({ success: true, count: redAlerts.length, listed });
  } catch (err) {
    if (claimed) await releaseToday(env, today);
    await logActivity(context, { category: 'SYSTEM', action: 'LINE_FAILED', detail: err.message });
    return json({ error: err.message }, 500);
  }
}
