window.utils = (function () {
  const uid = () =>
    (crypto.randomUUID && crypto.randomUUID()) ||
    Math.random().toString(36).slice(2) + Date.now().toString(36);

  const parseTags = (txt) =>
    (txt || "")
      .split(/\s+/g)
      .map(s => s.trim().toLowerCase().replace(/^#/, ''))
      .filter(Boolean);

  const fmtDate = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('pt-BR', { dateStyle: 'medium' });
    } catch { return ''; }
  };

  const daysBetween = (iso) => {
    if (!iso) return null;
    const d = new Date(iso); const now = new Date();
    const diff = (d - now) / (1000*60*60*24);
    return diff; // pode ser negativo
  };

  const debounce = (fn, ms=250) => {
    let t; return (...args)=>{ clearTimeout(t); t = setTimeout(()=>fn(...args), ms); };
  };

  function saveTheme(theme){
    localStorage.setItem('kanban.theme', theme);
    document.body.setAttribute('data-theme', theme);
  }
  function loadTheme(){
    const t = localStorage.getItem('kanban.theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    document.body.setAttribute('data-theme', t);
    return t;
  }

  return { uid, parseTags, fmtDate, daysBetween, debounce, saveTheme, loadTheme };
})();
