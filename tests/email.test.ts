// The review email: content, image, and what a manager reads when it fails. Invented data.
// Run: deno test --allow-all --no-lock tests/email.test.ts
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { buildReviewEmail, sendErrorText } from '../supabase/functions/_shared/review-email.ts'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const HOSTILE = '<img src=x onerror="alert(1)">'
const review = (over = {}) => ({
  created_at: '2026-12-01T23:30:00Z', general_comment: null,
  people: { name: 'Invented One', email: 'one@example.invalid', color: '#3D6ECC' },
  evaluation_scores: [
    { score: 2, comment: null, skills: { name: 'Écoute' } },
    { score: 5, comment: 'Très bien', skills: { name: 'Organisation' } },
  ],
  ...over,
})

Deno.test('the radar is attached and shown in place, never written inside the page', () => {
  const mail = buildReviewEmail(review(), PNG)
  assertEquals(mail.attachments, [{ filename: 'radar.png', content: PNG, content_type: 'image/png', content_id: 'radar' }])
  assertStringIncludes(mail.html, 'src="cid:radar"')
  assert(!mail.html.includes('data:'))
  assert(mail.html.length < 100_000, 'Gmail cuts messages above about 100 KB')
})

Deno.test('without a usable image, the email still goes, with no broken image', () => {
  for (const bad of [null, undefined, '', 42, 'data:image/png;base64,' + PNG, `${PNG}"><script>`, 'A'.repeat(50)]) {
    const mail = buildReviewEmail(review(), bad)
    assertEquals(mail.attachments, undefined)
    assert(!mail.html.includes('<img'))
  }
})

Deno.test('text typed by someone stays text', () => {
  const { html } = buildReviewEmail(review({
    general_comment: HOSTILE,
    people: { name: HOSTILE, email: 'x@example.invalid', color: 'red;background:url(https://example.invalid)' },
    evaluation_scores: [{ score: 3, comment: HOSTILE, skills: { name: HOSTILE } }],
  }), null)
  assert(!html.includes('<img') && !html.includes('example.invalid'))
  assertEquals(html.split('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;').length - 1, 4)
})

Deno.test('average, order and French date', () => {
  const { html, subject } = buildReviewEmail(review(), null)
  assertStringIncludes(html, '3.5 / 5')
  assert(html.indexOf('Organisation') < html.indexOf('Écoute'))
  assertEquals(subject, 'Bilan de Invented One, 2 décembre 2026')
})

Deno.test('a refusal is explained without showing the service\'s own message', () => {
  const texts = [
    sendErrorText(403, '{"message":"The les-pilotes.fr domain is not verified."}'),
    sendErrorText(401, 'secret detail'), sendErrorText(422, 'secret detail'),
    sendErrorText(429, 'secret detail'), sendErrorText(500, 'secret detail'),
  ]
  assertEquals(new Set(texts).size, 5)
  for (const t of texts) assert(!t.includes('secret detail') && !t.includes('domain is'))
  assertStringIncludes(texts[0], 'ne reconnaît plus notre adresse')
})
