-- CPDA & Budget Fund Portal schema (PostgreSQL)
CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  emp_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  google_sub TEXT UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('FACULTY','HOD','ACCOUNTS_AR','ACCOUNTS_JUNIOR','REGISTRAR','DEAN_FAA','DIRECTOR','ADMIN','A_SECTION')),
  department_id INT REFERENCES departments(id),
  designation TEXT,
  doj DATE,
  dor DATE,
  exit_type TEXT CHECK (exit_type IN ('RETIRE','RELEASE')),
  opted_out_joining_year BOOLEAN NOT NULL DEFAULT false,
  probation_cleared BOOLEAN NOT NULL DEFAULT true,
  on_leave_over_30 BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotent migration for existing databases: Google identity and A/Section role.
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('FACULTY','HOD','ACCOUNTS_AR','ACCOUNTS_JUNIOR','REGISTRAR','DEAN_FAA','DIRECTOR','ADMIN','A_SECTION'));

-- Rules stored as data: a new office order only needs an edit here
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value NUMERIC NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS cpda_blocks (
  id SERIAL PRIMARY KEY,
  start_fy INT UNIQUE NOT NULL,       -- FY start year, e.g. 2024 = Apr 2024 - Mar 2025
  end_fy INT NOT NULL,
  label TEXT NOT NULL,                -- e.g. 2024-27
  active BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS cpda_accounts (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id),
  block_id INT NOT NULL REFERENCES cpda_blocks(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, block_id)
);

CREATE SEQUENCE IF NOT EXISTS claim_seq START 1;

CREATE TABLE IF NOT EXISTS claims (
  id SERIAL PRIMARY KEY,
  claim_no TEXT UNIQUE,
  user_id INT NOT NULL REFERENCES users(id),
  account_id INT NOT NULL REFERENCES cpda_accounts(id),
  fy INT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('CONFERENCE','CONTINGENT')),
  title TEXT NOT NULL,
  event_name TEXT, event_location TEXT,
  event_type TEXT CHECK (event_type IN ('National','International')),
  event_start DATE, event_end DATE,
  prior_approval_ref TEXT,
  attended BOOLEAN NOT NULL DEFAULT false,
  pay_to TEXT NOT NULL DEFAULT 'FACULTY' CHECK (pay_to IN ('FACULTY','VENDOR')),
  is_advance BOOLEAN NOT NULL DEFAULT false,
  special_request BOOLEAN NOT NULL DEFAULT false,
  special_reason TEXT,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','IN_REVIEW','RETURNED','REJECTED','APPROVED','PAID')),
  current_step INT,
  violations JSONB NOT NULL DEFAULT '[]',
  assignee_id INT REFERENCES users(id),
  register_page TEXT, register_sr TEXT, stock_register_no TEXT, budget_head TEXT,
  amount_passed NUMERIC(12,2),
  paid_at TIMESTAMPTZ, payment_ref TEXT,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Idempotent schema migrations for workflow refinement:
ALTER TABLE claims ADD COLUMN IF NOT EXISTS requested_amount NUMERIC(12,2);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS recommended_amount NUMERIC(12,2);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS sanctioned_amount NUMERIC(12,2);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12,2);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS sanction_remarks TEXT;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS sanctioned_at TIMESTAMPTZ;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS sanctioned_by INT REFERENCES users(id);
UPDATE claims SET requested_amount = COALESCE(requested_amount, total, 0) WHERE requested_amount IS NULL;
UPDATE claims SET sanctioned_amount = COALESCE(sanctioned_amount, amount_passed, total) WHERE sanctioned_amount IS NULL;
UPDATE claims SET paid_amount = CASE WHEN status = 'PAID' THEN COALESCE(paid_amount, amount_passed, total) ELSE NULL END WHERE paid_amount IS NULL AND status = 'PAID';
ALTER TABLE claims DROP CONSTRAINT IF EXISTS claims_status_check;
ALTER TABLE claims ADD CONSTRAINT claims_status_check CHECK (status IN ('DRAFT','IN_REVIEW','PENDING_AR','RETURNED','REJECTED','AR_REJECTED','APPROVED','AR_APPROVED','PAID'));

