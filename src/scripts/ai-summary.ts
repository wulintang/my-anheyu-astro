let summaryTimer: number | undefined;

function mountSummary() {
  const textEl = document.querySelector<HTMLElement>('[data-ai-summary-text]');
  const caret = document.querySelector<HTMLElement>('[data-ai-summary-caret]');
  if (!textEl || !caret) return;

  const full = (textEl.dataset.full ?? textEl.textContent ?? '').trim();
  const chars = Array.from(full);
  textEl.dataset.full = full;
  let index = 0;

  clearTimeout(summaryTimer);
  textEl.textContent = '';
  caret.style.display = '';

  const step = () => {
    if (index < chars.length) {
      textEl.textContent += chars[index++];
      summaryTimer = window.setTimeout(step, 24);
    } else {
      caret.style.display = 'none';
    }
  };
  step();
}

document.addEventListener('astro:page-load', mountSummary);
document.addEventListener('astro:before-swap', () => {
  clearTimeout(summaryTimer);
  summaryTimer = undefined;
});
