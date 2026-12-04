-- Migration 0007: Drop outdated overloaded RPC signatures from 0002
-- Ensures all callers unambiguously use the enhanced 0003 versions of upsert_product and purchase_stock.

drop function if exists public.upsert_product(
  uuid, text, text, text, uuid, text, numeric, numeric, numeric, boolean
);

drop function if exists public.purchase_stock(
  uuid, text, date, text, jsonb
);
