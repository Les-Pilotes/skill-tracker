// The older pages, on a phone, a tablet and a computer.
// Run: deno test --allow-all --no-lock tests/pages.test.ts   (add SHOTS=folder to save pictures)
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { closing, fits, HOSTILE, open, P1, P2, shot, SHOTS, SIZES, test, toast } from './browser.ts'

// ─── Every page, every screen size ───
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
closing()
