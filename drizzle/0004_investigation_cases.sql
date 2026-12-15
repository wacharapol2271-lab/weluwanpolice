CREATE TABLE investigation_cases (
 id TEXT PRIMARY KEY,
 full_name TEXT NOT NULL,
 alias TEXT NOT NULL DEFAULT '',
 warrant_number TEXT NOT NULL DEFAULT '',
 case_number TEXT NOT NULL DEFAULT '',
 court TEXT NOT NULL DEFAULT '',
 police_unit TEXT NOT NULL DEFAULT 'สถานีตำรวจภูธรบ้านแฮด',
 offense TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 responsible_id TEXT NOT NULL REFERENCES members(id),
 created_by TEXT NOT NULL REFERENCES members(id),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 version INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 request_key TEXT NOT NULL,
 last_request_key TEXT NOT NULL,
 UNIQUE(created_by,request_key)
);
CREATE INDEX cases_by_responsible ON investigation_cases(responsible_id,status,updated_at DESC);
CREATE TABLE investigation_checks (
 case_id TEXT NOT NULL REFERENCES investigation_cases(id),
 item_number INTEGER NOT NULL CHECK(item_number BETWEEN 1 AND 31),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done')),
 note TEXT NOT NULL DEFAULT '',
 source_reference TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1,
 updated_by TEXT REFERENCES members(id),
 updated_at INTEGER,
 completed_at INTEGER,
 last_request_key TEXT,
 PRIMARY KEY(case_id,item_number)
);
CREATE TABLE investigation_history (
 id TEXT PRIMARY KEY,
 case_id TEXT NOT NULL REFERENCES investigation_cases(id),
 item_number INTEGER,
 actor_id TEXT NOT NULL REFERENCES members(id),
 action TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT '',
 note TEXT NOT NULL DEFAULT '',
 source_reference TEXT NOT NULL DEFAULT '',
 at INTEGER NOT NULL,
 request_key TEXT NOT NULL,
 UNIQUE(actor_id,request_key)
);
CREATE INDEX investigation_history_by_case ON investigation_history(case_id,at DESC);
UPDATE members SET division='สถานีตำรวจภูธรบ้านแฮด' WHERE division='สถานีตำรวจภูธรเวฬุวัน';
CREATE TRIGGER banhaet_member_division AFTER INSERT ON members WHEN NEW.division='สถานีตำรวจภูธรเวฬุวัน'
BEGIN
 UPDATE members SET division='สถานีตำรวจภูธรบ้านแฮด' WHERE id=NEW.id;
END;
