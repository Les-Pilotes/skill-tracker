// Opens the real pages in Chrome, on a phone, a tablet and a computer, with a pretend Supabase.
// Everything is invented. Any other outside call, except the two public libraries, is refused.
// Run: deno test --allow-all --no-lock tests/pages.test.ts   (add SHOTS=folder to save pictures)
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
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

const HOSTILE = `D'Arc "Zoé" <img src=x onerror="window.hacked=1">`
const P1 = '00000000-0000-4000-b000-000000000001', P2 = '00000000-0000-4000-b000-000000000002'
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
})

type Call = { method: string; path: string; body: any }
type Options = {
  role?: 'manager' | 'stagiaire' | null // null: signed in without a profile. undefined: manager
  signedOut?: boolean
  size?: { width: number; height: number }
  reply?: (call: Call) => { status: number; body: unknown } | undefined
  delay?: number
}
// Started as a server so it can be ended at once: Chrome sometimes takes 20 seconds to quit.
const chrome = await chromium.launchServer(Deno.env.get('CHROME') ? { executablePath: Deno.env.get('CHROME') } : { channel: 'chrome' })
const browser = await chromium.connect(chrome.wsEndpoint())

async function open(path: string, o: Options, check: (page: Page, calls: Call[]) => Promise<void>) {
  const context: BrowserContext = await browser.newContext({ viewport: o.size ?? { width: 1280, height: 800 }, locale: 'fr-FR' })
  const calls: Call[] = [], problems: string[] = [], data: any = tables()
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

const SHOTS = Deno.env.get('SHOTS')
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }) }
const test = (name: string, fn: () => Promise<void>) => Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false })
const toast = (page: Page) => page.locator('.toast').last().innerText()

// ─── Every page, every screen size ───
const SIZES = { phone: { width: 375, height: 667 }, tablet: { width: 768, height: 1024 }, computer: { width: 1280, height: 800 } }
for (const [device, size] of Object.entries(SIZES)) {
  test(`${device}: every page fits, shows typed text as text, and the main buttons can be reached`, () => Promise.all([
    open('login.html', { signedOut: true, size }, async (page) => {
      await page.getByRole('button', { name: 'Se connecter avec Google' }).waitFor()
      await fits(page); await shot(page, `${device}-login`)
    }),
    ...([
      ['dashboard.html', '.person-card'], ['admin.html', 'tbody tr'],
      [`person.html?id=${P1}`, '.eval-item'], [`evaluation-new.html?person=${P1}`, '.skill-row'],
    ] as const).map(([path, ready]) => open(path, { size }, async (page) => {
      await page.locator(ready).first().waitFor()
      assertStringIncludes(await page.locator('main').innerText(), HOSTILE)
      for (const button of await page.locator('main .btn').all()) {
        const box = (await button.boundingBox())!
        assert(box.x >= 0 && box.x + box.width <= size.width, `${path}: "${await button.innerText()}" is off screen`)
      }
      await page.getByRole('link', { name: 'L\'équipe', exact: true }).click({ trial: true })
      await page.getByRole('button', { name: 'Déconnexion' }).click({ trial: true })
      if (SHOTS) await page.waitForTimeout(1200) // charts are animated
      await shot(page, `${device}-${path.split('.')[0]}`); await fits(page)
    })),
    open('admin.html', { size: { ...size, height: Math.min(size.height, 600) } }, async (page) => {
      await page.getByRole('button', { name: '+ Ajouter quelqu\'un' }).click()
      assertEquals(await page.locator('.swatch').count(), 10)
      assert(!(await page.locator('#person-modal').innerText()).includes('${'), 'raw code is shown')
      const box = (await page.locator('#modal-save-btn').boundingBox())!
      assert(box.y + box.height <= Math.min(size.height, 600), 'the save button is below the window')
      await fits(page); await shot(page, `${device}-new-member`)
    }),
  ]).then(() => {}))
}
async function fits(page: Page) {
  const [wide, seen] = await page.evaluate('[document.documentElement.scrollWidth, document.documentElement.clientWidth]') as number[]
  assert(wide <= seen, `the page is wider than the screen: ${wide} > ${seen}`)
}

