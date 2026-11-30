// Applies the saved theme before first paint. External file so the CSP can stay script-src 'self'.
(function () {
  try {
    var pref = localStorage.getItem('aerotrack:theme');
    var theme = pref;
    if (pref !== 'light' && pref !== 'dark') {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
