// "Mon CV": what worked, ready to copy. The person can change each line, a manager can only read.
const main = document.getElementById('main');
let person, missions, mine, tab = 0;

(async () => {
  const auth = await requireAuth();
  if (!auth) return;
  mine = auth.profile.role === 'stagiaire';
  const id = mine ? auth.profile.person_id : new URLSearchParams(location.search).get('id');
  const [who, all] = await Promise.all([db.from('people').select('id, name').eq('id', id).maybeSingle(), loadMissions(id)]);
  if (who.error && who.error.code !== '22P02') { showDatabaseDown(); return; }
  if (!who.data) { main.innerHTML = '<h1 class="big">Fiche introuvable.</h1>'; return; }
  if (all.error) { showDatabaseDown(); return; }
  person = who.data; missions = all.data;
  document.title = `CV de ${person.name}`;
  loopHeader(auth.profile, 'cv.html', person);
  draw();
})();

const good = () => missions.filter(onCv).reverse();
const lines = () => [...new Set(good().map(m => m.cv_line).filter(Boolean))];
const skills = () => [...new Set(good().filter(m => m.cv_line).map(m => m.skill_library.cv_name))];
const list = items => `<ul>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

function paper() {
  if (tab === 0) return `<h2>${esc(person.name)}</h2><h3>Expérience</h3><p><b>Association Les Pilotes</b></p>${list(lines())}<h3>Compétences</h3>${list(skills())}`;
  if (tab === 1) return `<p><b>Association Les Pilotes</b></p>${list(lines())}<h3>Compétences à ajouter</h3><p>${skills().map(esc).join(', ')}</p>`;
  const m = good().find(x => x.cv_line);
  return `<p>Chez Les Pilotes, j'ai dû ${esc(dot(low(m.title)))} ${esc(dot(m.answer))}</p><h3>À toi de finir : pourquoi ce poste ?</h3>`;
}

function draw() {
  const any = lines().length;
  main.innerHTML = `
    <h1 class="big" tabindex="-1">${mine ? 'Ton CV' : `Le CV de ${esc(person.name.split(' ')[0])}`}</h1>
    ${any ? `
      <div class="tabs">${['CV', 'LinkedIn', 'Lettre'].map((t, i) => `<button data-tab="${i}" aria-pressed="${i === tab}">${t}</button>`).join('')}</div>
      <div class="paper" id="paper">${paper()}</div>
      <div class="row"><button class="btn" id="copy">Copier</button></div>`
    : `<div class="facts"><p>${good().length ? 'Il manque la phrase pour ton CV.' : 'Chaque mission réussie s\'ajoute ici.'}</p></div>`}
    ${mine && good().length ? `<section class="past edit"><h2>Change tes phrases</h2><ol>${good().map(m => `
      <li><label class="label" for="l-${m.id}">${esc(m.title)}</label>
        <input type="text" id="l-${m.id}" data-line="${m.id}" maxlength="160" autocomplete="off" value="${esc(m.cv_line)}"></li>`).join('')}</ol></section>` : ''}`;
}

main.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]');
  if (t) { tab = +t.dataset.tab; draw(); main.querySelector(`[data-tab="${tab}"]`).focus(); return; }
  if (e.target.id !== 'copy') return;
  try { await navigator.clipboard.writeText(document.getElementById('paper').innerText); toast('C\'est copié'); }
  catch { toast('Raté. Sélectionne le texte à la main.', 'error'); }
});

main.addEventListener('change', async e => {
  const id = e.target.dataset.line;
  if (!id) return;
  const { error } = await db.rpc('set_cv_line', { p_mission: id, p_cv_line: e.target.value });
  if (error) { toast(await errorText(error), 'error'); return; }
  missions.find(m => m.id === id).cv_line = e.target.value.trim() || null;
  // Only the page above changes, so the person keeps their place in the list.
  const sheet = document.getElementById('paper');
  if (sheet && lines().length) sheet.innerHTML = paper(); else draw();
  toast('C\'est enregistré');
});
