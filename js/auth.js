import * as B from './backend.js';
import { $, esc, ICON } from './util.js';
import { photoToDataUrl } from './images.js';
import { setBusy } from './ui.js';
import { avatar } from './ui.js';

export const authFlow = { busy: false };

const LOGO = `<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--ring-a, #FF9A3C)"/><stop offset="1" stop-color="var(--ring-b, #E0307A)"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#lg)"/><circle cx="24" cy="29" r="9" fill="#fff"/><circle cx="41" cy="29" r="9" fill="#fff" fill-opacity=".72"/><path d="M14 47c1.8-6 6-9 10-9s8.2 3 10 9" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/></svg>`;

export function renderAuth(root, { demo, onDone }) {
  const hero = `<div class="auth-hero">${LOGO}<h1 class="wordmark">Crew</h1><p>Your people. Nobody else.</p></div>`;
  const demoNote = demo ? '<p class="demo-note">Demo mode: everything stays on this phone, so you are the only one here. Add your Firebase keys to add real friends.</p>' : '';

  function login(notice = '') {
    root.innerHTML = `<div class="auth">${hero}
      <form class="auth-form" id="login-form" novalidate>
        <label class="field"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" required></label>
        <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-error" role="alert" hidden></p>
        ${notice ? `<p class="form-ok" role="status">${esc(notice)}</p>` : ''}
        <button class="btn primary big" type="submit">Sign in</button>
        <button class="text-btn" type="button" id="to-reset">Forgot password?</button>
      </form>
      <div class="auth-foot">${demoNote}<p>New here?</p><button class="btn ghost medium" type="button" id="to-signup">Make a new account</button></div>
    </div>`;
    const form = $('#login-form', root);
    const err = $('.form-error', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.email.value.trim(); const password = form.password.value;
      if (!email || !password) { err.textContent = 'Enter your email and password.'; err.hidden = false; return; }
      err.hidden = true;
      const btn = $('button[type=submit]', form);
      setBusy(btn, true, 'Signing in');
      try { await B.signIn(email, password); } catch (x) { err.textContent = B.friendly(x); err.hidden = false; setBusy(btn, false, 'Sign in'); }
    });
    $('#to-signup', root).addEventListener('click', signup);
    $('#to-reset', root).addEventListener('click', () => reset(form.email.value.trim()));
  }

  // Forgot the password. Live: Firebase emails a link. Demo: no inbox, so set a new one right here.
  function reset(prefill = '') {
    root.innerHTML = `<div class="auth">
      <button class="icon-btn back" type="button" id="to-login" aria-label="Back to sign in">${ICON.back}</button>
      <div class="auth-hero small"><h1 class="wordmark">Reset password</h1>
        <p>${demo ? 'Demo mode has no email, so you can pick a new password right here.' : "Enter your email and we'll send a link to pick a new one."}</p></div>
      <form class="auth-form" id="reset-form" novalidate>
        <label class="field"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="${esc(prefill)}" required></label>
        ${demo ? `<label class="field"><span>New password</span><input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="8 or more characters" required></label>` : ''}
        <p class="form-error" role="alert" hidden></p>
        <button class="btn primary big" type="submit">${demo ? 'Set new password' : 'Send reset link'}</button>
      </form></div>`;
    $('#to-login', root).addEventListener('click', () => login());
    const form = $('#reset-form', root);
    const err = $('.form-error', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.email.value.trim();
      err.hidden = true;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = "That email doesn't look right."; err.hidden = false; return; }
      if (demo && form.password.value.length < 8) { err.textContent = 'Pick a password with 8 or more characters.'; err.hidden = false; return; }
      const btn = $('button[type=submit]', form);
      setBusy(btn, true, demo ? 'Saving' : 'Sending');
      try {
        if (demo) { await B.demoResetPassword(email, form.password.value); login('Password changed. Sign in with the new one.'); return; }
        await B.sendReset(email);
        root.innerHTML = `<div class="auth"><div class="auth-hero small"><h1 class="wordmark">Check your email</h1>
          <p>If there is a Crew account for ${esc(email)}, a link to pick a new password is on its way. Look in spam too.</p></div>
          <button class="btn primary big" type="button" id="back">Back to sign in</button></div>`;
        $('#back', root).addEventListener('click', () => login());
      } catch (x) {
        err.textContent = x && x.code === 'auth/user-not-found' && demo ? 'No demo account with that email on this phone.' : B.friendly(x);
        err.hidden = false; setBusy(btn, false, demo ? 'Set new password' : 'Send reset link');
      }
    });
  }

  function signup() {
    let pfp = '';
    root.innerHTML = `<div class="auth signup">
      <button class="icon-btn back" type="button" id="to-login" aria-label="Back to sign in">${ICON.back}</button>
      <div class="auth-hero small"><h1 class="wordmark">Make an account</h1><p>Pick a username your friends can search for.</p></div>
      <form class="auth-form" id="signup-form" novalidate>
        <div class="pfp-pick"><button type="button" id="pfp-btn" aria-label="Choose a profile picture">${avatar({ displayName: '+' }, { size: 84 })}<i>${ICON.camera}</i></button><span>Profile picture (optional)</span><input type="file" accept="image/*" id="pfp-file" hidden></div>
        <label class="field"><span>Name</span><input name="displayName" maxlength="40" autocomplete="name" required></label>
        <label class="field"><span>Username</span><input name="username" maxlength="20" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="letters, numbers, _" required></label>
        <label class="field"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" required></label>
        <label class="field"><span>Password</span><input name="password" type="password" minlength="8" autocomplete="new-password" placeholder="8 or more characters" required></label>
        <p class="form-error" role="alert" hidden></p>
        <button class="btn primary big" type="submit">Create account</button>
      </form></div>`;
    const form = $('#signup-form', root);
    const err = $('.form-error', form);
    $('#to-login', root).addEventListener('click', login);
    const file = $('#pfp-file', root);
    $('#pfp-btn', root).addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      try {
        pfp = await photoToDataUrl(file.files[0], { size: 192, quality: 0.8, square: true, maxChars: 60000 });
        $('#pfp-btn', root).innerHTML = `${avatar({ displayName: '?', pfp }, { size: 84 })}<i>${ICON.camera}</i>`;
      } catch (x) { err.textContent = x.message; err.hidden = false; }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      const username = B.cleanUsername(v.username);
      let msg = '';
      if (!v.displayName.trim()) msg = 'Add your name.';
      else if (!B.USERNAME_RE.test(username)) msg = 'Usernames are 3 to 20 letters, numbers or underscores.';
      else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email.trim())) msg = "That email doesn't look right.";
      else if (v.password.length < 8) msg = 'Pick a password with 8 or more characters.';
      if (msg) { err.textContent = msg; err.hidden = false; return; }
      err.hidden = true;
      const btn = $('button[type=submit]', form);
      setBusy(btn, true, 'Creating');
      authFlow.busy = true;
      try {
        const uid = await B.signUp({ email: v.email, password: v.password, username, displayName: v.displayName, pfp });
        authFlow.busy = false;
        onDone(uid);
      } catch (x) {
        authFlow.busy = false;
        err.textContent = B.friendly(x); err.hidden = false; setBusy(btn, false, 'Create account');
      }
    });
  }

  login();
}
