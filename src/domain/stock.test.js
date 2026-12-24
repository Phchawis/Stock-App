import { describe, it, expect } from 'vitest';
import {
  daysUntil, severityOf, dayLabel, activeLots, onHand, earliestExpiry,
  planFefo, signedQuantity, lotViolations, statusFor, SEVERITY, testsPerMainUnit, stickerCount, buddhistYearFix, receiveWarnings, similarLot, nearLots, needsReorder, lotsToIssueFirst,
} from './stock.js';

describe('lotsToIssueFirst', () => {
  const L = (id, expiry, qty = 1, rid = 1, status = 'ACTIVE') => ({ id, rid, lot: `L${id}`, expiry, qty, status });
  const today = '2026-12-24';
  const later = L(9, '2027-07-05');
  const ids = (lots) => lotsToIssueFirst(lots, later, today).map((l) => l.id);
  it('names every sooner-expiring lot still in stock, soonest first', () => {
    expect(ids([later, L(1, '2027-05-01'), L(2, '2027-04-03')])).toEqual([2, 1]);
  });
  it('lets the soonest lot through, and equal expiry dates in any order', () => {
    expect(ids([later, L(1, '2027-09-01'), L(2, '2027-07-05')])).toEqual([]);
  });
  it('ignores used-up lots and other reagents', () => {
    expect(ids([later, L(1, '2027-04-03', 0, 1, 'DEPLETED'), L(2, '2027-04-03', 5, 2)])).toEqual([]);
  });
  it('lets Sample Cup, Reaction Vessels, Glass Slide, Ribbon and Cuvette go in any order, and nothing else', () => {
    const blocked = (rid) => lotsToIssueFirst([L(9, '2028-02-01', 1, rid), L(1, '2028-01-01', 1, rid)], L(9, '2028-02-01', 1, rid), today).length;
    expect([131, 136, 146, 147, 155].map(blocked)).toEqual([0, 0, 0, 0, 0]);
    expect([130, 132, 145, 148, 154].map(blocked)).toEqual([1, 1, 1, 1, 1]);
  });
  it('never asks for a lot that is already expired, but does on its last day', () => {
    expect(ids([later, L(1, '2026-12-23')])).toEqual([]);
    expect(ids([later, L(1, '2026-12-24')])).toEqual([1]);
  });
});

describe('needsReorder', () => {
  it('controls and calibrators at exactly the minimum do not ask for an order', () => {
    expect(needsReorder(1, 1, 'CONTROL')).toBe(false);
    expect(needsReorder(1, 1, 'CALIBRATOR')).toBe(false);
    expect(needsReorder(2, 2, 'CALIBRATOR')).toBe(false);
  });
  it('controls and calibrators ask once below the minimum', () => {
    expect(needsReorder(1, 2, 'CONTROL')).toBe(true);
    expect(needsReorder(0, 1, 'CALIBRATOR')).toBe(true);
  });
  it('reagents and consumables still ask at the minimum', () => {
    expect(needsReorder(1, 1, 'REAGENT')).toBe(true);
    expect(needsReorder(2, 2, 'REAGENT')).toBe(true);
    expect(needsReorder(1, 1, 'CONSUMABLE')).toBe(true);
    expect(needsReorder(1, 1)).toBe(true);
  });
  it('treats running out as a reorder even with no minimum set', () => {
    expect(needsReorder(0, 0, 'REAGENT')).toBe(true);
    expect(needsReorder(0, 0, 'CONTROL')).toBe(true);
    expect(needsReorder(0, undefined)).toBe(true);
    expect(needsReorder(3, 0, 'REAGENT')).toBe(false);
  });
  it('is quiet above the minimum', () => {
    expect(needsReorder(5, 2, 'REAGENT')).toBe(false);
    expect(needsReorder(5, 2, 'CONTROL')).toBe(false);
  });
});

// Fixed reference date so these assertions mean the same thing next year.
const TODAY = new Date('2026-08-15T09:30:00');

const lot = (over = {}) => ({
  id: 1, rid: 10, lot: 'L1', expiry: '2027-01-01',
  recv: 10, qty: 10, loc: 'ตู้เย็น A', status: 'ACTIVE', ...over,
});

