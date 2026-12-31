let prevOverflow = '';
let isOpen = false;

function getParts() {
  return {
    overlay: document.querySelector<HTMLElement>('[data-announcement-overlay]'),
    modal: document.querySelector<HTMLElement>('[data-announcement-modal]')
  };
}

export function closeAnnouncement(): void {
  const { overlay, modal } = getParts();
  if (!overlay || !modal) return;
  if (isOpen) document.body.style.overflow = prevOverflow;
  isOpen = false;
  overlay.dataset.open = 'false';
  modal.dataset.open = 'false';
  modal.setAttribute('aria-hidden', 'true');
  modal.setAttribute('inert', '');
}

function openAnnouncement(): void {
  const { overlay, modal } = getParts();
  if (!overlay || !modal) return;
  closeAnnouncement();
  prevOverflow = document.body.style.overflow;
  isOpen = true;
  overlay.dataset.open = 'true';
  modal.dataset.open = 'true';
  modal.setAttribute('aria-hidden', 'false');
  modal.removeAttribute('inert');
  document.body.style.overflow = 'hidden';
}

document.addEventListener('click', (event) => {
  const target = event.target as Element | null;
  if (!target) return;
  if (target.closest('[data-announcement-open]')) {
    openAnnouncement();
    return;
  }
  if (target.closest('[data-announcement-close]') || target.closest('[data-announcement-overlay]')) closeAnnouncement();
});

document.addEventListener('keydown', (event) => {
  if (isOpen && event.key === 'Escape') closeAnnouncement();
});

document.addEventListener('astro:page-load', closeAnnouncement);
document.addEventListener('astro:before-swap', closeAnnouncement);
