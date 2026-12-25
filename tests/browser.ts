// Shared by the page tests: opens the real pages in Chrome with a pretend Supabase.
// Everything is invented. Any other outside call, except the two public libraries, is refused.
// Add SHOTS=folder to save pictures.
import { assert, assertEquals } from 'jsr:@std/assert@1'
import { type BrowserContext, chromium, type Page } from 'npm:playwright-core@1.56.1'

const APP = new URL('../app/', import.meta.url)
const TYPES: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' }
const stop = new AbortController()
const site = Deno.serve({ signal: stop.signal, port: 0, hostname: '127.0.0.1', onListen() {} }, async (req) => {
  const path = new URL(req.url).pathname.slice(1) || 'index.html'
  try {
    return new Response(await Deno.readFile(new URL(path, APP)), {
      headers: { 'content-type': `${TYPES[path.split('.').pop()!]}; charset=utf-8` },
    })
  } catch { return new Response('no', { status: 404 }) }
})
const SITE = `http://127.0.0.1:${site.addr.port}`
const API = 'https://hqitmgdieygglffauycj.supabase.co'

export const HOSTILE = `D'Arc "Zoé" <img src=x onerror="window.hacked=1">`
export const P1 = '00000000-0000-4000-b000-000000000001', P2 = '00000000-0000-4000-b000-000000000002'
const ME = '00000000-0000-4000-a000-000000000001'
const names = ['Communication', 'Gestion du Stress', 'Informatique', 'Leadership', 'Organisation', HOSTILE]
const evaluation = (id: string, date: string, scores: number[], sent: string | null) => ({
  id, person_id: P1, created_at: date, general_comment: HOSTILE, email_sent_at: sent,
  evaluation_scores: scores.map((score, i) => ({
    id: `${id}-${i}`, evaluation_id: id, skill_id: `s${i}`, score, comment: i ? null : HOSTILE, skills: { name: names[i] },
  })),
})
const tables = () => ({
  people: [
    { id: P1, name: HOSTILE, role: HOSTILE, color: 'red" onclick="window.hacked=1', email: 'one@les-pilotes.fr', start_date: '2026-09-01' },
    { id: P2, name: 'Invented Two', role: 'Service civique', color: '#2D7A4F', email: null, start_date: null },
  ] as Record<string, unknown>[],
  skills: names.map((name, i) => ({ id: `s${i}`, person_id: P1, name })),
  evaluations: [
    evaluation('e1', '2026-10-01T10:00:00Z', [1, 1, 1, 1, 1, 1], '2026-10-02T10:00:00Z'),
    evaluation('e2', '2026-11-01T10:00:00Z', [2, 5, 2, 5, 2, 5], null),
    evaluation('e3', '2026-12-01T10:00:00Z', [3, 4, 5, 4, 3, 2], null),
  ],
  skill_library: SKILLS, mission_ideas: IDEAS, missions: [],
})
export const SKILLS = [
  { id: 'k1', name: 'Parler à des inconnus', cv_name: 'Communiquer à l\'oral', position: 1 },
  { id: 'k2', name: 'Mener un groupe', cv_name: 'Coopérer', position: 2 },
]
export const IDEAS = [1, 2, 3].flatMap((rung) => SKILLS.map((s) => ({
  id: `${s.id}-${rung}`, skill_id: s.id, rung, title: `Appeler ${rung * 10} jeunes (${s.position})`, success: `${rung * 5} jeunes s'inscrivent.`, cv_example: `Exemple ${rung}`,
})))
export const mission = (more: Record<string, unknown> = {}) => ({
  id: 'm1', person_id: P1, skill_id: 'k1', idea_id: 'k1-1', title: 'Appeler 10 jeunes (1)', success: '5 jeunes s\'inscrivent.', help: 0, review_on: '2027-01-14',
  created_at: '2026-12-01T10:00:00Z', stuck_at: null, outcome: null, answer: null, answered_at: null, cv_line: null, verdict: null, note: null, closed_at: null, ...more,
})

type Call = { method: string; path: string; body: any }
type Options = {
  role?: 'manager' | 'stagiaire' | null // null: signed in without a profile. undefined: manager
  signedOut?: boolean
  size?: { width: number; height: number }
  reply?: (call: Call) => { status: number; body: unknown } | undefined
  delay?: number
  missions?: Record<string, unknown>[]
}
// Started as a server so it can be ended at once: Chrome sometimes takes 20 seconds to quit.
const chrome = await chromium.launchServer(Deno.env.get('CHROME') ? { executablePath: Deno.env.get('CHROME') } : { channel: 'chrome' })
const browser = await chromium.connect(chrome.wsEndpoint())

