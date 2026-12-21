CREATE SCHEMA IF NOT EXISTS apex;

CREATE TABLE apex.jurisdictions (
  code text PRIMARY KEY CHECK (code IN ('US', 'GB')),
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO apex.jurisdictions (code, name) VALUES
  ('US', 'United States'),
  ('GB', 'United Kingdom')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE apex.legal_entities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  legal_name text NOT NULL,
  registration_number text,
  regulatory_status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (jurisdiction_code, legal_name)
);

CREATE TABLE apex.legal_entity_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL REFERENCES apex.legal_entities(id),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  product_code text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'restricted', 'suspended', 'withdrawn')),
  authority_reference text,
  effective_from date,
  effective_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from),
  UNIQUE (legal_entity_id, jurisdiction_code, product_code)
);

CREATE TABLE apex.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_normalized text GENERATED ALWAYS AS (lower(btrim(email))) STORED,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'locked', 'closed')),
  email_verified_at timestamptz,
  mfa_enrolled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email_normalized)
);

CREATE TABLE apex.auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES apex.users(id),
  issuer text NOT NULL,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_authenticated_at timestamptz,
  UNIQUE (issuer, subject),
  UNIQUE (user_id, issuer)
);

CREATE TABLE apex.user_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES apex.users(id),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  consent_type text NOT NULL,
  document_version text NOT NULL,
  accepted boolean NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  request_id text,
  UNIQUE (user_id, jurisdiction_code, consent_type, document_version)
);

CREATE TABLE apex.customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES apex.users(id),
  given_name text,
  family_name text,
  display_name text,
  phone_e164 text,
  residence_country text REFERENCES apex.jurisdictions(code),
  tax_residence_country text REFERENCES apex.jurisdictions(code),
  date_of_birth date,
  profile_version integer NOT NULL DEFAULT 1 CHECK (profile_version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE apex.customer_settings (
  user_id uuid PRIMARY KEY REFERENCES apex.users(id),
  locale text NOT NULL DEFAULT 'en-US',
  timezone text NOT NULL DEFAULT 'UTC',
  display_currency char(3) NOT NULL DEFAULT 'USD',
  marketing_email boolean NOT NULL DEFAULT false,
  security_alert_email boolean NOT NULL DEFAULT true,
  product_updates_email boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE apex.auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES apex.users(id),
  token_hash bytea NOT NULL UNIQUE,
  csrf_hash bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  user_agent_hash bytea,
  ip_prefix_hash bytea,
  CHECK (expires_at > created_at)
);
CREATE INDEX auth_sessions_user_active_idx ON apex.auth_sessions(user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE apex.auth_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  browser_token_hash bytea NOT NULL UNIQUE,
  state_hash bytea NOT NULL UNIQUE,
  nonce text NOT NULL,
  pkce_verifier text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > created_at)
);
CREATE INDEX auth_transactions_expiry_idx ON apex.auth_transactions(expires_at);

CREATE TABLE apex.user_roles (
  user_id uuid NOT NULL REFERENCES apex.users(id),
  role text NOT NULL CHECK (role IN ('customer', 'support', 'operations', 'finance', 'compliance', 'risk', 'administrator')),
  granted_by uuid REFERENCES apex.users(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE apex.financial_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES apex.users(id),
  legal_entity_id uuid NOT NULL REFERENCES apex.legal_entities(id),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  product_code text NOT NULL CHECK (product_code IN ('cash', 'brokerage', 'managed_portfolio', 'fund', 'digital_assets', 'forex', 'retirement')),
  account_kind text NOT NULL CHECK (account_kind IN ('customer', 'omnibus', 'client_money', 'custody', 'operating', 'clearing')),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'open', 'restricted', 'closed')),
  external_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, owner_user_id),
  CHECK ((account_kind IN ('customer') AND owner_user_id IS NOT NULL) OR account_kind <> 'customer')
);
CREATE INDEX financial_accounts_owner_idx ON apex.financial_accounts(owner_user_id, product_code, status);

CREATE TABLE apex.product_eligibility (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES apex.users(id),
  financial_account_id uuid REFERENCES apex.financial_accounts(id),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  product_code text NOT NULL,
  status text NOT NULL CHECK (status IN ('available', 'verification_required', 'approval_required', 'restricted', 'unavailable')),
  reason_code text NOT NULL,
  policy_version text NOT NULL,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
CREATE INDEX product_eligibility_current_idx ON apex.product_eligibility(user_id, jurisdiction_code, product_code, evaluated_at DESC);

CREATE TABLE apex.provider_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  provider_code text NOT NULL,
  provider_account_reference text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('production', 'sandbox', 'paper', 'demo', 'practice')),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_code, provider_account_reference, environment)
);

