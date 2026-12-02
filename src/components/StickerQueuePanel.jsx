import React from 'react';
import { css } from '../css.js';

// "สติกเกอร์รอพิมพ์": reprints queued by lot-number corrections made during a
// stock count. The count happens on a tablet at the shelf; this list waits
// until someone is at a computer with the label printer. Shown on the stock
// count page and the dashboard; renders nothing when the list is empty.
export function StickerQueuePanel({ v }) {
  const { stickerQueue, printStickerQueue, markStickerQueue, stickerBusy, askConfirm } = v;
  // Entries left out of the next download, by id. Everything is in by default.
  const [skipped, setSkipped] = React.useState(() => new Set());
  // Sticker counts changed here, by id; the rest use the queued count.
  const [counts, setCounts] = React.useState({});
  const [open, setOpen] = React.useState(false);

  if (!stickerQueue || stickerQueue.length === 0) return null;

  const countOf = (q) => {
    const n = Math.floor(Number(counts[q.id] ?? q.count));
    return n >= 1 && n <= 500 ? n : 0;
  };
  const picked = stickerQueue.filter(q => !skipped.has(q.id));
  const pickedTotal = picked.reduce((t, q) => t + countOf(q), 0);
  const allTotal = stickerQueue.reduce((t, q) => t + q.count, 0);
  const badCount = picked.some(q => countOf(q) === 0);

  const toggle = (id) => setSkipped(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const download = async () => {
    if (!picked.length || badCount || stickerBusy) return;
    await printStickerQueue(picked.map(q => ({ ...q, count: countOf(q) })));
  };
  const dismiss = (q) => askConfirm(
    'เอาออกจากรายการรอพิมพ์',
    `ไม่ต้องพิมพ์สติกเกอร์ ${q.reagent || ''} Lot ${q.lot} แล้ว (เช่น พิมพ์จากที่อื่นไปแล้ว) — เอาออกจากรายการ`,
    () => markStickerQueue([q.id], 'DISMISSED'),
  );

  const btn = `padding:8px 14px; border-radius:var(--radius-md); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); white-space:nowrap;`;

  return (
    <section aria-label="สติกเกอร์รอพิมพ์" style={css(`background:var(--surface-card); border:1px solid var(--border-brand); border-radius:var(--radius-md); padding:14px 16px; display:flex; flex-direction:column; gap:10px;`)}>
      <div style={css(`display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px;`)}>
        <div style={css(`flex:1; min-width:220px;`)}>
          <div style={css(`font:var(--fw-bold) var(--text-sm)/1.3 var(--font-body); color:var(--text-primary);`)}>
            สติกเกอร์รอพิมพ์ {stickerQueue.length} Lot · {allTotal} ดวง
          </div>
          <div style={css(`font:var(--text-2xs)/1.5 var(--font-body); color:var(--text-secondary);`)}>
            จากการแก้เลข Lot ตอนตรวจนับ — QR บนกล่องเดิมใช้ไม่ได้แล้ว พิมพ์แปะทับเมื่อสะดวก
          </div>
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
          style={css(`${btn} border:1px solid var(--border-default); background:var(--white); color:var(--text-primary);`)}>
          {open ? 'ซ่อนรายการ ▴' : 'ดูรายการ ▾'}
        </button>
        <button type="button" onClick={download} disabled={!picked.length || badCount || stickerBusy}
          style={css(`${btn} border:none; background:var(--brand-700); color:#fff; opacity:${!picked.length || badCount ? 0.5 : 1}; cursor:${stickerBusy ? 'progress' : 'pointer'};`)}>
          {stickerBusy ? 'กำลังสร้างไฟล์…' : `ดาวน์โหลด ${pickedTotal} ดวง${picked.length < stickerQueue.length ? ` (${picked.length} Lot)` : ''}`}
        </button>
      </div>

      {open && (
        <div style={css(`display:flex; flex-direction:column;`)}>
          {stickerQueue.map(q => {
            const on = !skipped.has(q.id);
            return (
              <div key={q.id} style={css(`display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; padding:10px 0; border-top:1px solid var(--border-subtle);`)}>
                <input type="checkbox" checked={on} onChange={() => toggle(q.id)}
                  aria-label={`รวม ${q.reagent || ''} Lot ${q.lot} ในการดาวน์โหลด`}
                  style={css(`width:20px; height:20px; margin:0; accent-color:var(--brand-700); flex-shrink:0;`)} />
                <div style={css(`flex:1; min-width:200px; font:var(--text-xs)/1.5 var(--font-body); color:var(--text-primary);`)}>
                  <strong>{q.reagent}</strong> · Lot <span style={css(`font-family:var(--font-mono); font-weight:700;`)}>{q.lot}</span>
                  <span style={css(`display:block; color:var(--text-secondary);`)}>{q.reason} · {q.by} · {q.at}</span>
                </div>
                <label style={css(`display:flex; align-items:center; gap:6px; font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>
                  <input type="number" min="1" max="500" value={counts[q.id] ?? q.count}
                    onChange={(e) => setCounts(c => ({ ...c, [q.id]: e.target.value }))}
                    aria-label={`จำนวนสติกเกอร์ Lot ${q.lot}`}
                    style={css(`width:64px; padding:6px 8px; border:1px solid ${countOf(q) ? 'var(--border-default)' : 'var(--red-700)'}; border-radius:var(--radius-sm); background:var(--white); color:var(--text-primary); font:var(--fw-bold) var(--text-xs) var(--font-mono); text-align:center;`)} />
                  ดวง
                </label>
                <button type="button" onClick={() => dismiss(q)}
                  style={css(`${btn} padding:6px 10px; border:none; background:transparent; color:var(--text-secondary); text-decoration:underline;`)}>
                  ไม่ต้องพิมพ์
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