describe('daysUntil', () => {
  it('counts whole days to expiry', () => {
    expect(daysUntil('2026-08-20', TODAY)).toBe(5);
  });

  it('is negative once expired', () => {
    expect(daysUntil('2026-08-10', TODAY)).toBe(-5);
  });

  it('is 0 on the expiry date itself', () => {
    expect(daysUntil('2026-08-15', TODAY)).toBe(0);
  });

  it('ignores the time of day it is asked', () => {
    const morning = daysUntil('2026-09-01', new Date('2026-08-15T00:05:00'));
    const night = daysUntil('2026-09-01', new Date('2026-08-15T23:55:00'));
    expect(morning).toBe(night);
  });

  it('returns null for a missing or unparseable date', () => {
    expect(daysUntil('', TODAY)).toBeNull();
    expect(daysUntil('not-a-date', TODAY)).toBeNull();
  });

  // Regression: the reagent list measured expiry from a hardcoded 2026-06-29,
  // so an already-expired lot displayed as "เหลือ 11 วัน" in green.
  it('does not measure from a fixed date (expired reads as expired)', () => {
    expect(daysUntil('2026-07-10', new Date('2026-07-29T12:00:00'))).toBeLessThan(0);
  });
});

describe('severityOf', () => {
  it.each([
    [-3, SEVERITY.CRITICAL],
    [0, SEVERITY.CRITICAL],
    [15, SEVERITY.CRITICAL],
    [16, SEVERITY.WARNING],
    [60, SEVERITY.WARNING],
    [61, SEVERITY.OK],
  ])('%i days -> %s', (days, expected) => {
    expect(severityOf(days)).toBe(expected);
  });

  it('treats an unknown date as ok rather than crying wolf', () => {
    expect(severityOf(null)).toBe(SEVERITY.OK);
  });
});

describe('dayLabel', () => {
  it('reads naturally either side of the expiry date', () => {
    expect(dayLabel(-1)).toBe('หมดอายุแล้ว');
    expect(dayLabel(0)).toBe('หมดอายุวันนี้');
    expect(dayLabel(7)).toBe('เหลือ 7 วัน');
  });
});

describe('stock rollups', () => {
  const lots = [
    lot({ id: 1, rid: 10, qty: 4, expiry: '2027-03-01' }),
    lot({ id: 2, rid: 10, qty: 6, expiry: '2026-12-01' }),
    lot({ id: 3, rid: 10, qty: 0, status: 'DEPLETED', expiry: '2026-01-01' }),
    lot({ id: 4, rid: 99, qty: 5, expiry: '2026-02-01' }),
  ];

  it('counts only dispensable lots of the requested reagent', () => {
    expect(activeLots(lots, 10).map(l => l.id)).toEqual([1, 2]);
  });

  it('sums on-hand across those lots', () => {
    expect(onHand(lots, 10)).toBe(10);
  });

  it('ignores depleted stock when reporting the next expiry', () => {
    // The 2026-01-01 lot is empty, so it must not be reported as expiring next.
    expect(earliestExpiry(lots, 10)).toBe('2026-12-01');
  });

  it('reports nothing for a reagent with no stock', () => {
    expect(onHand(lots, 12345)).toBe(0);
    expect(earliestExpiry(lots, 12345)).toBeNull();
  });
});

describe('planFefo', () => {
  const lots = [
    lot({ id: 1, rid: 10, qty: 3, expiry: '2027-05-01' }),
    lot({ id: 2, rid: 10, qty: 2, expiry: '2026-09-01' }), // expires soonest
    lot({ id: 3, rid: 10, qty: 5, expiry: '2026-12-01' }),
  ];

  it('takes the soonest-expiring lot first', () => {
    expect(planFefo(lots, 10, 2).rows).toEqual([
      { lotId: 2, lot: 'L1', expiry: '2026-09-01', take: 2, after: 0 },
    ]);
  });

  it('walks forward through lots in expiry order', () => {
    const { rows, shortBy } = planFefo(lots, 10, 6);
    expect(rows.map(r => [r.lotId, r.take])).toEqual([[2, 2], [3, 4]]);
    expect(shortBy).toBe(0);
  });

  it('never allocates more than a lot holds', () => {
    const { rows } = planFefo(lots, 10, 100);
    for (const r of rows) expect(r.after).toBeGreaterThanOrEqual(0);
  });

  it('reports the shortfall instead of over-promising', () => {
    const { rows, shortBy } = planFefo(lots, 10, 12);
    expect(rows.reduce((s, r) => s + r.take, 0)).toBe(10);
    expect(shortBy).toBe(2);
  });

  it('conserves quantity: taken + remaining always equals the original', () => {
    const { rows } = planFefo(lots, 10, 7);
    for (const r of rows) {
      const source = lots.find(l => l.id === r.lotId);
      expect(r.take + r.after).toBe(source.qty);
    }
  });

  it('is deterministic when two lots share an expiry date', () => {
    const tied = [
      lot({ id: 7, rid: 10, qty: 1, expiry: '2026-09-01' }),
      lot({ id: 4, rid: 10, qty: 1, expiry: '2026-09-01' }),
    ];
    expect(planFefo(tied, 10, 2).rows.map(r => r.lotId)).toEqual([4, 7]);
    expect(planFefo(tied.slice().reverse(), 10, 2).rows.map(r => r.lotId)).toEqual([4, 7]);
  });

  it('refuses nonsense quantities', () => {
    expect(planFefo(lots, 10, 0).rows).toEqual([]);
    expect(planFefo(lots, 10, -5).rows).toEqual([]);
    expect(planFefo(lots, 10, 'abc').rows).toEqual([]);
  });
});