// ─── Signing in ───
test('a failed sign-in is explained', async () => {
  const cases: [string, string][] = [
    ['index.html?error=access_denied&error_code=signup_disabled', 'Demande à ton manager'],
    ['dashboard.html#error=access_denied&error_code=signup_disabled', 'Demande à ton manager'],
    ['index.html?error=invalid_request&error_code=bad_oauth_state', 'bad_oauth_state'],
    ['login.html?error=no_person', 'relié à aucune fiche'],
    ['login.html?error=<img src=x onerror="window.hacked=1">', '<img'],
  ]
  await Promise.all(cases.map(([path, text]) => open(path, { signedOut: true }, async (page) => {
    await page.waitForURL('**/login.html*')
    await page.locator('#error-msg.show').waitFor()
    assertStringIncludes(await page.locator('#error-msg').innerText(), text)
  })))
})
test('an account without a profile is told what to do', () => open('dashboard.html', { role: null }, async (page) => {
  await page.locator('#error-msg.show').waitFor()
  assertStringIncludes(await page.locator('#error-msg').innerText(), 'Demande à ton manager')
}))
test('database down: a clear message, and nobody is signed out', async () => {
  await Promise.all(['dashboard.html', 'admin.html', `person.html?id=${P1}`, `evaluation-new.html?person=${P1}`].map((path) =>
    open(path, { reply: (c) => c.path.startsWith('/rest/') ? { status: 503, body: { message: 'down' } } : undefined }, async (page) => {
      await page.getByText('Ça ne répond pas').waitFor()
      assert(await page.evaluate(`!!localStorage.getItem('sb-hqitmgdieygglffauycj-auth-token')`))
    })))
})
test('a normal user never sees a manager screen, and lands on their own profile', async () => {
  await Promise.all(['dashboard.html', 'admin.html', `evaluation-new.html?person=${P1}`].map((path) =>
    open(path, { role: 'stagiaire', delay: 700 }, async (page) => {
      await page.waitForTimeout(350)
      for (const text of ['L\'équipe', '+ Ajouter quelqu\'un']) assertEquals(await page.getByText(text, { exact: true }).filter({ visible: true }).count(), 0)
      await page.waitForURL(`**/person.html?id=${P1}`)
      await page.locator('.eval-item').first().waitFor()
      for (const text of ['Tableau de bord', 'Modifier', 'Envoyer', 'Compétences', '+ Nouveau bilan']) {
        assertEquals(await page.getByText(text, { exact: true }).filter({ visible: true }).count(), 0, text)
      }
    })))
})

// ─── Members ───
test('a new member with access: no password anywhere', () => open('admin.html', {}, async (page, calls) => {
  await page.getByRole('button', { name: '+ Ajouter quelqu\'un' }).click()
  assertEquals(await page.locator('input[type=password]').count(), 0)
  await page.fill('#f-name', 'Invented Three'); await page.fill('#f-role', 'Stagiaire')
  await page.fill('#f-email', 'three@example.invalid'); await page.check('#f-access')
  await page.click('#modal-save-btn')
  assertStringIncludes(await toast(page), '@les-pilotes.fr')
  await page.fill('#f-email', 'three@les-pilotes.fr'); await page.click('#modal-save-btn')
  await page.getByText('C\'est ajouté, accès compris').waitFor()
  assertEquals(calls.filter((c) => c.path.endsWith('create-stagiaire')).map((c) => c.body), [{ email: 'three@les-pilotes.fr', person_id: P2 }])
  assertEquals(calls.find((c) => c.method === 'POST' && c.path.endsWith('/skills'))!.body.length, 11)
}))
test('access refused: the member is saved and the reason is shown', () => open('admin.html', {
  reply: (c) => c.path.endsWith('create-stagiaire') ? { status: 409, body: { error: 'Cette personne a déjà un accès.' } } : undefined,
}, async (page) => {
  await page.getByRole('button', { name: 'Modifier' }).first().click()
  await page.check('#f-access'); await page.click('#modal-save-btn')
  await page.getByText('Fiche enregistrée. Mais pas d\'accès créé. Cette personne a déjà un accès.').waitFor()
}))
test('deleting: an account in the way is explained, and the button works again', async () => {
  let refuse = true
  await open('admin.html', {
    reply: (c) => c.method === 'DELETE' && refuse ? { status: 409, body: { code: '23503', message: 'violates foreign key' } } : undefined,
  }, async (page) => {
    await page.getByRole('button', { name: 'Supprimer' }).first().click()
    assertStringIncludes(await page.locator('#delete-modal-body').innerText(), HOSTILE)
    await page.click('#delete-confirm-btn')
    await page.getByText('Cette personne a un accès au site').waitFor()
    refuse = false
    await page.click('#delete-confirm-btn')
    await page.getByText('C\'est supprimé').waitFor()
  })
})

