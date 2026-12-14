CREATE TABLE system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE auth_sessions (token_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES members(id), expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX sessions_by_expiry ON auth_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE notification_outbox (id TEXT PRIMARY KEY, task_id TEXT NOT NULL UNIQUE REFERENCES dispatch_tasks(id), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','accepted','error','cancelled')), attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, error_code TEXT NOT NULL DEFAULT '');
