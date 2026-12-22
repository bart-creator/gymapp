import 'expo-sqlite/localStorage/install';

import { type SupabaseClient, createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Remote, Row } from './engine';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** null until the project URL and the publishable (anon) key are set in .env.local. The service_role key never goes here. */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }) : null;

// Refresh the session only while the app is on screen (Supabase's guidance for React Native).
if (supabase) {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}

function client() {
  if (!supabase) throw new Error('Synchronizacja nie jest skonfigurowana.');
  return supabase;
}

/** Anonymous account, created once per install. Removing the app removes it; pairing restores access. */
export async function ensureSignedIn() {
  const sb = client();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await sb.auth.signInAnonymously();
  if (error) throw error;
  return signed.user!.id;
}

export async function createHousehold(): Promise<string> {
  await ensureSignedIn();
  const { data, error } = await client().rpc('create_household');
  if (error) throw error;
  return data as string;
}

export async function createPairingCode(householdId: string): Promise<string> {
  await ensureSignedIn();
  const { data, error } = await client().rpc('create_pairing_code', { h: householdId });
  if (error) throw error;
  return data as string;
}

/** null for a wrong or expired code. */
export async function redeemPairingCode(code: string): Promise<string | null> {
  await ensureSignedIn();
  const { data, error } = await client().rpc('redeem_pairing_code', { c: code });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export const supabaseRemote: Remote = {
  async push(table, rows) {
    const { data, error } = await client().from(table).upsert(rows, { onConflict: 'id' }).select('id, server_rev');
    if (error) throw error;
    return (data ?? []).map((r) => ({ id: r.id as string, server_rev: Number(r.server_rev) }));
  },
  async pull(table, householdId, since, limit) {
    const { data, error } = await client().from(table).select('*').eq('household_id', householdId).gt('server_rev', since).order('server_rev').limit(limit);
    if (error) throw error;
    return (data ?? []) as Row[];
  },
};