describe('signedQuantity', () => {
  it('keeps a receipt positive', () => {
    expect(signedQuantity('RECEIVE', 5)).toBe(5);
  });

  it('makes issues and disposals negative', () => {
    expect(signedQuantity('ISSUE', 5)).toBe(-5);
    expect(signedQuantity('DISPOSE', 5)).toBe(-5);
  });

  // Regression: editing a disposal re-saved it as +5, so the server applied a
  // delta of +10 and stock grew by ten units that were physically destroyed.
  it('keeps a disposal negative when its magnitude is edited', () => {
    expect(signedQuantity('DISPOSE', 5, -5)).toBe(-5);
  });

  it('preserves the direction an adjustment was recorded with', () => {
    expect(signedQuantity('ADJUST', 3, -3)).toBe(-3);
    expect(signedQuantity('ADJUST', 3, 3)).toBe(3);
  });

  it('ignores a sign supplied by the caller and trusts the type', () => {
    expect(signedQuantity('ISSUE', -5)).toBe(-5);
    expect(signedQuantity('RECEIVE', -5)).toBe(5);
  });
});

describe('lotViolations', () => {
  it('accepts a healthy lot', () => {
    expect(lotViolations(lot())).toEqual([]);
  });

  it('rejects negative stock', () => {
    expect(lotViolations(lot({ qty: -1 })).join()).toMatch(/ติดลบ/);
  });

  // Regression: correcting a receipt from 10 to 4 left `recv` at 10, so
  // "clear all history" (which resets qty = recv) restored the wrong balance.
  it('rejects a balance larger than the total ever received', () => {
    expect(lotViolations(lot({ qty: 12, recv: 10 })).join()).toMatch(/มากกว่ายอดรับสะสม/);
  });

  it('rejects a status that disagrees with the balance', () => {
    expect(lotViolations(lot({ qty: 0, status: 'ACTIVE' }))).toHaveLength(1);
    expect(lotViolations(lot({ qty: 5, status: 'DEPLETED' }))).toHaveLength(1);
  });

  it('accepts a properly depleted lot', () => {
    expect(lotViolations(lot({ qty: 0, status: 'DEPLETED' }))).toEqual([]);
  });
});

describe('statusFor', () => {
  it('marks an empty lot depleted and a stocked lot active', () => {
    expect(statusFor(0)).toBe('DEPLETED');
    expect(statusFor(3)).toBe('ACTIVE');
  });
});

describe('testsPerMainUnit', () => {
  it('multiplies sub-units by tests per sub-unit', () => {
    expect(testsPerMainUnit({ subUnit: 'Cassette:2:100', testsPerUnit: 200 })).toBe(200);
    expect(testsPerMainUnit({ subUnit: 'Cassette:1:400', testsPerUnit: 400 })).toBe(400);
  });
  it('does not read a sub-unit count as tests', () => {
    // How the form saves a box of two wash bottles: the 2 in testsPerUnit is bottles.
    expect(testsPerMainUnit({ subUnit: 'Bottle:2:', testsPerUnit: 2 })).toBeNull();
  });
  it('uses testsPerUnit when there is no sub-unit', () => {
    expect(testsPerMainUnit({ subUnit: '', testsPerUnit: 100 })).toBe(100);
    expect(testsPerMainUnit({ subUnit: null, testsPerUnit: '50' })).toBe(50);
  });
  it('is null when nothing is known', () => {
    expect(testsPerMainUnit({ subUnit: '', testsPerUnit: null })).toBeNull();
    expect(testsPerMainUnit({ subUnit: 'Vial', testsPerUnit: 10 })).toBeNull();
    expect(testsPerMainUnit({})).toBeNull();
  });
});

describe('stickerCount', () => {
  it('gives one sticker per main unit, whatever is inside it', () => {
    expect(stickerCount(2)).toBe(2);
    expect(stickerCount('3')).toBe(3);
    expect(stickerCount(2.7)).toBe(2);
  });
  it('is 0 for nothing received', () => {
    expect(stickerCount(0)).toBe(0);
    expect(stickerCount(-2)).toBe(0);
    expect(stickerCount(undefined)).toBe(0);
  });
});


