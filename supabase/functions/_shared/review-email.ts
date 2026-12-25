// Builds the review email. No network and no secrets here, so it can be tested directly.

// Any text typed by someone goes through esc() before it enters the email.
const esc = (text: unknown) =>
  String(text ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const MAX_IMAGE = 2_000_000 // base64 characters, far above a normal radar

export type Review = {
  created_at: string
  general_comment: string | null
  people: { name: string; email: string; color: string }
  evaluation_scores: { score: number; comment: string | null; skills: { name: string } | null }[]
}

export function buildReviewEmail(review: Review, radarImage: unknown) {
  const person = review.people
  const color = /^#[0-9a-f]{6}$/i.test(person.color ?? '') ? person.color : '#BA7517'
  const initials = person.name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
  const scores = [...(review.evaluation_scores ?? [])].sort((a, b) => b.score - a.score)
  const avg = scores.length ? (scores.reduce((sum, s) => sum + s.score, 0) / scores.length).toFixed(1) : '—'
  const date = new Date(review.created_at).toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris',
  })

  // Attached and shown in place: Gmail refuses images written inside the page itself.
  const image = typeof radarImage === 'string' && radarImage.length <= MAX_IMAGE &&
      /^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(radarImage) ? radarImage : null

  const th = 'padding:8px 12px;background:#F7F6F3;font-size:12px;color:#5F5E5A;text-transform:uppercase;letter-spacing:0.04em'
  const rows = scores.map((s) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;font-size:14px">${esc(s.skills?.name || '—')}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-align:center;white-space:nowrap">
            <span style="font-weight:600;color:#BA7517">${esc(s.score)}</span><span style="color:#999"> / 5</span>
          </td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#5F5E5A;font-size:13px">${esc(s.comment)}</td>
        </tr>`).join('')

  const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Ton bilan</title></head>
<body style="font-family:sans-serif;background:#F7F6F3;margin:0;padding:24px">
<div style="max-width:600px;margin:0 auto;background:white;border:1px solid #E8E7E3;border-radius:8px;overflow:hidden">

  <div style="padding:24px;border-bottom:1px solid #E8E7E3">
    <div style="display:flex;align-items:center;gap:12px">
      <div style="width:44px;height:44px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;color:white;font-weight:600;font-size:16px">
        ${esc(initials)}
      </div>
      <div>
        <div style="font-size:18px;font-weight:600;color:#1a1a1a">${esc(person.name)}</div>
        <div style="font-size:13px;color:#5F5E5A">Bilan du ${date}</div>
      </div>
      <div style="margin-left:auto;background:#FAEEDA;color:#BA7517;font-size:16px;font-weight:700;padding:6px 16px;border-radius:20px">
        ${avg} / 5
      </div>
    </div>
  </div>
  ${image ? `
  <div style="padding:24px;text-align:center;border-bottom:1px solid #E8E7E3">
    <img src="cid:radar" alt="Radar des compétences" width="552" style="max-width:100%;height:auto;background:white"/>
  </div>` : ''}
  <div style="padding:24px">
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr>
          <th style="text-align:left;${th}">Compétence</th>
          <th style="text-align:center;${th}">Note</th>
          <th style="text-align:left;${th}">Commentaire</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${review.general_comment ? `
    <div style="margin-top:20px;padding:16px;background:#F7F6F3;border-radius:6px">
      <div style="font-size:12px;color:#5F5E5A;margin-bottom:6px;font-weight:600">EN GROS</div>
      <div style="font-size:14px;color:#1a1a1a;white-space:pre-line">${esc(review.general_comment)}</div>
    </div>` : ''}
  </div>

  <div style="padding:16px 24px;border-top:1px solid #E8E7E3;font-size:12px;color:#B4B2A9;text-align:center">
    Pilotes Academy, Les Pilotes
  </div>
</div>
</body>
</html>`

  return {
    subject: `Bilan de ${person.name}, ${date}`,
    html,
    ...(image
      ? { attachments: [{ filename: 'radar.png', content: image, content_type: 'image/png', content_id: 'radar' }] }
      : {}),
  }
}

// What the manager reads when the sending service refuses. Its own words go to the logs.
export function sendErrorText(status: number, body: string) {
  if (/not verified|verify your domain/i.test(body)) {
    return 'Resend ne reconnaît plus notre adresse. Préviens l\'admin.'
  }
  if (status === 401 || status === 403) return 'Resend refuse notre clé. Préviens l\'admin.'
  if (status === 429) return 'On a envoyé trop d\'emails aujourd\'hui. Réessaie demain.'
  if (status === 422) return 'Une adresse est fausse. Regarde la sienne et les copies.'
  return `L'email n'est pas parti (code ${status}). Réessaie plus tard.`
}
