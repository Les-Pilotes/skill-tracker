// The loop: what comes next, then "Ma mission", "Sa mission" and "Mon CV" in a real browser.
// Run: deno test --allow-all --no-lock tests/loop.test.ts   (add SHOTS=folder to save pictures)
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { closing, fits, HOSTILE, IDEAS, mission, open, P1, P2, shot, SIZES, test, toast } from './browser.ts'
import '../app/js/loop.js'
const { nextMission, onCv } = globalThis as any

const NOW = '2026-12-20T10:00:00Z'
const closed = (more: Record<string, unknown> = {}) => mission({ outcome: 'ok', answer: 'Dix appels.', answered_at: NOW, cv_line: '10 jeunes appelés', verdict: 'ok', closed_at: NOW, ...more })

// ─── What comes next ───
test('the suggestion follows the review', () => {
  const cases: [string, Record<string, unknown> | null, unknown[]][] = [
    ['nothing yet', null, [null, 0, 'start']],
    ['got it: harder, less help', { help: 0 }, ['k1-2', 1, 'up']],
    ['got it, already alone', { help: 2, idea_id: 'k1-2' }, ['k1-3', 2, 'up']],
    ['got the hardest one: another skill', { idea_id: 'k1-3' }, [null, 0, 'done']],
    ['got one the manager wrote', { idea_id: null, help: 1 }, [null, 2, 'up']],
    ['getting there: same, less help', { verdict: 'almost', help: 0 }, ['k1-1', 1, 'same']],
    ['getting there, already alone', { verdict: 'almost', help: 2 }, ['k1-1', 2, 'retry']],
    ['getting there but struggled: same help', { verdict: 'almost', outcome: 'ko', help: 1 }, ['k1-1', 1, 'retry']],
    ['stuck: more help', { verdict: 'stuck', outcome: 'ko', idea_id: 'k1-2', help: 2 }, ['k1-2', 1, 'more']],
    ['stuck with full help: easier', { verdict: 'stuck', outcome: 'ko', idea_id: 'k1-2', help: 0 }, ['k1-1', 0, 'down']],
    ['stuck on the easiest', { verdict: 'stuck', outcome: 'ko', help: 0 }, ['k1-1', 0, 'retry']],
  ]
  for (const [name, last, want] of cases) {
    const n = nextMission(last && closed(last), IDEAS)
    assertEquals([n.idea, n.help, n.why], want, name)
  }
  return Promise.resolve()
})
test('only what worked goes on the CV', () => {
  assertEquals([closed(), closed({ verdict: 'almost' }), closed({ verdict: 'almost', outcome: 'ko' }), closed({ verdict: 'stuck' }), mission()].map(onCv), [true, true, false, false, false])
  return Promise.resolve()
})

// ─── Every screen size, with hostile text everywhere ───
const nasty = { title: HOSTILE, success: HOSTILE, answer: HOSTILE, note: HOSTILE, cv_line: HOSTILE }
for (const [device, size] of Object.entries(SIZES)) {
  test(`${device}: the three screens fit and show typed text as text`, () => Promise.all(([
    ['mission.html', 'stagiaire', [closed({ id: 'm0', ...nasty }), mission({ title: HOSTILE, success: HOSTILE })], 'mission'],
    ['mission.html', 'stagiaire', [mission()], 'mission-first'],
    [`review.html?id=${P1}`, 'manager', [closed({ id: 'm0', ...nasty }), mission({ ...nasty, note: null, outcome: 'ko', answered_at: NOW })], 'review'],
    [`review.html?id=${P1}`, 'manager', [closed({ note: 'Bravo.' })], 'next'],
    ['cv.html', 'stagiaire', [closed(nasty)], 'cv'],
    [`cv.html?id=${P1}`, 'manager', [closed(nasty)], 'cv-manager'],
  ] as const).map(([path, role, missions, name]) => open(path, { role, size, missions: [...missions] }, async (page) => {
    await page.locator('main h1').waitFor()
    await page.waitForTimeout(1200)
    await fits(page)
    if (name !== 'mission-first' && name !== 'next') assertStringIncludes(await page.locator('main').innerText(), HOSTILE)
    for (const b of await page.locator('main .btn:visible, #top a').all()) {
      const box = (await b.boundingBox())!
      assert(box.height >= 44 && box.x >= 0 && box.x + box.width <= size.width, `${name}: "${await b.innerText()}" is off screen or too small`)
    }
    await shot(page, `${device}-${name}`)
  }))).then(() => {}))
}

