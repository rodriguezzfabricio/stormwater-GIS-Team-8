(() => {
  'use strict';

  const form = document.getElementById('stormwater-feedback-form');
  if (!form) return;

  const category = form.elements.namedItem('category');
  const message = form.elements.namedItem('message');
  const author = document.getElementById('feedback-author');
  const account = document.getElementById('account-email');
  const count = document.getElementById('feedback-count');
  const status = document.getElementById('feedback-status');
  const submitButton = form.querySelector('[type="submit"]');

  // Display the current signed-in user
  const syncAuthor = () => {
    const value = account?.textContent.trim() || '';
    author.value = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      ? value
      : 'Current signed-in user';
  };

  // Update the feedback character count
  const updateCount = () => {
    count.textContent = `${message.value.length} / 4000 characters`;
  };

  // Display feedback submission status
  const setStatus = (text, tone = '') => {
    status.textContent = text;
    status.dataset.tone = tone;
  };

  syncAuthor();
  updateCount();

  // Keep the displayed user information updated
  if (account) {
    new MutationObserver(syncAuthor).observe(account, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  // Validate input and update the character counter
  message.addEventListener('input', () => {
    message.setCustomValidity('');
    updateCount();
  });

  // Reset the feedback form
  form.addEventListener('reset', () => {
    queueMicrotask(() => {
      message.setCustomValidity('');
      syncAuthor();
      updateCount();
      setStatus('Ready to submit feedback.');
    });
  });

  // Submit feedback to the Supabase database
  form.addEventListener('submit', async event => {
    event.preventDefault();

    // Validate the feedback message
    if (!message.value.trim()) {
      message.setCustomValidity('Enter a feedback message.');
      message.reportValidity();
      return;
    }

    if (!form.reportValidity()) return;

    // Prevent duplicate submissions
    if (submitButton) submitButton.disabled = true;

    setStatus('Submitting feedback...');

    try {
      // Use the existing Supabase backend connection
      const { submitFeedback } = await import('./inspection-backend.mjs');

      const result = await submitFeedback(
        category.value,
        message.value
      );

      if (!result.ok) {
        setStatus(
          result.message || 'Unable to save feedback. Please try again.',
          'error'
        );
        return;
      }

      // Clear the message after successful submission
      message.value = '';
      updateCount();

      setStatus('Feedback submitted successfully!', 'ok');

    } catch (error) {
      console.error('Feedback submission failed:', error);

      setStatus(
        'Feedback could not be saved. Please try again.',
        'error'
      );

    } finally {
      // Re-enable the submit button
      if (submitButton) submitButton.disabled = false;
    }
  });
})();