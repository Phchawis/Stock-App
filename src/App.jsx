import React from 'react';
// Trigger Cloudflare Pages rebuild
import { css } from './css.js';
import { captureExits, playExits, setViewTransitionActive, switchTheme, collapseRow } from './motion.js';
import { flushSync } from 'react-dom';
import { categoryLabel, CATEGORY_CODES, DEFAULT_CATEGORY } from './categories.js';
import { daysUntil, severityOf, dayLabel as fmtDayLabel, activeLots, onHand, earliestExpiry, planFefo, lotsToIssueFirst, signedQuantity, testsPerMainUnit, stickerCount, buddhistYearFix, receiveWarnings, similarLot, nearLots, needsReorder } from './domain/stock.js';
import { reagentImages } from './domain/simImages.js';
import { renderLotSticker, canvasToPngBytes, downloadBlob, safeName } from './stickers/lotSticker.js';

// What kind of material a catalogue entry is. Set from the product name when
// the column was added (migration 0018) and editable per reagent.
const KIND_OPTS = [
  { value: 'REAGENT', label: 'Reagent' },
  { value: 'CONTROL', label: 'Control' },
  { value: 'CALIBRATOR', label: 'Calibrator' },
  // Supplies counted as stock but not liquids: cuvettes, cups, slides, ribbon.
  { value: 'CONSUMABLE', label: 'Consumable' },
];
const KIND_RANK = (k) => { const i = KIND_OPTS.findIndex(o => o.value === k); return i < 0 ? KIND_OPTS.length : i; };

// Sticker types recorded in the preparation log.
const STICKER_KIND_LABEL = {
  ALIQUOT: 'ฉลากแบ่งบรรจุ (Aliquot)',
  OPENED: 'ฉลากเปิดใช้ (Opened)',
  LOT_QR: 'ฉลาก QR ประจำ Lot',
};
import { Sidebar } from './layout/Sidebar.jsx';
import { Main } from './layout/Main.jsx';
import { DetailDrawer } from './screens/DetailDrawer.jsx';
import { ReceiveModal } from './screens/ReceiveModal.jsx';
import { IssueModal } from './screens/IssueModal.jsx';
import { Toast } from './components/Toast.jsx';
import { Login } from './screens/Login.jsx';
import { RegisterModal } from './screens/RegisterModal.jsx';
import { AddUserModal } from './screens/AddUserModal.jsx';
import { EditUserModal } from './screens/EditUserModal.jsx';
import { PrintStickerModal } from './screens/PrintStickerModal.jsx';
import { UpdateBanner } from './components/UpdateBanner.jsx';
import { SdsModal } from './screens/SdsModal.jsx';
import { EditLotModal } from './screens/EditLotModal.jsx';
import { EditTransactionModal } from './screens/EditTransactionModal.jsx';
import { DisposeLotModal } from './screens/DisposeLotModal.jsx';
import { SignatureModal } from './screens/SignatureModal.jsx';

// Brief confirmation that a write actually landed — a green tick that pops in
// over the centre of the screen and fades out.
//
// This replaced a full-screen confetti burst. Receiving and issuing happen
// dozens of times a shift, and ninety falling pieces of paper on every one of
// them stopped reading as celebration long before the end of the day; it also
// sat oddly in a hospital lab with an assessor watching over your shoulder.
// Same visual language as the QR scan-success badge, so "it worked" looks the
// same everywhere in the app.
function triggerSuccessPop() {
  // Never stack: a second confirmation replaces the first rather than
  // animating on top of it.
  const prev = document.getElementById('tuh-success-pop');
  if (prev) prev.remove();

  const host = document.createElement('div');
  host.id = 'tuh-success-pop';
  // pointer-events:none so the confirmation can never swallow a click meant
  // for the screen underneath.
  host.style.cssText =
    'position:fixed;inset:0;pointer-events:none;z-index:9999;display:grid;place-items:center';
  host.innerHTML =
    '<svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">' +
      '<circle cx="44" cy="44" r="44" fill="#38B673"/>' +
      '<path d="M27 45.5 l11 11 l23 -25" fill="none" stroke="#08202A" ' +
        'stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';
  document.body.appendChild(host);

  const done = () => { if (host.parentNode) host.remove(); };

  // Someone who has asked their device to reduce motion usually did so because
  // movement makes them ill. They still get the confirmation — it just appears
  // instead of springing.
  const reduced = window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || typeof host.animate !== 'function') {
    setTimeout(done, 900);
    return;
  }

  const badge = host.firstChild;
  badge.animate(
    [
      { transform: 'scale(.5)', opacity: 0 },
      { transform: 'scale(1.12)', opacity: 1, offset: .6 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'both' }
  );

  const out = badge.animate(
    [{ opacity: 1 }, { opacity: 0 }],
    { duration: 260, delay: 620, easing: 'ease-out', fill: 'both' }
  );
  out.onfinish = done;
  // If the tab is backgrounded the animation may never finish; clean up anyway
  // rather than leaving an invisible overlay on the page.
  setTimeout(done, 1600);
}

