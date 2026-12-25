import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { requireManager } from '../_shared/require-manager.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Validate required env vars at startup
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

if (!SUPABASE_URL) throw new Error('Missing env var: SUPABASE_URL')
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing env var: SUPABASE_SERVICE_ROLE_KEY')

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabase = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY
    )

    const refusal = await requireManager(req, supabase, corsHeaders)
    if (refusal) return refusal

    const { email, person_id } = await req.json()
    if (!email || !person_id) throw new Error('email et person_id requis')

    const conflict = (error: string) => new Response(JSON.stringify({ error }), {
      status: 409,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

    const { data: existing, error: existingErr } = await supabase
      .from('profiles').select('id').eq('person_id', person_id)
    if (existingErr) throw existingErr
    if (existing.length) return conflict('Cette personne a déjà un accès.')

    // No password: people sign in with Google, matched by their email address.
    const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true
    })

    if (authErr?.code === 'email_exists') return conflict('Cette adresse a déjà un accès.')
    if (authErr) throw authErr

    const userId = authData.user.id

    // Create profile
    const { error: profileErr } = await supabase
      .from('profiles')
      .insert({ id: userId, role: 'stagiaire', person_id })

    if (profileErr) {
      // Rollback: delete auth user
      await supabase.auth.admin.deleteUser(userId)
      throw profileErr
    }

    return new Response(JSON.stringify({ success: true, user_id: userId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
