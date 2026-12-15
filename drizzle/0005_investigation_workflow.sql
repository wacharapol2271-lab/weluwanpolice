CREATE TABLE investigation_missions (
 id TEXT PRIMARY KEY,
 case_id TEXT REFERENCES investigation_cases(id),
 title TEXT NOT NULL,
 details TEXT NOT NULL DEFAULT '',
 sender_id TEXT NOT NULL REFERENCES members(id),
 assignee_id TEXT NOT NULL REFERENCES members(id),
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','urgent')),
 due_at INTEGER,
 status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned','accepted','in_progress','completed','declined','cancelled')),
 result_note TEXT NOT NULL DEFAULT '',
 accepted_at INTEGER,
 completed_at INTEGER,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 request_key TEXT NOT NULL,
 last_request_key TEXT NOT NULL,
 UNIQUE(sender_id,request_key)
);
CREATE INDEX investigation_mission_assignee ON investigation_missions(assignee_id,status,due_at);
CREATE TABLE investigation_mission_updates (
 id TEXT PRIMARY KEY,
 mission_id TEXT NOT NULL REFERENCES investigation_missions(id),
 actor_id TEXT NOT NULL REFERENCES members(id),
 action TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 at INTEGER NOT NULL,
 request_key TEXT NOT NULL,
 UNIQUE(actor_id,request_key)
);
CREATE TABLE investigation_alerts (
 id TEXT PRIMARY KEY,
 mission_id TEXT NOT NULL REFERENCES investigation_missions(id),
 update_id TEXT NOT NULL REFERENCES investigation_mission_updates(id),
 recipient_id TEXT NOT NULL REFERENCES members(id),
 action TEXT NOT NULL,
 at INTEGER NOT NULL,
 read_at INTEGER,
 status TEXT NOT NULL CHECK(status IN ('pending','sending','accepted','error','cancelled','disabled')),
 attempts INTEGER NOT NULL DEFAULT 0,
 next_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 error_code TEXT NOT NULL DEFAULT '',
 payload_json TEXT,
 UNIQUE(update_id,recipient_id)
);
CREATE INDEX investigation_alert_inbox ON investigation_alerts(recipient_id,read_at,at DESC);
CREATE INDEX investigation_alert_queue ON investigation_alerts(status,next_at);
CREATE TRIGGER investigation_mission_alert AFTER INSERT ON investigation_mission_updates
BEGIN
 INSERT OR IGNORE INTO investigation_alerts(id,mission_id,update_id,recipient_id,action,at,status,next_at,updated_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),t.id,NEW.id,r.id,NEW.action,NEW.at,
 CASE WHEN (SELECT value FROM system_settings WHERE key='line_push_enabled')='1' THEN 'pending' ELSE 'disabled' END,NEW.at,NEW.at
 FROM investigation_missions t JOIN members r ON r.id IN (t.assignee_id,t.sender_id)
 WHERE t.id=NEW.mission_id AND r.id<>NEW.actor_id AND
 ((NEW.action='created' AND r.id=t.assignee_id) OR
 (NEW.action IN ('accepted','in_progress','completed','declined') AND r.id=t.sender_id) OR NEW.action IN ('message','cancelled'));
END;
