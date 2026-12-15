ALTER TABLE investigation_cases ADD COLUMN dossier_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE investigation_cases ADD COLUMN dossier_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE investigation_cases ADD COLUMN dossier_last_request_key TEXT;
CREATE TABLE investigation_attachments (
 id TEXT PRIMARY KEY,
 case_id TEXT NOT NULL REFERENCES investigation_cases(id),
 kind TEXT NOT NULL CHECK(kind IN ('portrait','registry','evidence')),
 filename TEXT NOT NULL,
 mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp','application/pdf')),
 byte_size INTEGER NOT NULL,
 content BLOB NOT NULL,
 created_by TEXT NOT NULL REFERENCES members(id),
 created_at INTEGER NOT NULL,
 request_key TEXT NOT NULL,
 UNIQUE(created_by,request_key)
);
CREATE INDEX investigation_attachments_case ON investigation_attachments(case_id,kind,created_at DESC);
