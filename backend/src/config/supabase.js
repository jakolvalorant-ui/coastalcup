import { createClient } from '@supabase/supabase-js';
import { config } from './index.js';

let supabase = null;

export function getSupabase() {
  if (!config.supabaseUrl || !config.supabaseServiceKey) {
    return null;
  }
  if (!supabase) {
    supabase = createClient(config.supabaseUrl, config.supabaseServiceKey, {
      auth: { persistSession: false },
    });
  }
  return supabase;
}

const PLACEHOLDER_MARKERS = ['your-project', 'your-service-role', 'your-anon-key', 'xxx.supabase.co'];

function isRealCredential(value) {
  const v = (value || '').trim();
  if (!v) return false;
  const lower = v.toLowerCase();
  return !PLACEHOLDER_MARKERS.some((m) => lower.includes(m));
}

export function isSupabaseConfigured() {
  return isRealCredential(config.supabaseUrl) && isRealCredential(config.supabaseServiceKey);
}
