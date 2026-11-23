import { getSupabase, isSupabaseConfigured } from '../config/supabase.js';
import { getLocalDB, loadStore, mutateStore } from '../utils/localStore.js';

export function useLocal() {
  return !isSupabaseConfigured();
}

export async function dbSelect(table, options = {}) {
  if (useLocal()) {
    const db = getLocalDB(table);
    const localOpts = { ...options };
    if (options.order?.column) {
      localOpts.order = `${options.order.column}.${options.order.ascending ? 'asc' : 'desc'}`;
    }
    return db.select(localOpts);
  }
  const supabase = getSupabase();
  let query = supabase.from(table).select(options.select || '*');
  if (options.eq) {
    for (const [k, v] of Object.entries(options.eq)) query = query.eq(k, v);
  }
  if (options.gte) {
    for (const [k, v] of Object.entries(options.gte)) query = query.gte(k, v);
  }
  if (options.lte) {
    for (const [k, v] of Object.entries(options.lte)) query = query.lte(k, v);
  }
  if (options.order) query = query.order(options.order.column, { ascending: options.order.ascending ?? false });
  if (options.limit) query = query.limit(options.limit);
  return query;
}

export async function dbSelectOne(table, filters) {
  if (useLocal()) return getLocalDB(table).selectOne(filters);
  const supabase = getSupabase();
  let q = supabase.from(table).select('*');
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  const { data, error } = await q.single();
  return { data, error };
}

export async function dbInsert(table, row) {
  if (useLocal()) return getLocalDB(table).insert(row);
  const { data, error } = await getSupabase().from(table).insert(row).select().single();
  return { data, error };
}

export async function dbUpdate(table, id, updates) {
  if (useLocal()) return getLocalDB(table).update(id, updates);
  const { data, error } = await getSupabase().from(table).update(updates).eq('id', id).select().single();
  return { data, error };
}

export async function dbDelete(table, id) {
  if (useLocal()) return getLocalDB(table).delete(id);
  const { error } = await getSupabase().from(table).delete().eq('id', id);
  return { data: null, error };
}

export async function dbRaw(fn) {
  if (useLocal()) return fn(loadStore(), mutateStore);
  return fn(getSupabase());
}

export { loadStore, mutateStore, getFullBackup, restoreFromBackup } from '../utils/localStore.js';
