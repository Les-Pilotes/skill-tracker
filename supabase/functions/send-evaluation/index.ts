import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { requireManager } from '../_shared/require-manager.ts'
import { buildReviewEmail, sendErrorText } from '../_shared/review-email.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Validate required env vars at startup
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

if (!SUPABASE_URL) throw new Error('Missing env var: SUPABASE_URL')
if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing env var: SUPABASE_SERVICE_ROLE_KEY')
if (!RESEND_API_KEY) throw new Error('Missing env var: RESEND_API_KEY')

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

    const { evaluation_id, cc, radar_image } = await req.json()
    if (!evaluation_id) throw new Error('evaluation_id requis')

    // Validate cc is array of strings if provided
    const ccList: string[] = Array.isArray(cc) ? cc.filter((e: any) => typeof e === 'string' && e.includes('@')) : []

    // Fetch evaluation with person and scores
    const { data: ev, error: evErr } = await supabase
      .from('evaluations')
      .select(`
        *,
        people (name, email, color),
        evaluation_scores (score, comment, skills (name))
      `)
      .eq('id', evaluation_id)
      .single()

    if (evErr || !ev) throw new Error('Bilan introuvable')

    // Guard: prevent double-send
    if (ev.email_sent_at) {
      return new Response(JSON.stringify({
        error: 'Ce bilan a déjà été envoyé.',
        email_sent_at: ev.email_sent_at
      }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const person = ev.people
    if (!person?.email) throw new Error('Il manque son adresse email')

    // Send via Resend
    const resendKey = RESEND_API_KEY
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Pilotes Academy <noreply@les-pilotes.fr>',
        to: [person.email],
        ...(ccList.length > 0 ? { cc: ccList } : {}),
        ...buildReviewEmail(ev, radar_image)
      })
    })

    if (!resendRes.ok) {
      const err = await resendRes.text()
      console.error(`Resend ${resendRes.status}: ${err}`)
      return new Response(JSON.stringify({ error: sendErrorText(resendRes.status, err) }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // Mark email as sent to prevent double-sends
    const sentAt = new Date().toISOString()
    const { error: updateErr } = await supabase
      .from('evaluations')
      .update({ email_sent_at: sentAt })
      .eq('id', evaluation_id)

    if (updateErr) {
      console.error('Warning: email sent but failed to update email_sent_at:', updateErr.message)
    }

    return new Response(JSON.stringify({ success: true, email_sent_at: sentAt }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
