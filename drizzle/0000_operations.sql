CREATE TABLE members (id TEXT PRIMARY KEY, email TEXT NOT NULL, display_name TEXT NOT NULL, full_name TEXT NOT NULL DEFAULT '', rank TEXT NOT NULL DEFAULT '', callsign TEXT NOT NULL DEFAULT '', division TEXT NOT NULL DEFAULT 'สถานีตำรวจภูธรเวฬุวัน', role TEXT NOT NULL DEFAULT 'officer' CHECK(role IN ('officer','supervisor','admin')), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','suspended')), line_sub TEXT UNIQUE, line_name TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE checkpoints (id TEXT PRIMARY KEY, name TEXT NOT NULL, area TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('patrol','traffic')), lat REAL NOT NULL, lng REAL NOT NULL, radius INTEGER NOT NULL, created_by TEXT NOT NULL REFERENCES members(id), updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE shifts (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), type TEXT NOT NULL CHECK(type IN ('patrol','traffic')), callsign TEXT NOT NULL, vehicle TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'ready' CHECK(state IN ('ready','busy')), started_at INTEGER NOT NULL, ended_at INTEGER);
--> statement-breakpoint
CREATE UNIQUE INDEX one_active_shift_per_member ON shifts(member_id) WHERE ended_at IS NULL;
--> statement-breakpoint
CREATE TABLE positions (shift_id TEXT PRIMARY KEY REFERENCES shifts(id), lat REAL NOT NULL, lng REAL NOT NULL, accuracy REAL NOT NULL, observed_at INTEGER NOT NULL, received_at INTEGER NOT NULL, sequence INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE events (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), shift_id TEXT REFERENCES shifts(id), type TEXT NOT NULL CHECK(type IN ('checkin','shift-start','shift-end')), at INTEGER NOT NULL, callsign TEXT NOT NULL, point_id TEXT, point_name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', lat REAL, lng REAL, accuracy REAL, photo_data TEXT, request_key TEXT NOT NULL, UNIQUE(member_id,request_key));
--> statement-breakpoint
CREATE INDEX events_by_time ON events(at DESC, id DESC);
--> statement-breakpoint
CREATE TABLE duties (id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), type TEXT NOT NULL CHECK(type IN ('patrol','traffic')), checkpoint_id TEXT REFERENCES checkpoints(id), started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL REFERENCES members(id), created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE audit_log (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES members(id), action TEXT NOT NULL, target_id TEXT NOT NULL, detail TEXT NOT NULL, at INTEGER NOT NULL);