CREATE TABLE apex.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL REFERENCES apex.legal_entities(id),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  purpose text NOT NULL CHECK (purpose IN ('client_money', 'safeguarding', 'operating', 'settlement', 'reserve')),
  provider_code text NOT NULL,
  provider_account_reference text NOT NULL,
  account_title text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'restricted', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_code, provider_account_reference)
);

CREATE TABLE apex.ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  account_code text NOT NULL,
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  normal_side text NOT NULL CHECK (normal_side IN ('debit', 'credit')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (financial_account_id, account_code, currency),
  UNIQUE (id, currency)
);

CREATE TABLE apex.journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL REFERENCES apex.legal_entities(id),
  financial_account_id uuid REFERENCES apex.financial_accounts(id),
  source_system text NOT NULL,
  source_event_id text,
  idempotency_key text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'reversed')),
  effective_at timestamptz NOT NULL,
  posted_at timestamptz,
  reversal_of uuid REFERENCES apex.journal_entries(id),
  created_by uuid REFERENCES apex.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (legal_entity_id, idempotency_key),
  UNIQUE (source_system, source_event_id),
  UNIQUE (reversal_of),
  CHECK ((status = 'posted' AND posted_at IS NOT NULL) OR status <> 'posted')
);
CREATE INDEX journal_entries_account_time_idx ON apex.journal_entries(financial_account_id, effective_at DESC);

CREATE TABLE apex.journal_lines (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journal_entry_id uuid NOT NULL REFERENCES apex.journal_entries(id),
  ledger_account_id uuid NOT NULL,
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor <> 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (ledger_account_id, currency) REFERENCES apex.ledger_accounts(id, currency)
);
CREATE INDEX journal_lines_entry_idx ON apex.journal_lines(journal_entry_id);
CREATE INDEX journal_lines_account_idx ON apex.journal_lines(ledger_account_id, created_at);

CREATE TABLE apex.bank_transaction_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_account_id uuid NOT NULL REFERENCES apex.bank_accounts(id),
  provider_code text NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('credit', 'debit', 'return', 'reversal', 'adjustment')),
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  occurred_at timestamptz NOT NULL,
  settled_at timestamptz,
  payment_reference text,
  counterparty_reference text,
  raw_payload_hash bytea NOT NULL,
  matched_financial_account_id uuid REFERENCES apex.financial_accounts(id),
  status text NOT NULL DEFAULT 'unmatched' CHECK (status IN ('unmatched', 'pending_review', 'matched', 'posted', 'reversed')),
  journal_entry_id uuid REFERENCES apex.journal_entries(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_code, provider_event_id)
);

CREATE TABLE apex.fund_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_event_id uuid NOT NULL UNIQUE REFERENCES apex.bank_transaction_events(id),
  customer_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'returned')),
  verified_by uuid REFERENCES apex.users(id),
  verified_at timestamptz,
  journal_entry_id uuid REFERENCES apex.journal_entries(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE apex.fund_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  purpose text NOT NULL CHECK (purpose IN ('allocation', 'withdrawal', 'order', 'fee', 'compliance_hold')),
  source_reference uuid NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'consumed', 'released', 'expired')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX fund_reservations_account_active_idx ON apex.fund_reservations(financial_account_id, currency)
  WHERE status = 'active';

CREATE TABLE apex.verified_payment_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES apex.users(id),
  jurisdiction_code text NOT NULL REFERENCES apex.jurisdictions(code),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  destination_type text NOT NULL CHECK (destination_type IN ('bank_account', 'debit_card', 'wallet')),
  provider_code text NOT NULL,
  provider_token_reference text NOT NULL,
  display_label text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'restricted', 'removed')),
  verification_method text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  UNIQUE (provider_code, provider_token_reference),
  UNIQUE (id, user_id)
);
CREATE INDEX payment_destinations_user_active_idx ON apex.verified_payment_destinations(user_id, status)
  WHERE status = 'verified';

CREATE TABLE apex.allocation_instructions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  target_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  requested_by uuid NOT NULL REFERENCES apex.users(id),
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'validated', 'reserved', 'executing', 'completed', 'rejected', 'cancelled', 'failed')),
  idempotency_key text NOT NULL,
  provider_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (requested_by, idempotency_key),
  FOREIGN KEY (customer_account_id, requested_by)
    REFERENCES apex.financial_accounts(id, owner_user_id),
  FOREIGN KEY (target_account_id, requested_by)
    REFERENCES apex.financial_accounts(id, owner_user_id)
);

