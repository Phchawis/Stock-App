-- What people did in the app, beyond stock movements (which live in
-- transactions): signing in and out, failed sign-ins, changes to users,
-- permissions and the reagent catalogue. Written by the server only, so a
-- row cannot be forged from the browser; read by admins and the store
-- supervisor on the "ประวัติการใช้งานระบบ" page.
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,               -- Bangkok time, as nowStr()
  username TEXT,                  -- account acted as (or the name typed, for a failed sign-in)
  name TEXT,                      -- display name at the time
  role TEXT,
  category TEXT NOT NULL,         -- AUTH | USERS | REAGENTS | SYSTEM
  action TEXT NOT NULL,           -- LOGIN, LOGOUT, LOGIN_FAILED, USER_CREATE, ...
  detail TEXT,
  ip TEXT,
  device TEXT                     -- short description of the browser/device
);
CREATE INDEX IF NOT EXISTS idx_activity_log_at ON activity_log (at);
CREATE INDEX IF NOT EXISTS idx_activity_log_cat ON activity_log (category, at);