describe('buddhistYearFix', () => {
  it('turns a Buddhist-era year into the Common Era date', () => {
    expect(buddhistYearFix('2570-04-18')).toBe('2027-04-18');
    expect(buddhistYearFix('2571-09-14')).toBe('2028-09-14');
  });
  it('leaves a Common Era date alone', () => {
    expect(buddhistYearFix('2027-04-18')).toBeNull();
    expect(buddhistYearFix('2399-12-31')).toBeNull();
  });
  it('ignores anything that is not a date', () => {
    expect(buddhistYearFix('')).toBeNull();
    expect(buddhistYearFix(undefined)).toBeNull();
    expect(buddhistYearFix('18/04/2570')).toBeNull();
  });
});

describe('receiveWarnings', () => {
  const today = new Date('2026-11-05T09:00:00');
  const lots = [{ lot: '2026010638', expiry: '2027-05-01' }, { lot: '2026030856', expiry: '2027-03-07' }];
  it('refuses a lot that has already expired', () => {
    expect(receiveWarnings({ lot: 'X1', expiry: '2026-11-04' }, [], { today }).block).toMatch('หมดอายุแล้ว');
  });
  it('asks about a short-dated lot', () => {
    const r = receiveWarnings({ lot: 'X1', expiry: '2026-11-20' }, [], { today });
    expect(r.block).toBeNull();
    expect(r.warnings).toHaveLength(1);
  });
  it('asks when a known lot comes in with a different expiry', () => {
    const r = receiveWarnings({ lot: '2026010638', expiry: '2027-06-01' }, lots, { today });
    expect(r.warnings[0]).toMatch('2027-05-01');
  });
  it('says nothing for a known lot with the same expiry', () => {
    expect(receiveWarnings({ lot: '2026010638', expiry: '2027-05-01' }, lots, { today }).warnings).toEqual([]);
  });
  it('asks about a lot number shorter or longer than every earlier one', () => {
    expect(receiveWarnings({ lot: '202641942', expiry: '2027-04-18' }, lots, { today }).warnings).toHaveLength(1);
    expect(receiveWarnings({ lot: '20260419421', expiry: '2027-04-18' }, lots, { today }).warnings).toHaveLength(1);
    expect(receiveWarnings({ lot: '2026041942', expiry: '2027-04-18' }, lots, { today }).warnings).toEqual([]);
  });
  it('does not judge length with fewer than two earlier lots', () => {
    expect(receiveWarnings({ lot: 'AB', expiry: '2027-04-18' }, lots.slice(0, 1), { today }).warnings).toEqual([]);
  });
});

describe('similarLot', () => {
  const lots = [
    { lot: '84441UD00', expiry: '2027-07-05' },
    { lot: '80223UD00', expiry: '2027-04-03' },
  ];
  it('finds the lot a dropped character was meant to be', () => {
    expect(similarLot({ lot: '8441UD00', expiry: '2027-07-05' }, lots)).toEqual(lots[0]);
  });
  it('finds a changed or added character, whatever the case', () => {
    expect(similarLot({ lot: '84442ud00', expiry: '2027-07-05' }, lots)).toEqual(lots[0]);
    expect(similarLot({ lot: '844419UD00', expiry: '2027-07-05' }, lots)).toEqual(lots[0]);
  });
  it('needs the same expiry', () => {
    expect(similarLot({ lot: '8441UD00', expiry: '2027-07-06' }, lots)).toBeNull();
  });
  it('ignores two characters apart, and the lot itself', () => {
    expect(similarLot({ lot: '841UD00', expiry: '2027-07-05' }, lots)).toBeNull();
    expect(similarLot({ lot: '84441UD00', expiry: '2027-07-05' }, lots)).toBeNull();
  });
});

describe('nearLots', () => {
  const lots = [{ lot: '8441UD00' }, { lot: '80223UD00' }, { lot: '84441UD00' }];
  it('finds lots one character from a label, QR prefix or not', () => {
    expect(nearLots('84441ud00', lots.slice(0, 2))).toEqual([lots[0]]);
    expect(nearLots('QR-80233UD00', lots)).toEqual([lots[1]]);
  });
  it('leaves out an exact match and anything further', () => {
    expect(nearLots('84441UD00', lots)).toEqual([lots[0]]);
    expect(nearLots('8UD00', lots)).toEqual([]);
  });
  it('ignores very short codes', () => {
    expect(nearLots('AB1', [{ lot: 'AB12' }])).toEqual([]);
  });
});
