// 首屏主题初始化（避免深色模式闪白）。与 src/components/theme-provider.tsx 的 storageKey 保持一致。
(function () {
  try {
    var t = localStorage.getItem('mc-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var dark = t === 'dark' || ((t === 'system' || !t) && prefersDark);
    if (dark) document.documentElement.classList.add('dark');
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  } catch (e) {}
})();
