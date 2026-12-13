export const earlyNavGuard = `(function(){
  if (window.__earlyNav) return;
  var s = { ready: false, pending: null, externalPending: null, ctxReady: false, ctxPending: null, submitReady: false, submitPending: null };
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
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
    var root = document.documentElement;
    if (u.origin !== location.origin) {
      if (root.getAttribute('data-enable-external-warning') === '1') {
        e.preventDefault();
        e.stopPropagation();
        s.externalPending = a.href;
      }
      return;
    }
    if (a.target && a.target !== '_self') return;
    if (u.href === location.href) return;
    e.preventDefault();
    e.stopPropagation();
    s.pending = a.href;
  }, true);
  document.addEventListener('contextmenu', function(e){
    if (s.ctxReady || e.defaultPrevented) return;
    var root = document.documentElement;
    var disabled = root.getAttribute('data-disable-right-menu');
    if (disabled === '1' || disabled === 'true') return;
    var saved = null;
    try { saved = localStorage.getItem('custom-context'); } catch (err) {}
    var ctx = saved !== null ? saved : root.getAttribute('data-custom-context');
    if (ctx === '0') return;
    if (window.innerWidth < 768) return;
    if (location.pathname.indexOf('/doc/') === 0) return;
    e.preventDefault();
    e.stopPropagation();
    s.ctxPending = { x: e.clientX, y: e.clientY, target: e.target };
  }, true);
  document.addEventListener('submit', function(e){
    if (s.submitReady || e.defaultPrevented) return;
    var f = e.target;
    if (!f || f.id !== 'whoisForm') return;
    e.preventDefault();
    e.stopPropagation();
    s.submitPending = true;
  }, true);
  setTimeout(function(){
    if (!s.ready) {
      s.ready = true;
      if (s.pending) { var p = s.pending; s.pending = null; location.href = p; }
      if (s.externalPending) { var ep = s.externalPending; s.externalPending = null; window.open(ep, '_blank', 'noopener,noreferrer'); }
    }
    if (!s.ctxReady) { s.ctxReady = true; s.ctxPending = null; }
    if (!s.submitReady) { s.submitReady = true; s.submitPending = null; }
  }, 8000);
})();`;