class App extends React.Component {
  constructor(props) {
    super(props);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    this.today = t;
    this.state = {
      view: 'dashboard', role: null, invTab: 'all', search: '', detailId: null, modal: null, toast: null, acked: {},
      reagents: [], lots: [], txns: [], txnsFullyLoaded: false, loadingFullTxnHistory: false,
      stickerLogs: [], stickerLogsFullyLoaded: false, loadingFullStickerLogs: false,
      perms: this.defaultPerms(), loginForm: { username: '', password: '', error: '' },
      rf: this.blankRf(), iform: this.blankIf(), mform: this.blankMf(),
      users: [], uform: { name: '', username: '', role: 'technician', password: '' },
      printLotData: null, stickerBusy: false,
      sidebarOpen: false,
      // Read straight from storage on the first render so the page never
      // paints dark and then flips — a flash of the wrong theme on every load
      // is worse than not offering the choice. Dark stays the default: it is
      // what the lab is already using.
      theme: (() => {
        try { return localStorage.getItem('uiTheme') === 'light' ? 'light' : 'dark'; }
        catch { return 'dark'; }
      })(),
      editingLotId: null, elForm: this.blankElf(),
      editingTxnId: null, etForm: this.blankEtf(),
      confirmData: null,
      disposalLotId: null, dispForm: this.blankDispForm(),
      idleCountdown: null,
    };
    this.user = { name: 'ทนพ. สมชาย ใจดี', role: 'นักเทคนิคการแพทย์', initials: 'สช' };
  }
  blankRf() { return { rid: '', lot: '', expiry: '', qty: '', supplier: '', loc: 'ตู้เย็น A1' }; }
  blankIf() { return { rid: '', qty: '', scan: 'MANUAL', ref: '', lotId: '', qrInput: '', searchInput: '' }; }
  blankElf() { return { expiry: '', qty: '', loc: '' }; }
  blankEtf() { return { qty: '', ref: '', lot: '', expiry: '' }; }
  blankMf() { return { code: '', th: '', en: '', cat: DEFAULT_CATEGORY, unit: 'vial', subUnit: '', subUnitQty: '', testsPerSubUnit: '', testsPerUnit: '', storage: 'REFRIGERATED_2_8', min: '', reorder: '', supplier: 'i-med', instrument: '', kind: 'REAGENT', img: '/reagent_placeholder.png' }; }
  blankDispForm() { return { qty: '', reason: 'หมดอายุ', customReason: '' }; }
  defaultPerms() { const o = {}; this.ROLES().forEach(r => { o[r.id] = { ...r.perms }; }); return o; }
  USERNAMES() { return { admin: 'admin', supervisor: 'supervisor', technician: 'technician', viewer: 'viewer' }; }
  bindLF(k) {
    return (e) => {
      const v = e && e.target ? e.target.value : e;
      this.setState(s => {
        const nextLF = { ...s.loginForm, [k]: v, error: '' };
        if (k === 'username') {
          nextLF.password = '';
        }
        return { loginForm: nextLF };
      });
    };
  }
  async submitLogin() {
    const f = this.state.loginForm;
    const username = (f.username || '').trim();
    if (!username) { this.setState(s => ({ loginForm: { ...s.loginForm, error: 'กรุณากรอกชื่อผู้ใช้' } })); return; }
    if (!f.password) { this.setState(s => ({ loginForm: { ...s.loginForm, error: 'กรุณากรอกรหัสผ่าน' } })); return; }
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: f.password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        this.setState(s => ({ loginForm: { ...s.loginForm, error: data.error || 'เข้าสู่ระบบล้มเหลว' } }));
        return;
      }
      // The session itself lives in an httpOnly cookie the server just set —
      // nothing to store here. authUser is just a display cache so the UI
      // can show "who's logged in" immediately on next page load, before
      // fetchData()'s requests (which prove the cookie is still valid) resolve.
      sessionStorage.setItem('authUser', JSON.stringify(data.user));
      this.login(data.user.role, data.user.name, data.user.initials, data.user.signature, data.user.username);
      this.fetchData();
    } catch (err) {
      this.setState(s => ({ loginForm: { ...s.loginForm, error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้: ' + err.message } }));
    }
  }
  bindUf(k) { return (e) => { const v = e && e.target ? e.target.value : e; this.setState(s => ({ uform: { ...s.uform, [k]: v } })); }; }
  async submitAddUser() {
    const f = this.state.uform;
    const name = (f.name || '').trim();
    const u = (f.username || '').trim().toLowerCase();
    const r = f.role;
    const p = (f.password || '').trim();
    if (!name) { this.showToast('กรุณากรอกชื่อ-นามสกุล', 'warn'); return; }
    if (!u) { this.showToast('กรุณากรอกชื่อเข้าใช้งาน (Username)', 'warn'); return; }
    if (!p) { this.showToast('กรุณากรอกรหัสผ่าน (Password)', 'warn'); return; }
    if (this.state.users.some(x => x.username.toLowerCase() === u)) {
      this.showToast('ชื่อเข้าใช้งานนี้ถูกใช้งานแล้ว', 'warn');
      return;
    }
    const initials = name.split(' ').map(x => x[0]).filter(Boolean).slice(0, 2).join('') || name.slice(0, 2);
    const color = ({ admin: '#0E6A85', supervisor: '#3D6291', technician: '#217A4B', viewer: '#556A77' })[r] || '#556A77';
    const newUser = { username: u, name, role: r, initials, color, password: p };

    try {
      const res = await this.api('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser)
      });
      if (!res.ok) throw new Error('เพิ่มผู้ใช้งานล้มเหลว');

      this.setState(s => ({
        users: [...s.users, newUser],
        uform: { name: '', username: '', role: 'technician', password: '' },
        modal: null
      }));
      this.showToast('เพิ่มผู้ใช้งาน ' + name + ' สำเร็จ');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }
  openEditUser(u) {
    if (!this.can('users')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์แก้ไขผู้ใช้งาน', 'warn'); return; }
    this.setState({ modal: 'editUser', eform: {
      username: u.username, name: u.name, initials: u.initials, role: u.role,
      sectionHead: !!u.isSectionHead, password: '',
      currentSignature: u.signature || null, signature: undefined,
    } });
  }

  async submitEditUser() {
    const f = this.state.eform;
    if (!f || this._saving) return;
    if (!String(f.name || '').trim() || !String(f.initials || '').trim()) { this.showToast('กรุณากรอกชื่อและอักษรย่อ', 'warn'); return; }
    const before = this.state.users.find(u => u.username === f.username) || {};
    const body = { username: f.username, name: f.name.trim(), initials: f.initials.trim(), role: f.role };
    if (f.password) body.password = f.password;
    if (f.signature !== undefined) body.signature = f.signature;
    if (!!f.sectionHead !== !!before.isSectionHead) body.sectionHead = !!f.sectionHead;
    await this.guardSave(async () => {
      try {
        const res = await this.api('/api/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'แก้ไขผู้ใช้งานไม่สำเร็จ');
        this.setState({ modal: null, eform: null });
        await this.fetchData();
        this.showToast(`บันทึกข้อมูล ${body.name} แล้ว` + (body.role !== before.role ? ' (บทบาทใหม่มีผลเมื่อเข้าสู่ระบบครั้งถัดไป)' : ''));
      } catch (err) {
        this.showToast(err.message, 'warn');
      }
    });
  }

  async deleteUser(username) {
    if (this.state.role !== 'admin') {
      this.showToast('เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลบผู้ใช้งาน', 'warn');
      return;
    }
    const userObj = this.state.users.find(u => u.username === username);
    if (!userObj) return;
    if (userObj.role === 'admin') {
      const adminsCount = this.state.users.filter(u => u.role === 'admin').length;
      if (adminsCount <= 1) {
        this.showToast('ต้องมีผู้ดูแลระบบ (Admin) เหลืออยู่ในระบบอย่างน้อย 1 คน', 'warn');
        return;
      }
    }

    try {
      const res = await this.api(`/api/users?username=${encodeURIComponent(username)}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('ลบผู้ใช้งานล้มเหลว');

      this.setState(s => ({
        users: s.users.filter(u => u.username !== username)
      }));
      this.showToast('ลบผู้ใช้งาน ' + userObj.name + ' สำเร็จ');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }
  async deleteReagent(id) {
    if (this.state.role !== 'admin') {
      this.showToast('เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ลบข้อมูลน้ำยา', 'warn');
      return;
    }
    const reagentObj = this.state.reagents.find(r => r.id === id);
    if (!reagentObj) return;

    try {
      const res = await this.api(`/api/reagents?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      // The server explains why it refused — "still 3 Box in stock", "not
      // found". Throwing a fixed string instead threw that away, which is why
      // a delete that had never once worked showed the same blank failure for
      // months with nothing to act on.
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'ลบข้อมูลน้ำยาล้มเหลว');
      }

      this.setState(s => ({
        reagents: s.reagents.filter(r => r.id !== id),
        lots: s.lots.filter(l => l.rid !== id),
        txns: s.txns.filter(t => t.rid !== id)
      }));
      this.showToast('ลบข้อมูลน้ำยา ' + reagentObj.th + ' และข้อมูลคลังสำเร็จ');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }
  async clearTxns() {
    if (this.state.role !== 'admin') {
      this.showToast('เฉพาะผู้ดูแลระบบเท่านั้นที่มีสิทธิ์ล้างประวัติการเคลื่อนไหว', 'warn');
      return;
    }
    this.askConfirm(
      'ล้างประวัติคลังสินค้า',
      'คุณต้องการล้างประวัติการเคลื่อนไหวทั้งหมดในระบบใช่หรือไม่? (ประวัติการคุมคลังและ Audit Trail จะเป็นศูนย์และไม่สามารถเรียกคืนได้)',
      async () => {
        try {
          const res = await this.api('/api/transactions', { method: 'DELETE' });
          if (!res.ok) throw new Error('ล้างประวัติล้มเหลว');
          this.fetchData();
          this.showToast('ล้างประวัติการเคลื่อนไหวเรียบร้อยแล้ว');
        } catch (err) {
          this.showToast(err.message, 'warn');
        }
      }
    );
  }
  // True, after asking, when `expiry` carries a Buddhist-era year (2570 for
  // 2027). Chrome in Thai shows date fields in พ.ศ., and four lots were saved
  // that way before this check. `retry` gets the corrected date and saves again.
  askBuddhistYear(expiry, retry) {
    const fixed = buddhistYearFix(expiry);
    if (!fixed) return false;
    this.askConfirm(
      'วันหมดอายุเป็นปี พ.ศ. หรือเปล่า',
      `ปี ${expiry.slice(0, 4)} ดูเป็นปี พ.ศ. ระบบเก็บวันหมดอายุเป็นปี ค.ศ. กดยืนยันเพื่อแก้เป็น ${fixed} แล้วบันทึกต่อ หรือยกเลิกเพื่อกลับไปแก้เอง`,
      () => retry(fixed)
    );
    return true;
  }

  // `opts`: confirmLabel renames the main button; altLabel + onAlt add a
  // second way forward beside it.
  askConfirm(title, message, onConfirm, opts = {}) {
    this.setState({
      confirmData: {
        title,
        message,
        confirmLabel: opts.confirmLabel || null,
        altLabel: opts.onAlt ? opts.altLabel : null,
        // Close first, then act: an action that asks a follow-up question
        // opens a new dialog, which closing afterwards would wipe.
        onAlt: opts.onAlt ? () => { this.setState({ confirmData: null }); opts.onAlt(); } : null,
        onConfirm: () => {
          this.setState({ confirmData: null });
          onConfirm();
        },
        onCancel: () => {
          this.setState({ confirmData: null });
        }
      }
    });
  }
  openSds(reagent) {
    this.setState({
      modal: 'sds',
      sdsData: {
        reagentName: reagent.th || reagent.en || '',
        file: reagent.sdsFile || '',
        url: reagent.sdsUrl || '',
      },
    });
  }
  closeSds() { this.setState({ modal: null, sdsData: null }); }

  // `qty` is the receipt the stickers are for, in main units. Without one (the
  // drawer, the reagent list) it is everything the lot has received.
  // `queueIds`: sticker_queue entries this print settles, taken off the
  // waiting list once the stickers download.
  openPrintSticker(lot, reagent, qty, queueIds) {
    // The caller may pass a view-model; the raw record carries the unit.
    const raw = this.state.reagents.find(x => x.id === reagent.id) || {};
    const full = { ...raw, ...reagent };
    const q = qty ?? lot.recv ?? lot.qty;
    this.setState({ printLotData: { lot, reagent: full, count: stickerCount(q) || 1, qty: q, unit: full.unit, queueIds: queueIds || null }, modal: 'printSticker' });
  }

  // Every sticker for `jobs` ({ lot, reagent, count }) as PNG files, one file
  // per sticker, then one preparation record per lot carrying its count.
  async downloadStickers(jobs) {
    const list = jobs.filter(j => j && j.count > 0);
    if (!list.length || this.state.stickerBusy) return false;
    this.setState({ stickerBusy: true });
    try {
      for (const j of list) {
        // Drawn once per lot; the copies are the same image.
        const png = new Blob([await canvasToPngBytes(await renderLotSticker(j.lot, j.reagent))], { type: 'image/png' });
        const base = `Sticker_${j.lot.lot}_${safeName(j.reagent)}`;
        for (let i = 1; i <= j.count; i++) {
          downloadBlob(png, j.count > 1 ? `${base}_${i}.png` : `${base}.png`);
          // Back-to-back downloads get dropped by Chrome; space them out.
          await new Promise(res => setTimeout(res, 250));
        }
      }
      const total = list.reduce((n, j) => n + j.count, 0);
      await Promise.all(list.map(j =>
        this.logSticker({
          kind: 'LOT_QR', action: 'DOWNLOAD', qty: j.count,
          reagentName: j.reagent.th || j.reagent.en || '',
          reagentId: j.reagent.id ?? null,
          lot: j.lot.lot, expDate: j.lot.expiry,
          // A lot sticker records where the bottle lives rather than a storage
          // temperature; label it so the printed record can't be misread.
          storageTemp: j.lot.loc ? `ตำแหน่งเก็บ ${j.lot.loc}` : '',
          preparedBy: (this.user && this.user.name) || '',
        })));
      this.showToast(`ดาวน์โหลดสติกเกอร์ ${total} ดวง` + (list.length > 1 ? ` (${list.length} Lot)` : ''));
      return true;
    } catch (err) {
      this.showToast('สร้างไฟล์สติกเกอร์ไม่สำเร็จ: ' + err.message, 'warn');
      return false;
    } finally {
      this.setState({ stickerBusy: false });
    }
  }
  closePrintSticker() {
    this.setState({ printLotData: null, modal: null });
  }
  async togglePerm(roleId, key) {
    if (this.state.role !== 'admin') { this.showToast('เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขสิทธิ์ได้', 'warn'); return; }
    const cur = this.state.perms[roleId][key];
    const next = cur ? 0 : 1;
    const rname = (this.ROLES().find(r => r.id === roleId) || {}).th;
    const pname = (this.PERM_LABELS().find(p => p.key === key) || {}).label;
    const actionText = cur ? 'ยกเลิกสิทธิ์' : 'เพิ่มสิทธิ์';
    const message = `คุณต้องการ${actionText} "${pname}" ของ "${rname}" ใช่หรือไม่?`;

    this.askConfirm(
      actionText,
      message,
      async () => {
        // Optimistic update, then persist; revert on failure.
        this.setState(s => ({ perms: { ...s.perms, [roleId]: { ...s.perms[roleId], [key]: next } } }));
        try {
          const res = await this.api('/api/permissions', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: roleId, perm: key, allowed: next })
          });
          if (!res.ok) throw new Error('บันทึกสิทธิ์ล้มเหลว');
        } catch (err) {
          this.setState(s => ({ perms: { ...s.perms, [roleId]: { ...s.perms[roleId], [key]: cur } } }));
          this.showToast(err.message, 'warn');
        }
      }
    );
  }
  ROLES() {
    return [
      { id: 'admin', th: 'ผู้ดูแลระบบ', en: 'Administrator', name: 'ทนพ. ธนวัฒน์ ผู้ดูแลระบบ', initials: 'ธว', color: '#0E6A85', perms: { view: 1, receive: 1, issue: 1, dispose: 1, manage: 1, ack: 1, users: 1, settings: 1 } },
      { id: 'supervisor', th: 'หัวหน้าคลังน้ำยา', en: 'Store Supervisor', name: 'หัวหน้าคลังน้ำยา', initials: 'บว', color: '#3D6291', perms: { view: 1, receive: 1, issue: 1, dispose: 1, manage: 1, ack: 1, users: 0, settings: 0 } },
      { id: 'technician', th: 'นักเทคนิคการแพทย์', en: 'Medical Technologist', name: 'ทนพ. สมชาย ใจดี', initials: 'สช', color: '#217A4B', perms: { view: 1, receive: 0, issue: 1, dispose: 1, manage: 0, ack: 1, users: 0, settings: 0 } },
      { id: 'viewer', th: 'ผู้ดูข้อมูล', en: 'Viewer', name: 'คุณวิภา (ผู้สังเกตการณ์)', initials: 'วภ', color: '#556A77', perms: { view: 1, receive: 0, issue: 0, dispose: 0, manage: 0, ack: 0, users: 0, settings: 0 } },
    ];
  }
  PERM_LABELS() {
    return [
      { key: 'view', label: 'ดูคลังน้ำยาและประวัติการเคลื่อนไหว' },
      { key: 'receive', label: 'รับน้ำยาเข้าคลัง (Receive)' },
      { key: 'issue', label: 'เบิกจ่ายน้ำยาแบบหมดอายุก่อน–เบิกก่อน' },
      { key: 'dispose', label: 'ตัดจำหน่ายน้ำยา (หมดอายุ/ชำรุด/ใช้ไม่ทัน)' },
      { key: 'manage', label: 'จัดการข้อมูลน้ำยา (Master)' },
      { key: 'ack', label: 'รับทราบ/จัดการการแจ้งเตือน' },
      { key: 'users', label: 'จัดการผู้ใช้และสิทธิ์' },
      { key: 'settings', label: 'ตั้งค่าเกณฑ์ของระบบ' },
    ];
  }
  login(id, name, initials, signature, username) { const r = this.ROLES().find(x => x.id === id); if (!r) return; this.user = { username: username || null, name: name || r.name, role: r.th, initials: initials || r.initials, roleId: r.id, signature: signature || null }; this.transitionState({ role: id, view: 'dashboard', detailId: null, modal: null }); }
  async logout() {
    try { await this.api('/api/logout', { method: 'POST' }); } catch (e) { /* best effort */ }
    sessionStorage.removeItem('authUser');
    this.user = { name: 'ทนพ. สมชาย ใจดี', role: 'นักเทคนิคการแพทย์', initials: 'สช' };
    this.transitionState({ role: null, detailId: null, modal: null, reagents: [], lots: [], txns: [], users: [], loginForm: { username: '', password: '', error: '' } });
  }
  can(p) { const m = this.state.perms[this.state.role]; return m ? !!m[p] : false; }

  // Reads the JS-readable CSRF cookie the server set alongside the httpOnly
  // session cookie — see functions/api/_lib.js for why auth needs both.
  csrfToken() {
    for (const part of document.cookie.split(';')) {
      const i = part.indexOf('=');
      if (i === -1) continue;
      if (part.slice(0, i).trim() === 'tuh_csrf') return decodeURIComponent(part.slice(i + 1).trim());
    }
    return '';
  }
  // Authenticated fetch — the session cookie rides along automatically;
  // mutating requests also need the CSRF header, and any 401 auto-signs-out.
  async api(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    const method = (opts.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers['X-CSRF-Token'] = this.csrfToken();
    const res = await fetch(path, { ...opts, method, headers, credentials: 'same-origin' });
    if (res.status === 401) {
      this.handleAuthExpired();
      throw new Error('หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่');
    }
    return res;
  }
  handleAuthExpired() {
    sessionStorage.removeItem('authUser');
    this.user = { name: 'ทนพ. สมชาย ใจดี', role: 'นักเทคนิคการแพทย์', initials: 'สช' };
    this.setState({ role: null, detailId: null, modal: null, reagents: [], lots: [], txns: [], users: [], loginForm: { username: '', password: '', error: '' } });
  }

  async fetchData() {
    try {
      // /api/transactions?months=12 bounds the payload to a recent window —
      // every current consumer (Dashboard analytics, recent-activity feed,
      // dead-stock/usage detection, the Dashboard's own period selector) only
      // ever looks at ≤12 months, and the table is append-only (grows forever
      // in normal use), so fetching everything on every load doesn't scale.
      // The Audit screen can call loadFullTxnHistory() to search further back.
      const [reagentsRes, lotsRes, txnsRes, usersRes, permsRes, acksRes, stickerRes, healthRes] = await Promise.all([
        this.api('/api/reagents'),
        this.api('/api/lots'),
        this.api('/api/transactions?months=12'),
        this.api('/api/users'),
        this.api('/api/permissions'),
        this.api('/api/alerts/acks'),
        this.api('/api/sticker_logs?months=12'),
        this.api('/api/system_events')
      ]);
      if (!reagentsRes.ok || !lotsRes.ok || !txnsRes.ok || !usersRes.ok || !permsRes.ok || !acksRes.ok) {
        throw new Error('ดึงข้อมูลจากเซิร์ฟเวอร์ล้มเหลว');
      }
      const reagents = await reagentsRes.json();
      const lots = await lotsRes.json();
      const txns = await txnsRes.json();
      const users = await usersRes.json();
      const perms = await permsRes.json();
      const acksData = await acksRes.json();
      // Not fatal: the preparation log is a record-keeping screen, so a failure
      // here must not stop the inventory itself from loading.
      const stickerLogs = stickerRes.ok ? await stickerRes.json() : [];
      // Operational health: when stock was last backed up, and whether the app
      // has been throwing errors for anyone. Also non-fatal.
      const health = healthRes.ok ? await healthRes.json() : null;

      const acked = {};
      if (Array.isArray(acksData)) {
        acksData.forEach(row => {
          acked[row.key] = row.status;
        });
      }

      this.setState(s => ({ reagents, lots, txns, users, acked, stickerLogs, health, stickerLogsFullyLoaded: false, txnsFullyLoaded: false, perms: (perms && Object.keys(perms).length) ? perms : s.perms }), () => {
        this.autoClearAckedAlerts(reagents, lots, acked);
        this.syncSignedInUser(users);
      });
      this.fetchLotFixes();
      this.fetchStickerQueue();
    } catch (err) {
      this.showToast('ดึงข้อมูลล้มเหลว: ' + err.message, 'warn');
    }
  }

  // Stickers waiting to be printed: queued by a lot correction made during a
  // count (usually on a tablet, away from the label printer).
  // A class field so the screen gets the same function on every render —
  // ActivityLog keys its reload effect on it.
  fetchActivity = (query) => this.api(`/api/activity?${query}`);

  async fetchStickerQueue() {
    try {
      const res = await this.api('/api/sticker_queue');
      if (res.ok) this.setState({ stickerQueue: await res.json() });
    } catch (e) { /* the list just stays as it was */ }
  }

  // A lot as the sticker renderer wants it: the stored row plus the date of
  // its latest receipt, which the sticker prints.
  lotForSticker(lot) {
    const lastRecv = this.state.txns.filter(t => t.lotId === lot.id && t.type === 'RECEIVE')
      .map(t => t.at).sort().pop();
    return { ...lot, recvDate: lastRecv ? lastRecv.slice(0, 10) : null };
  }

  async markStickerQueue(ids, how) {
    if (!ids || !ids.length) return;
    try {
      const res = await this.api('/api/sticker_queue', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, how }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'บันทึกไม่สำเร็จ');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
    this.fetchStickerQueue();
  }

  // Downloads every sticker for the picked queue entries, then takes them off
  // the list. `items` carry their own (possibly edited) count.
  async printStickerQueue(items) {
    const jobs = [], ids = [];
    for (const q of items) {
      const lot = this.state.lots.find(l => l.id === q.lotId);
      const reagent = this.state.reagents.find(r => r.id === q.rid);
      if (!lot || !reagent) continue;
      jobs.push({ lot: this.lotForSticker(lot), reagent, count: Math.max(1, Math.floor(+q.count || 1)) });
      ids.push(q.id);
    }
    if (!jobs.length) { this.showToast('ไม่พบ Lot ในรายการ กรุณาโหลดหน้าใหม่', 'warn'); return false; }
    const ok = await this.downloadStickers(jobs);
    if (ok) await this.markStickerQueue(ids, 'PRINTED');
    return ok;
  }

  // The signed-in user's details were copied at sign-in. A signature (or
  // name) attached afterwards, by them or by an admin in user management,
  // never reached the copy, so reports printed an empty line until they
  // signed in again. Refresh it from the account on every data load.
  syncSignedInUser(users) {
    if (!this.user || !this.user.username || !Array.isArray(users)) return;
    const me = users.find(u => u.username === this.user.username);
    if (!me) return;
    const next = { ...this.user, name: me.name, initials: me.initials, signature: me.signature || null };
    if (next.name === this.user.name && next.initials === this.user.initials && next.signature === this.user.signature) return;
    this.user = next;
    try {
      const cached = JSON.parse(sessionStorage.getItem('authUser') || 'null');
      if (cached) sessionStorage.setItem('authUser', JSON.stringify({ ...cached, name: me.name, initials: me.initials, signature: me.signature || null }));
    } catch (e) { /* display cache only */ }
    this.forceUpdate();
  }

  // Wrong lot numbers reported during a count, waiting for a supervisor.
  async fetchLotFixes() {
    try {
      const res = await this.api('/api/lots/fix_requests');
      if (res.ok) this.setState({ lotFixRequests: await res.json() });
    } catch (e) { /* the dashboard card just stays empty */ }
  }

  // A lot recorded under the wrong number, corrected from its label during a
  // stock count: renamed, or merged into the lot that already has the right
  // number (the server decides). Not done through the count's figures, which
  // would log a loss on one lot and a gain on the other. Returns true on success.
  async correctLotNumber({ lotId, newLot, labelExpiry, boxes }) {
    try {
      const res = await this.api('/api/lots/correct', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lotId, newLot, labelExpiry, stickers: boxes }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'แก้เลข Lot ไม่สำเร็จ');
      this.afterLotCorrected(r);
      return true;
    } catch (err) {
      this.showToast(err.message, 'warn');
      return false;
    }
  }

  async afterLotCorrected(r) {
    // The count form is keyed by lot. A merged-away lot leaves it; the lot it
    // went into is recounted from its new system figure, or submitting the
    // count would book the merge as a loss.
    this.setState(s => {
      const form = { ...(s.stockCountForm || {}) };
      if (r.removedLotId != null) delete form[r.removedLotId];
      if (r.action === 'merge' && form[r.lot.id]) form[r.lot.id] = { qty: String(r.lot.qty), reason: '' };
      return { stockCountForm: form };
    });
    await this.fetchData();
    await this.fetchStickerQueue();
    this.showToast(r.action === 'merge' ? `รวมเข้ากับ Lot ${r.lot.lot} แล้ว` : `แก้เลข Lot เป็น ${r.lot.lot} แล้ว`);
    // The server queued the reprint with the correction. Printing now is an
    // option, not the default: the count is often done on a tablet far from
    // the label printer, and the queue keeps it until someone prints.
    const reagent = this.state.reagents.find(x => x.id === r.lot.rid);
    const queued = (this.state.stickerQueue || []).filter(q => q.lotId === r.lot.id);
    if (reagent && queued.length) {
      const n = queued.reduce((t, q) => t + q.count, 0);
      this.askConfirm(
        'พิมพ์สติกเกอร์ใหม่',
        `QR บนกล่องเดิมสแกนไม่เจอแล้ว ต้องพิมพ์สติกเกอร์ Lot ${r.lot.lot} แปะทับกล่องที่ติดเลขเดิม ${n} ดวง — เก็บไว้ในรายการ "สติกเกอร์รอพิมพ์" แล้ว นับเสร็จค่อยพิมพ์จากหน้าตรวจนับคลังหรือหน้า Dashboard ได้`,
        () => {},                        // it is already on the list
        {
          confirmLabel: 'ไว้พิมพ์ทีหลัง',
          altLabel: 'พิมพ์ตอนนี้',
          onAlt: () => this.openPrintSticker(this.lotForSticker(r.lot), reagent, n, queued.map(q => q.id)),
        }
      );
    }
  }

  async reportLotFix({ lotId, newLot, labelExpiry, note }) {
    try {
      const res = await this.api('/api/lots/fix_requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lotId, newLot, labelExpiry, note }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'แจ้งแก้เลข Lot ไม่สำเร็จ');
      this.showToast('แจ้งหัวหน้างานแล้ว รออนุมัติที่หน้า Dashboard');
      this.fetchLotFixes();
      return true;
    } catch (err) {
      this.showToast(err.message, 'warn');
      return false;
    }
  }

  async decideLotFix(fix, decision) {
    try {
      const res = await this.api('/api/lots/fix_requests', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: fix.id, decision }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || 'บันทึกการตัดสินไม่สำเร็จ');
      if (decision === 'approve') this.afterLotCorrected(r, fix.qty);
      else { this.showToast('ปฏิเสธรายการแล้ว'); this.fetchLotFixes(); }
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  // Fetches the complete, unbounded transaction history (no `months` cutoff) —
  // used by the Audit screen when someone needs to search further back than
  // the last 12 months that fetchData() loads by default.
  async loadFullTxnHistory() {
    if (this.state.txnsFullyLoaded || this.state.loadingFullTxnHistory) return;
    this.setState({ loadingFullTxnHistory: true });
    try {
      const res = await this.api('/api/transactions');
      if (!res.ok) throw new Error('โหลดประวัติทั้งหมดล้มเหลว');
      const txns = await res.json();
      this.setState({ txns, txnsFullyLoaded: true, loadingFullTxnHistory: false });
    } catch (err) {
      this.setState({ loadingFullTxnHistory: false });
      this.showToast(err.message, 'warn');
    }
  }

  // Same "load further back on demand" escape hatch as the movement history.
  async loadFullStickerLogs() {
    if (this.state.stickerLogsFullyLoaded || this.state.loadingFullStickerLogs) return;
    this.setState({ loadingFullStickerLogs: true });
    try {
      const res = await this.api('/api/sticker_logs');
      if (!res.ok) throw new Error('โหลดบันทึกทั้งหมดล้มเหลว');
      const stickerLogs = await res.json();
      this.setState({ stickerLogs, stickerLogsFullyLoaded: true, loadingFullStickerLogs: false });
    } catch (err) {
      this.setState({ loadingFullStickerLogs: false });
      this.showToast(err.message, 'warn');
    }
  }

  // Called the moment a sticker is actually downloaded or printed. The label is
  // already on its way to a bottle by then, so a failure here must never block
  // or undo the download — it warns and leaves the log short instead.
  async logSticker(payload) {
    try {
      const res = await this.api('/api/sticker_logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'บันทึกประวัติสติกเกอร์ล้มเหลว');
      this.setState(s => ({ stickerLogs: [data, ...s.stickerLogs] }));
      return true;
    } catch (err) {
      this.showToast('สติกเกอร์ถูกสร้างแล้ว แต่บันทึกประวัติไม่สำเร็จ: ' + err.message, 'warn');
      return false;
    }
  }

  // Entering a label that was produced before this screen existed, from the
  // lab's earlier records. Unlike logSticker() this is a deliberate act of data
  // entry, so a failure must be loud and the row must not appear until the
  // server has accepted it.
  async addStickerLogBackfill(payload) {
    if (!this.can('manage')) {
      this.showToast('บทบาทนี้ไม่มีสิทธิ์เพิ่มบันทึกย้อนหลัง', 'warn');
      return false;
    }
    try {
      const res = await this.api('/api/sticker_logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, backfill: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'เพิ่มบันทึกย้อนหลังล้มเหลว');
      // The list is ordered newest-first and a backfilled row belongs in the
      // past, so it is sorted into place rather than pushed onto the front.
      this.setState(s => ({
        stickerLogs: [data, ...s.stickerLogs].sort((a, b) =>
          a.at === b.at ? b.id - a.id : (a.at < b.at ? 1 : -1)),
      }));
      this.showToast(`เพิ่มบันทึกย้อนหลัง ${data.reagent_name} เรียบร้อย`);
      return true;
    } catch (err) {
      this.showToast(err.message, 'warn');
      return false;
    }
  }

  async deleteStickerLog(id) {
    if (this.state.role !== 'admin') { this.showToast('เฉพาะผู้ดูแลระบบเท่านั้นที่ลบบันทึกนี้ได้', 'warn'); return; }
    this.askConfirm(
      'ยืนยันการลบบันทึก',
      'ลบบันทึกการเตรียมน้ำยารายการนี้ใช่หรือไม่? บันทึกนี้ใช้อ้างอิงตอนตรวจประเมิน การลบไม่สามารถเรียกคืนได้',
      async () => {
        try {
          const res = await this.api(`/api/sticker_logs?id=${id}`, { method: 'DELETE' });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'ลบบันทึกล้มเหลว');
          this.setState(s => ({ stickerLogs: s.stickerLogs.filter(r => r.id !== id) }));
          this.showToast('ลบบันทึกเรียบร้อยแล้ว');
        } catch (err) {
          this.showToast(err.message, 'warn');
        }
      }
    );
  }

  componentDidMount() {
    // The session itself lives in an httpOnly cookie we can't read from JS —
    // authUser is just a cached display hint. If it's present, optimistically
    // show that user and call fetchData(); if the cookie has actually expired,
    // those requests 401 and handleAuthExpired() drops back to the login screen.
    try {
      const cached = JSON.parse(sessionStorage.getItem('authUser') || 'null');
      if (cached) {
        const r = this.ROLES().find(x => x.id === cached.role);
        this.user = { username: cached.username || null, name: cached.name, role: r ? r.th : cached.role, initials: cached.initials, roleId: cached.role, signature: cached.signature || null };
        this.setState({ role: cached.role });
        this.fetchData();
      }
    } catch (e) { /* ignore corrupt cache */ }
    if (!(window.lucide && window.lucide.icons)) {
      this._t = setInterval(() => { if (window.lucide && window.lucide.icons) { clearInterval(this._t); this.forceUpdate(); } }, 120);
    }

    // Global keyboard shortcut listener
    this._handleKeyDown = (e) => {
      // Check if user is logged in
      const hasAuth = !!sessionStorage.getItem('authUser');
      if (!hasAuth) return;

      const modifier = e.altKey;

      if (modifier) {
        // Alt + R -> Receive Reagent modal
        if (e.key.toLowerCase() === 'r' && this.can('receive')) {
          e.preventDefault();
          this.openReceive();
        }
        // Alt + I -> Issue Reagent modal
        if (e.key.toLowerCase() === 'i' && this.can('issue')) {
          e.preventDefault();
          this.openIssue();
        }
        // Alt + S -> Switch to Stock Count screen.
        // Must go through nav(): it is the only path that seeds
        // stockCountForm from the active lots, and it is the only place the
        // view name 'stock_count' is spelled correctly.
        if (e.key.toLowerCase() === 's' && this.can('receive')) {
          e.preventDefault();
          this.nav('stock_count');
        }
      }

      // Esc -> Close modals / drawers
      if (e.key === 'Escape') {
        if (this.state.modal) {
          e.preventDefault();
          this.setState({ modal: null });
        } else if (this.state.detailId) {
          e.preventDefault();
          this.setState({ detailId: null });
        }
      }
    };
    window.addEventListener('keydown', this._handleKeyDown);
    this.setupIdleTimer();
  }

  setupIdleTimer() {
    this._idleLimit = 20 * 60; // 20 minutes
    this._warningLimit = 30; // 30 seconds
    this._lastActive = Date.now();

    const resetActive = () => {
      this._lastActive = Date.now();
      if (this.state.idleCountdown !== null) {
        this.setState({ idleCountdown: null });
      }
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, resetActive, { passive: true }));
    this._idleEvents = { events, resetActive };

    this._idleInterval = setInterval(() => {
      const hasAuth = !!sessionStorage.getItem('authUser');
      if (!hasAuth || !this.state.role) {
        this._lastActive = Date.now();
        if (this.state.idleCountdown !== null) {
          this.setState({ idleCountdown: null });
        }
        return;
      }

      const idleSecs = Math.floor((Date.now() - this._lastActive) / 1000);
      const remaining = this._idleLimit - idleSecs;

      if (remaining <= 0) {
        this.handleAutoLogout();
      } else if (remaining <= this._warningLimit) {
        if (this.state.idleCountdown !== remaining) {
          this.setState({ idleCountdown: remaining });
        }
      } else {
        if (this.state.idleCountdown !== null) {
          this.setState({ idleCountdown: null });
        }
      }
    }, 1000);
  }

  handleAutoLogout() {
    this.setState({ idleCountdown: null });
    this.showToast('ไม่มีการเคลื่อนไหวเกิน 20 นาที ออกจากระบบอัตโนมัติ', 'warn');
    this.logout();
  }

  // Exits. A dozen handlers close modals, the drawer and the toast by clearing
  // state, and React removes them in the same commit. The exit layer is told
  // what was on screen just before each commit and fades out whatever is gone
  // after it — one place, instead of a delay threaded through every handler.
  getSnapshotBeforeUpdate() { return captureExits(); }
  componentDidUpdate(prevProps, prevState, snapshot) { playExits(snapshot); }

  componentWillUnmount() {
    if (this._t) clearInterval(this._t);
    if (this._toastT) clearTimeout(this._toastT);
    if (this._chgT) clearTimeout(this._chgT);
    if (this._handleKeyDown) {
      window.removeEventListener('keydown', this._handleKeyDown);
    }
    if (this._idleInterval) clearInterval(this._idleInterval);
    if (this._idleEvents) {
      this._idleEvents.events.forEach(e => window.removeEventListener(e, this._idleEvents.resetActive));
    }
  }

  icon(name, size, color, sw) {
    const lib = (window.lucide && window.lucide.icons) || {};
    const node = lib[name];
    if (!node) return React.createElement('span', { style: { display: 'inline-block', width: size || 18, height: size || 18 } });
    const ch = Array.isArray(node) ? node : (node[2] || []);
    return React.createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', width: size || 18, height: size || 18, viewBox: '0 0 24 24', fill: 'none', stroke: color || 'currentColor', strokeWidth: sw || 2, strokeLinecap: 'round', strokeLinejoin: 'round', style: { display: 'block', flexShrink: 0 } }, ch.map((c, i) => React.createElement(c[0], { key: i, ...c[1] })));
  }

  bindMf(k) { return (e) => { const v = e && e.target ? e.target.value : e; this.setState(s => ({ mform: { ...s.mform, [k]: v } })); }; }
  openRegister() {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์ลงทะเบียนน้ำยา', 'warn'); return; }
    this.setState({ modal: 'register', editReagentId: null, mform: this.blankMf() });
  }
  openEditReagent(reagentId) {
    if (this.state.role !== 'admin') { this.showToast('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์แก้ไขข้อมูลน้ำยา', 'warn'); return; }
    const r = this.state.reagents.find(x => x.id === reagentId);
    if (!r) return;

    let subUnitName = '';
    let subUnitQty = '';
    let testsPerSubUnit = '';
    if (r.subUnit) {
      const parts = r.subUnit.split(':');
      subUnitName = parts[0] || '';
      subUnitQty = parts[1] || '';
      testsPerSubUnit = parts[2] || '';
    }

    this.setState({
      modal: 'register', // Reuse Register modal UI
      editReagentId: reagentId,
      mform: {
        code: r.code,
        th: r.th,
        en: r.en,
        cat: r.cat,
        unit: r.unit,
        subUnit: subUnitName,
        subUnitQty: subUnitQty,
        testsPerSubUnit: testsPerSubUnit,
        testsPerUnit: r.testsPerUnit || '',
        storage: r.storage,
        min: r.min,
        reorder: r.reorder || r.min,
        supplier: r.supplier,
        instrument: r.instrument || '',
        kind: r.kind || 'REAGENT',
        img: r.img
      }
    });
  }
  async submitRegister() {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์ลงทะเบียนน้ำยา', 'warn'); return; }
    const f = this.state.mform;
    const min = +f.min;
    const reorder = f.reorder ? +f.reorder : min; // Default reorder to min
    
    let subUnitValue = '';
    let calculatedTestsPerUnit = null;
    if (f.subUnit) {
      const subQty = parseInt(f.subUnitQty, 10);
      const subTests = parseInt(f.testsPerSubUnit, 10);
      if (!isNaN(subQty) && subQty > 0) {
        if (!isNaN(subTests) && subTests > 0) {
          calculatedTestsPerUnit = subQty * subTests;
          subUnitValue = `${f.subUnit}:${subQty}:${subTests}`;
        } else {
          calculatedTestsPerUnit = subQty;
          subUnitValue = `${f.subUnit}:${subQty}:`;
        }
      } else {
        subUnitValue = f.subUnit;
      }
    } else {
      calculatedTestsPerUnit = f.testsPerUnit ? parseInt(f.testsPerUnit, 10) : null;
    }

    if (!f.th || !f.cat || !f.unit || !f.storage || !(min >= 0)) {
      this.showToast('กรุณากรอกข้อมูลให้ครบถ้วน', 'warn'); return;
    }

    const generatedCode = `RGT-${f.cat.toUpperCase()}-${Date.now()}`;

    const payload = {
      code: generatedCode,
      th: f.th,
      en: f.en || f.th,
      cat: f.cat,
      unit: f.unit,
      subUnit: subUnitValue,
      testsPerUnit: calculatedTestsPerUnit,
      storage: f.storage,
      min,
      reorder,
      supplier: f.supplier || 'i-med',
      instrument: (f.instrument || '').trim(),
      kind: f.kind || 'REAGENT',
      img: f.img || '/reagent_placeholder.png'
    };

    try {
      const res = await this.api('/api/reagents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'ลงทะเบียนน้ำยาล้มเหลว');
      }
      const newReagent = await res.json();
      this.setState(s => ({
        reagents: [...s.reagents, newReagent],
        modal: null
      }));
      this.showToast(`ลงทะเบียนน้ำยา "${f.th}" สำเร็จ (รหัส: ${newReagent.code})`);
      triggerSuccessPop();
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  async submitEditReagent() {
    if (this.state.role !== 'admin') { this.showToast('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่มีสิทธิ์แก้ไขข้อมูลน้ำยา', 'warn'); return; }
    const f = this.state.mform;
    const min = +f.min;
    const reorder = f.reorder ? +f.reorder : min;
    
    let subUnitValue = '';
    let calculatedTestsPerUnit = null;
    if (f.subUnit) {
      const subQty = parseInt(f.subUnitQty, 10);
      const subTests = parseInt(f.testsPerSubUnit, 10);
      if (!isNaN(subQty) && subQty > 0) {
        if (!isNaN(subTests) && subTests > 0) {
          calculatedTestsPerUnit = subQty * subTests;
          subUnitValue = `${f.subUnit}:${subQty}:${subTests}`;
        } else {
          calculatedTestsPerUnit = subQty;
          subUnitValue = `${f.subUnit}:${subQty}:`;
        }
      } else {
        subUnitValue = f.subUnit;
      }
    } else {
      calculatedTestsPerUnit = f.testsPerUnit ? parseInt(f.testsPerUnit, 10) : null;
    }

    if (!f.th || !f.cat || !f.unit || !f.storage || !(min >= 0)) {
      this.showToast('กรุณากรอกข้อมูลให้ครบถ้วน', 'warn'); return;
    }

    const payload = {
      id: this.state.editReagentId,
      th: f.th,
      en: f.en || f.th,
      cat: f.cat,
      unit: f.unit,
      subUnit: subUnitValue,
      testsPerUnit: calculatedTestsPerUnit,
      storage: f.storage,
      min,
      reorder,
      supplier: f.supplier,
      instrument: (f.instrument || '').trim(),
      kind: f.kind || 'REAGENT',
      img: f.img || '/reagent_placeholder.png'
    };

    try {
      const res = await this.api('/api/reagents', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'แก้ไขข้อมูลน้ำยาล้มเหลว');
      }
      
      this.setState(s => {
        const updatedReagents = s.reagents.map(r => r.id === s.editReagentId ? { ...r, ...payload } : r);
        return {
          reagents: updatedReagents,
          modal: null,
          editReagentId: null
        };
      });
      this.showToast(`แก้ไขข้อมูลน้ำยา "${f.th}" เรียบร้อยแล้ว`);
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  async updateReagentCategory(id, newCat) {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์แก้ไขหมวดน้ำยา', 'warn'); return; }
    const r = this.state.reagents.find(x => x.id === id);
    if (!r) return;
    const payload = {
      id, th: r.th, en: r.en, cat: newCat, unit: r.unit, subUnit: r.subUnit,
      testsPerUnit: r.testsPerUnit, storage: r.storage, min: r.min, reorder: r.reorder,
      supplier: r.supplier, img: r.img
    };
    try {
      const res = await this.api('/api/reagents', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('เปลี่ยนหมวดน้ำยาล้มเหลว');
      this.setState(s => ({ reagents: s.reagents.map(x => x.id === id ? { ...x, cat: newCat } : x) }));
      this.showToast(`เปลี่ยนหมวดของ "${r.th}" เรียบร้อยแล้ว`);
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  bindElf(k) { return (e) => { const v = e && e.target ? e.target.value : e; this.setState(s => ({ elForm: { ...s.elForm, [k]: v } })); }; }
  openEditLot(lotId) {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์แก้ไขข้อมูล Lot', 'warn'); return; }
    const l = this.state.lots.find(x => x.id === lotId);
    if (!l) return;
    this.setState({ modal: 'editLot', editingLotId: lotId, elForm: { expiry: l.expiry, qty: l.qty, loc: l.loc } });
  }
  async submitEditLot() {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์แก้ไขข้อมูล Lot', 'warn'); return; }
    const id = this.state.editingLotId;
    const f = this.state.elForm;
    const qty = +f.qty;
    if (!f.expiry || !f.loc || isNaN(qty) || qty < 0) { this.showToast('กรุณากรอกข้อมูลให้ครบถ้วน', 'warn'); return; }
    if (this.askBuddhistYear(f.expiry, (fixed) => this.setState(s => ({ elForm: { ...s.elForm, expiry: fixed } }), () => this.submitEditLot()))) return;
    try {
      const res = await this.api('/api/lots', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, expiry: f.expiry, qty, loc: f.loc })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'แก้ไขข้อมูล Lot ล้มเหลว');
      this.setState(s => ({
        lots: s.lots.map(l => l.id === id ? { ...l, ...data.lot } : l),
        txns: data.txn ? [...s.txns, data.txn] : s.txns,
        modal: null, editingLotId: null
      }));
      this.markChanged((this.state.lots.find(l => l.id === id) || {}).rid);
      this.showToast('แก้ไขข้อมูล Lot เรียบร้อยแล้ว');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  openDisposeLot(reagentId, lotId) {
    if (!this.can('dispose')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์ตัดจำหน่ายน้ำยา', 'warn'); return; }
    const l = this.state.lots.find(x => x.id === lotId);
    if (!l) return;
    this.setState({
      modal: 'disposeLot',
      disposalLotId: lotId,
      dispForm: { qty: String(l.qty), reason: 'หมดอายุ', customReason: '' }
    });
  }
  dispQty(qty) {
    const val = typeof qty === 'object' && qty.target ? qty.target.value : qty;
    this.setState(s => ({ dispForm: { ...s.dispForm, qty: val } }));
  }
  dispReason(reason, isCustom = false) {
    if (isCustom) {
      const val = typeof reason === 'object' && reason.target ? reason.target.value : reason;
      this.setState(s => ({ dispForm: { ...s.dispForm, customReason: val } }));
    } else {
      this.setState(s => ({ dispForm: { ...s.dispForm, reason } }));
    }
  }
  async submitDisposeLot() {
    if (!this.can('dispose')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์ตัดจำหน่ายน้ำยา', 'warn'); return; }
    const id = this.state.disposalLotId;
    const f = this.state.dispForm;
    const qty = +f.qty;
    const finalReason = f.reason === 'อื่นๆ' ? (f.customReason || '').trim() : f.reason;

    if (isNaN(qty) || qty <= 0) { this.showToast('กรุณากรอกจำนวนให้ถูกต้อง', 'warn'); return; }
    if (!finalReason) { this.showToast('กรุณากรอกสาเหตุให้ครบถ้วน', 'warn'); return; }

    const l = this.state.lots.find(x => x.id === id);
    if (l && l.qty < qty) { this.showToast(`จำนวนค้างคลังไม่พอให้ตัดจำหน่าย (คงเหลือ ${l.qty})`, 'warn'); return; }

    try {
      const res = await this.api('/api/lots/dispose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lotId: id, qty, reason: finalReason })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'บันทึกการตัดจำหน่ายล้มเหลว');
      this.setState(s => ({
        lots: s.lots.map(item => item.id === id ? { ...item, ...data.lot } : item),
        txns: data.txn ? [...s.txns, data.txn] : s.txns,
        modal: null, disposalLotId: null, dispForm: this.blankDispForm()
      }));
      this.markChanged((this.state.lots.find(l => l.id === id) || {}).rid);
      this.showToast('บันทึกการตัดจำหน่ายเรียบร้อยแล้ว');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  updateStockCountRow(lotId, qty, reason) {
    this.setState(s => {
      const row = s.stockCountForm[lotId] || { qty: '', reason: '' };
      return {
        stockCountForm: {
          ...s.stockCountForm,
          [lotId]: {
            qty: qty !== undefined ? qty : row.qty,
            reason: reason !== undefined ? reason : row.reason
          }
        }
      };
    });
  }
  async submitStockCount() {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์ปรับปรุงสต็อก', 'warn'); return; }
    const f = this.state.stockCountForm;
    const items = [];
    for (const lotId of Object.keys(f)) {
      const row = f[lotId];
      const lot = this.state.lots.find(x => x.id === +lotId);
      if (!lot) continue;
      const numQty = row.qty === '' ? lot.qty : +row.qty;
      if (isNaN(numQty) || numQty < 0) {
        this.showToast('กรุณากรอกตัวเลขจำนวนที่ตรวจนับได้จริงให้ถูกต้อง', 'warn');
        return;
      }
      const delta = numQty - lot.qty;
      if (delta !== 0) {
        items.push({ lotId: +lotId, qty: numQty, reason: row.reason || 'ตรวจนับยอดคลังคลาดเคลื่อนประจำสัปดาห์/เดือน' });
      }
    }

    if (items.length === 0) {
      this.showToast('ไม่พบความคลาดเคลื่อนจากการนับคลังเพื่อดำเนินการบันทึก', 'info');
      return;
    }

    this.askConfirm(
      'บันทึกผลการตรวจนับคลัง',
      `คุณต้องการบันทึกปรับยอดสต็อกที่คลาดเคลื่อนจำนวน ${items.length} รายการ ใช่หรือไม่?`,
      async () => {
        try {
          const res = await this.api('/api/lots/reconcile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'บันทึกการตรวจนับล้มเหลว');

          // Update local state with the adjusted lots and pull new transactions list
          this.fetchData();
          this.setState({ view: 'inventory' }); // Go back to inventory view
          this.showToast('ปรับปรุงยอดสต็อกคลาดเคลื่อนเรียบร้อยแล้ว');
          triggerSuccessPop();
        } catch (err) {
          this.showToast(err.message, 'warn');
        }
      }
    );
  }

  openSignature() {
    if (!this.state.role) return;
    this.setState({ modal: 'signature' });
  }
  async onSaveSignature(signature) {
    try {
      const res = await this.api('/api/users/signature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signature })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'บันทึกลายเซ็นล้มเหลว');

      // Update active user state and cached user
      const updatedUser = { ...this.user, signature };
      this.user = updatedUser;
      
      // Update authUser session storage
      const cached = JSON.parse(sessionStorage.getItem('authUser') || 'null');
      if (cached) {
        cached.signature = signature;
        sessionStorage.setItem('authUser', JSON.stringify(cached));
      }

      this.setState({ modal: null });
      this.showToast('บันทึกลายเซ็นเรียบร้อยแล้ว');
      this.fetchData(); // reload users list
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  async onBackupDatabase() {
    try {
      const res = await this.api('/api/admin/backup');
      if (!res.ok) throw new Error('ไม่สามารถสำรองข้อมูลได้');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      // toISOString() is UTC, so a backup taken before 07:00 Bangkok time was
      // filed under yesterday's date — which matters when the file's name is
      // how anyone later answers "did we back up that week?". Built from local
      // parts instead, with the time appended so two backups on the same day
      // land as two named files rather than one and a "(1)".
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
      a.download = `tuh_inventory_backup_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      this.showToast('สำรองข้อมูลเสร็จสิ้น');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  async onRestoreDatabase(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async (uploadEvent) => {
      try {
        const backupData = JSON.parse(uploadEvent.target.result);
        
        this.askConfirm(
          'ยืนยันการกู้คืนฐานข้อมูล',
          `คำเตือน: การกู้คืนข้อมูลจะเขียนทับและลบข้อมูลคลังน้ำยาในปัจจุบันทั้งหมด คุณต้องการดำเนินการต่อใช่หรือไม่?`,
          async () => {
            try {
              const res = await this.api('/api/admin/restore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(backupData)
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || 'กู้คืนข้อมูลล้มเหลว');
              
              this.showToast('กู้คืนฐานข้อมูลระบบสำเร็จแล้ว');
              this.fetchData();
            } catch (err) {
              this.showToast(err.message, 'warn');
            }
          }
        );
      } catch (err) {
        this.showToast('ไฟล์สำรองข้อมูลชำรุดหรือไม่ถูกต้อง: ' + err.message, 'warn');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset uploader
  }

  bindEtf(k) { return (e) => { const v = e && e.target ? e.target.value : e; this.setState(s => ({ etForm: { ...s.etForm, [k]: v } })); }; }
  openEditTxn(txnId) {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์แก้ไขรายการนี้', 'warn'); return; }
    const t = this.state.txns.find(x => x.id === txnId);
    if (!t) return;
    const lotRow = this.state.lots.find(x => x.id === t.lotId);
    this.setState({ modal: 'editTxn', editingTxnId: txnId, etForm: {
      qty: Math.abs(t.qty), ref: t.ref || '',
      lot: lotRow ? lotRow.lot : '', expiry: lotRow ? lotRow.expiry : ''
    } });
  }
  async submitEditTxn() {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์แก้ไขรายการนี้', 'warn'); return; }
    const id = this.state.editingTxnId;
    const t = this.state.txns.find(x => x.id === id);
    if (!t) return;
    const f = this.state.etForm;
    const magnitude = +f.qty;
    if (isNaN(magnitude) || magnitude <= 0) { this.showToast('กรุณากรอกจำนวนให้ถูกต้อง', 'warn'); return; }
    // The form only ever shows a magnitude, so the record's own direction has to
    // be restored on save. Outbound types are always negative; an ADJUST keeps
    // whichever direction it was recorded with. Getting this wrong flips the
    // sign and the server then applies twice the delta to the lot's balance.
    const signedQty = signedQuantity(t.type, magnitude, t.qty);
    // A RECEIVE record *is* the lot's creation, so correcting a mistyped lot
    // number or expiry belongs here too — that's the mistake people actually
    // catch while reading the movement history.
    const lotRow = this.state.lots.find(x => x.id === t.lotId);
    const fixesLot = t.type === 'RECEIVE' && lotRow &&
      ((f.lot || '').trim() !== lotRow.lot || (f.expiry || '') !== lotRow.expiry);
    if (fixesLot && !(f.lot || '').trim()) { this.showToast('กรุณากรอกเลข Lot', 'warn'); return; }
    if (fixesLot && !f.expiry) { this.showToast('กรุณาระบุวันหมดอายุ', 'warn'); return; }
    try {
      if (fixesLot) {
        const lotRes = await this.api('/api/lots', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: lotRow.id, lot: (f.lot || '').trim(), expiry: f.expiry, qty: lotRow.qty, loc: lotRow.loc })
        });
        const lotData = await lotRes.json().catch(() => ({}));
        if (!lotRes.ok) throw new Error(lotData.error || 'แก้ไขข้อมูล Lot ล้มเหลว');
        this.setState(s => ({ lots: s.lots.map(l => l.id === lotData.lot.id ? { ...l, ...lotData.lot } : l) }));
      }
      const res = await this.api('/api/transactions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, qty: signedQty, ref: f.ref })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'แก้ไขรายการล้มเหลว');
      this.setState(s => ({
        txns: s.txns.map(x => x.id === id ? { ...x, ...data.txn } : x),
        lots: s.lots.map(l => l.id === data.lot.id ? { ...l, ...data.lot } : l),
        modal: null, editingTxnId: null
      }));
      this.showToast(fixesLot ? 'แก้ไขรายการและข้อมูล Lot เรียบร้อยแล้ว' : 'แก้ไขรายการเรียบร้อยแล้ว');
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  async deleteTxn(txnId) {
    if (!this.can('manage')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์ลบรายการนี้', 'warn'); return; }
    const t = this.state.txns.find(x => x.id === txnId);
    if (!t) return;
    const kindLabel = t.type === 'RECEIVE' ? 'รายการรับเข้า (และ Lot ที่สร้างขึ้น)' : t.type === 'ISSUE' ? 'รายการเบิกจ่าย' : 'รายการปรับปรุง';
    this.askConfirm(
      'ยืนยันการลบรายการ',
      `ยืนยันลบ${kindLabel}นี้ใช่หรือไม่? การลบนี้ไม่สามารถเรียกคืนได้`,
      async () => {
        try {
          const res = await this.api(`/api/transactions?id=${txnId}`, { method: 'DELETE' });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'ลบรายการล้มเหลว');
          this.setState(s => ({
            txns: s.txns.filter(x => x.id !== txnId),
            lots: data.deletedLotId
              ? s.lots.filter(l => l.id !== data.deletedLotId)
              : s.lots.map(l => (data.lot && l.id === data.lot.id) ? { ...l, ...data.lot } : l)
          }));
          this.showToast(`ลบ${kindLabel}เรียบร้อยแล้ว`);
        } catch (err) {
          this.showToast(err.message, 'warn');
        }
      }
    );
  }
  deleteLotReceive(lotId) {
    const receiveTxn = this.state.txns.find(t => t.lotId === lotId && t.type === 'RECEIVE');
    if (!receiveTxn) { this.showToast('ไม่พบรายการรับเข้าต้นทางของ Lot นี้ (อาจถูกลบไปแล้วหรือข้อมูลเก่า)', 'warn'); return; }
    this.deleteTxn(receiveTxn.id);
  }

  // ── derivations ──
  STORAGE_LABEL(s) { return ({ REFRIGERATED_2_8: '2–8°C', FROZEN_40: '−40°C', ROOM_TEMP: 'อุณหภูมิห้อง' })[s] || s; }
  CAT_LABEL(c) { return categoryLabel(c); }
  // Thin wrappers over src/domain/stock.js — the rules themselves live there so
  // they can be unit tested without mounting React. `crit` is kept in the
  // signature because callers still pass it; the thresholds are shared now.
  days(d) { return daysUntil(d, this.today); }
  activeLots(rid) { return activeLots(this.state.lots, rid); }
  onHand(rid) { return onHand(this.state.lots, rid); }
  earliest(rid) { return earliestExpiry(this.state.lots, rid); }
  sev(days) { return severityOf(days); }
  sevCol(s) { return ({
    critical: { fg: 'var(--red-700)', bg: 'var(--red-100)', dot: 'var(--red-600)', th: 'วิกฤต' },
    warning: { fg: 'var(--amber-700)', bg: 'var(--amber-100)', dot: 'var(--amber-600)', th: 'เฝ้าระวัง' },
    watch: { fg: 'var(--blue-700)', bg: 'var(--blue-100)', dot: 'var(--blue-600)', th: 'ติดตาม' },
    ok: { fg: 'var(--green-700)', bg: 'var(--green-100)', dot: 'var(--green-600)', th: 'ปกติ' },
  })[s]; }
  dayLabel(d) { return fmtDayLabel(d); }
  txnMeta(type) { return ({
    RECEIVE: { label: 'รับเข้า', fg: 'var(--green-700)', bg: 'var(--green-100)' },
    ISSUE: { label: 'เบิกจ่าย', fg: 'var(--blue-700)', bg: 'var(--blue-100)' },
    ADJUST: { label: 'ปรับปรุง', fg: 'var(--blue-700)', bg: 'var(--blue-100)' },
    DISPOSE: { label: 'ทำลาย', fg: 'var(--red-700)', bg: 'var(--red-100)' },
    DELETE: { label: 'ลบน้ำยา', fg: 'var(--red-700)', bg: 'var(--red-100)' },
  })[type] || { label: type, fg: 'var(--slate-700)', bg: 'var(--slate-100)' }; }

  buildAlerts(crit) {
    const out = [];
    this.state.reagents.forEach(r => {
      this.activeLots(r.id).forEach(l => {
        const d = this.days(l.expiry);
        if (d <= 0) {
          const key = 'E' + l.id;
          out.push({ key, kind: 'EXPIRY', rid: r.id, sev: 'critical', order: -1,
            title: '⚠️ หมดอายุคาคลัง · ' + r.th + ' · Lot ' + l.lot, sub: 'หมดอายุไปแล้วเมื่อ ' + l.expiry + ' · คงเหลือ ' + l.qty + ' ' + r.unit + ' (โปรดดำเนินการตัดจำหน่าย)',
            tag: 'หมดอายุแล้ว', fg: '#fff', bg: 'var(--red-fill)' });
        } else if (d <= 60) {
          const s = this.sev(d, crit); const c = this.sevCol(s);
          const key = 'E' + l.id;
          out.push({ key, kind: 'EXPIRY', rid: r.id, sev: s, order: s === 'critical' ? 0 : s === 'warning' ? 1 : 2,
            title: r.th + ' · Lot ' + l.lot, sub: 'หมดอายุ ' + l.expiry + ' (' + this.dayLabel(d) + ') · คงเหลือ ' + l.qty + ' ' + r.unit,
            tag: this.dayLabel(d), fg: c.fg, bg: c.bg });
        }
      });
      const oh = this.onHand(r.id);
      if (needsReorder(oh, r.min, r.kind)) {
        const key = 'R' + r.id; const c = oh === 0 ? this.sevCol('critical') : this.sevCol('warning');
        out.push({ key, kind: 'REORDER', rid: r.id, sev: oh === 0 ? 'critical' : 'warning', order: oh === 0 ? 0 : 1,
          title: r.th + ' · ต่ำกว่าจุดสั่งซื้อ', sub: 'คงเหลือ ' + oh + ' / จุดสั่งซื้อ ' + r.min + ' ' + r.unit + ' · แนะนำสั่ง ' + r.reorder + ' ' + r.unit,
          tag: 'สั่งซื้อซ้ำ', fg: c.fg, bg: c.bg });
      }
    });
    return out.filter(a => !this.state.acked[a.key]).sort((a, b) => a.order - b.order);
  }

  // ── handlers ──
  transitionState(updater, callback) {
    if (document.startViewTransition) {
      // flushSync: the browser captures the "after" picture as soon as this
      // callback returns. A plain setState is only scheduled by then, so the
      // transition could capture the old screen twice and then pop to the new
      // one after it ended. Committing inside the callback is what makes the
      // crossfade actually run between the two screens.
      setViewTransitionActive(true);
      const t = document.startViewTransition(() => {
        flushSync(() => this.setState(updater, callback));
      });
      if (t && t.finished) t.finished.then(() => setViewTransitionActive(false), () => setViewTransitionActive(false));
      else setViewTransitionActive(false);
      // Starting a second transition before the first settles aborts the first,
      // and EACH of its three promises rejects independently — `ready` is the
      // one that fires on an abort. The navigation itself still happens, so this
      // is only noise, but uncaught rejections in the console make real errors
      // harder to spot when someone clicks through the nav quickly.
      if (t) {
        for (const p of [t.ready, t.finished, t.updateCallbackDone]) {
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
    } else {
      this.setState(updater, callback);
    }
  }
  nav(v) {
    const nextState = { view: v, detailId: null, sidebarOpen: false };
    if (v === 'stock_count') {
      const activeLots = this.state.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE');
      nextState.stockCountForm = activeLots.reduce((acc, item) => {
        acc[item.id] = { qty: String(item.qty), reason: '' };
        return acc;
      }, {});
    }
    this.transitionState(nextState);
  }
  // Marks a reagent as just changed so its row and on-hand figure flash once.
  // Called after the new figures are in state, so the tint lands on the new
  // quantity rather than on the old one just before it is replaced.
  markChanged(rid) {
    if (!rid) return;
    if (this._chgT) clearTimeout(this._chgT);
    this.setState({ changed: { rid: +rid, at: Date.now() } });
    this._chgT = setTimeout(() => this.setState({ changed: null }), 1700);
  }
  showToast(msg, kind) { if (this._toastT) clearTimeout(this._toastT); this.setState({ toast: { msg, kind: kind || 'ok' } }); this._toastT = setTimeout(() => this.setState({ toast: null }), 2800); }
  openDetail(id) { this.transitionState({ detailId: id }); }
  // Plain setState, not a view transition: the exit layer slides the drawer
  // back out to the right, the reverse of how it came in, where a crossfade
  // would only dissolve it.
  closeDetail() { this.setState({ detailId: null }); }
  // A lot found on the shelf during a stock count but missing from the
  // system goes in as a receipt, so it gets the same checks (expired, พ.ศ.
  // year, near-duplicate lot number) and a sticker, marked as found stock.
  openCountReceive({ rid, lot } = {}) {
    if (!this.can('receive')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์รับเข้า', 'warn'); return; }
    this.transitionState({ modal: 'receive', rf: { ...this.blankRf(), rid: rid ? String(rid) : '', lot: lot || '', note: 'พบตอนตรวจนับคลัง' } });
  }
  openReceive(rid) { if (!this.can('receive')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์รับเข้า', 'warn'); return; } this.transitionState({ modal: 'receive', rf: { ...this.blankRf(), rid: rid ? String(rid) : '' } }); }
  openIssue(rid) {
    if (!this.can('issue')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์เบิกจ่าย', 'warn'); return; }
    const r = this.state.reagents.find(x => x.id === rid);
    this.transitionState({
      modal: 'issue',
      iform: {
        ...this.blankIf(),
        rid: rid ? String(rid) : '',
        searchInput: r ? r.th : ''
      }
    });
  }
  openIssueWithLot(rid, lotId) {
    if (!this.can('issue')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์เบิกจ่าย', 'warn'); return; }
    const r = this.state.reagents.find(x => x.id === rid);
    const l = this.state.lots.find(x => x.id === lotId);
    this.setState({
      modal: 'issue',
      iform: {
        ...this.blankIf(),
        rid: String(rid),
        lotId: String(lotId),
        scan: 'QR',
        searchInput: r ? r.th : '',
        qrInput: l ? l.qr : ''
      }
    });
  }
  scanQRCode(code) {
    const cleanCode = (code || '').trim().toLowerCase();
    if (!cleanCode) return false;
    // Match by QR string ("qr-g2407a") OR the raw lot number ("g2407a") so a
    // typed/scanned lot code works even without the "QR-" prefix.
    const foundLot = this.state.lots.find(l =>
      ((l.qr || '').toLowerCase() === cleanCode || (l.lot || '').toLowerCase() === cleanCode)
      && l.qty > 0 && l.status === 'ACTIVE');
    if (foundLot) {
      const r = this.state.reagents.find(x => x.id === foundLot.rid);
      this.setState(s => ({
        iform: {
          ...s.iform,
          rid: String(foundLot.rid),
          lotId: String(foundLot.id),
          scan: 'QR',
          searchInput: r ? r.th : '',
          qrInput: foundLot.qr
        }
      }));
      // No toast here on purpose: the modal already shows the linked lot inline
      // (the green "สำเร็จ!" box), and the scan popup flashes a green check. A toast
      // on top was redundant and, on some phones, overflowed as a dark bar.
      return true;
    }
    const foundReagent = this.state.reagents.find(r => r.code.toLowerCase() === cleanCode);
    if (foundReagent) {
      this.setState(s => ({
        iform: {
          ...s.iform,
          rid: String(foundReagent.id),
          lotId: '',
          scan: 'QR',
          searchInput: foundReagent.th,
          qrInput: cleanCode
        }
      }));
      // No toast: the modal reflects the scanned reagent + FEFO plan inline.
      return true;
    }
    this.showToast(`ไม่พบข้อมูล QR Code "${cleanCode}" หรือน้ำยาใน Lot นี้หมดคลังแล้ว`, 'warn');
    return false;
  }
  unlinkLot() {
    this.setState(s => ({ iform: { ...s.iform, lotId: '' } }));
    // No toast here on purpose (same reasoning as scanQRCode above): the modal's
    // green "linked" box disappears and the lot list reverts to the FEFO-plan
    // view immediately, so the state change is already visible inline. A toast
    // on top overflowed as a dark bar on some phones.
  }
  selectReagentForIssue(rid) {
    const r = this.state.reagents.find(x => x.id === +rid);
    this.setState(s => ({
      iform: {
        ...s.iform,
        rid: rid ? String(rid) : '',
        lotId: '',
        searchInput: r ? r.th : ''
      }
    }));
  }
  closeModal() { this.setState({ modal: null }); }
  // Acknowledge, or mark as ordered, every alert in `keys` in one request.
  // Asks first with the counts: the alerts leave this page, though expiry
  // reminders still go to LINE.
  setAlertStatusBulk(keys, status) {
    if (!this.can('ack')) { this.showToast('บทบาทนี้ไม่มีสิทธิ์จัดการการแจ้งเตือน', 'warn'); return; }
    if (!keys.length) return;
    const all = this.buildAlerts(this.props.criticalDays ?? 30).filter(a => keys.includes(a.key));
    const expired = all.filter(a => a.kind === 'EXPIRY' && a.order === -1).length;
    const label = status === 'ordered' ? 'สั่งซื้อแล้ว' : 'รับทราบ';
    this.askConfirm(
      `${label}ทั้งหมด ${keys.length} รายการ`,
      `รายการทั้ง ${keys.length} รายการจะถูกบันทึกเป็น "${label}" และหายจากหน้านี้` +
        (expired ? `\n\nในนี้มีน้ำยาหมดอายุคาคลัง ${expired} Lot ซึ่งควรแยกออกและตัดจำหน่าย` : '') +
        (status === 'acked' ? '\n\nการแจ้งเตือนน้ำยาใกล้หมดอายุเข้า LINE ยังส่งทุกวันตามปกติ' : '\n\nเมื่อรับของเข้าแล้ว สถานะจะเคลียร์ให้เอง'),
      async () => {
        try {
          const res = await this.api('/api/alerts/acks', { method: 'POST', body: JSON.stringify({ keys, status }) });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error);
          this.setState(s => {
            const next = { ...s.acked };
            (data.keys || keys).forEach(k => { next[k] = status; });
            return { acked: next };
          });
          this.showToast(`${label} ${(data.keys || keys).length} รายการแล้ว`);
        } catch (err) {
          this.showToast('ไม่สามารถบันทึกสถานะการแจ้งเตือนได้', 'warn');
        }
      },
      { confirmLabel: `${label}ทั้งหมด` }
    );
  }

  async setAlertStatus(key, status, rowEl) {
    if (!this.can('ack')) {
      this.showToast('บทบาทนี้ไม่มีสิทธิ์จัดการการแจ้งเตือน', 'warn');
      return;
    }
    try {
      if (!status) {
        const res = await this.api(`/api/alerts/acks?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error();
        this.setState(s => {
          const next = { ...s.acked };
          delete next[key];
          return { acked: next };
        });
        this.showToast('ยกเลิกสถานะการจัดการการแจ้งเตือนแล้ว');
      } else {
        const res = await this.api('/api/alerts/acks', {
          method: 'POST',
          body: JSON.stringify({ key, status })
        });
        if (!res.ok) throw new Error();
        // An acknowledged alert leaves the list. It collapses first — only now
        // the server has accepted it, so it never has to spring back — and the
        // removal is committed in the same frame the collapse is released.
        const release = status === 'acked' && rowEl ? await collapseRow(rowEl) : null;
        const apply = () => this.setState(s => ({
          acked: { ...s.acked, [key]: status }
        }));
        if (release) { flushSync(apply); release(); } else apply();
        this.showToast(status === 'ordered' ? 'บันทึกสถานะสั่งซื้อเรียบร้อยแล้ว' : 'รับทราบการแจ้งเตือนแล้ว');
      }
    } catch (err) {
      this.showToast('ไม่สามารถบันทึกสถานะการแจ้งเตือนได้', 'warn');
    }
  }

  async autoClearAckedAlerts(reagents, lots, acked) {
    const promises = [];
    const nextAcked = { ...acked };
    let changed = false;

    Object.keys(acked).forEach(key => {
      if (key.startsWith('R')) {
        const rid = parseInt(key.slice(1), 10);
        const r = reagents.find(x => x.id === rid);
        if (r) {
          const activeLots = lots.filter(l => l.rid === rid && l.qty > 0 && l.status === 'ACTIVE');
          const oh = activeLots.reduce((sum, l) => sum + l.qty, 0);
          // Only a delivery (stock back above the minimum) clears an ack. At
          // exactly the minimum the alert is hidden anyway, but an order
          // already placed must keep its "ordered" mark for when stock dips.
          if (oh > r.min) {
            changed = true;
            delete nextAcked[key];
            promises.push(this.api(`/api/alerts/acks?key=${encodeURIComponent(key)}`, { method: 'DELETE' }).catch(() => {}));
          }
        } else {
          changed = true;
          delete nextAcked[key];
          promises.push(this.api(`/api/alerts/acks?key=${encodeURIComponent(key)}`, { method: 'DELETE' }).catch(() => {}));
        }
      } else if (key.startsWith('E')) {
        const lid = parseInt(key.slice(1), 10);
        const l = lots.find(x => x.id === lid);
        if (!l || l.qty <= 0 || l.status !== 'ACTIVE') {
          changed = true;
          delete nextAcked[key];
          promises.push(this.api(`/api/alerts/acks?key=${encodeURIComponent(key)}`, { method: 'DELETE' }).catch(() => {}));
        }
      }
    });

    if (changed) {
      this.setState({ acked: nextAcked });
    }
    if (promises.length > 0) {
      await Promise.all(promises);
    }
  }
  bindRf(k) { return (e) => { const v = e && e.target ? e.target.value : e; this.setState(s => ({ rf: { ...s.rf, [k]: v } })); }; }
  bindIf(k) { return (e) => { const v = e && e.target ? e.target.value : e; this.setState(s => ({ iform: { ...s.iform, [k]: v } })); }; }

  // Preview of what a withdrawal would consume. The allocation itself is
  // planFefo() in the domain module — the same rule the server applies — so the
  // preview cannot drift from what actually happens. Only the display bits
  // (day label, severity colour) are added here.
  issuePlan() {
    const f = this.state.iform;
    const rid = +f.rid;
    const need = +f.qty || 0;
    if (!rid) return { rows: [], short: 0, need };

    // Issuing from one chosen lot is the same allocation over a one-lot pool.
    const pool = f.lotId
      ? this.state.lots.filter(l => l.id === +f.lotId)
      : this.state.lots;
    const { rows, shortBy } = planFefo(pool, rid, need);

    return {
      rows: rows.map(r => {
        const d = this.days(r.expiry);
        return { ...r, dayLabel: this.dayLabel(d), col: this.sevCol(this.sev(d)).fg };
      }),
      short: shortBy,
      need,
    };
  }

  // Sooner-expiring lots that must be issued before the scanned one. The form
  // blocks on these and /api/issue refuses on the same rule.
  issueFirstLots() {
    const lot = this.state.lots.find(l => l.id === +this.state.iform.lotId);
    if (!lot) return [];
    return lotsToIssueFirst(this.state.lots, lot, this.nowStr().slice(0, 10))
      .map(l => ({ id: l.id, lot: l.lot, expiry: l.expiry, qty: l.qty, loc: l.loc, dayLabel: this.dayLabel(this.days(l.expiry)) }));
  }

  // One save at a time. A second click on บันทึกรับเข้า / ยืนยันเบิก while
  // the first request is still out used to send a second request: on 28 Jul
  // 2026 that logged one Methanol receipt twice. The flag is an instance
  // field rather than state because setState lands too late to stop a fast
  // double click; `saving` in state only drives the button.
  async guardSave(fn) {
    if (this._saving) return;
    this._saving = true;
    this.setState({ saving: true });
    try { await fn(); }
    finally { this._saving = false; this.setState({ saving: false }); }
  }

  // `confirmed`: the person has already answered the receipt's warnings.
  // `keepLot`: they were asked whether the lot number meant an existing lot,
  // and kept the one they typed.
  submitReceive(confirmed = false, keepLot = false) { return this.guardSave(() => this.doSubmitReceive(confirmed, keepLot)); }
  submitIssue() { return this.guardSave(() => this.doSubmitIssue()); }

  async doSubmitReceive(confirmed, keepLot) {
    const f = this.state.rf; const rid = +f.rid; const qty = +f.qty;
    if (!rid || !f.lot || !f.expiry || !(qty > 0)) { this.showToast('กรุณากรอกข้อมูลให้ครบถ้วน', 'warn'); return; }
    if (this.askBuddhistYear(f.expiry, (fixed) => this.setState(s => ({ rf: { ...s.rf, expiry: fixed } }), () => this.submitReceive()))) return;
    if (!confirmed) {
      const reagentLots = this.state.lots.filter(l => l.rid === rid);
      const { block, warnings } = receiveWarnings(
        { lot: f.lot, expiry: f.expiry }, reagentLots,
        { today: this.today, critDays: this.props.criticalDays ?? 30, checkLotShape: !keepLot }
      );
      if (block) { this.showToast(block, 'warn'); return; }
      // One character from an existing lot with the same expiry: most likely
      // that lot, typed wrong. Offer it, but let a genuinely new lot through.
      const near = keepLot ? null : similarLot({ lot: f.lot, expiry: f.expiry }, reagentLots);
      if (near) {
        const typed = f.lot.trim();
        this.askConfirm(
          `เป็น Lot ${near.lot} หรือเปล่า`,
          `เลข Lot ${typed} ต่างจาก Lot ${near.lot} ที่มีอยู่แล้วแค่ 1 ตัวอักษร และวันหมดอายุตรงกัน (${near.expiry}) มักเป็น Lot เดียวกันที่พิมพ์ผิด\n\nตรวจเลข Lot บนฉลากอีกครั้ง แล้วเลือกว่าจะรับเข้า Lot ไหน`,
          () => this.setState(s => ({ rf: { ...s.rf, lot: near.lot } }), () => this.submitReceive(false, true)),
          { confirmLabel: `รับเข้า Lot ${near.lot}`, altLabel: `เป็น Lot ใหม่ ${typed}`, onAlt: () => this.submitReceive(false, true) }
        );
        return;
      }
      if (warnings.length) {
        this.askConfirm('ตรวจสอบก่อนบันทึกรับเข้า',
          warnings.map(w => '• ' + w).join('\n') + '\n\nถ้าข้อมูลถูกต้องแล้ว กดยืนยันเพื่อบันทึก',
          () => this.submitReceive(true));
        return;
      }
    }

    const payload = {
      rid,
      lot: f.lot,
      expiry: f.expiry,
      qty,
      loc: f.loc,
      // Set when the receipt starts from the stock count: logged in the
      // movement's reference so it reads as found stock, not a delivery.
      note: f.note || undefined,
      by: this.user.name
    };

    try {
      const res = await this.api('/api/lots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'รับเข้าน้ำยาเข้าคลังล้มเหลว');
      }

      this.setState({ modal: null });
      Promise.resolve(this.fetchData()).then(() => this.markChanged(rid), () => {});
      const r = this.state.reagents.find(x => x.id === rid);
      this.showToast('รับเข้า ' + qty + ' ' + (r ? r.unit : '') + ' · Lot ' + f.lot + ' สำเร็จ');
      triggerSuccessPop();
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }

  async doSubmitIssue() {
    const crit = this.props.criticalDays ?? 30;
    const f = this.state.iform; const rid = +f.rid; const qty = +f.qty;
    const plan = this.issuePlan();
    if (!rid || !(qty > 0)) { this.showToast('กรุณาเลือกน้ำยาและจำนวน', 'warn'); return; }
    const first = this.issueFirstLots()[0];
    if (first) { this.showToast(`ต้องเบิก Lot ${first.lot} ก่อน เพราะหมดอายุก่อน`, 'warn'); return; }
    if (plan.short > 0) { this.showToast('คงเหลือไม่พอเบิก (ขาด ' + plan.short + ')', 'warn'); return; }

    const payload = {
      rid,
      qty,
      scan: f.scan || 'MANUAL',
      ref: f.ref || '',
      lotId: f.lotId || null,
      by: this.user.name
    };

    try {
      const res = await this.api('/api/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json();
        if (errData.issueFirst) this.fetchData();   // our lots were out of date; reload so the form shows which one goes first
        throw new Error(errData.error || 'เบิกจ่ายล้มเหลว');
      }
      
      this.setState({ modal: null });
      Promise.resolve(this.fetchData()).then(() => this.markChanged(rid), () => {});
      const r = this.state.reagents.find(x => x.id === rid);
      this.showToast('เบิกจ่าย ' + qty + ' ' + (r ? r.unit : '') + ' สำเร็จ');
      triggerSuccessPop();
    } catch (err) {
      this.showToast(err.message, 'warn');
    }
  }
  nowStr() { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }

  navStyle(v) {
    const a = this.state.view === v;
    return { bg: a ? 'var(--brand-50)' : 'transparent', fg: a ? 'var(--brand-800)' : 'var(--text-secondary)', ic: a ? 'var(--brand-ink)' : 'var(--text-tertiary)' };
  }

  renderVals() {
    const crit = this.props.criticalDays ?? 30;
    const showEn = this.props.showEnglishNames ?? true;
    const S = this.state;
    const I = (n, c, sz) => this.icon(n, sz || 17, c || 'currentColor');
    const ic = {
      dashboard: I('LayoutDashboard'), boxes: I('Boxes'), list: I('List'), bell: I('Bell'), history: I('History'),
      receive: I('ArrowDownToLine', 'currentColor', 16), issue: I('ArrowUpFromLine', 'currentColor', 16),
      logout: I('LogOut', 'currentColor', 16), search: I('Search', 'var(--text-tertiary)', 16),
      qr: I('QrCode', 'currentColor', 16), close: I('X', 'currentColor', 18),
      thermo: I('Thermometer', 'var(--text-tertiary)', 15), pkg: I('Package', 'var(--text-tertiary)', 15),
      cal: I('CalendarClock', 'var(--text-tertiary)', 15), check: I('Check', '#fff', 16), shield: I('ShieldCheck'),
      help: I('BookOpen'), menu: I('Menu', 'currentColor', 20), printer: I('Printer', 'currentColor', 16), machine: I('Microscope', 'var(--text-tertiary)', 15),
      eye: I('Eye', 'var(--text-tertiary)', 16), eyeOff: I('EyeOff', 'var(--text-tertiary)', 16),
    };
    const recvDateOf = (lotId) => {
      const t = S.txns.find(t => t.lotId === lotId && t.type === 'RECEIVE');
      return t ? t.at.slice(0, 10) : null;
    };
    const dn = this.state.view;
    const titles = {
      dashboard: ['Dashboard', 'ภาพรวมคลังน้ำยาและการแจ้งเตือน'],
      inventory: ['คลังน้ำยา', 'รายการน้ำยาทั้งหมดและสถานะคงคลัง'],
      reagent_lists: ['Reagent Lists', 'ทะเบียนรายชื่อน้ำยาทั้งหมดในระบบห้องปฏิบัติการ'],
      alerts: ['การแจ้งเตือน', 'น้ำยาใกล้หมดอายุและจุดสั่งซื้อซ้ำ'],
      audit: ['ประวัติการเคลื่อนไหว', 'บันทึกการรับเข้า–เบิกจ่ายทั้งหมด (Audit Trail)'],
      perms: ['สิทธิ์การใช้งาน', 'สิทธิ์การเข้าถึงระบบตามบทบาทผู้ใช้งาน'],
      help: ['คู่มือการใช้งาน', 'วิธีการใช้งานระบบจัดเก็บคลังน้ำยาและบริหารคลังอย่างเป็นขั้นตอน'],
      stock_count: ['ตรวจนับคลัง (Stock Count)', 'บันทึกยอดการตรวจนับน้ำยาจริงประจำสัปดาห์หรือเดือน'],
      create_sticker: ['สร้างสติกเกอร์ (Sticker Generator)', 'แบบฟอร์มออกแบบและพิมพ์สติกเกอร์สำหรับขวดน้ำยาและสติกเกอร์แบ่งส่วน'],
      sticker_log: ['บันทึกการเตรียมน้ำยา', 'ทะเบียนฉลากที่ดาวน์โหลด/พิมพ์ สำหรับใช้อ้างอิงตอนตรวจประเมิน'],
      activity: ['ประวัติการใช้งานระบบ', 'ใครเข้าระบบ แก้ไข หรือทำรายการอะไร เมื่อไหร่ (Activity Log)'],
    };
    const ns = { dash: this.navStyle('dashboard'), inv: this.navStyle('inventory'), rlist: this.navStyle('reagent_lists'), al: this.navStyle('alerts'), au: this.navStyle('audit'), pm: this.navStyle('perms'), help: this.navStyle('help'), sc: this.navStyle('stock_count'), cs: this.navStyle('create_sticker'), sl: this.navStyle('sticker_log'), act: this.navStyle('activity') };
    const alerts = this.buildAlerts(crit);

    // Reorder report rows — every reagent currently at/under its reorder point,
    // for the printable PDF on the Alerts page. Independent of `acked` state:
    // acknowledging an alert dismisses it from the feed, but the reagent is
    // still genuinely low, so a purchasing document must still include it.
    const reorderReportRows = S.reagents
      .filter(r => needsReorder(this.onHand(r.id), r.min, r.kind))
      .map(r => ({
        id: r.id, code: r.code, th: r.th, en: r.en, cat: r.cat,
        catLabel: this.CAT_LABEL(r.cat), unit: r.unit,
        onHand: this.onHand(r.id), min: r.min, reorder: r.reorder,
        supplier: r.supplier,
      }))
      .sort((a, b) => a.onHand - b.onHand);

    // reagent view-models
    const rvm = (r) => {
      const oh = this.onHand(r.id); const earl = this.earliest(r.id);
      const d = earl != null ? this.days(earl) : null;
      const s = d != null ? this.sev(d, crit) : 'ok'; const sc = this.sevCol(s);
      const low = needsReorder(oh, r.min, r.kind);
      const lotCount = this.activeLots(r.id).length;
      
      let subUnitName = '';
      let subUnitQty = null;
      let testsPerSubUnit = null;
      if (r.subUnit && r.subUnit.includes(':')) {
        const parts = r.subUnit.split(':');
        subUnitName = parts[0] || '';
        subUnitQty = parts[1] ? parseInt(parts[1], 10) : null;
        testsPerSubUnit = parts[2] ? parseInt(parts[2], 10) : null;
      } else {
        subUnitName = r.subUnit || '';
      }

      const tpm = testsPerMainUnit(r);
      return { id: r.id, code: r.code, th: r.th, en: showEn ? r.en : '', cat: r.cat, catLabel: this.CAT_LABEL(r.cat),
        supplier: r.supplier || '', instrument: (r.instrument || '').trim(), kind: r.kind || 'REAGENT',
        kindLabel: (KIND_OPTS.find(k => k.value === (r.kind || 'REAGENT')) || KIND_OPTS[0]).label,
        unit: r.unit, subUnit: subUnitName, subUnitQty, testsPerSubUnit, onHand: oh, min: r.min, low, lotCount, storageLabel: this.STORAGE_LABEL(r.storage), onHandColor: low ? 'var(--red-700)' : 'var(--text-primary)',
        expDays: d, expLabel: d != null ? this.dayLabel(d) : '—', expColor: d != null ? sc.fg : 'var(--text-tertiary)',
        expiring: d != null && d <= 60, sev: s, ...reagentImages(r), onOpen: () => this.openDetail(r.id),
        // testsTotal read testsPerUnit directly, which for a sub-unit registered
        // without tests ("Bottle:2:") holds the bottle count — see
        // testsPerMainUnit. Nothing displayed it yet; the stock print does.
        testsPerUnit: r.testsPerUnit, testsPerMain: tpm, testsTotal: tpm ? oh * tpm : null,
        earliestDate: earl || null,
        packLabel: subUnitName && subUnitQty
          ? `1 ${r.unit} = ${subUnitQty} ${subUnitName}${testsPerSubUnit ? ` × ${testsPerSubUnit.toLocaleString()} test` : ''}`
          : (tpm ? `1 ${r.unit} = ${tpm.toLocaleString()} test` : ''),
        justChanged: !!(this.state.changed && this.state.changed.rid === r.id) };
    };

    // Optimization Calculations (60-day Dead Stock & 90-day Dynamic Min suggestions)
    const sixtyDaysAgoStr = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const ninetyDaysAgoStr = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);

    const deadStockReagents = S.reagents.filter(r => {
      const oh = this.onHand(r.id);
      if (oh <= 0) return false;
      const hasRecentIssue = S.txns.some(t => t.rid === r.id && t.type === 'ISSUE' && t.at.slice(0, 10) >= sixtyDaysAgoStr);
      return !hasRecentIssue;
    }).map(r => {
      const issues = S.txns.filter(t => t.rid === r.id && t.type === 'ISSUE');
      let lastIssueDate = '—';
      if (issues.length > 0) {
        const sorted = issues.sort((a, b) => b.at.localeCompare(a.at));
        lastIssueDate = sorted[0].at.slice(0, 10);
      }
      return {
        id: r.id, code: r.code, th: r.th, en: r.en, unit: r.unit,
        onHand: this.onHand(r.id), lastIssueDate
      };
    });

    const dynamicMinSuggestions = S.reagents.map(r => {
      const issues = S.txns.filter(t => t.rid === r.id && t.type === 'ISSUE' && t.at.slice(0, 10) >= ninetyDaysAgoStr);
      const totalIssued = issues.reduce((sum, t) => sum + Math.abs(t.qty), 0);
      const avgMonthly = totalIssued / 3;
      const recommendedMin = Math.max(Math.round(avgMonthly * 1.5), 1);
      const diff = recommendedMin - r.min;
      const pctDiff = r.min > 0 ? Math.abs(diff) / r.min : 1.0;
      const isDiff = (pctDiff >= 0.25 && Math.abs(diff) >= 1) || (r.min === 0 && recommendedMin > 0);
      return {
        id: r.id, code: r.code, th: r.th, en: r.en, unit: r.unit,
        currentMin: r.min, recommendedMin, avgMonthly: parseFloat(avgMonthly.toFixed(1)),
        isDiff, direction: diff > 0 ? 'increase' : 'decrease'
      };
    }).filter(s => s.isDiff);

    // KPIs
    const lotsActive = S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE').length;
    const expiringSoon = S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE' && this.days(l.expiry) <= 60).length;
    const lowCount = S.reagents.filter(r => needsReorder(this.onHand(r.id), r.min, r.kind)).length;
    const kpis = [
      { value: S.reagents.length, label: 'ชนิดน้ำยาทั้งหมด', color: 'var(--brand-700)', bg: 'var(--brand-50)', icon: I('Boxes', 'var(--brand-700)', 21) },
      { value: expiringSoon, label: 'Lot ใกล้หมดอายุ', color: 'var(--amber-700)', bg: 'var(--amber-100)', icon: I('CalendarClock', 'var(--amber-700)', 21) },
      { value: lowCount, label: 'ต่ำกว่าจุดสั่งซื้อ', color: 'var(--red-700)', bg: 'var(--red-100)', icon: I('TriangleAlert', 'var(--red-700)', 21) },
      { value: lotsActive, label: 'Lot คงคลัง', color: 'var(--green-700)', bg: 'var(--green-100)', icon: I('FlaskConical', 'var(--green-700)', 21) },
    ];
    const dashAlerts = alerts.slice(0, 5).map(a => ({ ...a, icon: I(a.kind === 'EXPIRY' ? 'CalendarClock' : 'TriangleAlert', a.fg, 17), onOpen: () => this.openDetail(a.rid) }));
    const dashLow = S.reagents.filter(r => needsReorder(this.onHand(r.id), r.min, r.kind)).map(rvm);
    const recent = S.txns.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6).map(t => {
      const r = S.reagents.find(x => x.id === t.rid); const l = S.lots.find(x => x.id === t.lotId); const m = this.txnMeta(t.type);
      return { name: r ? r.th : '—', lot: l ? l.lot : '—', by: t.by, typeLabel: m.label, fg: m.fg, bg: m.bg,
        qtyLabel: (t.qty > 0 ? '+' : '') + t.qty, qtyColor: t.qty > 0 ? 'var(--green-700)' : 'var(--accent-700)', at: t.at.slice(5) };
    });

    // inventory rows
    const q = S.search.trim().toLowerCase();
    let invRows = S.reagents.map(rvm).filter(r => {
      if (S.invTab === 'low' && !r.low) return false;
      if (S.invTab === 'expiring' && !r.expiring) return false;
      if (q && !(r.code.toLowerCase().includes(q) || r.th.toLowerCase().includes(q) || (r.en || '').toLowerCase().includes(q))) return false;
      return true;
    });
    const invTabs = [
      { value: 'all', label: 'ทั้งหมด', count: S.reagents.length },
      { value: 'low', label: 'ต่ำกว่าจุดสั่งซื้อ', count: lowCount },
      { value: 'expiring', label: 'ใกล้หมดอายุ', count: S.reagents.filter(r => { const e = this.earliest(r.id); return e != null && this.days(e) <= 60; }).length },
    ];

    // detail
    let detail = null;
    if (S.detailId != null) {
      const r = S.reagents.find(x => x.id === S.detailId);
      if (r) {
        const vm = rvm(r);
        const lots = S.lots.filter(l => l.rid === r.id).slice().sort((a, b) => a.expiry.localeCompare(b.expiry)).map((l, i) => {
          const d = this.days(l.expiry); const sc = this.sevCol(this.sev(d, crit)); const dep = l.qty === 0 || l.status === 'DEPLETED';
          const recvDate = recvDateOf(l.id);
          return { id: l.id, lot: l.lot, expiry: l.expiry, qty: l.qty, recv: l.recv, recvDate, loc: l.loc, qr: l.qr,
            dayLabel: dep ? 'หมดแล้ว' : this.dayLabel(d), dayColor: dep ? 'var(--text-tertiary)' : sc.fg,
            fefoBadge: (i === 0 && !dep) ? 'หมดอายุก่อน–เบิกก่อน ถัดไป' : '', statusLabel: dep ? 'หมด' : 'พร้อมใช้',
            statusFg: dep ? 'var(--slate-600)' : 'var(--green-700)', statusBg: dep ? 'var(--slate-100)' : 'var(--green-100)',
            onEdit: () => this.openEditLot(l.id), onDispose: () => this.openDisposeLot(r.id, l.id), onDelete: () => this.deleteLotReceive(l.id) };
        });
        detail = { ...vm, supplier: r.supplier, reorder: r.reorder, lots,
          onReceive: () => this.openReceive(r.id), onIssue: () => this.openIssue(r.id) };
      }
    }

    // alerts screen rows
    const alertRows = alerts.map(a => ({ ...a, icon: I(a.kind === 'EXPIRY' ? 'CalendarClock' : 'TriangleAlert', a.fg, 18),
      kindLabel: a.kind === 'EXPIRY' ? 'ใกล้หมดอายุ' : 'จุดสั่งซื้อซ้ำ', sevLabel: this.sevCol(a.sev).th,
      onAck: (rowEl) => this.setAlertStatus(a.key, 'acked', rowEl), onOpen: () => this.openDetail(a.rid) }));

    // audit rows
    const txnRows = S.txns.slice().sort((a, b) => b.at.localeCompare(a.at)).map(t => {
      const isDelete = t.type === 'DELETE';
      const r = S.reagents.find(x => x.id === t.rid); const l = S.lots.find(x => x.id === t.lotId); const m = this.txnMeta(t.type);
      const scanLabel = ({ MANUAL: 'พิมพ์ชื่อ', QR: 'QR code', BARCODE: 'บาร์โค้ด' })[t.scan] || t.scan;
      
      const name = isDelete ? (t.ref.split(' - ')[1] || '—') : (r ? r.th : '—');
      const code = isDelete ? (t.ref.split(' - ')[0] || '') : (r ? r.code : '');
      const lot = isDelete ? '—' : (l ? l.lot : '—');
      const qtyLabel = isDelete ? '—' : ((t.qty > 0 ? '+' : '') + t.qty + ' ' + (r ? r.unit : ''));
      const qtyColor = isDelete ? 'var(--text-secondary)' : (t.qty > 0 ? 'var(--green-700)' : 'var(--accent-700)');
      const ref = isDelete ? 'ลบข้อมูลและประวัติล็อต' : t.ref;

      return { id: t.id, rid: t.rid, name, code, lot, typeLabel: m.label, fg: m.fg, bg: m.bg,
        qtyLabel, qtyColor,
        scanLabel: isDelete ? '—' : scanLabel, ref, by: t.by, at: t.at, qty: t.qty, type: t.type, unit: r ? r.unit : '',
        onEdit: isDelete ? null : () => this.openEditTxn(t.id), onDelete: isDelete ? null : () => this.deleteTxn(t.id),
        onPrintSticker: (l && r) ? (t.type === 'RECEIVE' && t.qty > 0
          ? () => this.openPrintSticker({ ...l, recvDate: t.at.slice(0, 10) }, r, t.qty)
          : () => this.openPrintSticker({ ...l, recvDate: recvDateOf(l.id) }, r)) : null,
        // What this receipt's stickers are, for picking several at once.
        stickerJob: (l && r && t.type === 'RECEIVE' && t.qty > 0)
          ? { lot: { ...l, recvDate: t.at.slice(0, 10) }, reagent: r, count: stickerCount(t.qty) } : null };
    });

    // usage stats list
    const maxUsed = Math.max(...S.reagents.map(r => S.txns.filter(t => t.rid === r.id && t.type === 'ISSUE').reduce((sum, t) => sum + Math.abs(t.qty), 0)), 1);
    const usageList = S.reagents.map(r => {
      const totalIssued = S.txns.filter(t => t.rid === r.id && t.type === 'ISSUE').reduce((sum, t) => sum + Math.abs(t.qty), 0);
      return {
        id: r.id, code: r.code, th: r.th, en: r.en, cat: r.cat, unit: r.unit,
        used: totalIssued, onHand: this.onHand(r.id),
        percent: (totalIssued / maxUsed) * 100
      };
    }).sort((a, b) => b.used - a.used);

    // dashboard kpi calculations
    const cats = CATEGORY_CODES;
    const catStats = cats.map(c => {
      const cReagents = S.reagents.filter(r => r.cat === c);
      const rIds = cReagents.map(r => r.id);
      const types = cReagents.length;
      const stock = S.lots.filter(l => rIds.includes(l.rid) && l.qty > 0 && l.status === 'ACTIVE').reduce((sum, l) => sum + l.qty, 0);
      const issue = Math.abs(S.txns.filter(t => rIds.includes(t.rid) && t.type === 'ISSUE').reduce((sum, t) => sum + t.qty, 0));
      const total = stock + issue;
      const turnover = total > 0 ? Math.round((issue / total) * 100) : 0;
      return { cat: c, types, stock, issue, turnover };
    });

    // NOTE: the monthly chart and its insight lines are computed inside
    // Dashboard.jsx from real transactions. A hardcoded demo series used to sit
    // here as well; it was dead (Dashboard shadows these names) but it was also
    // the source of the invented Jan–Jun 2026 figures, so it is gone for good.
    const topCatObj = [...catStats].sort((a,b) => b.issue - a.issue)[0];
    const topCatLabel = categoryLabel(topCatObj.cat);
    const lowStockCount = S.reagents.filter(r => needsReorder(this.onHand(r.id), r.min, r.kind)).length;
    const insights = {
      topCatLabel,
      totalStock: S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE').reduce((sum, l) => sum + l.qty, 0),
      lowStockCount,
      totalReagents: S.reagents.length,
    };

    // modal forms
    const reagentOpts = S.reagents.map(r => ({ value: String(r.id), label: r.th }));
    const locOpts = ['ตู้เย็น A1', 'ตู้เย็น A2', 'ตู้แช่แข็ง F1', 'ชั้นวาง B2', 'ชั้นวาง C1'].map(x => ({ value: x, label: x }));
    const supplierOpts = ['i-med', 'Firmer', 'Med-one'].map(x => ({ value: x, label: x }));
    const scanOpts = [{ value: 'MANUAL', label: 'พิมพ์ชื่อ / เลือกเอง' }, { value: 'QR', label: 'สแกน QR code' }, { value: 'BARCODE', label: 'สแกนบาร์โค้ด' }];
    const plan = this.issuePlan();
    const issueReagent = S.reagents.find(r => r.id === +S.iform.rid);
    const issueOnHand = issueReagent ? this.onHand(issueReagent.id) : 0;

    return {
      setRoot: (el) => { this.rootRef = el; }, stop: (e) => e.stopPropagation(), ic, user: this.user,
      confirmData: S.confirmData, askConfirm: (t, m, c) => this.askConfirm(t, m, c),
      canAck: this.can('ack'),
      setAlertStatusBulk: (keys, status) => this.setAlertStatusBulk(keys, status),
      notAuthed: !S.role, onLogout: () => this.logout(), currentRoleLabel: this.user.role, canEditPerms: S.role === 'admin',
      loginForm: S.loginForm, lfUser: this.bindLF('username'), lfPass: this.bindLF('password'), loginError: S.loginForm.error, hasLoginError: !!S.loginForm.error, submitLogin: () => this.submitLogin(),
      // No demo/quick-login on a real system — credentials must be entered.
      demoAccounts: [],
      canAddUser: S.role === 'admin',
      usersList: S.users,
      openAddUser: () => this.setState({ modal: 'addUser' }),
      modalAddUser: S.modal === 'addUser',
      modalEditUser: S.modal === 'editUser',
      eform: S.eform || null,
      setEform: (f) => this.setState({ eform: f }),
      openEditUser: (u) => this.openEditUser(u),
      submitEditUser: () => this.submitEditUser(),
      // The หัวหน้าหมวดงาน: whose name and signature documents needing the
      // section head's sign-off carry. A title held by one account, not a role.
      sectionHead: (S.users || []).find(u => u.isSectionHead) || null,
      uform: S.uform,
      ufName: this.bindUf('name'),
      ufUsername: this.bindUf('username'),
      ufRole: this.bindUf('role'),
      ufPassword: this.bindUf('password'),
      submitAddUser: () => this.submitAddUser(),
      deleteUser: (username) => this.deleteUser(username),
      deleteReagent: (id) => this.deleteReagent(id),
      clearTxns: () => this.clearTxns(),
      txnsFullyLoaded: !!S.txnsFullyLoaded,
      loadingFullTxnHistory: !!S.loadingFullTxnHistory,
      loadFullTxnHistory: () => this.loadFullTxnHistory(),

      // Preparation-record screen. Rows are shaped here so the screen stays
      // presentational, matching how every other screen consumes `v`.
      stickerLogRows: (S.stickerLogs || []).map(r => ({
        id: r.id,
        kind: r.kind,
        kindLabel: STICKER_KIND_LABEL[r.kind] || r.kind,
        action: r.action,
        actionLabel: r.action === 'PRINT' ? 'สั่งพิมพ์' : 'ดาวน์โหลด',
        reagentName: r.reagent_name,
        lot: r.lot || '',
        subType: r.sub_type || '',
        prepDate: r.prep_date || '',
        expDate: r.exp_date || '',
        storageTemp: r.storage_temp || '',
        storageDuration: r.storage_duration || '',
        preparedBy: r.prepared_by || '',
        qty: r.qty || 1,
        by: r.by,
        at: r.at,
        // Provenance. Rows written before migration 0014 have no `source`
        // column value in memory yet on an old cached payload, and every one of
        // those was machine-written, so absence means AUTO.
        isManual: r.source === 'MANUAL',
        enteredBy: r.entered_by || '',
        enteredAt: r.entered_at || '',
        sourceNote: r.source_note || '',
      })),
      // Surfaced on the dashboard for admins only: a backup nobody takes is
      // indistinguishable from one that succeeded, until the day it matters.
      backupHealth: (() => {
        const h = S.health;
        if (!h || S.role !== 'admin') return null;
        if (!h.lastBackupAt) {
          return { level: 'warn', text: 'ยังไม่เคยสำรองข้อมูลระบบเลย — แนะนำให้สำรองและเก็บไฟล์ไว้อย่างน้อย 2 ที่' };
        }
        const days = Math.floor((Date.now() - new Date(h.lastBackupAt.replace(' ', 'T')).getTime()) / 86400000);
        if (days >= 7) {
          return { level: 'warn', text: `สำรองข้อมูลครั้งล่าสุดเมื่อ ${days} วันที่แล้ว (${h.lastBackupAt}) — แนะนำให้สำรองทุกสัปดาห์` };
        }
        return { level: 'ok', text: `สำรองข้อมูลล่าสุด ${h.lastBackupAt} โดย ${h.lastBackupBy || '—'}` };
      })(),
      errorsLast7Days: (S.health && S.role === 'admin') ? S.health.errorsLast7Days : 0,
      // Lots whose stored figures disagree with their own history (see
      // lotIntegrity in functions/api/system_events.js). Admins only.
      lotIntegrity: (S.health && S.role === 'admin' && Array.isArray(S.health.integrity)) ? S.health.integrity : [],
      modalSds: S.modal === 'sds',
      sdsData: S.sdsData || null,
      closeSds: () => this.closeSds(),
      openSds: (reagent) => this.openSds(reagent),
      sdsFolderUrl: (S.settings && S.settings.sds_folder_url) || '',
      stickerLogsFullyLoaded: !!S.stickerLogsFullyLoaded,
      loadingFullStickerLogs: !!S.loadingFullStickerLogs,
      loadFullStickerLogs: () => this.loadFullStickerLogs(),
      deleteStickerLog: (id) => this.deleteStickerLog(id),
      logSticker: (payload) => this.logSticker(payload),
      canBackfillStickerLog: this.can('manage'),
      addStickerLogBackfill: (payload) => this.addStickerLogBackfill(payload),
      onBackupDatabase: () => this.onBackupDatabase(),
      onRestoreDatabase: (e) => this.onRestoreDatabase(e),
      openPrintSticker: (lot, reagent) => this.openPrintSticker(lot, reagent),
      closePrintSticker: () => this.closePrintSticker(),
      modalPrintSticker: S.modal === 'printSticker',
      printLotData: S.printLotData,
      stickerBusy: !!S.stickerBusy,
      canReceive: this.can('receive'),
      downloadStickers: (jobs) => this.downloadStickers(jobs),
      roleCards: this.ROLES().map(r => ({ id: r.id, th: r.th, en: r.en, initials: r.initials, color: r.color, onLogin: () => this.login(r.id),
        permCount: this.PERM_LABELS().filter(p => this.state.perms[r.id][p.key]).length,
        summary: ({ admin: 'เข้าถึงและจัดการได้ทุกส่วนของระบบ รวมถึงการจัดการผู้ใช้และการตั้งค่า', supervisor: 'รับเข้า–เบิกจ่าย จัดการข้อมูลน้ำยา และรับทราบการแจ้งเตือน', technician: 'เบิกจ่ายแบบหมดอายุก่อน–เบิกก่อน ตัดจำหน่ายน้ำยา ดูคลัง และรับทราบการแจ้งเตือน', viewer: 'ดูข้อมูลคลังน้ำยาและประวัติได้อย่างเดียว' })[r.id] })),
      permRoles: this.ROLES().map(r => ({ th: r.th, color: r.color, current: r.id === S.role, headBg: r.id === S.role ? 'var(--brand-50)' : 'transparent', headFg: r.id === S.role ? 'var(--text-primary)' : 'var(--text-secondary)' })),
      permRows: this.PERM_LABELS().map(p => ({ label: p.label, cells: this.ROLES().map(r => { const ok = !!this.state.perms[r.id][p.key]; const edit = S.role === 'admin'; return { mark: this.icon(ok ? 'Check' : 'X', 18, ok ? 'var(--green-700)' : 'var(--text-tertiary)'), cellBg: r.id === S.role ? 'rgba(43,166,198,.09)' : 'transparent', cursor: edit ? 'pointer' : 'default', onToggle: edit ? (() => this.togglePerm(r.id, p.key)) : (() => {}) }; }) })),
      myRole: (() => { const id = S.role || this.ROLES()[0].id; const r = this.ROLES().find(x => x.id === id); const m = this.state.perms[id] || {}; return { th: r.th, en: r.en, initials: r.initials, color: r.color, grantCount: this.PERM_LABELS().filter(p => m[p.key]).length }; })(),
      nav: { dashBg: ns.dash.bg, dashFg: ns.dash.fg, dashIc: ns.dash.ic, invBg: ns.inv.bg, invFg: ns.inv.fg, invIc: ns.inv.ic,
        rlistBg: ns.rlist.bg, rlistFg: ns.rlist.fg, rlistIc: ns.rlist.ic,
        alBg: ns.al.bg, alFg: ns.al.fg, alIc: ns.al.ic, auBg: ns.au.bg, auFg: ns.au.fg, auIc: ns.au.ic, pmBg: ns.pm.bg, pmFg: ns.pm.fg, pmIc: ns.pm.ic,
        helpBg: ns.help.bg, helpFg: ns.help.fg, helpIc: ns.help.ic,
        scBg: ns.sc.bg, scFg: ns.sc.fg, scIc: ns.sc.ic,
        csBg: ns.cs.bg, csFg: ns.cs.fg, csIc: ns.cs.ic,
        slBg: ns.sl.bg, slFg: ns.sl.fg, slIc: ns.sl.ic, actBg: ns.act.bg, actFg: ns.act.fg, actIc: ns.act.ic,
        alertCount: alerts.filter(a => !a.isOrdered).length },
      go: { dashboard: () => this.nav('dashboard'), inventory: () => this.nav('inventory'), reagentLists: () => this.nav('reagent_lists'), alerts: () => this.nav('alerts'), audit: () => this.nav('audit'), perms: () => this.nav('perms'), help: () => this.nav('help'), stockCount: () => this.nav('stock_count'), createSticker: () => this.nav('create_sticker'), stickerLog: () => this.nav('sticker_log'), activity: () => this.nav('activity'),
        alertsLink: (e) => { e.preventDefault(); this.nav('alerts'); }, auditLink: (e) => { e.preventDefault(); this.nav('audit'); } },
      isDash: dn === 'dashboard', isInv: dn === 'inventory', isReagentLists: dn === 'reagent_lists', isAlerts: dn === 'alerts', isAudit: dn === 'audit', isPerms: dn === 'perms', isHelp: dn === 'help', isStockCount: dn === 'stock_count', isCreateSticker: dn === 'create_sticker', isStickerLog: dn === 'sticker_log', isActivity: dn === 'activity' && (S.role === 'admin' || S.role === 'supervisor'),
      canViewActivity: S.role === 'admin' || S.role === 'supervisor', fetchActivity: this.fetchActivity,
      // Fallback, not decoration: a view name with no entry here used to
      // throw inside renderVals, and a throw in renderVals takes the whole
      // app down to a blank screen with no way back except a reload. A
      // mistyped route should cost the user a wrong header, not their work.
      title: (titles[dn] || titles.dashboard)[0], subtitle: (titles[dn] || titles.dashboard)[1],
      openReceive: (rid) => this.openReceive(rid), openIssue: (rid) => this.openIssue(rid),
      openSignature: () => this.openSignature(),
      modalSignature: S.modal === 'signature',
      onSaveSignature: (sig) => this.onSaveSignature(sig),
      kpi: { total: S.reagents.length }, kpis, dashAlerts, dashLow, recent, usageList, catStats, insights, deadStockReagents, dynamicMinSuggestions,
      invRows, invTabs, invTab: S.invTab, setInvTab: (v) => this.setState({ invTab: v }),
      invAllRows: S.view === 'inventory' ? S.reagents.map(rvm) : [],
      search: S.search, onSearch: (e) => this.setState({ search: e.target.value }),
      hasInvRows: invRows.length > 0,
      detailOpen: detail != null, detail, closeDetail: () => this.closeDetail(),
      alertRows, hasAlerts: alertRows.length > 0, txnRows, reorderReportRows, acked: S.acked, setAlertStatus: (key, status) => this.setAlertStatus(key, status),
      modalReceive: S.modal === 'receive', modalIssue: S.modal === 'issue', closeModal: () => this.closeModal(),
      rf: S.rf, rfRid: this.bindRf('rid'), rfLot: this.bindRf('lot'), rfExpiry: this.bindRf('expiry'), rfQty: this.bindRf('qty'), rfSupplier: this.bindRf('supplier'), rfLoc: this.bindRf('loc'),
      reagentOpts, locOpts, supplierOpts, scanOpts, submitReceive: () => this.submitReceive(), saving: !!S.saving,
      iform: S.iform, ifRid: this.bindIf('rid'), ifQty: this.bindIf('qty'), ifScan: this.bindIf('scan'), ifRef: this.bindIf('ref'), ifSearchInput: this.bindIf('searchInput'), ifQrInput: this.bindIf('qrInput'), submitIssue: () => this.submitIssue(),
      scanQRCode: (code) => this.scanQRCode(code), unlinkLot: () => this.unlinkLot(), selectReagentForIssue: (rid) => this.selectReagentForIssue(rid),
      expiryOverview: [
        { label: 'หมดอายุแล้ว', detail: 'ตรวจสอบและแยกออกจากคลัง', tone: 'expired', count: S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE' && this.days(l.expiry) < 0).length },
        { label: 'ภายใน 60 วัน', detail: 'วางแผนใช้งานตาม FEFO', tone: 'soon', count: S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE' && this.days(l.expiry) >= 0 && this.days(l.expiry) <= 60).length },
        { label: 'มากกว่า 60 วัน', detail: 'ติดตามอายุล็อตอย่างต่อเนื่อง', tone: 'later', count: S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE' && this.days(l.expiry) > 60).length },
      ],
      activeLotsList: S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE').map(l => ({ ...l, recvDate: recvDateOf(l.id) })),
      openCountReceive: (o) => this.openCountReceive(o),
      // Any lot the code names, used-up ones included: a lot the system holds
      // at zero that turns up on the shelf is received back into itself.
      findLotByCode: (code) => {
        const c = String(code || '').trim().toLowerCase();
        const l = S.lots.find(x => (x.qr || '').toLowerCase() === c || String(x.lot).toLowerCase() === c);
        return l ? { rid: l.rid, lot: l.lot } : null;
      },
      stockCountList: S.lots.filter(l => l.qty > 0 && l.status === 'ACTIVE').map(l => {
        const r = S.reagents.find(x => x.id === l.rid);
        return {
          lotId: l.id,
          lot: l.lot,
          // StockCount's scanner matches on qr as well as lot. It was missing
          // here, so a scanned QR never matched and the fallback substring
          // search threw on undefined.toLowerCase().
          qr: l.qr || '',
          expiry: l.expiry,
          systemQty: l.qty,
          rid: l.rid,
          reagentName: r ? r.th : '—',
          unit: r ? r.unit : '',
          category: r ? r.cat : '',
          kind: (r && r.kind) || 'REAGENT',
        };
      // Grouped by kind (reagent, control, calibrator, consumable) so a count
      // can go one shelf type at a time, then by name, then one reagent's lots
      // together, soonest expiry first. In lot-id order a reagent's four lots
      // sat far apart, so a shelf count of every packet got typed against
      // whichever single row was found first.
      }).sort((a, b) => KIND_RANK(a.kind) - KIND_RANK(b.kind)
        || a.reagentName.localeCompare(b.reagentName, 'th', { numeric: true })
        || a.rid - b.rid || a.expiry.localeCompare(b.expiry) || a.lot.localeCompare(b.lot)),
      kindOptsForCount: KIND_OPTS,
      stockCountForm: S.stockCountForm || {},
      updateStockCountRow: (lotId, qty, reason) => this.updateStockCountRow(lotId, qty, reason),
      submitStockCount: () => this.submitStockCount(),
      reagentsList: S.reagents.map(r => {
        let subUnitName = '';
        let subUnitQty = null;
        let testsPerSubUnit = null;
        if (r.subUnit && r.subUnit.includes(':')) {
          const parts = r.subUnit.split(':');
          subUnitName = parts[0] || '';
          subUnitQty = parts[1] ? parseInt(parts[1], 10) : null;
          testsPerSubUnit = parts[2] ? parseInt(parts[2], 10) : null;
        } else {
          subUnitName = r.subUnit || '';
        }
        return { ...r, ...reagentImages(r), subUnit: subUnitName, subUnitQty, testsPerSubUnit };
      }),
      onIssueLot: (rid, lotId) => this.openIssueWithLot(rid, lotId),
      issuePlanRows: plan.rows, issueShort: plan.short, issueHasPlan: plan.rows.length > 0, issueOnHand, issueFirstLots: this.issueFirstLots(),
      issueReagentName: issueReagent ? issueReagent.th : '', issueUnit: issueReagent ? issueReagent.unit : '',
      
      // register reagent catalog
      modalRegister: S.modal === 'register',
      mform: S.mform,
      mfCode: this.bindMf('code'),
      mfTh: this.bindMf('th'),
      mfEn: this.bindMf('en'),
      mfCat: this.bindMf('cat'),
      mfUnit: this.bindMf('unit'),
      mfSubUnit: this.bindMf('subUnit'),
      mfSubUnitQty: this.bindMf('subUnitQty'),
      mfTestsPerSubUnit: this.bindMf('testsPerSubUnit'),
      mfTestsPerUnit: this.bindMf('testsPerUnit'),
      mfStorage: this.bindMf('storage'),
      mfMin: this.bindMf('min'),
      mfReorder: this.bindMf('reorder'),
      mfSupplier: this.bindMf('supplier'),
      mfInstrument: this.bindMf('instrument'), mfKind: this.bindMf('kind'),
      kindOpts: KIND_OPTS,
      // Analyzer names already in use, offered as suggestions so one machine is
      // not entered three ways ("Alinity c", "alinity C", "Alinity-c").
      instrumentOpts: [...new Set(S.reagents.map(r => (r.instrument || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
      mfImg: this.bindMf('img'),
      submitRegister: () => this.submitRegister(),
      submitEditReagent: () => this.submitEditReagent(),
      openRegister: () => this.openRegister(),
      openEditReagent: (rid) => this.openEditReagent(rid),
      editReagentId: S.editReagentId,
      role: S.role,
      canManage: this.can('manage'),
      canDispose: this.can('dispose'),
      // Lot-number correction during a count (see correctLotNumber).
      lotFixRequests: S.lotFixRequests || [],
      stickerQueue: S.stickerQueue || [],
      printStickerQueue: (items) => this.printStickerQueue(items),
      markStickerQueue: (ids, how) => this.markStickerQueue(ids, how),
      correctLotNumber: (o) => this.correctLotNumber(o),
      reportLotFix: (o) => this.reportLotFix(o),
      decideLotFix: (fix, d) => this.decideLotFix(fix, d),
      reagentLots: (rid) => S.lots.filter(l => l.rid === rid),
      // Lots, used-up ones included, one character from a code read off a
      // label, in the shape the count's rows use.
      findNearLots: (code) => nearLots(code, S.lots).map(l => {
        const r = S.reagents.find(x => x.id === l.rid);
        return { lotId: l.id, lot: l.lot, expiry: l.expiry, rid: l.rid, systemQty: l.qty, reagentName: r ? r.th : '—', unit: r ? r.unit : '', kind: (r && r.kind) || 'REAGENT' };
      }),
      updateReagentCategory: (id, cat) => this.updateReagentCategory(id, cat),

      openEditLot: (id) => this.openEditLot(id),
      deleteLotReceive: (id) => this.deleteLotReceive(id),
      modalEditLot: S.modal === 'editLot',
      elForm: S.elForm, elExpiry: this.bindElf('expiry'), elQty: this.bindElf('qty'), elLoc: this.bindElf('loc'),
      submitEditLot: () => this.submitEditLot(),
      editingLotData: (() => {
        const l = S.lots.find(x => x.id === S.editingLotId);
        if (!l) return null;
        const r = S.reagents.find(x => x.id === l.rid);
        return { lot: l.lot, reagentName: r ? r.th : '—', unit: r ? r.unit : '' };
      })(),

      // dispose lot
      openDisposeLot: (rid, lid) => this.openDisposeLot(rid, lid),
      modalDisposeLot: S.modal === 'disposeLot',
      dispForm: S.dispForm,
      dispQty: (qty) => this.dispQty(qty),
      dispReason: (r, isCustom) => this.dispReason(r, isCustom),
      submitDisposeLot: () => this.submitDisposeLot(),
      disposalLotData: (() => {
        const l = S.lots.find(x => x.id === S.disposalLotId);
        if (!l) return null;
        const r = S.reagents.find(x => x.id === l.rid);
        return { lot: l.lot, qty: l.qty, reagentName: r ? r.th : '—', unit: r ? r.unit : '' };
      })(),

      // edit transaction (correct qty/reference of a past receive/issue/adjust record)
      modalEditTxn: S.modal === 'editTxn',
      etForm: S.etForm, etQty: this.bindEtf('qty'), etRef: this.bindEtf('ref'),
      etLot: this.bindEtf('lot'), etExpiry: this.bindEtf('expiry'),
      submitEditTxn: () => this.submitEditTxn(),
      editingTxnData: (() => {
        const t = S.txns.find(x => x.id === S.editingTxnId);
        if (!t) return null;
        const r = S.reagents.find(x => x.id === t.rid);
        const l = S.lots.find(x => x.id === t.lotId);
        const m = this.txnMeta(t.type);
        return { reagentName: r ? r.th : '—', unit: r ? r.unit : '', lot: l ? l.lot : '—', typeLabel: m.label, type: t.type };
      })(),

      toast: S.toast, toastBg: S.toast ? (S.toast.kind === 'warn' ? '#5A4410' : 'var(--slate-900)') : '',
      showToast: (msg, kind) => this.showToast(msg, kind),
      api: (path, opts) => this.api(path, opts),
      sidebarOpen: S.sidebarOpen,
      theme: S.theme,
      toggleTheme: (e) => switchTheme(e, () => this.setState(s => {
        const theme = s.theme === 'light' ? 'dark' : 'light';
        // Private to this browser and this device on purpose — two people
        // sharing a bench terminal should not be changing each other's screen,
        // and it is a comfort setting, not lab data.
        try { localStorage.setItem('uiTheme', theme); } catch { /* private mode */ }
        return { theme };
      })),
      toggleSidebar: () => this.setState(s => ({ sidebarOpen: !s.sidebarOpen })),
      closeSidebar: () => this.setState({ sidebarOpen: false }),
    };
  }

  render() {
    const S = this.state;
    const v = this.renderVals();
    const { setRoot } = v;
    return (
<div ref={setRoot} className={`dark-theme${S.theme === 'light' ? ' theme-light' : ''}`} style={css(`display:flex; height:100vh; overflow:hidden; background:var(--surface-page); font-family:var(--font-body); color:var(--text-primary);`)}>
      {v.sidebarOpen && (
        <div className="sidebar-backdrop" data-exit="backdrop" onClick={v.closeSidebar} />
      )}
      <Sidebar v={v} />
      <Main v={v} />
      <DetailDrawer v={v} />
      <ReceiveModal v={v} />
      <IssueModal v={v} />
      <RegisterModal v={v} />
      <AddUserModal v={v} />
      <EditUserModal v={v} />
      <PrintStickerModal v={v} />
      <SdsModal v={v} />
      <EditLotModal v={v} />
      <EditTransactionModal v={v} />
      <DisposeLotModal v={v} />
      <SignatureModal v={v} />
      <Toast v={v} />
      <UpdateBanner />
      <Login v={v} />

      {/* Custom Confirm Dialog Overlay */}
      {v.confirmData && (
        <div className="ov-in" onClick={v.confirmData.onCancel} style={css(`position:fixed; inset:0; background:rgba(14,24,34,.72); z-index:250; display:grid; place-items:center; padding:24px; backdrop-filter:blur(3px);`)}>
          <div className="tt-in theme-light-scope confirm-card" onClick={(e) => e.stopPropagation()} style={css(`width:min(420px,94vw); background:#e0ecf0; border-radius:var(--radius-lg); box-shadow:var(--shadow-lg); border:2px solid #b2d1da; padding:20px; display:flex; flex-direction:column; gap:16px; color:#10222a; --surface-card:#e0ecf0; --text-primary:#10222a; --text-secondary:#2d444e; --slate-100:#b2d1da;`)}>
            <div style={css(`display:flex; align-items:flex-start; gap:14px;`)}>
              <span style={css(`width:40px; height:40px; border-radius:50%; background:rgba(194,66,42,0.12); color:#C2422A; display:grid; place-items:center; flex-shrink:0; font-size:20px;`)}>
                ⚠️
              </span>
              <div style={css(`flex:1; min-width:0;`)}>
                <h3 style={css(`font:var(--fw-bold) var(--text-base)/1.3 var(--font-body); color:var(--text-primary); margin:0;`)}>
                  {v.confirmData.title}
                </h3>
                <p style={css(`font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary); margin:8px 0 0; white-space:pre-line;`)}>
                  {v.confirmData.message}
                </p>
              </div>
            </div>
            <div style={css(`display:flex; justify-content:flex-end; flex-wrap:wrap; gap:10px; border-top:1px solid #b2d1da; padding-top:14px;`)}>
              <button 
                onClick={v.confirmData.onCancel}
                style={css(`padding:8px 16px; border-radius:var(--radius-md); border:1px solid #b2d1da; background:#fff; color:var(--text-secondary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e0ecf0'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
              >
                ยกเลิก
              </button>
              {v.confirmData.onAlt && (
                <button
                  onClick={v.confirmData.onAlt}
                  style={css(`padding:8px 16px; border-radius:var(--radius-md); border:1px solid #2d444e; background:#fff; color:#10222a; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body);`)}
                >
                  {v.confirmData.altLabel}
                </button>
              )}
              <button 
                onClick={v.confirmData.onConfirm}
                style={css(`padding:8px 16px; border-radius:var(--radius-md); border:none; background:#C2422A; color:#fff; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); box-shadow:0 4px 12px rgba(194,66,42,0.3); transition:all var(--dur-fast);`)}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(194,66,42,0.45)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(194,66,42,0.3)'; }}
              >
                {v.confirmData.confirmLabel || 'ยืนยันทำรายการ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Idle Session Warning Overlay */}
      {S.idleCountdown !== null && (
        <div className="ov-in" style={css(`position:fixed; inset:0; background:rgba(14,24,34,.75); z-index:300; display:grid; place-items:center; padding:24px; backdrop-filter:blur(3px);`)}>
          <div className="tt-in theme-light-scope confirm-card" style={css(`width:min(440px,94vw); background:#e0ecf0; border-radius:var(--radius-lg); box-shadow:var(--shadow-lg); border:2px solid #b2d1da; padding:24px; display:flex; flex-direction:column; gap:20px; color:#10222a; --surface-card:#e0ecf0; --text-primary:#10222a; --text-secondary:#2d444e; --slate-100:#b2d1da;`)}>
            <div style={css(`display:flex; align-items:flex-start; gap:16px;`)}>
              <span style={css(`width:48px; height:48px; border-radius:50%; background:rgba(217,119,6,0.12); color:#d97706; display:grid; place-items:center; flex-shrink:0; font-size:24px;`)}>
                ⏰
              </span>
              <div style={css(`flex:1; min-width:0;`)}>
                <h3 style={css(`font:var(--fw-bold) var(--text-md)/1.3 var(--font-display); color:var(--text-primary); margin:0;`)}>
                  ระบบกำลังจะออกจากระบบอัตโนมัติ
                </h3>
                <p style={css(`font:var(--text-xs)/1.5 var(--font-body); color:var(--text-secondary); margin:8px 0 0;`)}>
                  ตรวจพบว่าไม่มีการเคลื่อนไหวหน้าจอเป็นเวลานานเกิน 20 นาที ระบบจะออกจากระบบเพื่อความปลอดภัยภายในอีก <strong style={css(`color:#d97706; font-size:14px; font-family:var(--font-mono);`)}>{S.idleCountdown}</strong> วินาที
                </p>
              </div>
            </div>
            <div style={css(`display:flex; justify-content:flex-end; gap:10px; border-top:1px solid #b2d1da; padding-top:14px;`)}>
              <button 
                onClick={() => this.logout()}
                style={css(`padding:9px 18px; border-radius:var(--radius-md); border:1px solid #b2d1da; background:#fff; color:var(--text-secondary); cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); transition:all var(--dur-fast);`)}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e0ecf0'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
              >
                ออกจากระบบเลย
              </button>
              <button 
                onClick={() => {
                  this._lastActive = Date.now();
                  this.setState({ idleCountdown: null });
                }}
                style={css(`padding:9px 18px; border-radius:var(--radius-md); border:none; background:var(--brand-700); color:#fff; cursor:pointer; font:var(--fw-semibold) var(--text-xs)/1 var(--font-body); box-shadow:var(--glow-brand-soft); transition:all var(--dur-fast);`)}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; }}
              >
                ทำงานต่อ (Resume)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    );
  }
}

export default App;
