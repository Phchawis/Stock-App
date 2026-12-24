// Pure domain rules for the reagent store.
//
// These used to live as methods on the App component, which meant the only way
// to check them was to click through the UI — and that is exactly how a set of
// quiet arithmetic bugs survived (a flipped sign that doubled a stock
// adjustment, a `recv` total that stopped tracking its lot, an expiry countdown
// measured from a hardcoded date). Nothing here touches React, the network or
// the clock unless a date is handed in, so every rule below is directly
// testable, and App.jsx keeps one implementation instead of its own copy.

export const SEVERITY = { CRITICAL: 'critical', WARNING: 'warning', OK: 'ok' };

// Expiry thresholds in days. Shared so a lot can never read "วิกฤต" on one
// screen and "เฝ้าระวัง" on another — they diverged once already.
export const CRITICAL_DAYS = 15;
export const WARNING_DAYS = 60;

/** Whole days from `today` until `expiry` ('YYYY-MM-DD'). Negative = expired. */
export function daysUntil(expiry, today = new Date()) {
  if (!expiry) return null;
  const end = new Date(expiry + 'T00:00:00');
  if (Number.isNaN(end.getTime())) return null;
  // Compare midnight to midnight so the answer matches a wall calendar rather
  // than shifting with the time of day the question is asked.
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  return Math.round((end - start) / 86400000);
}

export function severityOf(days) {
  if (days == null) return SEVERITY.OK;
  if (days <= CRITICAL_DAYS) return SEVERITY.CRITICAL;
  if (days <= WARNING_DAYS) return SEVERITY.WARNING;
  return SEVERITY.OK;
}

export function dayLabel(days) {
  if (days == null) return '—';
  if (days < 0) return 'หมดอายุแล้ว';
  if (days === 0) return 'หมดอายุวันนี้';
  return 'เหลือ ' + days + ' วัน';
}

/** Lots of one reagent that can actually be dispensed right now. */
export function activeLots(lots, rid) {
  return lots.filter((l) => l.rid === rid && l.qty > 0 && l.status === 'ACTIVE');
}

export function onHand(lots, rid) {
  return activeLots(lots, rid).reduce((sum, l) => sum + l.qty, 0);
}

// Kinds whose last issued unit is still in use in the working fridge, so
// stock sitting exactly at the minimum is not a shortage yet.
const AT_MIN_IS_ENOUGH = new Set(['CONTROL', 'CALIBRATOR']);

/**
 * Whether a reagent needs ordering. Reagents and consumables: at or below the
 * minimum. Controls and calibrators: only *below* it — at exactly the minimum
 * (1/1) the vial last issued is still being used from the working fridge.
 * Out of stock always counts, even with a minimum of 0. Every low-stock check
 * (alerts, reorder report, dashboard, lists) uses this.
 */
export function needsReorder(onHandQty, min, kind) {
  const m = +min || 0;
  if (onHandQty <= 0) return true;
  return AT_MIN_IS_ENOUGH.has(kind) ? onHandQty < m : onHandQty <= m;
}

/** Expiry date of the lot that should be dispensed next, or null. */
export function earliestExpiry(lots, rid) {
  const dates = activeLots(lots, rid).map((l) => l.expiry).sort();
  return dates[0] || null;
}

/**
 * FEFO allocation: consume the soonest-expiring lots first.
 *
 * Returns { rows, shortBy } — `shortBy` is how much could NOT be covered, so
 * callers decide whether a partial plan is worth showing. Ties on expiry fall
 * back to lot id so the plan is deterministic; without that, two calls could
 * order the same stock differently and the preview would not match the result.
 */
export function planFefo(lots, rid, wanted) {
  const qty = Number(wanted);
  if (!Number.isFinite(qty) || qty <= 0) return { rows: [], shortBy: 0 };

  const queue = activeLots(lots, rid).slice().sort((a, b) => {
    if (a.expiry !== b.expiry) return a.expiry < b.expiry ? -1 : 1;
    return a.id - b.id;
  });

  const rows = [];
  let remaining = qty;
  for (const lot of queue) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, lot.qty);
    rows.push({ lotId: lot.id, lot: lot.lot, expiry: lot.expiry, take, after: lot.qty - take });
    remaining -= take;
  }
  return { rows, shortBy: remaining };
}

