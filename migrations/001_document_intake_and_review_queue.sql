-- decreto.ao document intake and legal review queue.
-- Apply only to the dedicated decree.ao Nhost PostgreSQL instance.
-- This migration is additive and does not alter the existing legal corpus tables.

CREATE TABLE IF NOT EXISTS public.document_intake_records (
  id text PRIMARY KEY,
  deduplication_key text NOT NULL UNIQUE,
  title text NOT NULL,
  institution text,
  official_url text NOT NULL,
  publication_date text,
  excerpt text,
  source_type text NOT NULL DEFAULT 'unknown',
  source_verification text NOT NULL DEFAULT 'unverified',
  legal_validation_status text NOT NULL DEFAULT 'not_validated'
    CHECK (legal_validation_status = 'not_validated'),
  workflow_status text NOT NULL DEFAULT 'awaiting_review'
    CHECK (workflow_status IN ('awaiting_review', 'in_review', 'reviewed', 'rejected')),
  theme text NOT NULL DEFAULT 'geral',
  legal_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  missing_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  discovered_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.legal_review_queue (
  id text PRIMARY KEY,
  document_id text NOT NULL UNIQUE
    REFERENCES public.document_intake_records(id) ON DELETE CASCADE,
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('high', 'normal', 'low')),
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'in_review', 'approved', 'rejected', 'needs_information')),
  legal_validation_status text NOT NULL DEFAULT 'not_validated'
    CHECK (legal_validation_status IN ('not_validated', 'validated')),
  missing_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  assigned_to text,
  reviewer_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS document_intake_records_discovered_at_idx
  ON public.document_intake_records (discovered_at DESC);

CREATE INDEX IF NOT EXISTS document_intake_records_theme_idx
  ON public.document_intake_records (theme);

CREATE INDEX IF NOT EXISTS legal_review_queue_status_priority_idx
  ON public.legal_review_queue (status, priority, created_at DESC);

COMMENT ON TABLE public.document_intake_records IS
  'Documentos descobertos pelo monitor do decreto.ao; não equivale a corpus juridicamente validado.';

COMMENT ON TABLE public.legal_review_queue IS
  'Fila de revisão humana. A aprovação nesta fila não altera automaticamente legal_sources ou legal_versions.';
