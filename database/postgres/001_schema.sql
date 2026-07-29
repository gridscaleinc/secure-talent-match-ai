-- Secure Talent Match AI PostgreSQL schema.
-- Current application code does not connect to this database yet; this schema
-- mirrors docs/development/03-data-model.md for future persistent storage.

BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_requirements (
  id text PRIMARY KEY,
  title text NOT NULL,
  raw_text text NOT NULL DEFAULT '',
  client_industry text,
  location text,
  remote_policy text,
  start_date date,
  employment_type text,
  status text NOT NULL DEFAULT 'draft',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS requirement_criteria (
  id text PRIMARY KEY,
  project_requirement_id text NOT NULL REFERENCES project_requirements(id) ON DELETE CASCADE,
  category text NOT NULL,
  name text NOT NULL,
  description text,
  priority text NOT NULL CHECK (priority IN ('must', 'plus', 'verify')),
  weight numeric(5, 2) NOT NULL CHECK (weight >= 0),
  source text NOT NULL DEFAULT 'human_edited',
  evidence_query text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidates (
  id text PRIMARY KEY,
  display_name text NOT NULL,
  original_name text,
  email text,
  phone text,
  location text,
  total_years_experience numeric(5, 2),
  language_profile jsonb NOT NULL DEFAULT '{}'::jsonb,
  availability jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL DEFAULT 'upload',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS resume_documents (
  id text PRIMARY KEY,
  candidate_id text NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_type text NOT NULL,
  storage_path text,
  parse_status text NOT NULL DEFAULT 'pending',
  parse_error text,
  raw_text_path text,
  sanitized_text_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidate_skills (
  id text PRIMARY KEY,
  candidate_id text NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  skill_name text NOT NULL,
  skill_type text,
  proficiency text,
  years_used numeric(5, 2),
  evidence_id text
);

CREATE TABLE IF NOT EXISTS project_experiences (
  id text PRIMARY KEY,
  candidate_id text NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  title text NOT NULL,
  industry text,
  role text,
  technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  start_date date,
  end_date date,
  summary text,
  evidence_id text
);

CREATE TABLE IF NOT EXISTS evidence_snippets (
  id text PRIMARY KEY,
  candidate_id text NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  resume_document_id text REFERENCES resume_documents(id) ON DELETE SET NULL,
  section text,
  text text NOT NULL,
  sanitized_text text,
  page_number integer,
  confidence numeric(5, 4)
);

CREATE TABLE IF NOT EXISTS match_results (
  id text PRIMARY KEY,
  project_requirement_id text NOT NULL REFERENCES project_requirements(id) ON DELETE CASCADE,
  candidate_id text NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  total_score numeric(5, 2) NOT NULL CHECK (total_score >= 0 AND total_score <= 100),
  recommendation_level text NOT NULL,
  summary text,
  strengths jsonb NOT NULL DEFAULT '[]'::jsonb,
  gaps jsonb NOT NULL DEFAULT '[]'::jsonb,
  risks jsonb NOT NULL DEFAULT '[]'::jsonb,
  human_confirmation_suggestions jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_version text,
  prompt_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_requirement_id, candidate_id)
);

CREATE TABLE IF NOT EXISTS match_score_items (
  id text PRIMARY KEY,
  match_result_id text NOT NULL REFERENCES match_results(id) ON DELETE CASCADE,
  dimension text NOT NULL,
  score numeric(5, 2) NOT NULL CHECK (score >= 0 AND score <= 100),
  weight numeric(5, 2) NOT NULL,
  explanation text,
  evidence_ids jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS interview_question_sets (
  id text PRIMARY KEY,
  match_result_id text NOT NULL REFERENCES match_results(id) ON DELETE CASCADE,
  question_type text NOT NULL,
  question text NOT NULL,
  rationale text,
  related_evidence_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  scoring_guide text
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id text PRIMARY KEY,
  actor_id text,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_requirement_criteria_project ON requirement_criteria(project_requirement_id);
CREATE INDEX IF NOT EXISTS idx_resume_documents_candidate ON resume_documents(candidate_id);
CREATE INDEX IF NOT EXISTS idx_candidate_skills_candidate ON candidate_skills(candidate_id);
CREATE INDEX IF NOT EXISTS idx_project_experiences_candidate ON project_experiences(candidate_id);
CREATE INDEX IF NOT EXISTS idx_evidence_snippets_candidate ON evidence_snippets(candidate_id);
CREATE INDEX IF NOT EXISTS idx_match_results_project_score ON match_results(project_requirement_id, total_score DESC);
CREATE INDEX IF NOT EXISTS idx_match_score_items_result ON match_score_items(match_result_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs(target_type, target_id);

INSERT INTO schema_migrations(version)
VALUES ('001_schema')
ON CONFLICT (version) DO NOTHING;

COMMIT;
