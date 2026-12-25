// Starts each real Edge Function against a fake Supabase and checks who gets in.
// Run: deno test --allow-all --no-lock tests/functions.test.ts
import { assertEquals } from 'jsr:@std/assert@1'

const MANAGER = '00000000-0000-4000-a000-000000000001'
const USER = '00000000-0000-4000-a000-000000000002'
const STRANGER = '00000000-0000-4000-a000-000000000004'
const tokens: Record<string, string> = { 'manager-token': MANAGER, 'user-token': USER, 'stranger-token': STRANGER }
const roles: Record<string, string> = { [MANAGER]: 'manager', [USER]: 'stagiaire' }
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

let privileged: string[] = []
const fake = Deno.serve({ port: 0, onListen() {} }, async (req) => {
  const url = new URL(req.url)
  if (url.pathname === '/auth/v1/user') {
    const id = tokens[(req.headers.get('Authorization') ?? '').replace('Bearer ', '')]
    return id ? json({ id, aud: 'authenticated', email: 'x@example.invalid' }) : json({ msg: 'invalid JWT' }, 401)
  }
  if (url.pathname === '/rest/v1/profiles' && req.method === 'GET') {
    if (url.searchParams.get('person_id') === `eq.${STRANGER}`) return json([{ id: USER }])
    const role = roles[(url.searchParams.get('id') ?? '').replace('eq.', '')]
    return json(role ? [{ role }] : [])
  }
  await req.body?.cancel()
  privileged.push(`${req.method} ${url.pathname}`)
  if (url.pathname === '/auth/v1/admin/users') return json({ id: STRANGER, email: 'new@example.invalid' })
  if (url.pathname === '/rest/v1/evaluations') return json({ message: 'none', code: 'PGRST116' }, 406)
  return json([], 201)
})

async function start(name: string, port: number) {
  const child = new Deno.Command(Deno.execPath(), {
    args: ['run', '--allow-all', '--no-lock', `supabase/functions/${name}/index.ts`],
    env: {
      PORT: String(port), DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}`,
      SUPABASE_URL: `http://127.0.0.1:${fake.addr.port}`,
      SUPABASE_SERVICE_ROLE_KEY: 'fake-service-key', RESEND_API_KEY: 'fake-resend-key',
    },
    stdout: 'null', stderr: 'null',
  }).spawn()
  return child
}

async function call(port: number, token: string | null, body: unknown) {
  privileged = []
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}`, {
        method: 'POST', body: JSON.stringify(body),
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      await r.body?.cancel()
      return r.status
    } catch (e) {
      if (i > 150) throw e
      await new Promise((ok) => setTimeout(ok, 200))
    }
  }
}

// std@0.168 serve() always listens on 8000, so the functions run one at a time.
for (const [name, body, managerReaches] of [
  ['create-stagiaire', { email: 'new@example.invalid', person_id: USER }, 'POST /auth/v1/admin/users'],
  ['send-evaluation', { evaluation_id: USER }, 'GET /rest/v1/evaluations'],
] as const) {
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn: async (t) => {
    const child = await start(name, 8000)
    try {
      for (const [who, token, status] of [
        ['no login', null, 401], ['public anon key', 'anon-key', 401],
        ['stranger', 'stranger-token', 403], ['normal user', 'user-token', 403],
      ] as const) {
        await t.step(`${who} is refused and nothing is touched`, async () => {
          assertEquals([await call(8000, token, body), privileged], [status, []])
        })
      }
      await t.step('manager gets through', async () => {
        await call(8000, 'manager-token', body)
        assertEquals(privileged[0], managerReaches)
      })
      if (name === 'create-stagiaire') {
        await t.step('a member who already has access does not get a second account', async () => {
          assertEquals([await call(8000, 'manager-token', { ...body, person_id: STRANGER }), privileged], [409, []])
        })
      }
    } finally { child.kill(); await child.status }
  } })
}
