(() => {
  'use strict';
  const form = document.getElementById('stormwater-feedback-form');
  if (!form) return;
  const message = form.elements.namedItem('message');
  const author = document.getElementById('feedback-author');
  const account = document.getElementById('account-email');
  const count = document.getElementById('feedback-count');
  const status = document.getElementById('feedback-status');
  const syncAuthor = () => {
    const value = account?.textContent.trim() || '';
    author.value = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : 'Current signed-in user';
  };
  const updateCount = () => { count.textContent = `${message.value.length} / 4000 characters`; };
  const setStatus = (text, tone = '') => { status.textContent = text; status.dataset.tone = tone; };
  syncAuthor();
  if (account) new MutationObserver(syncAuthor).observe(account, { childList: true, characterData: true, subtree: true });
  message.addEventListener('input', () => { message.setCustomValidity(''); updateCount(); });
  form.addEventListener('reset', () => {
    queueMicrotask(() => { message.setCustomValidity(''); syncAuthor(); updateCount(); setStatus('Local preview only. Feedback is not saved or sent.'); });
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!message.value.trim()) { message.setCustomValidity('Enter a feedback message.'); message.reportValidity(); return; }
    if (!form.reportValidity()) return;
    setStatus('Feedback validated successfully (demo only). Nothing was saved or sent.', 'ok');
  });
})();
