const gate = document.getElementById('admin-gate');
const workspace = document.getElementById('admin-workspace');
const message = document.getElementById('admin-gate-message');
const account = document.getElementById('admin-account');
try {
  const settings = window.STORMWATER_SUPABASE;
  if (!settings?.url || !settings?.publishableKey) throw new Error('Supabase configuration is unavailable.');
  const backend = await import('./inspection-backend.mjs');
  const show = user => {
    workspace.hidden = !user;
    gate.hidden = Boolean(user);
    account.textContent = user?.email || '';
    if (!user) message.textContent = 'Sign in with your UMBC account to open the testing workspace.';
  };
  const user = await backend.requireUser();
  show(user);
  backend.onUserChange(show);
  window.addEventListener('focus', async () => show(await backend.getUser()));
  document.getElementById('admin-sign-out').addEventListener('click', async () => { await backend.signOut(); location.replace('login.html'); });
} catch (e) { message.textContent = 'Unable to verify sign-in. Check your configuration and network connection.'; }