// ─── The person ───
test('the person says they are stuck, then answers, then changes their answer', () => open('mission.html', { role: 'stagiaire', missions: [mission()] }, async (page, calls) => {
  await page.getByText('jeudi 14 janvier').waitFor()
  await page.getByRole('button', { name: 'Je bloque' }).click()
  await page.getByText('C\'est noté, tu bloques').waitFor()
  await page.getByRole('button', { name: 'C\'est fait' }).click()
  await page.getByText('Par exemple : Exemple 1. Mets tes vrais chiffres.').waitFor()
  assertEquals(await page.locator('#line').inputValue(), '', 'an example must never be filled in')
  const send = () => page.getByRole('button', { name: 'Envoyer' }).click()
  await send(); await page.getByText('Choisis comment').waitFor()
  await page.getByText('Ça s\'est bien passé').click(); await send(); await page.getByText('Raconte en une phrase').waitFor()
  await page.fill('#words', 'Dix appels.'); await page.fill('#line', '10 jeunes appelés'); await send()
  await page.getByText('« Dix appels. »').waitFor()
  await page.getByRole('button', { name: 'Modifier' }).click()
  assertEquals([await page.locator('#words').inputValue(), await page.locator('#line').inputValue()], ['Dix appels.', '10 jeunes appelés'])
  assertEquals(calls.filter((c) => c.path.endsWith('answer_mission')).map((c) => c.body.p_outcome), ['stuck', 'ok'])
}))
test('an answer that fails to send is not lost', () => open('mission.html', {
  role: 'stagiaire', missions: [mission()], reply: (c) => c.path.endsWith('answer_mission') ? { status: 503, body: {} } : undefined,
}, async (page) => {
  await page.getByRole('button', { name: 'C\'est fait' }).click()
  await page.getByText('J\'ai galéré').click(); await page.fill('#words', 'Long texte'); await page.getByRole('button', { name: 'Envoyer' }).click()
  await page.getByText('Le site ne répond pas').waitFor()
  assertEquals(await page.locator('#words').inputValue(), 'Long texte')
  await page.getByRole('button', { name: 'Envoyer' }).click({ trial: true })
}))
test('someone without a mission keeps the page they know', () => open('mission.html', { role: 'stagiaire' }, async (page) => {
  await page.waitForURL(`**/person.html?id=${P1}`); await page.locator('.eval-item').first().waitFor()
}))
test('a normal user cannot open the manager\'s page', () => open(`review.html?id=${P1}`, { role: 'stagiaire', missions: [mission()] }, async (page) => {
  await page.waitForURL('**/mission.html'); await page.getByText('Salut').waitFor()
}))

