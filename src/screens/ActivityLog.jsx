import React from 'react';
import { css } from '../css.js';

// ประวัติการใช้งานระบบ — one timeline of who did what in the app, for the
// admin and the store supervisor only. The server enforces the same rule
// (/api/activity answers 403 to anyone else); hiding the screen here only
// keeps the menu honest.

const CATS = [
  { id: 'ALL', label: 'ทั้งหมด' },
  { id: 'AUTH', label: 'เข้า–ออกระบบ', fg: 'var(--brand-ink)', bg: 'var(--brand-50)' },
  { id: 'USERS', label: 'ผู้ใช้และสิทธิ์', fg: '#6B3FA0', bg: 'rgba(124,77,184,.10)' },
  { id: 'REAGENTS', label: 'ทะเบียนน้ำยา', fg: 'var(--teal-700,#0F6B6B)', bg: 'rgba(20,150,150,.10)' },
  { id: 'STOCK', label: 'รับ–เบิก–ปรับยอด', fg: 'var(--green-700)', bg: 'rgba(16,185,129,.10)' },
  { id: 'STICKER', label: 'สติกเกอร์', fg: 'var(--amber-700,#9A5B00)', bg: 'rgba(245,158,11,.12)' },
  { id: 'SYSTEM', label: 'ระบบ', fg: 'var(--text-secondary)', bg: 'var(--slate-100)' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));

// Actions that deserve a second look get a red label: a failed or locked
// sign-in, a deletion, an app error.
const ACTIONS = {
  LOGIN: 'เข้าสู่ระบบ',
  LOGOUT: 'ออกจากระบบ',
  LOGIN_FAILED: { t: 'เข้าสู่ระบบไม่สำเร็จ', warn: true },
  LOGIN_LOCKED: { t: 'ถูกระงับชั่วคราว (ใส่รหัสผิดหลายครั้ง)', warn: true },
  USER_CREATE: 'เพิ่มผู้ใช้',
  USER_EDIT: 'แก้ไขผู้ใช้',
  USER_DELETE: { t: 'ลบผู้ใช้', warn: true },
  PERM_CHANGE: 'เปลี่ยนสิทธิ์การใช้งาน',
  REAGENT_CREATE: 'เพิ่มน้ำยาใหม่',
  REAGENT_EDIT: 'แก้ไขข้อมูลน้ำยา',
  RECEIVE: 'รับเข้าคลัง',
  ISSUE: 'เบิกจ่าย',
  ADJUST: 'ปรับปรุงยอด',
  DISPOSE: 'ตัดจำหน่าย',
  STICKER_PRINT: 'พิมพ์สติกเกอร์',
  STICKER_DOWNLOAD: 'ดาวน์โหลดสติกเกอร์',
  LINE_SENT_AUTO: 'ส่งแจ้งเตือนเข้า LINE (อัตโนมัติ)',
  LINE_SENT_MANUAL: 'ส่งแจ้งเตือนเข้า LINE (กดปุ่ม)',
  LINE_NOTHING_TO_SEND: 'ตรวจแล้ว ไม่มีรายการต้องแจ้ง LINE',
  LINE_BLOCKED: { t: 'กันการเรียกส่ง LINE', warn: true },
  LINE_FAILED: { t: 'ส่ง LINE ไม่สำเร็จ', warn: true },
  BACKUP: 'สำรองข้อมูล',
  RESTORE: { t: 'กู้คืนข้อมูล', warn: true },
  DATA_FIX: 'แก้ไขข้อมูลโดยผู้ดูแล',
  LOT_CORRECTED: 'แก้เลข Lot',
  REAGENT_DELETED: { t: 'ลบน้ำยาออกจากระบบ', warn: true },
  CLIENT_ERROR: { t: 'แอปขัดข้อง', warn: true },
};
const actionOf = (a) => {
  const x = ACTIONS[a];
  if (!x) return { t: a, warn: false };
  return typeof x === 'string' ? { t: x, warn: false } : x;
};

