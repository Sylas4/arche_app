// Apply the saved palette before the stylesheet and app are painted.
(() => {
  const key = 'arche:theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  let preference;

  function apply() {
    const theme = preference === 'dark' || preference === 'light'
      ? preference
      : (system.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    const select = document.getElementById('theme-choice');
    if (select) select.value = preference || 'system';
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1b201c' : '#f7f6ef';
  }

  try { preference = localStorage.getItem(key); } catch { /* Use the device setting. */ }
  apply();
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      preference = event.newValue;
      apply();
    }
  });
  window.archeTheme = {
    get: () => preference || 'system',
    set(value) {
      if (!['light', 'dark', 'system'].includes(value)) return;
      localStorage.setItem(key, value);
      preference = value;
      apply();
    }
  };
  document.addEventListener('click', event => {
    if (!event.target.closest('[data-theme-toggle]')) return;
    try { window.archeTheme.set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); } catch { preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; apply(); }
  });
})();
