-- ============================================================================
-- Migration 016: Add cost_price column to public.product_units
-- Preserves exact wholesale pack purchase cost per packaging unit
-- ============================================================================

ALTER TABLE public.product_units
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(15, 2) DEFAULT 0;
