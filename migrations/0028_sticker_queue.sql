-- Stickers waiting to be printed.
--
-- Correcting a lot number during a stock count changes the lot's QR, so the
-- boxes on the shelf need new stickers. The count is done on a tablet away
-- from the label printer, so the reprint is queued here (by the correction
-- itself, in the same batch) and printed later from any computer.
CREATE TABLE IF NOT EXISTS sticker_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lot_id INTEGER NOT NULL,
  rid INTEGER NOT NULL,
  lot TEXT NOT NULL,              -- the lot number the stickers are for, when queued
  count INTEGER NOT NULL,         -- stickers (boxes) suggested
  reason TEXT,
  by TEXT,
  at TEXT NOT NULL,
  done_at TEXT,                   -- set when downloaded or dismissed
  done_by TEXT,
  done_how TEXT                   -- PRINTED | DISMISSED
);
CREATE INDEX IF NOT EXISTS idx_sticker_queue_pending ON sticker_queue (done_at);
