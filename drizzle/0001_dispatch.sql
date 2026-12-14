CREATE TABLE dispatch_tasks (id TEXT PRIMARY KEY, sender_id TEXT NOT NULL REFERENCES members(id), assignee_id TEXT NOT NULL REFERENCES members(id), shift_id TEXT NOT NULL REFERENCES shifts(id), title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','urgent')), point_name TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','enroute','arrived','completed','declined','cancelled')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, accepted_at INTEGER, arrived_at INTEGER, completed_at INTEGER, result_note TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1, request_key TEXT NOT NULL, last_request_key TEXT NOT NULL, UNIQUE(sender_id,request_key));
--> statement-breakpoint
CREATE INDEX dispatch_by_assignee ON dispatch_tasks(assignee_id,status,created_at DESC);
--> statement-breakpoint
CREATE TABLE dispatch_updates (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES dispatch_tasks(id), actor_id TEXT NOT NULL REFERENCES members(id), action TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, request_key TEXT NOT NULL, UNIQUE(actor_id,request_key));
--> statement-breakpoint
CREATE INDEX dispatch_updates_by_task ON dispatch_updates(task_id,at,id);
