// The loop: words and rules shared by "Ma mission", "Le point" and "Mon CV", and by the tests.

const HELP = ['Avec quelqu\'un à côté', 'Avec quelqu\'un à appeler', 'En solo'];

const VERDICTS = {
  ok:     ['C\'est bon', 'La prochaine sera plus dure.'],
  almost: ['Ça vient', 'On la refait, avec un peu moins d\'aide.'],
  stuck:  ['Ça bloque', 'On aide plus, ou on prend plus simple.']
};

const WHY = {
  start: 'On commence petit.',
  up:    'La dernière, c\'est bon. On monte d\'un cran.',
  same:  'Encore une fois, avec un peu moins d\'aide.',
  retry: 'On refait la même, et cette fois on la prépare ensemble.',
  more:  'Ça a coincé. On la refait, avec plus d\'aide.',
  down:  'C\'était trop d\'un coup. On prend plus simple.',
  done:  'C\'est acquis. On passe à autre chose ?'
};

// What to suggest next, from the last closed mission. The manager can always choose something else.
// ideas: every mission idea. Returns { skill, idea, title, success, help, why }.
function nextMission(last, ideas) {
  if (!last) return { skill: null, idea: null, title: '', success: '', help: 0, why: 'start' };
  const rungs = ideas.filter(i => i.skill_id === last.skill_id).sort((a, b) => a.rung - b.rung);
  const here = rungs.find(i => i.id === last.idea_id);
  const again = (help, why) => ({ skill: last.skill_id, idea: here?.id || null, title: last.title, success: last.success, help, why });
  const take = (idea, help, why) => ({ skill: last.skill_id, idea: idea.id, title: idea.title, success: idea.success, help, why });

  if (last.verdict === 'ok') {
    const up = here ? rungs.find(i => i.rung > here.rung) : null;
    if (up) return take(up, Math.min(2, last.help + 1), 'up');
    if (here) return { skill: null, idea: null, title: '', success: '', help: 0, why: 'done' };
    // A mission the manager wrote: there is no rung above it to suggest.
    return { skill: last.skill_id, idea: null, title: '', success: '', help: Math.min(2, last.help + 1), why: 'up' };
  }
  if (last.verdict === 'almost') {
    return last.outcome === 'ok' && last.help < 2 ? again(last.help + 1, 'same') : again(last.help, 'retry');
  }
  if (last.help > 0) return again(last.help - 1, 'more');
  const down = here ? rungs.filter(i => i.rung < here.rung).pop() : null;
  return down ? take(down, 0, 'down') : again(0, 'retry');
}

// On the CV: what worked. The person says so, and the manager does not say the opposite.
function onCv(m) {
  return !!m.closed_at && (m.verdict === 'ok' || (m.verdict === 'almost' && m.outcome === 'ok'));
}

const low = text => text.charAt(0).toLowerCase() + text.slice(1);
const dot = text => /[.!?…]$/.test(text.trim()) ? text.trim() : text.trim() + '.';

// A day without a time: "jeudi 14 janvier". Never through UTC, which can shift it by a day.
function dayText(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
function dayFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function missionSentence(m, who) {
  const u = text => `<span class="ul">${esc(low(text))}</span>`;
  return `<p class="say">${who ? esc(who) + ' apprend' : 'Tu apprends'} à ${u(m.skill_library.name)}. ${who ? 'Sa' : 'Ta'}&nbsp;mission&nbsp;: ${u(m.title)}, ${u(HELP[m.help])}.</p>`;
}

// Everything closed, latest first.
function pathHtml(missions) {
  const closed = missions.filter(m => m.closed_at).reverse();
  if (!closed.length) return '';
  return `<section class="past"><h2>Jusqu'ici</h2><ol>${closed.map(m => `
    <li><h3>${esc(m.title)}</h3>
      <p class="soft">${HELP[m.help]}. ${VERDICTS[m.verdict][0]}, le ${formatDate(m.closed_at)}.</p>
      <p class="quote">« ${esc(m.answer)} »</p>
      ${m.note ? `<p><b>Le mot du manager</b> ${esc(m.note)}</p>` : ''}
    </li>`).join('')}</ol></section>`;
}

function loadMissions(personId) {
  return db.from('missions').select('*, skill_library(name, cv_name)').eq('person_id', personId).order('created_at');
}

// The header of the three pages. person: whose page a manager is looking at.
function loopHeader(profile, here, person) {
  const id = encodeURIComponent(person.id);
  const links = profile.role === 'manager'
    ? [['dashboard.html', 'L\'équipe'], [`review.html?id=${id}`, 'Sa mission'], [`cv.html?id=${id}`, 'Son CV'], [`person.html?id=${id}`, 'Sa fiche']]
    : [['mission.html', 'Ma mission'], ['cv.html', 'Mon CV'], [`person.html?id=${id}`, 'Mes bilans']];
  document.getElementById('top').innerHTML = `
    <img src="logo.png" alt="Les Pilotes" width="38" height="38">
    <nav aria-label="Navigation principale">${links.map(([href, label]) =>
      `<a href="${href}"${href.startsWith(here) ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
    <button class="link" onclick="logout()">Déconnexion</button>`;
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

if (typeof document === 'undefined') Object.assign(globalThis, { nextMission, onCv, WHY, VERDICTS, HELP });
