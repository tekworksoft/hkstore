(function () {
  var root = document.documentElement;
  try {
    var t = localStorage.getItem('halkon.theme');
    if (t === 'light' || t === 'dark') root.dataset.theme = t;
  } catch (e) {}
  try {
    var m = /^\/s\/([a-z0-9-]{3,40})(?:\/|$)/.exec(location.pathname);
    var key = m ? 'hk.brand:s:' + m[1] : 'hk.brand:h:' + location.host;
    var saved = localStorage.getItem(key);
    if (saved) {
      var vars = JSON.parse(saved);
      for (var name in vars) if (/^--[a-z-]+$/.test(name) && typeof vars[name] === 'string') root.style.setProperty(name, vars[name]);
    } else {
      root.dataset.brandPending = '';
      root.style.opacity = '0';
      setTimeout(function () { if (root.hasAttribute('data-brand-pending')) { delete root.dataset.brandPending; root.style.opacity = ''; } }, 1500);
    }
  } catch (e) {}
})();
