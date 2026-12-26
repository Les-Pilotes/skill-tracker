// "Sa mission": the manager's page for one person. It gives a mission, then closes it at the review.
const main = document.getElementById('main');
let person, missions, skills, ideas, first, form = null; // form: the mission being written, or null

(async () => {
  const auth = await requireAuth('manager');
  if (!auth) return;
  const id = new URLSearchParams(location.search).get('id');
  const [who, all, lib, idea] = await Promise.all([
    db.from('people').select('id, name').eq('id', id).maybeSingle(), loadMissions(id),
    db.from('skill_library').select('*').order('position'), db.from('mission_ideas').select('*').order('rung')
  ]);
  if (who.error && who.error.code !== '22P02') { showDatabaseDown(); return; }
  if (!who.data) { main.innerHTML = '<h1 class="big">Fiche introuvable.</h1>'; return; }
  if (all.error || lib.error || idea.error) { showDatabaseDown(); return; }
  person = who.data; missions = all.data; skills = lib.data; ideas = idea.data;
  first = person.name.split(' ')[0];
  document.title = `La mission de ${person.name}`;
  loopHeader(auth.profile, 'review.html', person);
  draw();
})();

const current = () => missions.find(m => !m.closed_at);
const radio = (name, value, title, sub, on, tip) => `<label class="choice"><input type="radio" name="${name}" value="${esc(value)}"${on ? ' checked' : ''}><span><b>${tip ? `<mark>${esc(title)}</mark>` : esc(title)}</b>${tip ? '<em>conseillé</em>' : ''}${sub ? `<small>${esc(sub)}</small>` : ''}</span></label>`;

function draw() {
  const m = current();
  if (form || !m) {
    if (!form) suggest();
    main.innerHTML = missionForm() + pathHtml(missions);
    return;
  }
  main.innerHTML = `
    <h1 tabindex="-1">La mission de ${esc(person.name)}</h1>
    ${missionSentence(m, first)}
    <div class="facts">
      <p><b>C'est bon si</b> ${esc(dot(low(m.success)))}</p>
      <p><b>Le point</b> ${dayText(m.review_on)}.</p>
    </div>
    ${m.stuck_at && !m.answered_at ? `<p class="flag">${esc(first)} bloque depuis le ${formatDate(m.stuck_at)}. Va en parler.</p>` : ''}
    <div class="row"><button class="link under" data-do="edit">Modifier la mission</button><button class="link under" data-do="remove">Retirer la mission</button></div>
    ${reviewForm(m)}${pathHtml(missions)}`;
}

function reviewForm(m) {
  return `<form class="panel" id="review" novalidate><h2>Faire le point</h2>
    ${m.answered_at ? `
      <div class="field"><p class="label">${esc(first)} dit : ${m.outcome === 'ok' ? 'ça s\'est bien passé' : 'j\'ai galéré'}</p>
        <p class="quote">« ${esc(m.answer)} »</p></div>` : `
      <div class="field"><p>${esc(first)} n'a pas encore répondu. Attends sa réponse, ou écrivez-la ensemble ici.</p></div>
      <fieldset class="field"><legend>C'était comment ?</legend>
        ${radio('outcome', 'ok', 'Ça s\'est bien passé')}${radio('outcome', 'ko', 'J\'ai galéré')}</fieldset>
      <div class="field"><label for="words">Avec ses mots</label><textarea id="words" maxlength="1000"></textarea></div>
      <div class="field"><label for="line">Sur son CV</label><p class="hint" id="line-hint">Avec les vrais chiffres.</p>
        <input type="text" id="line" maxlength="160" autocomplete="off" aria-describedby="line-hint"></div>`}
    <fieldset class="field"><legend>Et toi, tu en penses quoi ?</legend>
      ${Object.entries(VERDICTS).map(([v, [t, s]]) => radio('verdict', v, t, s)).join('')}</fieldset>
    <div class="field"><label for="note">Un mot pour ${esc(first)}</label>
      <p class="hint" id="note-hint">${esc(first)} pourra le lire.</p>
      <textarea id="note" maxlength="1000" aria-describedby="note-hint"></textarea></div>
    <p class="wrong" role="alert" id="wrong"></p>
    <div class="row"><button class="btn" type="submit">Terminer et choisir la suite</button></div></form>`;
}

function suggest() {
  const last = missions.filter(m => m.closed_at).pop();
  form = { ...nextMission(last, ideas), date: dayFromNow(28) };
  form.tip = { idea: form.idea, help: form.help };
}

