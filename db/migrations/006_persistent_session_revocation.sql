CREATE TABLE public.revoked_session_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX revoked_session_tokens_expiry_idx
  ON public.revoked_session_tokens (expires_at);

ALTER TABLE public.revoked_session_tokens ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.revoked_session_tokens TO diecut_admin;

CREATE POLICY revoked_session_tokens_admin_manage
  ON public.revoked_session_tokens
  FOR ALL TO diecut_admin
  USING (true)
  WITH CHECK (true);
