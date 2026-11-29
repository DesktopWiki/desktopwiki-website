// Light/dark toggle. The initial theme is set by the inline script in <head>.
(function () {
  var root = document.documentElement;
  var btn = document.getElementById('theme-toggle');
  if (!btn) return;

  function render() {
    var dark = root.getAttribute('data-theme') === 'dark';
    // The button offers the mode you'd switch to.
    btn.querySelector('.icon').textContent = dark ? '☀' : '☾';
    btn.querySelector('.label').textContent = dark ? 'Light mode' : 'Dark mode';
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  btn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
    render();
  });

  // Follow the system setting until the visitor picks one.
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (e) {
      var saved = null;
      try { saved = localStorage.getItem('theme'); } catch (err) {}
      if (saved) return;
      root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
      render();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  render();
})();

// Click counting: reaching the download page, or pressing a link that leaves DesktopWiki.com, sends a short note to
// EmuKey's counter (dw-get, desktopwiki/server/usage-stats): what was clicked, on which page, and how the visit began.
// No cookies, and nothing about who the visitor is (privacy.html, "This website").
(function () {
  var ENDPOINT = 'https://dw-get.icy-dew-0ef5.workers.dev/click';
  var OWN = /^(www\.)?desktopwiki\.com$/;

  function cut(value, length) { return String(value || '').slice(0, length); }

  // An address on someone's home network (their own wiki, perhaps) is never sent.
  function publicSite(host) {
    return host.indexOf('.') > 0 && !/^[\d.]+$/.test(host) && host !== location.hostname && !OWN.test(host)
      && !/\.(local|lan|home|internal|localdomain|home\.arpa|ts\.net|desktopwiki\.net)$/.test(host);
  }

  // How the visit began, noted on its first page and kept for this tab only: the outside page that linked here
  // (without its ?query or #hash), the page landed on and any utm_ tags.
  var visit = null;
  try { visit = JSON.parse(sessionStorage.getItem('dw-visit')); } catch (e) {}
  if (!visit) {
    var ref = '';
    try {
      var from = new URL(document.referrer);
      if (/^https?:$/.test(from.protocol) && publicSite(from.hostname)) ref = from.origin + from.pathname;
    } catch (e) {}
    var query = new URLSearchParams(location.search);
    visit = { ref: cut(ref, 200), landing: cut(location.pathname, 120) };
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (tag) {
      if (query.get(tag)) visit[tag] = cut(query.get(tag), 60);
    });
    try { sessionStorage.setItem('dw-visit', JSON.stringify(visit)); } catch (e) {}
  }

  // fetch with keepalive rather than sendBeacon, which some privacy extensions block outright; never in the way of
  // the link.
  function note(kind, target, page) {
    var click = { kind: kind, target: cut(target, 200), page: cut(page, 120) };
    for (var key in visit) click[key] = visit[key];
    try {
      fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(click) })
        .catch(function () { try { navigator.sendBeacon(ENDPOINT, JSON.stringify(click)); } catch (e) {} });
    } catch (e) {}
  }

  // The download page starts the download itself, so reaching it is the click; the page it came from is where
  // Download was pressed.
  if (document.querySelector('a[data-download]')) {
    var page = location.pathname;
    try {
      var previous = new URL(document.referrer);
      if (previous.origin === location.origin) page = previous.pathname;
    } catch (e) {}
    note('download', 'DesktopWiki.msi', page);
  }

  function outbound(event) {
    if (event.type === 'auxclick' && event.button !== 1) return; // middle-click opens a new tab
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link || link.hasAttribute('data-download') || !/^https?:$/.test(link.protocol)) return;
    if (link.hostname === location.hostname || OWN.test(link.hostname)) return;
    note('outbound', link.hostname.replace(/^www\./, '') + link.pathname, location.pathname);
  }
  document.addEventListener('click', outbound, true);
  document.addEventListener('auxclick', outbound, true);
})();