CREATE TABLE apex.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_account_id uuid NOT NULL REFERENCES apex.financial_accounts(id),
  requested_by uuid NOT NULL REFERENCES apex.users(id),
  verified_destination_id uuid NOT NULL,
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'review', 'approved', 'submitting', 'pending_confirmation', 'paid', 'rejected', 'failed', 'returned', 'cancelled')),
  idempotency_key text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (requested_by, idempotency_key),
  FOREIGN KEY (financial_account_id, requested_by)
    REFERENCES apex.financial_accounts(id, owner_user_id),
  FOREIGN KEY (verified_destination_id, requested_by)
    REFERENCES apex.verified_payment_destinations(id, user_id)
);

CREATE TABLE apex.withdrawal_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_request_id uuid NOT NULL REFERENCES apex.withdrawal_requests(id),
  approver_user_id uuid NOT NULL REFERENCES apex.users(id),
  decision text NOT NULL CHECK (decision IN ('approve', 'reject')),
  reason_code text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (withdrawal_request_id, approver_user_id)
);

CREATE TABLE apex.payment_instructions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_request_id uuid NOT NULL UNIQUE REFERENCES apex.withdrawal_requests(id),
  provider_code text NOT NULL,
  provider_instruction_id text,
  idempotency_key text NOT NULL UNIQUE,
  amount_minor numeric(38, 0) NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'submitted', 'pending', 'confirmed', 'rejected', 'failed', 'returned', 'cancelled')),
  submitted_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE apex.audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES apex.users(id),
  actor_type text NOT NULL CHECK (actor_type IN ('customer', 'staff', 'service', 'provider', 'system')),
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id text NOT NULL,
  jurisdiction_code text REFERENCES apex.jurisdictions(code),
  request_id text,
  source_ip_hash bytea,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_events_resource_idx ON apex.audit_events(resource_type, resource_id, occurred_at DESC);
CREATE INDEX audit_events_actor_idx ON apex.audit_events(actor_user_id, occurred_at DESC);

CREATE FUNCTION apex.reject_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_events are append-only';
END;
$$;
CREATE TRIGGER audit_events_append_only
  BEFORE UPDATE OR DELETE ON apex.audit_events
  FOR EACH ROW EXECUTE FUNCTION apex.reject_audit_mutation();

CREATE FUNCTION apex.reject_posted_journal_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'posted journal entries are immutable; create a reversal entry';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER journal_entries_posted_immutable
  BEFORE UPDATE OR DELETE ON apex.journal_entries
  FOR EACH ROW EXECUTE FUNCTION apex.reject_posted_journal_mutation();

CREATE FUNCTION apex.assert_posted_journal_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN
    target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
  ELSE
    target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.journal_entry_id ELSE NEW.journal_entry_id END;
  END IF;
  IF EXISTS (SELECT 1 FROM apex.journal_entries WHERE id = target_id AND status = 'posted') THEN
    IF (SELECT count(*) FROM apex.journal_lines WHERE journal_entry_id = target_id) < 2 OR
       EXISTS (
         SELECT currency FROM apex.journal_lines
         WHERE journal_entry_id = target_id
         GROUP BY currency HAVING sum(amount_minor) <> 0
       ) OR EXISTS (
         SELECT 1 FROM apex.journal_lines WHERE journal_entry_id = target_id
         GROUP BY journal_entry_id HAVING count(DISTINCT currency) > 1
       ) THEN
      RAISE EXCEPTION 'posted journal entry must have at least two lines and balance in one currency';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER journal_entry_balance_check
  AFTER INSERT OR UPDATE ON apex.journal_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION apex.assert_posted_journal_balanced();
CREATE CONSTRAINT TRIGGER journal_line_balance_check
  AFTER INSERT OR UPDATE OR DELETE ON apex.journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION apex.assert_posted_journal_balanced();

CREATE FUNCTION apex.reject_posted_journal_line_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target_id uuid;
BEGIN
  target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.journal_entry_id ELSE NEW.journal_entry_id END;
  IF EXISTS (
    SELECT 1 FROM apex.journal_entries
    WHERE status = 'posted'
      AND (id = target_id OR (TG_OP = 'UPDATE' AND id = OLD.journal_entry_id))
  ) THEN
    RAISE EXCEPTION 'posted journal lines are immutable; create a reversal entry';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER journal_lines_posted_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON apex.journal_lines
  FOR EACH ROW EXECUTE FUNCTION apex.reject_posted_journal_line_mutation();
