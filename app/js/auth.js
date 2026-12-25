// Auth utilities — include after config.js

async function signInWithGoogle() {
  const btn = document.getElementById('google-btn');
  const errEl = document.getElementById('error-msg');
  const label = btn?.innerHTML;
  if (btn) { btn.disabled = true; btn.textContent = 'Connexion…'; }
  if (errEl) errEl.classList.remove('show');

  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: {
      // Managers arrivent sur dashboard → requireAuth redirige les stagiaires vers leur profil
      redirectTo: window.location.origin + '/dashboard.html'
    }
  });

  if (error) {
    if (errEl) { errEl.textContent = 'Google répond : ' + error.message; errEl.classList.add('show'); }
    if (btn) { btn.disabled = false; btn.innerHTML = label; }
  }
  // Si pas d'erreur, le navigateur redirige vers Google — pas de return ici
}

const NO_ACCESS = 'Tu n\'as pas encore d\'accès. Demande à ton manager.';
const LOGIN_ERRORS = {
  signup_disabled: NO_ACCESS,
  no_profile: NO_ACCESS,
  no_person: 'Ton compte n\'est relié à aucune fiche. Préviens ton manager.',
  access_denied: 'Google n\'a pas voulu. Prends bien ton compte @les-pilotes.fr.'
};

function loginErrorCode() {
  return authReturn.get('error_code') || authReturn.get('error');
}

function showLoginError(message) {
  const el = document.getElementById('error-msg');
  el.textContent = message;
  el.classList.add('show');
}

// The person stays signed in: the problem is ours, not theirs.
function showDatabaseDown() {
  document.body.classList.remove('pending');
  document.getElementById('main').innerHTML = `
    <div class="empty-state" role="alert">
      <div class="empty-state-title">Ça ne répond pas</div>
      <div class="empty-state-desc">${DATABASE_DOWN}</div>
      <button class="btn btn-primary" style="margin-top:16px" onclick="location.reload()">Réessayer</button>
    </div>`;
}

// Returns { user, profile } or redirects to login
async function requireAuth(requiredRole = null) {
  const { data: { session }, error: sessionError } = await db.auth.getSession();
  if (!session) {
    if (sessionError?.name === 'AuthRetryableFetchError') { showDatabaseDown(); return null; }
    const code = loginErrorCode();
    window.location.href = 'login.html' + (code ? '?error=' + encodeURIComponent(code) : '');
    return null;
  }

  const { data: profile, error } = await db
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) { showDatabaseDown(); return null; }

  if (!profile) {
    await db.auth.signOut();
    window.location.href = 'login.html?error=no_profile';
    return null;
  }

  // Guard: stagiaire without person_id is in an inconsistent state — sign out
  if (profile.role === 'stagiaire' && !profile.person_id) {
    console.error('Stagiaire account has no person_id linked. Signing out.');
    await db.auth.signOut();
    window.location.href = 'login.html?error=no_person';
    return null;
  }

  if (requiredRole && profile.role !== requiredRole) {
    // Stagiaire trying to access manager page → redirect to their profile
    if (profile.role === 'stagiaire' && profile.person_id) {
      window.location.href = `person.html?id=${profile.person_id}`;
    } else {
      window.location.href = 'dashboard.html';
    }
    return null;
  }

  document.body.classList.remove('pending');
  return { user: session.user, profile };
}

// Redirect logged-in users away from login page
async function redirectIfAuth() {
  const code = loginErrorCode();
  if (code) showLoginError(LOGIN_ERRORS[code] ||
    `Ça n'a pas marché (${code}). Réessaie, et si ça continue, préviens l'admin.`);

  const { data: { session } } = await db.auth.getSession();
  if (!session) return;

  const { data: profile, error } = await db
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) { showLoginError(DATABASE_DOWN); return; }
  if (!profile) { showLoginError(NO_ACCESS); return; }

  if (profile.role === 'manager') {
    window.location.href = 'dashboard.html';
  } else if (profile.person_id) {
    window.location.href = `person.html?id=${profile.person_id}`;
  }
}

async function logout() {
  await db.auth.signOut();
  window.location.href = 'login.html';
}

// Render the user chip in navbar
function renderNavUser(user, profile) {
  const chip = document.getElementById('nav-user');
  if (!chip) return;
  const initials = user.email.split('@')[0].slice(0, 2).toUpperCase();
  chip.innerHTML = `
    <span class="avatar-xs" style="background:var(--accent)">${esc(initials)}</span>
    <span class="user-email">${esc(user.email)}</span>
  `;
}
