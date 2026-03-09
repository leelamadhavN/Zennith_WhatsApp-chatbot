// supabase/functions/_shared/supabase-client.ts
// Shared Supabase client for edge functions

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

let supabaseClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) return supabaseClient;

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  supabaseClient = createClient(supabaseUrl, supabaseServiceKey);
  return supabaseClient;
}
