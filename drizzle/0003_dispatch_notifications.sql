-- Preserve prior delivery receipts while allowing one notification per event and recipient.
ALTER TABLE notification_outbox RENAME TO notification_outbox_v1;
CREATE TABLE notification_outbox (
 id TEXT PRIMARY KEY,
 task_id TEXT NOT NULL REFERENCES dispatch_tasks(id),
 update_id TEXT NOT NULL REFERENCES dispatch_updates(id),
 recipient_id TEXT NOT NULL REFERENCES members(id),
 event_action TEXT NOT NULL,
 event_at INTEGER NOT NULL,
 read_at INTEGER,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','accepted','error','cancelled','disabled')),
 attempts INTEGER NOT NULL DEFAULT 0,
 next_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 error_code TEXT NOT NULL DEFAULT '',
 payload_json TEXT,
 UNIQUE(update_id,recipient_id)
);
INSERT INTO notification_outbox (id,task_id,update_id,recipient_id,event_action,event_at,status,attempts,next_at,updated_at,error_code)
 SELECT o.id,o.task_id,u.id,t.assignee_id,'created',u.at,o.status,o.attempts,o.next_at,o.updated_at,o.error_code
 FROM notification_outbox_v1 o JOIN dispatch_tasks t ON t.id=o.task_id JOIN dispatch_updates u ON u.task_id=t.id AND u.action='created';
DROP TABLE notification_outbox_v1;
CREATE INDEX notification_by_recipient ON notification_outbox(recipient_id,read_at,event_at DESC);
CREATE INDEX notification_by_queue ON notification_outbox(status,next_at);
CREATE TRIGGER dispatch_event_notification AFTER INSERT ON dispatch_updates
BEGIN
 INSERT OR IGNORE INTO notification_outbox (id,task_id,update_id,recipient_id,event_action,event_at,status,next_at,updated_at)
 SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
 t.id,NEW.id,r.id,NEW.action,NEW.at,
 CASE WHEN (SELECT value FROM system_settings WHERE key='line_push_enabled')='1' THEN 'pending' ELSE 'disabled' END,NEW.at,NEW.at
 FROM dispatch_tasks t JOIN members r ON r.id IN (t.assignee_id,t.sender_id)
 WHERE t.id=NEW.task_id AND r.id<>NEW.actor_id
 AND (
  (NEW.action='created' AND r.id=t.assignee_id) OR
  (NEW.action IN ('accepted','enroute','arrived','completed','declined') AND r.id=t.sender_id) OR
  NEW.action IN ('cancelled','message')
 );
END;
