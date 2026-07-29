-- Secure Talent Match AI SQLite schema.
-- Current application code does not connect to this database yet; this schema
-- mirrors docs/development/03-data-model.md for future local persistence.

PRAGMA foreign_keys = ON;

BEGIN TRANSACTION;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS project_requirements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  raw_text TEXT NOT NULL DEFAULT '',
  client_industry TEXT,
  location TEXT,
  remote_policy TEXT,
  start_date TEXT,
  employment_type TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS requirement_criteria (
  id TEXT PRIMARY KEY,
  project_requirement_id TEXT NOT NULL REFERENCES project_requirements(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL CHECK (priority IN ('must', 'plus', 'verify')),
  weight REAL NOT NULL CHECK (weight >= 0),
  source TEXT NOT NULL DEFAULT 'human_edited',
  evidence_query TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS candidates (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  original_name TEXT,
  email TEXT,
  phone TEXT,
  location TEXT,
  total_years_experience REAL,
  language_profile TEXT NOT NULL DEFAULT '{}',
  availability TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'upload',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS resume_documents (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  storage_path TEXT,
  parse_status TEXT NOT NULL DEFAULT 'pending',
  parse_error TEXT,
  raw_text_path TEXT,
  sanitized_text_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS candidate_skills (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  skill_name TEXT NOT NULL,
  skill_type TEXT,
  proficiency TEXT,
  years_used REAL,
  evidence_id TEXT
);

CREATE TABLE IF NOT EXISTS project_experiences (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  industry TEXT,
  role TEXT,
  technologies TEXT NOT NULL DEFAULT '[]',
  start_date TEXT,
  end_date TEXT,
  summary TEXT,
  evidence_id TEXT
);

CREATE TABLE IF NOT EXISTS evidence_snippets (
  id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  resume_document_id TEXT REFERENCES resume_documents(id) ON DELETE SET NULL,
  section TEXT,
  text TEXT NOT NULL,
  sanitized_text TEXT,
  page_number INTEGER,
  confidence REAL
);

CREATE TABLE IF NOT EXISTS match_results (
  id TEXT PRIMARY KEY,
  project_requirement_id TEXT NOT NULL REFERENCES project_requirements(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  total_score REAL NOT NULL CHECK (total_score >= 0 AND total_score <= 100),
  recommendation_level TEXT NOT NULL,
  summary TEXT,
  strengths TEXT NOT NULL DEFAULT '[]',
  gaps TEXT NOT NULL DEFAULT '[]',
  risks TEXT NOT NULL DEFAULT '[]',
  human_confirmation_suggestions TEXT NOT NULL DEFAULT '[]',
  model_version TEXT,
  prompt_version TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (project_requirement_id, candidate_id)
);

CREATE TABLE IF NOT EXISTS match_score_items (
  id TEXT PRIMARY KEY,
  match_result_id TEXT NOT NULL REFERENCES match_results(id) ON DELETE CASCADE,
  dimension TEXT NOT NULL,
  score REAL NOT NULL CHECK (score >= 0 AND score <= 100),
  weight REAL NOT NULL,
  explanation TEXT,
  evidence_ids TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS interview_question_sets (
  id TEXT PRIMARY KEY,
  match_result_id TEXT NOT NULL REFERENCES match_results(id) ON DELETE CASCADE,
  question_type TEXT NOT NULL,
  question TEXT NOT NULL,
  rationale TEXT,
  related_evidence_ids TEXT NOT NULL DEFAULT '[]',
  scoring_guide TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_requirement_criteria_project ON requirement_criteria(project_requirement_id);
CREATE INDEX IF NOT EXISTS idx_resume_documents_candidate ON resume_documents(candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_skills_candidate ON candidate_skills(candidate_id);
CREATE INDEX IF NOT EXISTS idx_project_experiences_candidate ON project_experiences(candidate_id);
CREATE INDEX IF NOT EXISTS idx_evidence_snippets_candidate ON evidence_snippets(candidate_id);
CREATE INDEX IF NOT EXISTS idx_match_results_project_score ON match_results(project_requirement_id, total_score DESC);
CREATE INDEX IF NOT EXISTS idx_match_score_items_result ON match_score_items(match_result_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs(target_type, target_id);

INSERT OR IGNORE INTO schema_migrations(version) VALUES ('001_schema');

COMMIT;