export async function open(path: string, o: Options, check: (page: Page, calls: Call[]) => Promise<void>) {
  const context: BrowserContext = await browser.newContext({ viewport: o.size ?? { width: 1280, height: 800 }, locale: 'fr-FR' })
  const calls: Call[] = [], problems: string[] = [], data: any = tables()
  if (o.missions) data.missions = structuredClone(o.missions)
  const role = o.role === undefined ? 'manager' : o.role
  const b64 = (v: unknown) => btoa(JSON.stringify(v)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const user = { id: ME, aud: 'authenticated', email: 'someone@les-pilotes.fr' }
  const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME, exp })}.c2ln`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }
  if (!o.signedOut) {
    // Only the first time, so that being signed out by the site is noticed.
    await context.addInitScript(`if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1');
      localStorage.setItem('sb-hqitmgdieygglffauycj-auth-token', ${JSON.stringify(JSON.stringify(session))}) }`)
  }
  await context.route((url) => url.origin !== SITE && url.origin !== 'https://cdn.jsdelivr.net', (route) => {
    if (route.request().url().startsWith('data:')) return route.continue()
    problems.push('outside call: ' + route.request().url()); return route.abort()
  })
  await context.route(API + '/**', async (route) => {
    const req = route.request(), url = new URL(req.url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers })
    const call: Call = { method: req.method(), path: url.pathname, body: req.postDataJSON?.() ?? null }
    calls.push(call)
    const send = (status: number, body: unknown) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) })
    const custom = o.reply?.(call)
    if (custom) return send(custom.status, custom.body)
    if (url.pathname === '/auth/v1/user') return send(200, user)
    if (url.pathname.startsWith('/auth/')) return route.fulfill({ status: 204, headers })
    if (url.pathname.startsWith('/functions/')) return send(200, { success: true, email_sent_at: '2026-12-25T10:00:00Z' })
    const table = url.pathname.split('/').pop()!
    // Missions are remembered. Who may do what is tested on the real rules, in access.sql.
    const today = new Date().toISOString(), a = call.body
    if (table === 'answer_mission') {
      const m = data.missions.find((x: any) => x.id === a.p_mission && !x.closed_at)
      if (!m) return send(403, { code: '42501', message: 'no' })
      if (a.p_outcome === 'stuck' || a.p_outcome === 'going') m.stuck_at = a.p_outcome === 'stuck' ? today : null
      else Object.assign(m, { outcome: a.p_outcome, answer: a.p_answer, cv_line: a.p_cv_line || null, answered_at: today })
      return route.fulfill({ status: 204, headers })
    }
    if (table === 'set_cv_line') { data.missions.find((x: any) => x.id === a.p_mission).cv_line = a.p_cv_line; return route.fulfill({ status: 204, headers }) }
    if (table === 'missions') {
      const at = (x: any) => ['id', 'person_id'].every((k) => !url.searchParams.has(k) || url.searchParams.get(k) === 'eq.' + x[k]) &&
        ['closed_at', 'answered_at'].every((k) => url.searchParams.get(k) !== 'is.null' || !x[k])
      const hit = data.missions.filter(at)
      if (req.method() === 'POST') { data.missions.push({ ...mission(), id: 'm' + (data.missions.length + 1), created_at: today, ...a }); return send(201, []) }
      if (req.method() === 'PATCH') { hit.forEach((x: any) => Object.assign(x, a)); return send(200, hit.map((x: any) => ({ id: x.id }))) }
      if (req.method() === 'DELETE') { data.missions = data.missions.filter((x: any) => !at(x)); return route.fulfill({ status: 204, headers }) }
      return send(200, hit.map((x: any) => ({ ...x, skill_library: SKILLS.find((s) => s.id === x.skill_id) })))
    }
    if (table === 'profiles') {
      if (o.delay) await new Promise((ok) => setTimeout(ok, o.delay))
      return send(200, role ? [{ id: ME, role, person_id: role === 'stagiaire' ? P1 : null }] : [])
    }
    const one = req.headers()['accept']?.includes('vnd.pgrst.object')
    if (req.method() === 'POST') return send(201, one ? { ...call.body, id: P2 } : [])
    if (req.method() === 'PATCH') return send(200, one ? { ...data.people[0], ...call.body } : [])
    if (req.method() === 'DELETE') return route.fulfill({ status: 204, headers })
    let rows = table === 'evaluation_scores' ? data.evaluations.flatMap((e: any) => e.evaluation_scores) : data[table] ?? []
    for (const key of ['id', 'person_id']) {
      const v = url.searchParams.get(key)
      if (v?.startsWith('eq.')) rows = rows.filter((r: any) => r[key] === v.slice(3))
    }
    if (url.searchParams.get('order')?.includes('desc')) rows = [...rows].reverse()
    return one ? send(rows[0] ? 200 : 406, rows[0] ?? { code: 'PGRST116', message: 'none' }) : send(200, rows)
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push('page error: ' + e.message))
  page.setDefaultTimeout(8000)
  try {
    await page.goto(`${SITE}/${path}`)
    await check(page, calls)
    assertEquals(await page.evaluate('window.hacked'), undefined, 'typed text was executed')
    assertEquals(problems, [])
  } finally { await context.close() }
}

export const SHOTS = Deno.env.get('SHOTS')
export const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }) }
export const test = (name: string, fn: () => Promise<void>) => Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false })
export const toast = (page: Page) => page.locator('.toast').last().innerText()

export const SIZES = { phone: { width: 375, height: 667 }, tablet: { width: 768, height: 1024 }, computer: { width: 1280, height: 800 } }
export async function fits(page: Page) {
  const [wide, seen] = await page.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]') as number[]
  assert(wide <= seen, `the page is wider than the screen: ${wide} > ${seen}`)
}
// Call it last: Chrome is shared by every test of the file.
export const closing = () => Deno.test({ name: 'close the browser', sanitizeOps: false, sanitizeResources: false, fn: () => { chrome.process().kill('SIGKILL'); stop.abort() } })