// ─── Reviews ───
test('a new review is saved with every score', () => open(`evaluation-new.html?person=${P1}`, {}, async (page, calls) => {
  await page.locator('.skill-row').first().waitFor()
  await page.click('#save-btn'); assertStringIncludes(await toast(page), 'Il manque 6 notes')
  for (const row of await page.locator('.skill-row').all()) await row.getByRole('button', { name: '4 sur 5' }).click()
  await page.click('#save-btn'); await page.waitForURL('**/person.html*')
  assertEquals(calls.find((c) => c.method === 'POST' && c.path.endsWith('evaluation_scores'))!.body.map((s: any) => s.score), [4, 4, 4, 4, 4, 4])
}))
test('the email carries the radar of the review being sent, then cannot be sent twice', () => open(`person.html?id=${P1}`, {}, async (page, calls) => {
  await page.locator('.eval-item').first().waitFor()
  assertStringIncludes(await page.locator('.eval-item').last().innerText(), 'Envoyé le 02/10/2026')
  const send = (n: number) => page.locator('.eval-item').nth(n).getByRole('button', { name: 'Envoyer' })
  await send(1).click(); await page.click('#email-confirm-btn') // e2, the older one
  await page.getByText('Envoyé le 25/12/2026').waitFor()
  assertEquals(await send(1).count(), 0)
  await send(0).click(); await page.click('#email-confirm-btn') // e3, the latest
  await page.getByText('Envoyé le 25/12/2026').nth(1).waitFor()
  assertEquals(await page.getByRole('button', { name: 'Envoyer le bilan' }).count(), 0)
  const sent = calls.filter((c) => c.path.endsWith('send-evaluation')).map((c) => c.body)
  assertEquals(sent.map((b) => b.evaluation_id), ['e2', 'e3'])
  for (const b of sent) assert(b.radar_image.startsWith('iVBORw0KGgo') && b.radar_image.length < 400_000, `image: ${b.radar_image?.length}`)
  assert(sent[0].radar_image !== sent[1].radar_image, 'both emails carry the same radar')
  if (SHOTS) await Deno.writeFile(`${SHOTS}/email-radar.png`, Uint8Array.from(atob(sent[1].radar_image), (c) => c.charCodeAt(0)))
}))
test('an email that fails says why, and can be tried again', () => open(`person.html?id=${P1}`, {
  reply: (c) => c.path.endsWith('send-evaluation') ? { status: 502, body: { error: 'On a envoyé trop d\'emails aujourd\'hui.' } } : undefined,
}, async (page) => {
  await page.locator('.eval-item').first().getByRole('button', { name: 'Envoyer' }).click()
  await page.click('#email-confirm-btn')
  await page.getByText('Pas envoyé. On a envoyé trop d\'emails aujourd\'hui.').waitFor()
  await page.click('#email-confirm-btn', { trial: true })
}))
test('editing a review keeps typed text as it was', () => open(`person.html?id=${P1}`, {}, async (page, calls) => {
  await page.locator('.eval-item').first().getByRole('button', { name: 'Modifier' }).click()
  assertEquals(await page.locator('.eval-item textarea').inputValue(), HOSTILE)
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByText('C\'est modifié').waitFor()
  assertEquals(calls.find((c) => c.method === 'PATCH' && c.path.endsWith('evaluations'))!.body.general_comment, HOSTILE)
}))
Deno.test({ name: 'close the browser', sanitizeOps: false, sanitizeResources: false, fn: () => { chrome.process().kill('SIGKILL'); stop.abort() } })
