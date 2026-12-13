export const earlyNavGuard = `(function(){
  if (window.__earlyNav) return;
  var s = { ready: false, pending: null };
  window.__earlyNav = s;
  document.addEventListener('click', function(e){
    if (s.ready || e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var a = t.closest('a');
    if (!a || !a.href) return;
    var raw = a.getAttribute('href') || '';
    if (!raw || raw.charAt(0) === '#') return;
    if (a.hasAttribute('download') || a.hasAttribute('data-astro-reload')) return;
    if (a.target && a.target !== '_self') return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin) return;
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
    if (u.href === location.href) return;
    e.preventDefault();
    e.stopPropagation();
    s.pending = a.href;
  }, true);
  setTimeout(function(){
    if (s.ready) return;
    s.ready = true;
    if (s.pending) { var p = s.pending; s.pending = null; location.href = p; }
  }, 8000);
})();`;