function missionForm() {
  const f = form, own = ideas.filter(i => i.skill_id === f.skill);
  return `
    <h1 tabindex="-1">${f.id ? 'Modifier la mission' : `La prochaine mission de ${esc(person.name)}`}</h1>
    ${f.id ? '' : `<p class="say">${WHY[f.why]}</p>`}
    <form class="panel" id="mission" novalidate style="margin-top:20px">
      <fieldset class="field"><legend>${esc(first)} veut apprendre à</legend>
        ${skills.map(s => radio('skill', s.id, s.name, '', s.id === f.skill)).join('')}</fieldset>
      ${f.skill ? `
      <fieldset class="field"><legend>Sa mission</legend>
        ${own.map(i => radio('idea', i.id, i.title, '', i.id === f.idea, f.tip?.idea === i.id)).join('')}
        ${radio('idea', '', 'Écrire une autre mission', '', !f.idea)}</fieldset>
      <div class="field"${f.idea ? ' hidden' : ''}><label for="title">La mission</label><p class="hint" id="title-hint">Commence par un verbe : appeler, organiser, présenter.</p>
        <input type="text" id="title" maxlength="120" autocomplete="off" aria-describedby="title-hint" value="${esc(f.title)}"></div>
      <div class="field"><label for="success">C'est bon si</label>
        <input type="text" id="success" maxlength="200" autocomplete="off" value="${esc(f.success)}"></div>
      <fieldset class="field"><legend>Avec de l'aide ?</legend>
        ${HELP.map((h, i) => radio('help', i, h, '', i === f.help, f.tip && f.why !== 'start' && f.why !== 'done' && f.tip.help === i)).join('')}</fieldset>
      <div class="field"><label for="date">On fait le point le</label><input type="date" id="date" value="${esc(f.date)}"${f.id ? '' : ` min="${dayFromNow(0)}"`}></div>` : ''}
      <p class="wrong" role="alert" id="wrong"></p>
      <div class="row">${f.skill ? `<button class="btn" type="submit">${f.id ? 'Enregistrer' : 'Donner cette mission'}</button>` : ''}
        ${f.id ? '<button class="link under" type="button" data-do="cancel">Annuler</button>' : ''}</div>
    </form>`;
}

function keepTyped() {
  for (const k of ['title', 'success', 'date']) { const el = document.getElementById(k); if (el) form[k] = el.value; }
}

main.addEventListener('change', e => {
  const { name, value } = e.target;
  if (!form || !['skill', 'idea', 'help'].includes(name)) return;
  keepTyped();
  if (name === 'help') { form.help = +value; return; }
  if (name === 'skill') {
    const easiest = ideas.find(i => i.skill_id === value);
    form.skill = value; form.idea = easiest?.id || null;
    form.tip = null;
  } else form.idea = value || null;
  const idea = ideas.find(i => i.id === form.idea);
  form.title = idea?.title || ''; form.success = idea?.success || '';
  draw();
  main.querySelector(`input[name="${name}"]:checked`).focus({ preventScroll: true });
});

async function refresh() {
  const fresh = await loadMissions(person.id);
  if (fresh.error) { showDatabaseDown(); return false; }
  missions = fresh.data; draw(); scrollTo(0, 0);
  main.querySelector('h1').focus({ preventScroll: true });
  return true;
}
const say = text => { document.getElementById('wrong').textContent = text; };

main.addEventListener('click', async e => {
  const button = e.target.closest('[data-do]');
  if (!button) return;
  const m = current();
  if (button.dataset.do === 'cancel') { form = null; draw(); }
  if (button.dataset.do === 'edit') {
    form = { id: m.id, skill: m.skill_id, idea: m.idea_id, title: m.title, success: m.success, help: m.help, date: m.review_on };
    draw();
  }
  if (button.dataset.do === 'remove') {
    if (!confirm(`Retirer cette mission ?${m.answered_at ? ` La réponse de ${first} sera effacée aussi.` : ''}`)) return;
    const { error } = await db.from('missions').delete().eq('id', m.id);
    if (error) { toast(await errorText(error), 'error'); return; }
    if (await refresh()) toast('Mission retirée');
  }
});

main.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, button = f.querySelector('[type=submit]');
  if (!button) return;
  say('');
  let request, done;
  if (f.id === 'mission') {
    keepTyped();
    if (!form.title.trim()) return say('Il manque la mission.');
    if (!form.success.trim()) return say('Dis quand c\'est bon.');
    if (!form.date) return say('Choisis une date.');
    const row = { skill_id: form.skill, idea_id: form.idea, title: form.title.trim(), success: form.success.trim(), help: form.help, review_on: form.date };
    request = form.id ? db.from('missions').update(row).eq('id', form.id) : db.from('missions').insert({ ...row, person_id: person.id });
    done = form.id ? 'C\'est modifié' : 'C\'est parti';
  } else {
    const m = current(), now = new Date().toISOString(), row = {};
    if (!m.answered_at) {
      if (!f.outcome.value || !f.words.value.trim()) return say(`Il manque la réponse de ${first}.`);
      Object.assign(row, { outcome: f.outcome.value, answer: f.words.value.trim(), answered_at: now, cv_line: f.line.value.trim() || null });
    }
    if (!f.verdict.value) return say('Donne ton avis : c\'est bon, ça vient ou ça bloque.');
    Object.assign(row, { verdict: f.verdict.value, note: f.note.value.trim() || null, closed_at: now });
    // "is null": if someone closed it or answered in the meantime, nothing is overwritten.
    request = db.from('missions').update(row).eq('id', m.id).is('closed_at', null);
    if (!m.answered_at) request = request.is('answered_at', null);
    request = request.select('id');
    done = 'Le point est fait';
  }
  button.disabled = true;
  const { data, error } = await request;
  if (error) {
    say(error.code === '23505' ? `${first} a déjà une mission en cours. Recharge la page.` : await errorText(error));
    button.disabled = false; return;
  }
  if (f.id === 'review' && !data.length) { say(`Ça a changé entre-temps, ${first} vient peut-être de répondre. Recharge la page.`); button.disabled = false; return; }
  form = null;
  if (await refresh()) toast(done);
});
