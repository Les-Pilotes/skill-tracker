// "Ma mission": the person's page, made for a phone.
const main = document.getElementById('main');
let me, missions, ideas, open_, answering = false;

(async () => {
  const auth = await requireAuth('stagiaire');
  if (!auth) return;
  const [person, own, lib] = await Promise.all([
    db.from('people').select('id, name').eq('id', auth.profile.person_id).maybeSingle(),
    loadMissions(auth.profile.person_id),
    db.from('mission_ideas').select('id, cv_example')
  ]);
  if (person.error || own.error || lib.error || !person.data) { showDatabaseDown(); return; }
  me = person.data; missions = own.data; ideas = lib.data;
  // Nobody has given them a mission yet: they keep the page they know.
  if (!missions.length) { location.replace(`person.html?id=${encodeURIComponent(me.id)}`); return; }
  loopHeader(auth.profile, 'mission.html', me);
  draw();
})();

function draw() {
  const m = open_ = missions.find(x => !x.closed_at);
  if (!m) {
    main.innerHTML = `<h1 class="big" tabindex="-1">Mission terminée.</h1>
      <div class="facts"><p>Choisis la prochaine avec ton manager.</p></div>
      <div class="row"><a class="btn" href="cv.html">Voir mon CV</a></div>${pathHtml(missions)}`;
    return;
  }
  const answered = !!m.answered_at;
  main.innerHTML = `
    <h1 tabindex="-1">Salut ${esc(me.name.split(' ')[0])}.</h1>
    ${missionSentence(m)}
    <div class="facts">
      <p><b>C'est bon si</b> ${esc(dot(low(m.success)))}</p>
      <p><b>On fait le point</b> ${dayText(m.review_on)}.</p>
    </div>
    ${answered && !answering ? `
      <section class="panel"><h2>Ce que tu as écrit</h2>
        <p class="quote" style="margin-top:12px">« ${esc(m.answer)} »</p>
        <p class="soft" style="margin-top:10px">Ton manager le lira avant le point.</p>
        <div class="row" style="margin-top:12px"><button class="link under" data-do="answer">Modifier</button></div></section>`
    : answering ? form(m)
    : m.stuck_at ? `
      <p class="flag">C'est noté, tu bloques. Écris aussi à ton manager : le site ne le prévient pas encore.</p>
      <div class="row"><button class="btn" data-do="answer">C'est fait</button><button class="link under" data-do="going">Je ne bloque plus</button></div>`
    : `<div class="row"><button class="btn" data-do="answer">C'est fait</button><button class="btn line" data-do="stuck">Je bloque</button></div>`}
    ${pathHtml(missions)}`;
}

function form(m) {
  const example = ideas.find(i => i.id === m.idea_id)?.cv_example;
  return `<form class="panel" id="answer" novalidate>
    <h2 tabindex="-1" id="how">Alors, c'était comment ?</h2>
    <fieldset class="field"><legend class="sr-only">Comment ça s'est passé</legend>
      ${[['ok', 'Ça s\'est bien passé'], ['ko', 'J\'ai galéré']].map(([v, t]) =>
        `<label class="choice"><input type="radio" name="outcome" value="${v}"${m.outcome === v ? ' checked' : ''}><span><b>${t}</b></span></label>`).join('')}
    </fieldset>
    <div class="field"><label for="words">Raconte</label>
      <p class="hint" id="words-hint">Une ou deux phrases. Ton manager les lira.</p>
      <textarea id="words" maxlength="1000" aria-describedby="words-hint">${esc(m.answer)}</textarea></div>
    <div class="field" id="line-field"><label for="line">Sur ton CV, tu dirais quoi ?</label>
      <p class="hint" id="line-hint">${example ? `Par exemple : ${esc(example)}. ` : ''}Mets tes vrais chiffres.</p>
      <input type="text" id="line" maxlength="160" autocomplete="off" aria-describedby="line-hint" value="${esc(m.cv_line)}"></div>
    <p class="wrong" role="alert" id="wrong"></p>
    <div class="row"><button class="btn" type="submit">Envoyer</button><button class="link under" type="button" data-do="cancel">Annuler</button></div>
  </form>`;
}

async function save(args) {
  const { error } = await db.rpc('answer_mission', { p_mission: open_.id, ...args });
  if (error) return errorText(error);
  const fresh = await loadMissions(me.id);
  if (fresh.error) return DATABASE_DOWN;
  missions = fresh.data;
  return null;
}

main.addEventListener('click', async e => {
  const button = e.target.closest('[data-do]');
  if (!button) return;
  const what = button.dataset.do;
  if (what === 'answer' || what === 'cancel') {
    answering = what === 'answer'; draw();
    const target = main.querySelector(answering ? '#how' : 'h1');
    target.focus({ preventScroll: true });
    if (answering) target.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
    return;
  }
  button.disabled = true;
  const wrong = await save({ p_outcome: what });
  if (wrong) { toast(wrong, 'error'); button.disabled = false; return; }
  draw(); main.querySelector('h1').focus({ preventScroll: true });
});

main.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, outcome = f.outcome.value, words = f.words.value.trim();
  const say = text => { document.getElementById('wrong').textContent = text; };
  if (!outcome) return say('Choisis comment ça s\'est passé.');
  if (!words) { say('Raconte en une phrase.'); f.words.focus(); return; }
  say('');
  const button = f.querySelector('[type=submit]');
  button.disabled = true;
  const wrong = await save({ p_outcome: outcome, p_answer: words, p_cv_line: f.line.value });
  if (wrong) { say(wrong); button.disabled = false; return; }
  answering = false; draw(); toast('C\'est envoyé');
  main.querySelector('h1').focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
});
