-- Disposal (ตัดจำหน่าย) becomes its own permission instead of riding on
-- `manage`, so staff can write off reagents they could not use in time
-- without also being able to edit the reagent master or delete lots.
-- Viewer stays read-only; admins can change any of these on the Perms screen.
INSERT OR IGNORE INTO permissions (role, perm, allowed) VALUES
('admin','dispose',1),('supervisor','dispose',1),('technician','dispose',1),('viewer','dispose',0);