// Items any lot of which may be issued, in any order. They are not
// chemicals, and where the box carries no expiry date the one on file is a
// rough guess typed at receiving, which says nothing about which lot is older. Reagent ids, so a rename is safe.
export const ANY_LOT_ORDER = new Set([
  131, // Sample Cup
  136, // Reaction Vessels (tube RV)
  146, // Glass Slide
  147, // Ribbon
  155, // Cuvette SUC 400A
]);

/**
 * Lots that must be used up before `lot` may be issued: same reagent, still in
 * stock, expiring sooner. Soonest first; empty means `lot` is fine to issue.
 *
 * A lot already past its expiry is left out. It has to be written off, and
 * must never be what the app sends someone to go and use. Items in
 * ANY_LOT_ORDER are never held back.
 *
 * `today` is 'YYYY-MM-DD'. The issue form and /api/issue both use this.
 */
export function lotsToIssueFirst(lots, lot, today) {
  if (ANY_LOT_ORDER.has(+lot.rid)) return [];
  return activeLots(lots, lot.rid)
    .filter((l) => l.id !== lot.id && l.expiry >= today && l.expiry < lot.expiry)
    .sort((a, b) => (a.expiry !== b.expiry ? (a.expiry < b.expiry ? -1 : 1) : a.id - b.id));
}

/**
 * The stored quantity for a movement. RECEIVE adds, ISSUE and DISPOSE subtract,
 * and an ADJUST keeps whichever direction it was recorded with.
 *
 * Editing a past movement only ever shows its magnitude, so the direction has
 * to be restored on save. Losing it flips the sign, and the server then applies
 * twice the intended delta — a disposal of 5 silently *added* 10 back to stock.
 */
export function signedQuantity(type, magnitude, originalQty = 0) {
  const size = Math.abs(Number(magnitude) || 0);
  const outbound = type === 'ISSUE' || type === 'DISPOSE' || (type === 'ADJUST' && originalQty < 0);
  return outbound ? -size : size;
}

/**
 * Invariants every lot row must satisfy. Returns a list of human-readable
 * violations (empty means valid) so the same rules can back a test, an import
 * check and a data-repair report.
 */
export function lotViolations(lot) {
  const bad = [];
  if (lot.qty < 0) bad.push(`คงเหลือติดลบ (${lot.qty})`);
  if (lot.recv < 0) bad.push(`ยอดรับสะสมติดลบ (${lot.recv})`);
  if (lot.qty > lot.recv) bad.push(`คงเหลือ (${lot.qty}) มากกว่ายอดรับสะสม (${lot.recv})`);
  if (lot.qty === 0 && lot.status === 'ACTIVE') bad.push('คงเหลือ 0 แต่สถานะยัง ACTIVE');
  if (lot.qty > 0 && lot.status === 'DEPLETED') bad.push(`คงเหลือ ${lot.qty} แต่สถานะเป็น DEPLETED`);
  return bad;
}

/** Status a lot should carry for a given balance. */
export function statusFor(qty) {
  return qty <= 0 ? 'DEPLETED' : 'ACTIVE';
}

/**
 * Tests in one main unit (one Box, one Kit), or null when the system does not
 * know.
 *
 * Only two shapes of registration carry a real test count:
 *   subUnit "Cassette:2:100"  → 2 × 100 = 200 tests per main unit
 *   no sub-unit, testsPerUnit → that figure
 *
 * A sub-unit registered without tests ("Bottle:2:") is the trap. The
 * registration form stores the sub-unit COUNT in testsPerUnit for those, so
 * reading that field as tests would report a box of two wash bottles as
 * "2 tests" — wash solutions, diluents and controls all register this way.
 */
export function testsPerMainUnit(reagent) {
  const sub = String((reagent && reagent.subUnit) || '').trim();
  if (sub.includes(':')) {
    const [, qty, tps] = sub.split(':');
    const q = parseInt(qty, 10), t = parseInt(tps, 10);
    return q > 0 && t > 0 ? q * t : null;
  }
  if (sub) return null; // legacy free-text sub-unit: no count to multiply by
  const n = Number(reagent && reagent.testsPerUnit);
  return n > 0 ? n : null;
}

/**
 * How many lot stickers a receipt of `mainQty` main units needs: one per main
 * unit (box), not per bottle inside it — the lab labels the box.
 */
