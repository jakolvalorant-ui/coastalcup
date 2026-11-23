-- Migration: Remove tax functionality from Coastal Cup POS
-- Run this in Supabase SQL Editor on existing deployments that have the tax column.

ALTER TABLE orders DROP COLUMN IF EXISTS tax;

DELETE FROM system_settings WHERE key = 'tax_rate';