// ─── The manager ───
test('a whole month: give a mission, close it, the next one is ready', () => open(`review.html?id=${P2}`, {}, async (page, calls) => {
  const last = (m: string) => calls.filter((c) => c.method === m && c.path.endsWith('/missions')).pop()!.body
  await page.getByText('On commence petit.').waitFor()
  await page.getByText('Parler à des inconnus').click()
  await page.getByText('Appeler 20 jeunes (1)').click()
  assertEquals(await page.locator('#success').inputValue(), '10 jeunes s\'inscrivent.')
  assert(!await page.locator('#title').isVisible(), 'a ready-made mission must not ask for a title')
  const [dot, words] = await Promise.all(['input', 'b'].map((x) => page.locator(`.choice ${x}`).first().boundingBox()))
  assert(words!.x - (dot!.x + dot!.width) >= 10, 'the choice touches its label')
  await page.getByText('Avec quelqu\'un à appeler').click()
  await page.getByRole('button', { name: 'Donner cette mission' }).click()
  await page.getByText('Invented apprend à').waitFor()
  assertEquals([last('POST').person_id, last('POST').idea_id, last('POST').help], [P2, 'k1-2', 1])
  const finish = page.getByRole('button', { name: 'Terminer et choisir la suite' })
  await finish.click(); await page.getByText('Il manque la réponse').waitFor()
  await page.getByText('Ça s\'est bien passé').click(); await page.fill('#words', 'Six inscrits.')
  await finish.click(); await page.getByText('Donne ton avis').waitFor()
  await page.getByText('C\'est bon', { exact: true }).click(); await page.fill('#note', 'Bravo.')
  await finish.click()
  await page.getByText('On monte d\'un cran').waitFor()
  assertEquals([last('PATCH').verdict, last('PATCH').answer, last('PATCH').note], ['ok', 'Six inscrits.', 'Bravo.'])
  assertEquals(await page.locator('input[name=idea]:checked').inputValue(), 'k1-3')
  assertEquals(await page.locator('input[name=help]:checked').inputValue(), '2')
}))
test('the manager writes their own mission, changes it, then removes it', () => open(`review.html?id=${P2}`, {}, async (page, calls) => {
  await page.getByText('Mener un groupe').click()
  await page.getByText('Écrire une autre mission').click()
  await page.getByRole('button', { name: 'Donner cette mission' }).click(); await page.getByText('Il manque la mission.').waitFor()
  await page.fill('#title', 'Présenter l\'association'); await page.fill('#success', 'on te pose trois questions')
  await page.getByText('En solo').click()
  assertEquals(await page.locator('#title').inputValue(), 'Présenter l\'association', 'typed text is kept')
  await page.getByRole('button', { name: 'Donner cette mission' }).click()
  await page.getByRole('button', { name: 'Modifier la mission' }).click()
  await page.fill('#title', 'Présenter le concours'); await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.locator('.say').getByText('présenter le concours').waitFor()
  assertEquals(calls.find((c) => c.method === 'POST' && c.path.endsWith('/missions'))!.body.idea_id, null)
  page.on('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Retirer la mission' }).click()
  await page.getByText('On commence petit.').waitFor()
}))
test('the person answers while the manager is writing: nothing is overwritten', () => open(`review.html?id=${P1}`, {
  missions: [mission()], reply: (c) => c.method === 'PATCH' ? { status: 200, body: [] } : undefined,
}, async (page) => {
  await page.getByText('J\'ai galéré').click(); await page.fill('#words', 'x'); await page.getByText('Ça bloque').click()
  await page.getByRole('button', { name: 'Terminer' }).click()
  await page.getByText('vient peut-être de répondre').waitFor()
}))
test('the manager sees who is stuck', () => open(`review.html?id=${P1}`, { missions: [mission({ stuck_at: NOW })] }, async (page) => {
  await page.getByText('bloque depuis le 20 décembre 2026').waitFor()
}))

// ─── The CV ───
test('the CV, LinkedIn and letter come from the missions, and a line can be changed', () => open('cv.html', {
  role: 'stagiaire', missions: [closed(), closed({ id: 'm2', verdict: 'stuck', cv_line: 'Raté' }), mission({ id: 'm3' })],
}, async (page, calls) => {
  const paper = page.locator('#paper')
  await paper.waitFor()
  assertStringIncludes(await paper.innerText(), '10 jeunes appelés'); assert(!(await paper.innerText()).includes('Raté'))
  await page.getByRole('button', { name: 'Lettre' }).click()
  assertStringIncludes(await paper.innerText(), 'j\'ai dû appeler 10 jeunes (1). Dix appels.')
  await page.fill('[data-line=m1]', '12 jeunes appelés'); await page.locator('[data-line=m1]').blur()
  await page.getByText('C\'est enregistré').waitFor()
  await page.getByRole('button', { name: 'CV', exact: true }).click()
  assertStringIncludes(await paper.innerText(), '12 jeunes appelés')
  assertEquals(calls.find((c) => c.path.endsWith('set_cv_line'))!.body, { p_mission: 'm1', p_cv_line: '12 jeunes appelés' })
}))
test('a manager reads the CV but cannot change it', () => open(`cv.html?id=${P1}`, { missions: [closed()] }, async (page) => {
  await page.locator('#paper').waitFor(); assertEquals(await page.locator('[data-line]').count(), 0)
}))
test('database down: a clear message on the three screens', () => Promise.all(([['mission.html', 'stagiaire'], [`review.html?id=${P1}`, 'manager'], ['cv.html', 'stagiaire']] as const).map(([path, role]) =>
  open(path, { role, reply: (c) => c.path.endsWith('/missions') ? { status: 503, body: {} } : undefined }, async (page) => {
    await page.getByText('Ça ne répond pas').waitFor()
  }))).then(() => {}))
closing()