const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const thaiDate = (d) => { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${THAI_MONTHS[m - 1]} ${y + 543}`; };
const isoDay = (date) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
};

const inputCss = `height:34px; padding:0 8px; background:var(--white); border:1px solid var(--border-default); border-radius:var(--radius-md); font:var(--text-2xs)/1 var(--font-body); color:var(--text-primary); outline:none;`;

export function ActivityLog({ v }) {
  const { isActivity, fetchActivity } = v;
  const [from, setFrom] = React.useState(() => { const d = new Date(); d.setDate(d.getDate() - 30); return isoDay(d); });
  const [to, setTo] = React.useState(() => isoDay(new Date()));
  const [cat, setCat] = React.useState('ALL');
  const [search, setSearch] = React.useState('');
  const [data, setData] = React.useState({ rows: [], truncated: false });
  const [state, setState] = React.useState('idle'); // idle | loading | error
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    setState('loading');
    try {
      const q = new URLSearchParams({ from, to, category: 'ALL' });
      const res = await fetchActivity(q.toString());
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'โหลดประวัติไม่สำเร็จ');
      setData({ rows: body.rows || [], truncated: !!body.truncated });
      setState('idle');
    } catch (e) {
      setError(e.message);
      setState('error');
    }
  }, [from, to, fetchActivity]);

  React.useEffect(() => { if (isActivity) load(); }, [isActivity, load]);

  const counts = React.useMemo(() => {
    const c = { ALL: data.rows.length };
    for (const r of data.rows) c[r.category] = (c[r.category] || 0) + 1;
    return c;
  }, [data.rows]);

  const shown = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.rows.filter(r => {
      if (cat !== 'ALL' && r.category !== cat) return false;
      if (!q) return true;
      return [r.name, r.username, r.detail, actionOf(r.action).t, r.device, r.ip]
        .some(s => s && String(s).toLowerCase().includes(q));
    });
  }, [data.rows, cat, search]);

  const byDay = React.useMemo(() => {
    const m = new Map();
    for (const r of shown) {
      const d = (r.at || '').slice(0, 10);
      if (!m.has(d)) m.set(d, []);
      m.get(d).push(r);
    }
    return [...m.entries()];
  }, [shown]);

  if (!isActivity) return null;

  const failedLogins = counts.AUTH ? data.rows.filter(r => r.action === 'LOGIN_FAILED' || r.action === 'LOGIN_LOCKED').length : 0;

  return (
    <div className="qms-rise page-shell activity-log" style={css(`gap:16px;`)}>
      <style>{`
        .activity-row { display:grid; grid-template-columns:64px 128px minmax(150px,200px) 1fr minmax(120px,170px); gap:14px; align-items:start; padding:11px 18px; }
        .activity-row + .activity-row { border-top:1px solid var(--border-subtle); }
        @media (max-width: 900px) {
          .activity-row { grid-template-columns:52px 1fr; gap:4px 12px; padding:12px 14px; }
          .activity-row > .a-cat { grid-column:2; grid-row:1; }
          .activity-row > .a-who { grid-column:2; }
          .activity-row > .a-detail { grid-column:2; }
          .activity-row > .a-dev { grid-column:2; text-align:left !important; }
          .activity-row > .a-time { grid-row:1 / span 4; }
        }
      `}</style>

      <p style={css(`margin:0; font:var(--text-xs)/1.6 var(--font-body); color:var(--text-secondary); max-width:80ch;`)}>
        บันทึกการเข้า–ออกระบบ การจัดการผู้ใช้และสิทธิ์ การแก้ไขทะเบียนน้ำยา การรับ–เบิก การพิมพ์สติกเกอร์ และเหตุการณ์ของระบบ เรียงจากล่าสุด · ดูได้เฉพาะผู้ดูแลระบบและหัวหน้าคลังน้ำยา
      </p>

      <div style={css(`display:flex; flex-direction:column; gap:12px;`)}>
        <div className="activity-cats" role="group" aria-label="ประเภทกิจกรรม" style={css(`display:flex; flex-wrap:wrap; gap:8px;`)}>
          {CATS.map(c => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}
              style={css(`display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 13px; border-radius:var(--radius-pill); border:1px solid ${cat === c.id ? 'var(--brand-700)' : 'var(--border-default)'}; background:${cat === c.id ? 'var(--brand-700)' : 'var(--white)'}; color:${cat === c.id ? 'var(--text-on-brand)' : 'var(--text-primary)'}; cursor:pointer; font:var(--fw-semibold) var(--text-2xs)/1 var(--font-body); transition:background var(--dur-fast), color var(--dur-fast);`)}>
              {c.label}
              <span style={css(`font:var(--text-2xs)/1 var(--font-mono); opacity:.75;`)}>{counts[c.id] || 0}</span>
            </button>
          ))}
        </div>

        <div style={css(`display:flex; flex-wrap:wrap; gap:10px 14px; align-items:center; background:var(--surface-card); padding:10px 14px; border-radius:var(--radius-md); border:1px solid var(--border-subtle);`)}>
          <label style={css(`display:flex; align-items:center; gap:8px; font:var(--fw-medium) var(--text-2xs)/1.2 var(--font-body); color:var(--text-secondary);`)}>
            ตั้งแต่ <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} style={css(inputCss)} />
          </label>
          <label style={css(`display:flex; align-items:center; gap:8px; font:var(--fw-medium) var(--text-2xs)/1.2 var(--font-body); color:var(--text-secondary);`)}>
            ถึง <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} style={css(inputCss)} />
          </label>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อผู้ใช้, รายละเอียด, อุปกรณ์…" aria-label="ค้นหาประวัติการใช้งาน"
            style={css(`${inputCss} flex:1; min-width:200px; padding:0 12px; font:var(--type-body);`)} />
          <button type="button" onClick={load} disabled={state === 'loading'}
            style={css(`height:34px; padding:0 14px; border-radius:var(--radius-md); border:1px solid var(--border-brand); background:transparent; color:var(--text-primary); cursor:pointer; font:var(--fw-semibold) var(--text-2xs)/1 var(--font-body); opacity:${state === 'loading' ? .6 : 1};`)}>
            {state === 'loading' ? 'กำลังโหลด…' : '↻ โหลดใหม่'}
          </button>
        </div>

        {failedLogins > 0 && (
          <div style={css(`font:var(--text-xs)/1.5 var(--font-body); color:var(--red-700); background:var(--red-100); border:1px solid var(--red-600); border-radius:var(--radius-md); padding:8px 14px;`)}>
            ช่วงนี้มีการเข้าสู่ระบบไม่สำเร็จ {failedLogins} ครั้ง — กดหมวด “เข้า–ออกระบบ” เพื่อดูว่าเป็นชื่อผู้ใช้ใดและจากอุปกรณ์ใด
          </div>
        )}
        {data.truncated && (
          <div style={css(`font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary); background:var(--brand-50); border:1px solid var(--brand-100); border-radius:var(--radius-md); padding:8px 14px;`)}>
            ช่วงเวลานี้มีรายการมากเกินไป แสดงเฉพาะ 3,000 รายการล่าสุด — ลองย่นช่วงวันที่ให้สั้นลง
          </div>
        )}
      </div>

      <div style={css(`background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-md); box-shadow:var(--shadow-sm); overflow:hidden;`)}>
        {state === 'error' ? (
          <div style={css(`padding:32px 18px; text-align:center; font:var(--text-sm)/1.6 var(--font-body); color:var(--red-700);`)}>{error}</div>
        ) : byDay.length === 0 ? (
          <div style={css(`padding:40px 18px; text-align:center; font:var(--text-sm)/1.6 var(--font-body); color:var(--text-tertiary);`)}>
            {state === 'loading' ? 'กำลังโหลดประวัติ…' : 'ไม่มีรายการในช่วงเวลาหรือหมวดที่เลือก'}
          </div>
        ) : byDay.map(([day, rows]) => (
          <section key={day} aria-label={`วันที่ ${thaiDate(day)}`}>
            <div style={css(`position:sticky; top:0; z-index:1; background:var(--slate-100); padding:8px 18px; font:var(--fw-semibold) var(--text-2xs)/1.2 var(--font-body); color:var(--text-secondary); border-bottom:1px solid var(--border-subtle); border-top:1px solid var(--border-subtle); display:flex; justify-content:space-between;`)}>
              <span>วันที่ {thaiDate(day)}</span>
              <span>{rows.length} รายการ</span>
            </div>
            {rows.map((r, i) => {
              const a = actionOf(r.action);
              const c = CAT[r.category] || CAT.SYSTEM;
              return (
                <div key={i} className="activity-row">
                  <div className="a-time" style={css(`font:var(--text-xs)/1.5 var(--font-mono); color:var(--text-secondary);`)}>{(r.at || '').slice(11, 16)}</div>
                  <div className="a-cat" style={css(`display:flex; flex-direction:column; gap:4px; align-items:flex-start;`)}>
                    <span style={css(`padding:3px 8px; border-radius:var(--radius-sm); background:${c.bg}; color:${c.fg}; font:var(--fw-semibold) var(--text-2xs)/1.2 var(--font-body); white-space:nowrap;`)}>{c.label}</span>
                  </div>
                  <div className="a-who" style={css(`min-width:0;`)}>
                    <div style={css(`font:var(--fw-semibold) var(--text-xs)/1.4 var(--font-body); color:${a.warn ? 'var(--red-700)' : 'var(--text-primary)'};`)}>{a.t}</div>
                    <div style={css(`font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-secondary); overflow-wrap:anywhere;`)}>
                      {r.name || r.username || '—'}{r.username && r.name && r.name !== r.username ? <span style={css(`color:var(--text-tertiary); font-family:var(--font-mono);`)}> · {r.username}</span> : null}
                    </div>
                  </div>
                  <div className="a-detail" style={css(`font:var(--text-2xs)/1.5 var(--font-body); color:var(--text-secondary); overflow-wrap:anywhere; white-space:pre-line;`)}>{r.detail || ''}</div>
                  <div className="a-dev" style={css(`text-align:right; font:var(--text-2xs)/1.5 var(--font-mono); color:var(--text-tertiary); overflow-wrap:anywhere;`)}>
                    {r.device || ''}{r.ip ? <div>{r.ip}</div> : null}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