CREATE TABLE IF NOT EXISTS digital_signatures (
  id SERIAL PRIMARY KEY,
  claim_id INT REFERENCES claims(id) ON DELETE CASCADE,
  travel_form_id INT,
  approval_id INT REFERENCES approvals(id),
  signer_user_id INT REFERENCES users(id),
  signer_name TEXT NOT NULL,
  signer_role TEXT NOT NULL,
  signing_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  document_version INT NOT NULL DEFAULT 1,
  certificate_subject TEXT,
  certificate_issuer TEXT,
  certificate_serial TEXT,
  certificate_fingerprint TEXT,
  signature_algorithm TEXT DEFAULT 'sha256WithRSAEncryption',
  verification_status TEXT DEFAULT 'VALID',
  signature_bytes BYTEA,
  signed_pdf_sha256 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS travel_seq START 1;

CREATE TABLE IF NOT EXISTS travel_forms (
  id SERIAL PRIMARY KEY,
  form_no TEXT UNIQUE,
  user_id INT NOT NULL REFERENCES users(id),
  account_id INT NOT NULL REFERENCES cpda_accounts(id),
  fy INT NOT NULL,
  block_label TEXT,
  event_name TEXT NOT NULL,
  event_type TEXT CHECK (event_type IN ('National','International')),
  event_start DATE,
  event_end DATE,
  venue TEXT,
  country TEXT,
  purpose_type TEXT,
  purpose_other TEXT,
  leave_from DATE,
  leave_to DATE,
  leave_days INT,
  prefix_from DATE,
  prefix_to DATE,
  prefix_days INT,
  suffix_from DATE,
  suffix_to DATE,
  suffix_days INT,
  semester_working_days INT,
  teaching_arrangements TEXT,
  leave_type TEXT,
  detailed_schedule TEXT,
  est_registration NUMERIC(12,2) DEFAULT 0,
  est_registration_details TEXT,
  est_airfare NUMERIC(12,2) DEFAULT 0,
  est_airfare_details TEXT,
  est_hotel NUMERIC(12,2) DEFAULT 0,
  est_hotel_details TEXT,
  est_daily_allowance NUMERIC(12,2) DEFAULT 0,
  est_daily_allowance_details TEXT,
  est_misc NUMERIC(12,2) DEFAULT 0,
  est_misc_details TEXT,
  total_estimated_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  advance_amount_required NUMERIC(12,2) DEFAULT 0,
  advance_entitled_amount NUMERIC(12,2) DEFAULT 0,
  prior_conferences TEXT,
  cert_not_superannuating BOOLEAN DEFAULT false,
  cert_true_info BOOLEAN DEFAULT true,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PENDING_HOD','PENDING_AR','AR_APPROVED','APPROVED','REJECTED','RETURNED')),
  current_step INT DEFAULT 0,
  hod_recommended_amount NUMERIC(12,2),
  hod_remarks TEXT,
  sanctioned_amount NUMERIC(12,2),
  sanction_remarks TEXT,
  sanctioned_by INT REFERENCES users(id),
  sanctioned_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS travel_form_attachments (
  id SERIAL PRIMARY KEY,
  travel_form_id INT NOT NULL REFERENCES travel_forms(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INT NOT NULL,
  sha256 TEXT NOT NULL,
  content BYTEA NOT NULL,
  uploaded_by INT REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS travel_form_approvals (
  id SERIAL PRIMARY KEY,
  travel_form_id INT NOT NULL REFERENCES travel_forms(id) ON DELETE CASCADE,
  step_key TEXT NOT NULL,
  step_label TEXT NOT NULL,
  actor_id INT REFERENCES users(id),
  actor_name TEXT,
  actor_role TEXT,
  decision TEXT NOT NULL,
  comment TEXT,
  amount_recommended NUMERIC(12,2),
  amount_sanctioned NUMERIC(12,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_travel_user ON travel_forms(user_id);
CREATE INDEX IF NOT EXISTS idx_travel_status ON travel_forms(status);


CREATE TABLE IF NOT EXISTS claim_items (
  id SERIAL PRIMARY KEY,
  claim_id INT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  party TEXT NOT NULL,
  invoice_no TEXT NOT NULL,
  invoice_date DATE NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  remarks TEXT
);

-- Bills stored inside PostgreSQL (bytea) with a SHA-256 hash for audit
CREATE TABLE IF NOT EXISTS attachments (
  id SERIAL PRIMARY KEY,
  claim_id INT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INT NOT NULL,
  sha256 TEXT NOT NULL,
  content BYTEA NOT NULL,
  uploaded_by INT REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS approvals (
  id SERIAL PRIMARY KEY,
  claim_id INT NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  step_key TEXT NOT NULL,
  step_label TEXT NOT NULL,
  actor_id INT REFERENCES users(id),
  actor_name TEXT,
  actor_role TEXT,
  decision TEXT NOT NULL,             -- SUBMITTED / APPROVED / REJECTED / RETURNED / ASSIGNED / PAID
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only ledger: balances are always computed from these rows
CREATE TABLE IF NOT EXISTS ledger_entries (
  id SERIAL PRIMARY KEY,
  account_id INT NOT NULL REFERENCES cpda_accounts(id),
  fy INT NOT NULL,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('ALLOCATION','PRORATA','CARRY_IN','COMMITMENT','COMMITMENT_RELEASE','EXPENDITURE','ADJUSTMENT_CR','ADJUSTMENT_DR')),
  bucket TEXT CHECK (bucket IN ('CONFERENCE','CONTINGENCY')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  claim_id INT REFERENCES claims(id),
  particulars TEXT,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION ledger_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only: post a correcting entry instead';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_no_change ON ledger_entries;
CREATE TRIGGER ledger_no_change BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_append_only();

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  claim_id INT REFERENCES claims(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id),
  user_name TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_claims_user ON claims(user_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status, current_step);
CREATE INDEX IF NOT EXISTS idx_ledger_account ON ledger_entries(account_id);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);
