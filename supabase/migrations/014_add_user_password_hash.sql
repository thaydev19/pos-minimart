-- ============================================================================
-- Migration 014: Add password_hash column to public.users
-- Enables per-user password login directly against PostgreSQL public.users
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);

-- Ensure full CRUD permissions on public.users for POS clients
ALTER TABLE IF EXISTS public.users DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.users TO anon, authenticated, service_role;
