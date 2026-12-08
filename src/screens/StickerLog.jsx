import React from 'react';
import { css } from '../css.js';

const KIND_OPTIONS = [
  { value: 'ALIQUOT', label: 'ฉลากแบ่งบรรจุ (Aliquot)' },
  { value: 'OPENED', label: 'ฉลากเปิดใช้ (Opened)' },
  { value: 'LOT_QR', label: 'ฉลาก QR ประจำ Lot' },
];

const fieldCss = `padding:8px 10px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--surface-input,var(--surface-card)); color:var(--text-primary); font:var(--text-xs)/1.2 var(--font-body); min-width:0; width:100%; box-sizing:border-box;`;

function Field({ label, hint, required, children, span }) {
  return (
    <label style={css(`display:flex; flex-direction:column; gap:5px; min-width:0; ${span ? `grid-column:span ${span};` : ''}`)}>
      <span style={css(`font:var(--text-2xs)/1.3 var(--font-body); color:var(--text-secondary);`)}>
        {label}{required ? <span style={css(`color:var(--red-700);`)}> *</span> : null}
      </span>
      {children}
      {hint ? <span style={css(`font:var(--text-3xs)/1.4 var(--font-body); color:var(--text-tertiary);`)}>{hint}</span> : null}
    </label>
  );
}

