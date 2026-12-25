// These functions use the service role key, which bypasses every database rule.
// Supabase's own JWT check is not enough: it also accepts the public anon key.
// Returns null when the caller is a manager, otherwise the refusal to send back.
export async function requireManager(
  req: Request,
  // deno-lint-ignore no-explicit-any
  admin: any,
  headers: Record<string, string>,
): Promise<Response | null> {
  const refuse = (status: number, error: string) =>
    new Response(JSON.stringify({ error }), {
      status,
      headers: { ...headers, 'Content-Type': 'application/json' },
    })

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return refuse(401, 'Connexion requise')

  const { data, error } = await admin.auth.getUser(token)
  if (error || !data?.user) return refuse(401, 'Connexion requise')

  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle()

  if (profile?.role !== 'manager') return refuse(403, 'Réservé aux managers')
  return null
}
