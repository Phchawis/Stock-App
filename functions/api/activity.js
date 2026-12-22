import { json } from './_lib.js';

// GET /api/activity?from=YYYY-MM-DD&to=YYYY-MM-DD&category=ALL|AUTH|...
// One timeline of what happened in the app, for admins and the store
// supervisor only (by role, not by the editable permission matrix, so the
// audit trail cannot be opened up by toggling a box). Gathered from where
// each kind of record already lives:
//   AUTH, USERS, REAGENTS  activity_log      sign-in/out, users, permissions, catalogue
//   STOCK                  transactions      receive, issue, adjust, write-off
//   STICKER                sticker_logs      stickers printed or downloaded
//   SYSTEM                 activity_log      LINE alerts sent or refused
//                          system_events     backups, restores, data fixes, lot corrections, deletions, app errors
const VIEWERS = new Set(['admin', 'supervisor']);
const CATS = ['AUTH', 'USERS', 'REAGENTS', 'STOCK', 'STICKER', 'SYSTEM'];
const MAX_ROWS = 3000;

export async function onRequestGet(context) {
  const auth = context.data && context.data.auth;
  if (!auth) return json({ error: 'ต้องเข้าสู่ระบบก่อน' }, 401);
  if (!VIEWERS.has(auth.role)) return json({ error: 'เฉพาะผู้ดูแลระบบและหัวหน้าคลังน้ำยาเท่านั้น' }, 403);
  const { env } = context;
  try {
    const url = new URL(context.request.url);
    const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
    const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to') : '9999-12-31';
    const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from') : '0000-01-01';
    const cat = url.searchParams.get('category');
    const want = (c) => !cat || cat === 'ALL' || cat === c;
    const lo = from, hi = `${to} 99`;          // `at` is 'YYYY-MM-DD HH:MM'; compare as text

    const rows = [];
    if (CATS.slice(0, 3).some(want) || want('SYSTEM')) {
      const { results } = await env.DB.prepare(
        `SELECT at, category, action, username, name, role, detail, device, ip
           FROM activity_log WHERE at >= ? AND at <= ? ORDER BY at DESC, id DESC LIMIT ?`
      ).bind(lo, hi, MAX_ROWS).all();
      for (const r of results) if (want(r.category)) rows.push(r);
    }
    if (want('STOCK')) {
      const { results } = await env.DB.prepare(
        `SELECT t.at, t.type AS action, t.by AS name, t.qty, t.bal, t.ref, l.lot, r.th AS reagent, r.unit
           FROM transactions t
           LEFT JOIN lots l ON l.id = t.lot_id
           LEFT JOIN reagents r ON r.id = t.rid
          WHERE t.at >= ? AND t.at <= ? ORDER BY t.at DESC, t.id DESC LIMIT ?`
      ).bind(lo, hi, MAX_ROWS).all();
      for (const t of results) {
        rows.push({
          at: t.at, category: 'STOCK', action: t.action, name: t.name,
          detail: `${t.reagent || '—'}${t.lot ? ` · Lot ${t.lot}` : ''} · ${t.qty > 0 ? '+' : ''}${t.qty} ${t.unit || ''} (คงเหลือ ${t.bal})${t.ref ? ` · ${t.ref}` : ''}`,
        });
      }
    }
    if (want('STICKER')) {
      const { results } = await env.DB.prepare(
        `SELECT at, action, by AS name, kind, reagent_name, lot, qty
           FROM sticker_logs WHERE at >= ? AND at <= ? ORDER BY at DESC, id DESC LIMIT ?`
      ).bind(lo, hi, MAX_ROWS).all();
      for (const s of results) {
        rows.push({
          at: s.at, category: 'STICKER', action: `STICKER_${s.action}`, name: s.name,
          detail: `${s.reagent_name || '—'}${s.lot ? ` · Lot ${s.lot}` : ''} · ${s.qty || 1} ดวง`,
        });
      }
    }
    if (want('SYSTEM')) {
      const { results } = await env.DB.prepare(
        `SELECT at, kind AS action, by AS name, detail, context
           FROM system_events WHERE at >= ? AND at <= ? ORDER BY at DESC, id DESC LIMIT ?`
      ).bind(lo, hi, MAX_ROWS).all();
      for (const e of results) {
        rows.push({ at: e.at, category: 'SYSTEM', action: e.action, name: e.name, detail: [e.detail, e.context].filter(Boolean).join(' · ') });
      }
    }

    // Stable sort: rows in the same minute keep each source's newest-first order.
    rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return json({ rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
