import { mountMusicCards } from './music-cards';
import { mountPostCopyright } from './post-copyright';

let cleanupPostMusic: (() => void) | undefined;
let cleanupCopyright: (() => void) | undefined;

document.addEventListener('astro:before-swap', () => {
  cleanupPostMusic?.();
  cleanupPostMusic = undefined;
  cleanupCopyright?.();
  cleanupCopyright = undefined;
});

document.addEventListener('astro:page-load', () => {
  cleanupPostMusic?.();
  cleanupPostMusic = undefined;
  cleanupCopyright?.();
  cleanupCopyright = undefined;
  const musicRoot = document.querySelector<HTMLElement>('[data-post-music]');
  if (musicRoot) {
    const cards = mountMusicCards({ root: musicRoot, musicBase: musicRoot.dataset.musicBase || '' });
    cleanupPostMusic = () => cards.destroy();
  }
  const copyrightRoot = document.querySelector<HTMLElement>('[data-post-copyright]');
  if (copyrightRoot) cleanupCopyright = mountPostCopyright(copyrightRoot);
});
