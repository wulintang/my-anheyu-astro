function bindQuoteButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>('[data-equipment-quote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const quote = btn.getAttribute('data-equipment-quote') || '';
      if (!quote) return;
      window.dispatchEvent(
        new CustomEvent('comment-form-set-quote', {
          detail: { text: quote, targetPath: '/equipment' },
        })
      );
      const comments = document.getElementById('post-comment');
      if (comments) {
        const top = comments.getBoundingClientRect().top + window.scrollY - 80;
        window.scrollTo({ top, behavior: 'smooth' });
      }
      const input = comments?.querySelector<HTMLTextAreaElement>('[data-input]');
      if (input) requestAnimationFrame(() => input.focus());
    });
  });
}

function boot(): void {
  const root = document.querySelector<HTMLElement>('[data-equipment-root]');
  if (root && !(root as any)._quoteBound) {
    (root as any)._quoteBound = true;
    bindQuoteButtons(root);
  }
}

document.addEventListener('astro:page-load', boot);
boot();
