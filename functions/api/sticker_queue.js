import { requirePerm, actorName, nowStr, json } from './_lib.js';

// Stickers waiting to be printed (see migrations/0028_sticker_queue.sql).
// Queued by a lot-number correction; printed later from any computer.

// GET — what is still waiting, with the lot as it is now. A queued lot that
// has since been corrected again or merged away is left out: its sticker
// would carry a QR that no longer exists.
export async function onRequestGet(context) {
  try {
    const { results } = await context.env.DB.prepare(
      `SELECT q.id, q.lot_id AS lotId, q.rid, q.lot, q.count, q.reason, q.by, q.at,
              r.th AS reagent
         FROM sticker_queue q
         JOIN lots l ON l.id = q.lot_id AND l.lot = q.lot
         LEFT JOIN reagents r ON r.id = q.rid
        WHERE q.done_at IS NULL
        ORDER BY q.id`
    ).all();
    return json(results);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

// PUT { ids: [..], how: 'PRINTED' | 'DISMISSED' } — take entries off the list
// (perm: view, the same people who count and print).
export async function onRequestPut(context) {
  const denied = await requirePerm(context, { perm: 'view' });
  if (denied) return denied;
  try {
    const { ids, how } = await context.request.json();
    if (!Array.isArray(ids) || !ids.length || ids.length > 200) return json({ error: 'ids ต้องเป็นรายการ 1–200 รายการ' }, 400);
    if (how !== 'PRINTED' && how !== 'DISMISSED') return json({ error: 'how ต้องเป็น PRINTED หรือ DISMISSED' }, 400);
    const by = await actorName(context);
    const at = nowStr();
    const stmt = context.env.DB.prepare(
      'UPDATE sticker_queue SET done_at = ?, done_by = ?, done_how = ? WHERE id = ? AND done_at IS NULL'
    );
    await context.env.DB.batch(ids.map(id => stmt.bind(at, by, how, +id)));
    return json({ success: true });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