// Entering a label that was made before this screen existed.
//
// It stays open after each save and keeps the fields that repeat across a
// stack of paper records — the date, the label type, whose handwriting it is,
// which book it came from — while clearing the ones that change every row.
// Copying a month of records in is the actual task; a modal that closes and
// forgets after every entry would make it miserable.
function BackfillPanel({ reagentsList, usersList, user, onSubmit, onClose }) {
  const blank = {
    date: '', time: '09:00', kind: 'ALIQUOT', action: 'PRINT',
    reagentName: '', lot: '', subType: '', prepDate: '', expDate: '',
    storageTemp: '', storageDuration: '', preparedBy: '', qty: '1',
    by: user ? user.name : '', sourceNote: '',
  };
  const [f, setF] = React.useState(blank);
  const [saving, setSaving] = React.useState(false);
  const nameRef = React.useRef(null);
  const set = (k) => (e) => setF(s => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const ok = await onSubmit({
      at: `${f.date} ${f.time}`,
      kind: f.kind, action: f.action,
      reagentName: f.reagentName.trim(),
      reagentId: (reagentsList.find(r => r.th === f.reagentName.trim() || r.en === f.reagentName.trim()) || {}).id,
      lot: f.lot.trim(), subType: f.subType.trim(),
      prepDate: f.prepDate, expDate: f.expDate,
      storageTemp: f.storageTemp.trim(), storageDuration: f.storageDuration.trim(),
      preparedBy: f.preparedBy.trim(), qty: f.qty,
      by: f.by.trim(), sourceNote: f.sourceNote.trim(),
    });
    setSaving(false);
    if (ok) {
      // Keep what repeats down a page of the old record; clear what does not.
      setF(s => ({
        ...blank, date: s.date, time: s.time, kind: s.kind, action: s.action,
        by: s.by, sourceNote: s.sourceNote, storageTemp: s.storageTemp,
      }));
      if (nameRef.current) nameRef.current.focus();
    }
  };

  const isOpened = f.kind === 'OPENED';

  return (
    <form onSubmit={submit} className="no-print"
      style={css(`background:var(--surface-card); border:1px solid var(--amber-fill); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm); padding:20px 24px; display:flex; flex-direction:column; gap:16px;`)}>

      <div style={css(`display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap;`)}>
        <div style={css(`min-width:0;`)}>
          <h3 style={css(`margin:0; font:var(--fw-bold) var(--text-md)/1.2 var(--font-display); color:var(--text-primary);`)}>
            เพิ่มบันทึกย้อนหลัง
          </h3>
          <p style={css(`margin:6px 0 0; font:var(--text-xs)/1.6 var(--font-body); color:var(--text-secondary); max-width:78ch;`)}>
            ใช้สำหรับฉลากที่ทำก่อนระบบจะเริ่มบันทึกอัตโนมัติ (ก่อน 7 ส.ค. 2569) โดยคัดลอกจากบันทึกเดิมที่หน่วยงานเก็บไว้
            รายการที่กรอกที่นี่จะถูกทำเครื่องหมายว่า <strong>“กรอกย้อนหลัง”</strong> ทั้งบนหน้าจอและบนเอกสารที่พิมพ์
            พร้อมบันทึกว่าใครเป็นผู้กรอกและกรอกเมื่อใด เพื่อให้ผู้ตรวจประเมินแยกออกจากรายการที่ระบบบันทึกเองได้
          </p>
        </div>
        <button type="button" onClick={onClose}
          style={css(`padding:7px 13px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:transparent; color:var(--text-secondary); cursor:pointer; font:var(--text-xs)/1 var(--font-body); white-space:nowrap;`)}>
          ปิด
        </button>
      </div>

      <div style={css(`display:grid; grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr)); gap:14px;`)}>
        <Field label="วันที่ทำฉลาก" required>
          <input type="date" required value={f.date} onChange={set('date')} style={css(fieldCss)} />
        </Field>
        <Field label="เวลา" required hint="ถ้าบันทึกเดิมไม่ได้ระบุเวลา ใช้เวลาโดยประมาณได้">
          <input type="time" required value={f.time} onChange={set('time')} style={css(fieldCss)} />
        </Field>
        <Field label="ประเภทฉลาก" required>
          <select value={f.kind} onChange={set('kind')} style={css(fieldCss)}>
            {KIND_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="การทำรายการ" required>
          <select value={f.action} onChange={set('action')} style={css(fieldCss)}>
            <option value="PRINT">สั่งพิมพ์</option>
            <option value="DOWNLOAD">ดาวน์โหลด</option>
          </select>
        </Field>

        <Field label="ชื่อน้ำยา" required span="2">
          <input ref={nameRef} required list="backfill-reagents" value={f.reagentName} onChange={set('reagentName')}
            placeholder="พิมพ์ชื่อ หรือเลือกจากรายการ" style={css(fieldCss)} />
          <datalist id="backfill-reagents">
            {reagentsList.map(r => <option key={r.id} value={r.th}>{r.en && r.en !== r.th ? r.en : ''}</option>)}
          </datalist>
        </Field>
        <Field label="Lot">
          <input value={f.lot} onChange={set('lot')} style={css(fieldCss)} />
        </Field>
        <Field label="จำนวนดวง" required>
          <input type="number" min="1" required value={f.qty} onChange={set('qty')} style={css(fieldCss)} />
        </Field>

        <Field label={isOpened ? 'วันที่เปิดใช้' : 'วันที่เตรียม'}>
          <input type="date" value={f.prepDate} onChange={set('prepDate')} style={css(fieldCss)} />
        </Field>
        <Field label="วันหมดอายุบนฉลาก">
          <input type="date" value={f.expDate} onChange={set('expDate')} style={css(fieldCss)} />
        </Field>
        <Field label="อุณหภูมิจัดเก็บ">
          <input value={f.storageTemp} onChange={set('storageTemp')} placeholder="เช่น 2-8 °C" style={css(fieldCss)} />
        </Field>
        {isOpened ? (
          <Field label="ชนิดย่อย">
            <input value={f.subType} onChange={set('subType')} placeholder="Control / Calibrator" style={css(fieldCss)} />
          </Field>
        ) : (
          <Field label="อายุหลังเปิด/หลังเตรียม">
            <input value={f.storageDuration} onChange={set('storageDuration')} placeholder="เช่น 28 วัน" style={css(fieldCss)} />
          </Field>
        )}

        <Field label="ผู้เตรียม (ชื่อบนฉลาก)">
          <input value={f.preparedBy} onChange={set('preparedBy')} style={css(fieldCss)} />
        </Field>
        <Field label="ผู้ทำรายการเดิม" required hint="ชื่อผู้ที่ทำฉลากนั้นจริงตามบันทึกเดิม">
          <input required list="backfill-users" value={f.by} onChange={set('by')} style={css(fieldCss)} />
          <datalist id="backfill-users">
            {(usersList || []).map(u => <option key={u.username} value={u.name} />)}
          </datalist>
        </Field>
        <Field label="อ้างอิงจาก" span="2" hint="ระบุแหล่งที่คัดลอกมา เพื่อให้ผู้ตรวจตามกลับไปดูต้นฉบับได้">
          <input value={f.sourceNote} onChange={set('sourceNote')} placeholder="เช่น สมุดบันทึกการเตรียมน้ำยา ก.ค. 2569 หน้า 12" style={css(fieldCss)} />
        </Field>
      </div>

      <div style={css(`display:flex; align-items:center; gap:12px; flex-wrap:wrap; border-top:1px solid var(--border-subtle); padding-top:14px;`)}>
        <button type="submit" disabled={saving}
          style={css(`padding:9px 18px; border-radius:var(--radius-md); border:none; background:var(--accent-600); color:#fff; cursor:${saving ? 'wait' : 'pointer'}; font:var(--fw-semibold) var(--text-sm)/1 var(--font-body); opacity:${saving ? '.6' : '1'};`)}>
          {saving ? 'กำลังบันทึก...' : 'บันทึกรายการนี้'}
        </button>
        <span style={css(`font:var(--text-3xs)/1.5 var(--font-body); color:var(--text-tertiary);`)}>
          ฟอร์มจะยังเปิดค้างไว้หลังบันทึก และคงค่า วันที่ · ประเภทฉลาก · ผู้ทำรายการเดิม · อ้างอิงจาก ไว้ให้กรอกรายการถัดไปต่อได้เลย
        </span>
      </div>
    </form>
  );
}

// ── FM-09-157-07-020 geometry ─────────────────────────────────────────────
// Every number below is read out of the department's own workbook
// (FM-09-157-07-020 …(CMTL)-update.xls, sheet "ต้นฉบับ"), not judged by eye.
// The form is laid out at the sheet's natural size, in points, and then
// scaled as a whole by the same factor Excel prints it at, so the printout
// keeps the workbook's proportions rather than an approximation of them.

// Columns A–F are 7.375 · 15.75 · 36.375 · 12.125 ×3 characters of the
// workbook's Tahoma 11, whose digit is 8px: 59 + 126 + 291 + 97×3 px.
const SHEET_W_PT = 575.25;
// The page setup is A4 portrait, margins 1.5 / 0.5 / 1.0 / 1.5 cm, fit to one
// page. The 40 rows come to 897pt against 771pt of printable height, so Excel
// prints at 85% — the height decides, not the width.
const SHEET_FIT = 0.85;
// Excel's fit-to-page also shrinks a sheet that has grown — long reagent names
// wrap onto a second line and push the signature past the page. The browser
// cannot do that by itself, so each sheet is measured and given the scale
// that keeps it on its page, never larger than Excel's 85%. Below 70% the
// type would be too small to read, so a month that long runs onto a second
// page instead, with the table's heading repeated.
const SHEET_MIN_FIT = 0.7;
const PAGE_H_PX = (27.2 / 2.54) * 96; // 29.7cm less the 1.5cm and 1cm margins
const sheetZoom = (heightPx) => {
  if (!heightPx) return SHEET_FIT;
  // 3% slack: the print renderer's rounding differs slightly from the
  // screen's, and a sheet measured at 99% pushed an empty page out after it.
  const z = (PAGE_H_PX * 0.97) / heightPx;
  return z >= SHEET_MIN_FIT ? Math.min(SHEET_FIT, z) : SHEET_FIT;
};
const PX_PER_PT = 96 / 72;

// The institution's name, and the room it has: row 1 is merged across A:F,
// less the block's own medium border on both sides and Excel's cell padding.
const PREP_HEAD_LINE = 'ศูนย์ห้องปฏิบัติการทางการแพทย์  โรงพยาบาลธรรมศาสตร์เฉลิมพระเกียรติ';
const PREP_HEAD_WIDTH = SHEET_W_PT * PX_PER_PT - 4 - 6;

// The control box is a text box in the workbook, anchored from E1 to F4 and
// 130.5pt wide, with Excel's default 0.1in inset on each side.
const PREP_CTRL_WIDTH = (130.5 - 14.4) * PX_PER_PT;

// The workbook's page footer, centred between the margins: the first phrase in
// blue, two spaces, the second in red, CordiaUPC Bold 14pt — printed at 85%
// like the rest of the sheet, because the footer is set to scale with it.
// A browser cannot colour two halves of a page-margin string differently, so
// the footer is drawn as one small SVG and placed in the margin box. That is
// also what makes it repeat on every page of a long month.
const PREP_FOOTER_SVG = (() => {
  const w = 538.58; // 19cm between the margins, in pt
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="19cm" height="0.5cm" viewBox="0 0 ${w} 14.17">` +
    `<text x="${w / 2}" y="11" text-anchor="middle" font-weight="bold" font-size="${(14 * SHEET_FIT).toFixed(1)}" ` +
    `font-family="CordiaUPC, Cordia New, TH SarabunPSK, Sarabun, sans-serif" xml:space="preserve">` +
    `<tspan fill="#0000FF">เอกสารนี้ใช้ในโรงพยาบาลธรรมศาสตร์เฉลิมพระเกียรติเท่านั้น</tspan>` +
    `<tspan fill="#FF0000">  ห้ามสำเนาหรือทำซ้ำโดยไม่ได้รับอนุญาต</tspan></text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
})();

const HEAD_FONT = "'CordiaUPC','Cordia New','TH SarabunPSK','Sarabun',sans-serif";

// The workbook sets the heading and the control box in CordiaUPC, a face
// roughly six tenths the width of a normal Thai face at the same point size,
// and the form leans on it: the institution's name only fits on one line at
// 18pt because of it, and the form code only fits its box.
//
// A machine without Cordia silently falls through to a wider face and the line
// overruns — by how much depends on which face it landed on, and CSS cannot
// report that. So measure the line as this machine will draw it and condense
// by exactly the shortfall: 1 where Cordia is installed and nothing is needed,
// less where it is not. The point sizes stay at the workbook's own throughout.
//
// `lines` is a list of lines, each a list of [text, css font] runs; the factor
// is the one that fits the widest of them.
function condenseToFit(lines, width) {
  try {
    let widest = 0;
    for (const runs of lines) {
      const probe = document.createElement('span');
      probe.style.cssText = 'position:absolute;left:-9999px;top:-9999px;visibility:hidden;white-space:pre;';
      for (const [text, font] of runs) {
        const run = document.createElement('span');
        run.textContent = text;
        run.style.font = font;
        probe.appendChild(run);
      }
      document.body.appendChild(probe);
      widest = Math.max(widest, probe.getBoundingClientRect().width);
      probe.remove();
    }
    if (!widest) return 1;
    // Never stretch a line that already fits, and never condense past
    // legibility. The 2% is slack for the print renderer, whose metrics are
    // close to the screen's but not identical.
    return Math.min(1, Math.max(0.55, (width * 0.98) / widest));
  } catch {
    return 1;
  }
}

const headCondenseFactor = () => condenseToFit([[[PREP_HEAD_LINE, `bold 18pt ${HEAD_FONT}`]]], PREP_HEAD_WIDTH);

// The control box's four lines as the workbook's text runs set them: the code
// in 18pt bold, the labels in 14pt bold, the revision in Calibri 11 and the
// date in Cordia New 14 regular. Its text wraps after the code, so the
// revision opens the second line and the next two keep their three-space
// indent.
const PREP_CTRL_LINES = [
  [['FM-09-157-07-020', `bold 18pt ${HEAD_FONT}`]],
  [['ฉบับที่  :  ', `bold 14pt ${HEAD_FONT}`], ['R07E01', "11pt Calibri,'Carlito',sans-serif"]],
  [['   หน้าที่  :  1/1', `bold 14pt ${HEAD_FONT}`]],
  [['   เริ่มใช้  :  ', `bold 14pt ${HEAD_FONT}`], ['1 เมษายน 2568', `14pt 'Cordia New',${HEAD_FONT}`]],
];
const ctrlCondenseFactor = () => condenseToFit(PREP_CTRL_LINES, PREP_CTRL_WIDTH);

// บันทึกการเตรียมน้ำยา (Reagent Preparation & Labelling Record)
//
// Every sticker downloaded or printed writes one row here. The screen exists to
// be shown to an inspector, so the printed output is the real deliverable: an
// A4 form with the hospital header, a form-control code, the full record table
// and sign-off blocks. The on-screen table is the working view for finding the
// rows you want on that form.
export function StickerLog({ v }) {
  const {
    isStickerLog, stickerLogRows, user, ic,
    stickerLogsFullyLoaded, loadingFullStickerLogs, loadFullStickerLogs,
    deleteStickerLog, showToast,
    canBackfillStickerLog, addStickerLogBackfill, reagentsList, usersList,
  } = v;

  // The form is a *preparation* record, so it opens on preparation events only.
  //
  // A QR label is an identity tag stuck on a box so it can be scanned; nothing
  // was prepared, opened or given a new expiry when one was printed. They are
  // also the overwhelming majority — over nine in ten rows — so leaving them in
  // by default buried the twenty-odd rows the form exists to show. They are
  // still recorded and still one dropdown away; they are just not what
  // FM-LAB-PREP-01 is about.
  const [kindFilter, setKindFilter] = React.useState('PREP');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [showBackfill, setShowBackfill] = React.useState(false);
  // Measured once on mount, not guessed: CSS can name a font stack but cannot
  // tell you which entry the machine actually resolved to, and the heading
  // layout depends on the answer.
  const [headCondense] = React.useState(headCondenseFactor);
  const [ctrlCondense] = React.useState(ctrlCondenseFactor);
  // The sheets are laid out (invisibly) on screen at their print size, so
  // their height can be read before printing — see sheetZoom(). Measured after
  // every render, once the fonts have loaded, and again just before printing.
  const sheetsRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const box = sheetsRef.current;
    if (!box) return undefined;
    const fit = () => {
      for (const doc of box.querySelectorAll('.prep-doc')) {
        doc.style.setProperty('--pd-zoom', String(sheetZoom(doc.offsetHeight)));
      }
    };
    fit();
    let live = true;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (live) fit(); });
    window.addEventListener('beforeprint', fit);
    return () => { live = false; window.removeEventListener('beforeprint', fit); };
  });

  if (!isStickerLog) return null;

  const isAdmin = user && user.roleId === 'admin';

  const matchesKind = (r) => {
    if (kindFilter === 'all') return true;
    if (kindFilter === 'PREP') return r.kind !== 'LOT_QR';
    return r.kind === kindFilter;
  };

  const q = search.trim().toLowerCase();
  // Split in two so the summary tiles can report the true mix for the period
  // while the table and the printed form show only the selected kinds. A tile
  // reading "ฉลาก QR 0" under the default filter would look like data loss.
  const inPeriod = stickerLogRows.filter(r => {
    const day = (r.at || '').slice(0, 10);
    if (startDate && day < startDate) return false;
    if (endDate && day > endDate) return false;
    if (q) {
      const hay = `${r.reagentName} ${r.lot} ${r.preparedBy} ${r.by} ${r.subType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const rows = inPeriod.filter(matchesKind);

  const totalLabels = rows.reduce((sum, r) => sum + (r.qty || 1), 0);
  const byKind = ['ALIQUOT', 'OPENED', 'LOT_QR'].map(k => ({
    kind: k,
    label: ({ ALIQUOT: 'ฉลากแบ่งบรรจุ', OPENED: 'ฉลากเปิดใช้', LOT_QR: 'ฉลาก QR ประจำ Lot' })[k],
    count: inPeriod.filter(r => r.kind === k).length,
    included: matchesKind({ kind: k }),
  }));
  const hiddenCount = inPeriod.length - rows.length;

  const kindScopeLabel = ({
    all: 'ทุกประเภท (รวมฉลาก QR ประจำ Lot)',
    PREP: 'เฉพาะการเตรียมและเปิดใช้ (ไม่รวมฉลาก QR ประจำ Lot)',
    ALIQUOT: 'ฉลากแบ่งบรรจุ (Aliquot)',
    OPENED: 'ฉลากเปิดใช้ (Opened)',
    LOT_QR: 'ฉลาก QR ประจำ Lot',
  })[kindFilter] || kindFilter;

  // A form that silently omits half the month's preparations is worse than one
  // that admits its scope. Printed only when the filter is narrower than the
  // default, so an ordinary print stays identical to the department's sheet.
  const scopeIsNarrowed = kindFilter !== 'PREP' || !!search || !!startDate || !!endDate;

  // Thai Buddhist-era date, matching the rest of the app.
  const thaiDateTime = (at) => {
    if (!at) return '—';
    const [d, t] = at.split(' ');
    const [y, m, dd] = (d || '').split('-');
    if (!y) return at;
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return `${+dd} ${months[+m - 1]} ${+y + 543}${t ? ` · ${t} น.` : ''}`;
  };

  // The detail column collapses whichever fields that sticker type actually
  // carries, so one table can hold all three kinds without empty columns.
  const detailOf = (r) => {
    const bits = [];
    if (r.subType) bits.push(r.subType);
    if (r.prepDate) bits.push(`${r.kind === 'OPENED' ? 'เปิดใช้' : 'เตรียม'} ${r.prepDate}`);
    if (r.expDate) bits.push(`หมดอายุ ${r.expDate}`);
    if (r.storageTemp) bits.push(r.storageTemp);
    if (r.storageDuration) bits.push(`อายุหลังเปิด ${r.storageDuration}`);
    return bits.length ? bits.join(' · ') : '—';
  };

  // Everything known about where a hand-entered row came from, in one string.
  const manualTitle = (r) => [
    'รายการนี้กรอกย้อนหลัง ไม่ได้บันทึกโดยระบบขณะทำฉลาก',
    r.enteredBy ? `ผู้กรอก: ${r.enteredBy}` : '',
    r.enteredAt ? `กรอกเมื่อ: ${thaiDateTime(r.enteredAt)}` : '',
    r.sourceNote ? `อ้างอิงจาก: ${r.sourceNote}` : '',
  ].filter(Boolean).join('\n');

  // ── FM-09-157-07-020 ────────────────────────────────────────────────────
  // The department's own preparation form. Its columns are not the ones the
  // screen shows, so the print view maps onto them rather than the other way
  // round: the screen is a working view, the form is what gets signed.

  const THAI_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

  // d/m/พ.ศ. — the form's own cells are m/d/yy, which reads as either order.
  // A four-digit Buddhist year removes the ambiguity without taking more room.
  const thaiShortDate = (ymd) => {
    if (!ymd) return '';
    const [y, m, d] = String(ymd).slice(0, 10).split('-');
    if (!y || !m || !d) return ymd;
    // d/m/yy with a two-digit Buddhist year, as the form prints it: 2/7/69.
    return `${+d}/${+m}/${String(+y + 543).slice(-2)}`;
  };

  // The form is filled in a month at a time — one sheet, one month, and
  // ครั้งที่ counted from the first of it. A selection spanning several months
  // used to print as a single sheet headed "สิงหาคม – กันยายน", which is not a
  // thing the form says: the name of one month was stated over another month's
  // rows, the numbering ran straight through the boundary, and the range itself
  // wrapped onto three lines because the cell is only as wide as one month's
  // name. Each month gets its own sheet instead, starting on its own page.

  // Column "น้ำยาที่จัดเตรียม" is a classification, and the form has only ever
  // used four values. Nothing in the system records it, so it is inferred from
  // what the label itself says — the sticker's own sub-type first, since that
  // is the one field where somebody actually chose "Control" or "Calibrator".
  // Matching on whole words: "Calcium" contains "cal" and is neither.
  const prepCategory = (r) => {
    const hay = `${r.subType || ''} ${r.reagentName || ''}`.toLowerCase();
    if (/\beqa\b/.test(hay)) return 'สารตรวจสอบ EQA';
    if (/control|ควบคุม/.test(hay)) return 'สารควบคุมคุณภาพ';
    if (/calibrator|\bcal\b|standard|มาตรฐาน/.test(hay)) return 'สารมาตรฐาน';
    return 'น้ำยาตรวจวิเคราะห์';
  };

  // The form has no column for where a row came from, but a hand-entered row
  // must not leave the building looking machine-recorded. A mark against the
  // number, explained in the footnote, keeps that true without adding a column
  // the form does not have.
  const prepDateOf = (r) => thaiShortDate(r.prepDate || (r.at || '').slice(0, 10));

  // The screen lists newest first, which is right for looking something up.
  // The form counts ครั้งที่ from the start of the month, so the printed copy
  // runs the other way — otherwise entry 1 is the last thing that happened.
  const printRows = [...rows].sort((a, b) => (a.at || '').localeCompare(b.at || ''));

  // One sheet per calendar month, in order. A row is filed under the month it
  // was prepared in, which is the date the form records — not the date the
  // sticker happened to be printed, for a row entered after the fact.
  const printSheets = (() => {
    const byMonth = new Map();
    for (const r of printRows) {
      const key = String(r.prepDate || r.at || '').slice(0, 7);
      if (!key) continue;
      if (!byMonth.has(key)) byMonth.set(key, []);
      byMonth.get(key).push(r);
    }
    const sheets = [...byMonth.keys()].sort().map((key) => {
      const [y, m] = key.split('-');
      return {
        key,
        month: THAI_MONTHS[+m - 1] || '—',
        year: String(+y + 543),
        rows: byMonth.get(key),
      };
    });
    // Printing with nothing selected still has to produce the blank form —
    // that is how a fresh sheet gets onto the bench.
    return sheets.length ? sheets : [{ key: 'blank', month: '—', year: '—', rows: [] }];
  })();

  const exportCSV = () => {
    if (!rows.length) { showToast('ไม่มีรายการให้ส่งออก', 'warn'); return; }
    const head = ['ลำดับ', 'วันที่-เวลา', 'ประเภทฉลาก', 'การทำรายการ', 'ชื่อน้ำยา', 'Lot', 'รายละเอียดบนฉลาก', 'จำนวน', 'ผู้เตรียม (บนฉลาก)', 'ผู้ทำรายการ', 'ที่มาของบันทึก', 'ผู้กรอกย้อนหลัง', 'กรอกเมื่อ', 'อ้างอิงจาก'];
    const esc = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
    const body = rows.map((r, i) => [
      i + 1, r.at, r.kindLabel, r.actionLabel, r.reagentName, r.lot || '—',
      detailOf(r), r.qty, r.preparedBy || '—', r.by,
      r.isManual ? 'กรอกย้อนหลัง' : 'ระบบบันทึกอัตโนมัติ',
      r.enteredBy || '—', r.enteredAt || '—', r.sourceNote || '—',
    ].map(esc).join(','));
    // BOM so Excel opens Thai text in the right encoding.
    const blob = new Blob(['﻿' + [head.map(esc).join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `บันทึกการเตรียมน้ำยา_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(a.href);
  };

  // Medium (Excel's "medium" rule) and thin, in CSS px at the sheet's own
  // scale — the whole form is zoomed to 85% when printed, so these land at
  // the weights Excel prints.
  const printStyle = `
    @page {
      size: A4 portrait;
      margin: 1.5cm 0.5cm 1cm 1.5cm;
      @bottom-center {
        content: url("${PREP_FOOTER_SVG}");
        vertical-align: bottom;
        padding-bottom: 0.5cm;
      }
    }
    @media print {
      /* The blanket reset exists so the dark UI does not print as dark ink.
         The form's own fills are the exception — they are part of the
         controlled document, not app chrome — so they are re-stated after it
         with print-color-adjust, which is what stops the browser dropping
         backgrounds in print. */
      *, *::before, *::after {
        background-color: transparent !important;
        color: #000000 !important;
        box-shadow: none !important;
        text-shadow: none !important;
      }
      html, body, #root, main, .qms-rise, .prep-doc {
        background: #ffffff !important;
        color: #000000 !important;
      }
      /* Text only. Giving the form's descendants a white background too paints
         over the header band from the inside. */
      .prep-doc * { color: #000000 !important; }
      /* The form's own fills and colours, restated after the reset and not
         before it: the reset's .prep-doc * carries the same specificity, so
         whichever is written last wins. */
      .pd-head, .prep-table th, .pd-ctrl {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .pd-head { background: #9999ff !important; }
      .prep-table th { background: #cc99ff !important; }
      .pd-ctrl { background: #ccc1da !important; }
      .pd-title, .pd-ctrl-code { color: #0000ff !important; }
      html, body, #root, #root > div, main, .qms-rise {
        height: auto !important; min-height: auto !important;
        overflow: visible !important; display: block !important; position: static !important;
      }
      aside, header, button, .no-print, nav,
      .qms-rise > *:not(.prep-docs), [class*="Sidebar"], [class*="Header"],
      body div.mobile-action-bar.mobile-action-bar {
        display: none !important;
      }
      /* An A4 page is narrower than the app's 768px phone breakpoint, so the
         phone stylesheet applies while printing too; its padding on the
         content area would push the form off the page margins. */
      main, .qms-rise, body main.main-content.main-content { padding: 0 !important; margin: 0 !important; width: 100% !important; max-width: 100% !important; }
      .prep-docs {
        position: static !important; width: auto !important; height: auto !important;
        overflow: visible !important; visibility: visible !important;
      }
      /* The sheet at its natural width, scaled as one piece to the 85% Excel
         prints it at (less, if it has grown — see sheetZoom()), and sitting
         against the left margin as the workbook does: it is not centred
         horizontally on the page. */
      .prep-doc {
        display: block !important; max-width: none !important;
        zoom: var(--pd-zoom, ${SHEET_FIT});
        margin: 0 !important; padding: 0 !important;
      }
      /* Keep a row intact across the page break — a half-printed record is
         worse than pushing it to the next page. */
      .prep-table tr { page-break-inside: avoid !important; break-inside: avoid !important; }
      .prep-table thead { display: table-header-group !important; }
      .prep-signoff { page-break-inside: avoid !important; break-inside: avoid !important; }
      /* One month, one sheet. Each month's form starts a fresh page, and the
         last one does not push a blank page out after it. */
      .prep-doc { page-break-after: always !important; break-after: page !important; }
      .prep-doc:last-of-type { page-break-after: auto !important; break-after: auto !important; }
    }

    /* Rows 1–4: one filled block, #9999ff, boxed in a medium rule. The four
       lines are cells, each at its row's own height and bottom-aligned as the
       cells are; the crest and the control box float over them as the
       workbook's picture and text box do. */
    .pd-head {
      position: relative; box-sizing: border-box; height: 107.25pt;
      background: #9999ff; border: 2px solid #000;
      font-family: ${HEAD_FONT}; font-weight: bold; color: #000;
    }
    .pd-row { display: flex; align-items: flex-end; white-space: nowrap; line-height: 1.1; }
    .pd-row > span { display: block; transform: scaleX(var(--pd-condense, 1)); }
    .pd-h1 { height: 30pt; justify-content: center; font-size: 18pt; }
    .pd-h2 { height: 25.5pt; justify-content: center; font-size: 17pt; }
    /* "หน่วย" right-aligned in column B; the unit's name centred across the
       merged C:D. */
    .pd-unit { height: 23.25pt; font-size: 16pt; }
    .pd-unit-label { width: 24.11%; text-align: right; transform-origin: right; }
    .pd-unit-name { width: 50.58%; text-align: center; }
    /* Left-aligned with a 13-step indent: Excel indents 10pt a step. */
    .pd-title { height: 28.5pt; padding-left: 130pt; font-size: 18pt; color: #0000ff; }
    .pd-title > span { transform-origin: left; }
    /* The crest: from 6pt into A1, 24.7pt down, to 37.5pt into B4. */
    .pd-logo {
      position: absolute; left: 6pt; top: 24.7pt;
      width: 75.7pt; height: 72.7pt; object-fit: contain;
    }
    /* The control box: anchored E1→F4, filled #CCC1DA, ruled 0.75pt #7030A0,
       its text left- and top-aligned inside Excel's default insets. */
    .pd-ctrl {
      position: absolute; left: 441.75pt; top: 26.25pt; width: 130.5pt; height: 77.2pt;
      box-sizing: border-box; padding: 3.6pt 7.2pt;
      background: #ccc1da; border: 0.75pt solid #7030a0;
      font-family: ${HEAD_FONT}; font-weight: bold; font-size: 14pt; line-height: 1.13;
      text-align: left; overflow: visible;
    }
    .pd-ctrl > div {
      white-space: pre; transform: scaleX(var(--pd-ctrl-condense, 1)); transform-origin: left;
    }
    .pd-ctrl-code { font-size: 18pt; color: #0000ff; }
    .pd-ctrl-rev { font: 11pt Calibri, 'Carlito', sans-serif; }
    .pd-ctrl-date { font-weight: normal; font-family: 'Cordia New', ${HEAD_FONT}; }

    /* Rows 5–7: a 9pt gap, the เดือน/ปี row at 22.5pt in Cordia 16 bold,
       then 6pt before the table. */
    .pd-period { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 9pt; }
    .pd-period td {
      height: 22.5pt; padding: 0; border: 0; text-align: center; vertical-align: middle;
      font: bold 16pt ${HEAD_FONT};
    }

    /* Rows 8–39. The header row is 32.25pt, filled #cc99ff and ruled medium
       above and below; ครั้งที่ is 12pt and the rest 14pt, TH SarabunPSK bold.
       Each record row is 21.75pt. The left edge and the line between ครั้งที่
       and น้ำยาที่จัดเตรียม are medium, as is the line before ผู้จัดเตรียม in
       the header row; every other rule is thin — the right edge and the
       bottom included. */
    .prep-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 6pt; }
    .prep-table th, .prep-table td {
      border: 1px solid #000; padding: 0 3pt; color: #000;
      vertical-align: middle; text-align: center;
      word-wrap: break-word; overflow-wrap: anywhere;
      font-family: 'TH SarabunPSK', 'Sarabun', sans-serif; line-height: 1.15;
    }
    .prep-table th {
      height: 32.25pt; background: #cc99ff; font-weight: bold; font-size: 14pt;
      border-top: 2px solid #000; border-bottom: 2px solid #000;
    }
    .prep-table th:first-child { font-size: 12pt; }
    .prep-table th:nth-child(5) { border-right: 2px solid #000; }
    .prep-table th:nth-child(-n+2), .prep-table td:nth-child(-n+2) { border-left: 2px solid #000; }
    .prep-table td { height: 21.75pt; font-size: 14pt; }
    /* Columns A–C are bold in the workbook's records; the rest regular. */
    .prep-table td:nth-child(-n+3) { font-weight: bold; }

    /* Row 40: the signature, centred across the merged C:F under a medium
       rule, 37.5pt tall and bottom-aligned. */
    .prep-signoff { display: flex; justify-content: flex-end; }
    .prep-signoff > div {
      width: 75.88%; height: 37.5pt; box-sizing: border-box; border-top: 2px solid #000;
      display: flex; align-items: flex-end; justify-content: center;
      font: bold 16pt 'TH SarabunPSK', 'Sarabun', sans-serif; color: #000;
    }

    .prep-doc {
      width: ${SHEET_W_PT}pt; box-sizing: border-box;
      font-family: 'TH SarabunPSK', 'Sarabun', sans-serif !important;
    }
    /* On screen the sheets are present but invisible and take no room — laid
       out only so their printed height can be measured. */
    .prep-docs {
      position: absolute; left: 0; top: 0; width: ${SHEET_W_PT}pt; height: 0;
      overflow: hidden; visibility: hidden; pointer-events: none;
    }
  `;

  const cardStyle = `background:var(--surface-card); border:1px solid var(--border-subtle); border-radius:var(--radius-lg); box-shadow:var(--shadow-sm);`;
  const fieldStyle = fieldCss;

  return (
    <div className="qms-rise page-shell" style={css(`gap:18px;`)}>
      <style>{printStyle}</style>

      {/* ── Header + actions ───────────────────────────────────────────── */}
      <div className="no-print" style={css(`${cardStyle} padding:20px 24px; display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;`)}>
        <div style={css(`min-width:0;`)}>
          <h2 style={css(`font:var(--fw-bold) var(--text-lg)/1.2 var(--font-display); color:var(--text-primary); margin:0; display:flex; align-items:center; gap:8px;`)}>
            <span>🧾</span> บันทึกการเตรียมน้ำยา (Preparation Record)
          </h2>
          <p style={css(`margin:6px 0 0; font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary); max-width:64ch;`)}>
            ทุกครั้งที่ดาวน์โหลดหรือสั่งพิมพ์สติกเกอร์ ระบบจะบันทึกรายละเอียดบนฉลากไว้ที่นี่โดยอัตโนมัติ
            เพื่อใช้แสดงเป็นหลักฐานย้อนหลังตอนตรวจประเมินคุณภาพห้องปฏิบัติการ
            หน้านี้ตั้งต้นแสดงเฉพาะ<strong>การเตรียมและการเปิดใช้น้ำยา</strong> ซึ่งเป็นเนื้อหาของเอกสาร ส่วนฉลาก QR ประจำ Lot ดูได้จากตัวกรอง
            · ระบบเริ่มบันทึกอัตโนมัติตั้งแต่ 7 ส.ค. 2569 ฉลากที่ทำก่อนหน้านั้นเพิ่มได้จากปุ่ม “เพิ่มบันทึกย้อนหลัง”
          </p>
        </div>
        <div style={css(`display:flex; gap:10px; flex-wrap:wrap;`)}>
          {canBackfillStickerLog && (
            <button onClick={() => setShowBackfill(x => !x)}
              style={css(`padding:9px 16px; border-radius:var(--radius-md); border:1px solid var(--amber-fill); background:transparent; color:var(--amber-700); cursor:pointer; font:var(--fw-semibold) var(--text-sm)/1 var(--font-body);`)}>
              {showBackfill ? '✕ ปิดฟอร์มย้อนหลัง' : '➕ เพิ่มบันทึกย้อนหลัง'}
            </button>
          )}
          <button onClick={exportCSV} style={css(`padding:9px 16px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--surface-card); color:var(--text-primary); cursor:pointer; font:var(--fw-semibold) var(--text-sm)/1 var(--font-body);`)}>
            ⬇ ส่งออก Excel (CSV)
          </button>
          <button onClick={() => window.print()} style={css(`padding:9px 16px; border-radius:var(--radius-md); border:none; background:var(--accent-600); color:#fff; cursor:pointer; font:var(--fw-semibold) var(--text-sm)/1 var(--font-body); box-shadow:var(--glow-accent);`)}>
            🖨 พิมพ์เอกสาร / บันทึกเป็น PDF
          </button>
        </div>
      </div>

      {canBackfillStickerLog && showBackfill && (
        <BackfillPanel
          reagentsList={reagentsList || []}
          usersList={usersList}
          user={user}
          onSubmit={addStickerLogBackfill}
          onClose={() => setShowBackfill(false)}
        />
      )}

      {/* ── Filters ────────────────────────────────────────────────────── */}
      <div className="no-print" style={css(`${cardStyle} padding:16px 20px; display:flex; gap:12px; flex-wrap:wrap; align-items:flex-end;`)}>
        <label style={css(`display:flex; flex-direction:column; gap:5px; flex:1 1 200px;`)}>
          <span style={css(`font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>ค้นหา (ชื่อน้ำยา / Lot / ผู้เตรียม)</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="พิมพ์เพื่อค้นหา..." style={css(fieldStyle)} />
        </label>
        <label style={css(`display:flex; flex-direction:column; gap:5px; flex:1 1 190px;`)}>
          <span style={css(`font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>ประเภทฉลาก</span>
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} style={css(fieldStyle)}>
            <option value="PREP">เฉพาะการเตรียม / เปิดใช้ (ค่าตั้งต้น)</option>
            <option value="all">ทุกประเภท (รวมฉลาก QR)</option>
            <option value="ALIQUOT">ฉลากแบ่งบรรจุ (Aliquot)</option>
            <option value="OPENED">ฉลากเปิดใช้ (Opened)</option>
            <option value="LOT_QR">ฉลาก QR ประจำ Lot</option>
          </select>
        </label>
        <label style={css(`display:flex; flex-direction:column; gap:5px; flex:0 1 150px;`)}>
          <span style={css(`font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>ตั้งแต่วันที่</span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={css(fieldStyle)} />
        </label>
        <label style={css(`display:flex; flex-direction:column; gap:5px; flex:0 1 150px;`)}>
          <span style={css(`font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>ถึงวันที่</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} style={css(fieldStyle)} />
        </label>
        {(search || kindFilter !== 'PREP' || startDate || endDate) && (
          <button onClick={() => { setSearch(''); setKindFilter('PREP'); setStartDate(''); setEndDate(''); }}
            style={css(`padding:9px 14px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:transparent; color:var(--text-secondary); cursor:pointer; font:var(--text-xs)/1 var(--font-body);`)}>
            ล้างตัวกรอง
          </button>
        )}
      </div>

      {/* ── Summary ───────────────────────────────────────────────────── */}
      <div className="no-print" style={css(`display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px;`)}>
        <div style={css(`${cardStyle} padding:14px 18px;`)}>
          <div style={css(`font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>รายการที่จะแสดงในเอกสาร</div>
          <div style={css(`margin-top:6px; font:var(--fw-bold) var(--text-xl)/1 var(--font-display); color:var(--brand-ink,var(--text-primary));`)}>{rows.length}</div>
          <div style={css(`margin-top:4px; font:var(--text-3xs)/1.3 var(--font-body); color:var(--text-tertiary);`)}>รวม {totalLabels} ดวง</div>
        </div>
        {byKind.map(k => (
          // Excluded kinds are dimmed rather than hidden. The count still has
          // to be visible — someone must be able to see that 264 QR labels
          // exist and are simply not part of this form.
          <div key={k.kind} style={css(`${cardStyle} padding:14px 18px; opacity:${k.included ? '1' : '.5'};`)}>
            <div style={css(`font:var(--text-2xs)/1 var(--font-body); color:var(--text-secondary);`)}>{k.label}</div>
            <div style={css(`margin-top:6px; font:var(--fw-bold) var(--text-xl)/1 var(--font-display); color:var(--text-primary);`)}>{k.count}</div>
            {!k.included && k.count > 0 && (
              <div style={css(`margin-top:4px; font:var(--text-3xs)/1.3 var(--font-body); color:var(--text-tertiary);`)}>ไม่รวมในเอกสาร</div>
            )}
          </div>
        ))}
      </div>

      {kindFilter === 'PREP' && hiddenCount > 0 && (
        <div className="no-print" style={css(`${cardStyle} padding:12px 18px; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap;`)}>
          <span style={css(`font:var(--text-xs)/1.6 var(--font-body); color:var(--text-secondary); max-width:82ch;`)}>
            เอกสารนี้คือ <strong>บันทึกการเตรียมน้ำยา</strong> จึงแสดงเฉพาะฉลากแบ่งบรรจุและฉลากเปิดใช้
            · ซ่อนฉลาก QR ประจำ Lot ไว้ <strong>{hiddenCount}</strong> รายการ (เป็นฉลากระบุตัวตนสำหรับแปะข้างกล่องเพื่อสแกน ไม่ใช่การเตรียมน้ำยา — ยังเก็บไว้ในระบบครบ)
          </span>
          <button onClick={() => setKindFilter('all')}
            style={css(`padding:8px 14px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--surface-card); color:var(--text-primary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); white-space:nowrap;`)}>
            แสดงทุกประเภท
          </button>
        </div>
      )}

      {!stickerLogsFullyLoaded && (
        <div className="no-print" style={css(`${cardStyle} padding:12px 18px; display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap;`)}>
          <span style={css(`font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary);`)}>
            กำลังแสดงบันทึกย้อนหลัง 12 เดือน หากต้องการค้นหาย้อนไปก่อนหน้านั้น กรุณาโหลดบันทึกทั้งหมด
          </span>
          <button onClick={loadFullStickerLogs} disabled={loadingFullStickerLogs}
            style={css(`padding:8px 14px; border-radius:var(--radius-md); border:1px solid var(--border-default); background:var(--surface-card); color:var(--text-primary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body);`)}>
            {loadingFullStickerLogs ? 'กำลังโหลด...' : '📜 โหลดบันทึกทั้งหมด'}
          </button>
        </div>
      )}

      {/* ── On-screen table ───────────────────────────────────────────── */}
      <div className="no-print" style={css(`${cardStyle} overflow:hidden;`)}>
        <div style={css(`overflow-x:auto;`)}>
          <table className="sticker-log-table" style={css(`width:100%; border-collapse:collapse; min-width:920px;`)}>
            <thead>
              <tr>
                {['วันที่ / เวลา', 'ประเภทฉลาก', 'ชื่อน้ำยา', 'Lot', 'รายละเอียดบนฉลาก', 'ผู้เตรียม', 'ผู้ทำรายการ', ''].map((h, i) => (
                  <th key={i} style={css(`text-align:left; padding:11px 14px; font:var(--fw-semibold) var(--text-2xs)/1.2 var(--font-body); color:var(--text-secondary); border-bottom:1px solid var(--border-subtle); white-space:nowrap;`)}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan="8" style={css(`padding:38px 14px; text-align:center; font:var(--text-xs)/1.6 var(--font-body); color:var(--text-tertiary);`)}>
                  {hiddenCount > 0
                    ? `ไม่มีการเตรียม/เปิดใช้น้ำยาในช่วงที่เลือก · มีเฉพาะฉลาก QR ประจำ Lot ${hiddenCount} รายการ ซึ่งไม่นับเป็นการเตรียม`
                    : 'ยังไม่มีบันทึกในช่วงที่เลือก · บันทึกจะถูกสร้างอัตโนมัติเมื่อดาวน์โหลดสติกเกอร์จากหน้า “สร้างสติกเกอร์”'}
                </td></tr>
              ) : rows.map(r => (
                <tr key={r.id} className="qrow" style={css(`border-bottom:1px solid var(--border-subtle);`)}>
                  <td data-label="วันที่ / เวลา" style={css(`padding:11px 14px; font:var(--text-2xs)/1.4 var(--font-mono); color:var(--text-secondary); white-space:nowrap;`)}>{thaiDateTime(r.at)}</td>
                  <td data-label="ประเภทฉลาก" style={css(`padding:11px 14px;`)}>
                    <span style={css(`display:inline-block; padding:3px 9px; border-radius:999px; font:var(--fw-semibold) var(--text-3xs)/1.4 var(--font-body); background:var(--accent-50); color:var(--accent-700); white-space:nowrap;`)}>{r.kindLabel}</span>
                    <div style={css(`margin-top:4px; font:var(--text-3xs)/1 var(--font-body); color:var(--text-tertiary);`)}>{r.actionLabel}{r.qty > 1 ? ` · ${r.qty} ดวง` : ''}</div>
                    {r.isManual && (
                      // The provenance mark sits with the row, not in a column
                      // of its own: someone scanning this table for evidence
                      // must not be able to miss it by scrolling sideways.
                      <div title={manualTitle(r)}
                        style={css(`margin-top:5px; display:inline-block; padding:2px 8px; border-radius:999px; font:var(--fw-semibold) var(--text-3xs)/1.4 var(--font-body); background:var(--amber-100); color:var(--amber-700); white-space:nowrap; cursor:help;`)}>
                        ✎ กรอกย้อนหลัง
                      </div>
                    )}
                  </td>
                  <td data-label="ชื่อน้ำยา" style={css(`padding:11px 14px; font:var(--fw-semibold) var(--text-xs)/1.4 var(--font-body); color:var(--text-primary);`)}>{r.reagentName}</td>
                  <td data-label="Lot" style={css(`padding:11px 14px; font:var(--text-2xs)/1.4 var(--font-mono); color:var(--text-secondary);`)}>{r.lot || '—'}</td>
                  <td data-label="รายละเอียด" style={css(`padding:11px 14px; font:var(--text-2xs)/1.5 var(--font-body); color:var(--text-secondary);`)}>{detailOf(r)}</td>
                  <td data-label="ผู้เตรียม" style={css(`padding:11px 14px; font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-secondary);`)}>{r.preparedBy || '—'}</td>
                  <td data-label="ผู้ทำรายการ" style={css(`padding:11px 14px; font:var(--text-2xs)/1.4 var(--font-body); color:var(--text-secondary);`)}>{r.by}</td>
                  <td data-label="จัดการ" style={css(`padding:11px 14px; text-align:right;`)}>
                    {isAdmin && (
                      <button onClick={() => deleteStickerLog(r.id)} title="ลบบันทึกนี้ (เฉพาะผู้ดูแลระบบ)"
                        style={css(`padding:5px 10px; border-radius:var(--radius-sm); border:1px solid var(--red-fill); background:transparent; color:var(--red-700); cursor:pointer; font:var(--text-3xs)/1 var(--font-body); white-space:nowrap;`)}>
                        ลบ
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── FM-09-157-07-020, printed (screen-hidden) ─────────────────── */}
      {/* Laid out to match the department's own Excel form line for line: the
          same four header lines, the same เดือน/ปี block, the same six columns
          in the same order and wording, and the single ผู้ดูแล / ควบคุม
          signature. Anyone comparing a printout against the workbook should
          find nothing to reconcile. */}
      <div ref={sheetsRef} className="prep-docs" aria-hidden="true">
      {printSheets.map((sheet) => {
      const sheetManualCount = sheet.rows.filter(r => r.isManual).length;
      return (
      <div
        key={sheet.key}
        className="prep-doc"
        style={css(`color:#000; font-family:var(--font-body); --pd-condense:${headCondense}; --pd-ctrl-condense:${ctrlCondense};`)}
      >
        {/* Rows 1–4 of the sheet: a filled block carrying the four heading
            lines, with the hospital crest and the document-control box
            floating over it — both are drawing objects in the workbook, not
            cells. */}
        <div className="pd-head">
          <div className="pd-row pd-h1"><span>ศูนย์ห้องปฏิบัติการทางการแพทย์&nbsp;&nbsp;โรงพยาบาลธรรมศาสตร์เฉลิมพระเกียรติ</span></div>
          <div className="pd-row pd-h2"><span>งานห้องปฏิบัติการเทคนิคการแพทย์</span></div>
          <div className="pd-row pd-unit">
            <span className="pd-unit-label">หน่วย</span>
            <span className="pd-unit-name">ศูนย์ปฏิบัติการตรวจวินิจฉัยทางการแพทย์</span>
          </div>
          <div className="pd-row pd-title"><span>แบบฟอร์มบันทึกการจัดเตรียมน้ำยา</span></div>
          {/* The hospital crest — the same roundel the workbook embeds, at a
              higher resolution than the copy inside the .xls. */}
          <img className="pd-logo" src="/assets/tuh_crest.png" alt="" />
          {/* Verbatim from the workbook's text box, spaces included. The page
              number is the form's own "1/1", not a running count — it is part
              of the document's identity in the quality system. */}
          <div className="pd-ctrl">
            <div className="pd-ctrl-code">FM-09-157-07-020</div>
            <div>{'ฉบับที่  :  '}<span className="pd-ctrl-rev">R07E01</span></div>
            <div>{'   หน้าที่  :  1/1'}</div>
            <div>{'   เริ่มใช้  :  '}<span className="pd-ctrl-date">1 เมษายน 2568</span></div>
          </div>
        </div>

        {/* Row 6 of the sheet: the labels and values sit in columns C, D, E
            and F, lining up with the table beneath. Laid out on the same six
            column widths so they land under the same headings they do in the
            workbook, rather than floating centred as a group. */}
        <table className="pd-period">
          <colgroup>
            <col style={{ width: '7.69%' }} /><col style={{ width: '16.43%' }} />
            <col style={{ width: '37.94%' }} /><col style={{ width: '12.65%' }} />
            <col style={{ width: '12.65%' }} /><col style={{ width: '12.64%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td></td><td></td>
              <td>เดือน</td>
              <td>{sheet.month}</td>
              <td>ปี</td>
              <td>{sheet.year}</td>
            </tr>
          </tbody>
        </table>

        <table className="prep-table">
          <thead>
            <tr>
              {/* Widths from the workbook's own columns — 59 · 126 · 291 ·
                  97 · 97 · 97 px of its 767. */}
              <th style={{ width: '7.69%' }}>ครั้งที่</th>
              <th style={{ width: '16.43%' }}>น้ำยาที่จัดเตรียม</th>
              <th style={{ width: '37.94%' }}>รายการน้ำยาตรวจวิเคราะห์, รายการน้ำยาอื่นๆ</th>
              <th style={{ width: '12.65%' }}>วันที่จัดเตรียม</th>
              <th style={{ width: '12.65%' }}>วันหมดอายุ</th>
              <th style={{ width: '12.64%' }}>ผู้จัดเตรียม</th>
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((r, idx) => (
              <tr key={r.id}>
                <td>
                  {idx + 1}{r.isManual ? <span title="กรอกย้อนหลัง"> *</span> : null}
                </td>
                <td>{prepCategory(r)}</td>
                <td>{r.reagentName}{r.lot ? <span style={{ color: '#444' }}> · Lot {r.lot}</span> : null}</td>
                <td>{prepDateOf(r)}</td>
                <td>{thaiShortDate(r.expDate) || '—'}</td>
                <td>{r.preparedBy || r.by || '—'}</td>
              </tr>
            ))}
            {/* The workbook rules its grid down to row 39 whether or not there
                is anything in it, so a printed sheet always has somewhere to
                write by hand. Padding to the same 31 rows keeps a light month
                looking like the form rather than like a short table. */}
            {Array.from({ length: Math.max(0, 31 - sheet.rows.length) }).map((_, i) => (
              <tr key={`pad-${i}`}>
                <td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* One signature, as on the form: row 40, merged C:F under a medium
            rule. The text is the workbook's cell, character for character. */}
        <div className="prep-signoff">
          <div><span style={{ whiteSpace: 'pre' }}>{'ลงชื่อ ………………………………………….. (ผู้ดูแล / ควบคุม)'}</span></div>
        </div>

        {scopeIsNarrowed && (
          <p style={css(`margin-top:14px; font-size:8px; color:#444; line-height:1.6;`)}>
            เอกสารฉบับนี้พิมพ์จากรายการที่กรองไว้ · ประเภทฉลาก: {kindScopeLabel}
            {startDate || endDate ? ` · ช่วงวันที่: ${startDate || 'เริ่มต้น'} ถึง ${endDate || 'ปัจจุบัน'}` : ''}
            {search ? ` · คำค้น: "${search}"` : ''} — จึงอาจไม่ครบทุกรายการในเดือนที่ระบุ
          </p>
        )}

        {/* The form has no column for provenance, so the guarantee moves here.
            Printed only when there is something to declare: on a month with no
            hand-entered rows the sheet stays exactly as the department's own. */}
        {sheetManualCount > 0 && (
          <p style={css(`margin-top:14px; font-size:8px; color:#444; line-height:1.6;`)}>
            * รายการที่มีเครื่องหมายนี้ ({sheetManualCount} รายการ) คัดลอกเข้าระบบย้อนหลังจากบันทึกเดิมของหน่วยงาน
            ส่วนรายการอื่นระบบบันทึกเองขณะจัดทำฉลาก โดยวันที่และผู้ทำรายการมาจากบัญชีผู้ใช้ที่เข้าสู่ระบบขณะนั้น
            รายละเอียดผู้กรอกและแหล่งอ้างอิงดูได้จากหน้าจอระบบ
          </p>
        )}
      </div>
      );
      })}
      </div>
    </div>
  );
}