export function stickerCount(mainQty) {
  const q = Math.floor(Number(mainQty));
  return q > 0 ? q : 0;
}

/**
 * The Common Era date a Buddhist-era expiry was meant to be, or null when the
 * date is fine. Chrome in Thai shows date fields in พ.ศ., so 2570-04-18 gets
 * typed for 2027-04-18; stored as is, the lot never nears expiry, FEFO puts it
 * last, and its sticker prints EXP 2570. No reagent expires after 2400 CE.
 */
export function buddhistYearFix(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
  if (!m) return null;
  const y = +m[1];
  return y >= 2400 ? `${y - 543}-${m[2]}-${m[3]}` : null;
}

/**
 * What to stop or question before a receipt is saved. `lots` are the
 * reagent's existing lots. Returns { block, warnings }: `block` is a reason
 * the receipt must not go in; `warnings` need a person to confirm.
 *
 * - Expired on arrival is refused (WI-09-157-07-006 §7.2.2).
 * - Expiring within `critDays` is allowed, with a question.
 * - A lot number the reagent already has merges into that lot and moves its
 *   expiry to the one typed; when the two differ, one of them is a typo.
 * - A lot number shorter or longer than every earlier lot of the reagent is
 *   usually a digit dropped or doubled: replaying the receipts on record, 10 of
 *   the 12 it would have queried were typos (6941UQ12 beside 69414UQ12,
 *   202641942 beside 2026010638); the other two were deliberate suffixes.
 */
export function receiveWarnings({ lot, expiry }, lots = [], { today = new Date(), critDays = 30, checkLotShape = true } = {}) {
  const warnings = [];
  const d = daysUntil(expiry, today);
  if (d !== null && d < 0) {
    return { block: `น้ำยาหมดอายุแล้ว (${expiry}) ไม่รับเข้าคลังตามเกณฑ์การปฏิเสธการรับน้ำยา`, warnings };
  }
  if (d !== null && d <= critDays) warnings.push(`วันหมดอายุ ${expiry} เหลืออีก ${d} วัน`);

  const name = String(lot || '').trim();
  const same = lots.find(l => l.lot === name);
  if (same && same.expiry !== expiry) {
    warnings.push(`Lot ${name} มีอยู่แล้ว วันหมดอายุเดิม ${same.expiry} จะถูกเปลี่ยนเป็น ${expiry}`);
  }
  const others = lots.filter(l => l.lot !== name).map(l => String(l.lot).length);
  if (checkLotShape && !same && others.length >= 2) {
    const lo = Math.min(...others), hi = Math.max(...others);
    if (name.length < lo || name.length > hi) {
      warnings.push(`เลข Lot ${name} ยาว ${name.length} ตัว แต่ Lot ก่อนหน้าของน้ำยานี้ยาว ${lo === hi ? lo : `${lo}–${hi}`} ตัว`);
    }
  }
  return { block: null, warnings };
}

// Edit distance, capped: anything over `max` comes back as max + 1.
function editDistance(a, b, max = 1) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * An existing lot of the reagent that the typed lot number is probably meant
 * to be: same expiry, and a lot number one character away (one dropped,
 * added or changed). A receipt typed as 8441UD00 beside 84441UD00 with the
 * same expiry otherwise creates a second lot for one manufacturer batch; 24
 * pairs like that were on record when this was added. Some pairs are real
 * consecutive lots (2026030854 / 2026030856), so this asks, never decides.
 */
export function similarLot({ lot, expiry }, lots = []) {
  const name = String(lot || '').trim().toUpperCase();
  if (!name || lots.some(l => String(l.lot).toUpperCase() === name)) return null;
  return lots.find(l => l.expiry === expiry && editDistance(String(l.lot).toUpperCase(), name) <= 1) || null;
}

/**
 * Lots whose number is one character from `code` (dropped, added or
 * changed, any case), not counting an exact match. Used when a lot number
 * read off a label isn't in the system: a near one is usually that lot,
 * recorded wrong.
 */
export function nearLots(code, lots = []) {
  const name = String(code || '').trim().replace(/^QR-/i, '').toUpperCase();
  if (name.length < 4) return [];
  return lots.filter(l => {
    const n = String(l.lot).toUpperCase();
    return n !== name && editDistance(n, name) <= 1;
  });
}
