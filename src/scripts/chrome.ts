type SearchItem = { title: string; href: string; collection: string; src: string };

function qs<T extends Element>(selector: string, root: ParentNode = document) {
  return root.querySelector<T>(selector);
}

function qsa<T extends Element>(selector: string, root: ParentNode = document) {
  return [...root.querySelectorAll<T>(selector)];
}

function setTheme(theme: 'light' | 'dark') {
  document.documentElement.setAttribute('data-theme', theme);
  try { localStorage.setItem('hartaf-theme', theme); } catch {}
  const btn = qs<HTMLButtonElement>('[data-theme-toggle]');
  if (btn) btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}

function setView(view: 'gallery' | 'list') {
  document.documentElement.setAttribute('data-view', view);
  try { localStorage.setItem('hartaf-view', view); } catch {}
  qsa<HTMLButtonElement>('[data-view-set]').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.viewSet === view ? 'true' : 'false');
  });
  const list = qs<HTMLElement>('[data-list-view]');
  if (list) list.hidden = view !== 'list';
}

function closeLayers() {
  qs<HTMLElement>('[data-search]')?.setAttribute('hidden', '');
  qs<HTMLElement>('[data-enquire]')?.setAttribute('hidden', '');
  qs<HTMLElement>('[data-menu]')?.setAttribute('hidden', '');
  qs<HTMLElement>('#help-panel')?.setAttribute('hidden', '');
  qs('[data-help-toggle]')?.setAttribute('aria-expanded', 'false');
  qs('[data-menu-toggle]')?.setAttribute('aria-expanded', 'false');
}

function bindChrome() {
  const root = document.documentElement;
  if (root.dataset.chromeBound === 'on') {
    setView((root.getAttribute('data-view') as 'gallery' | 'list') || 'gallery');
    return;
  }
  root.dataset.chromeBound = 'on';

  const storedTheme = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  setTheme(storedTheme);
  setView((root.getAttribute('data-view') as 'gallery' | 'list') || 'gallery');

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-theme-toggle]')) {
      setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
      return;
    }
    const viewBtn = target.closest<HTMLButtonElement>('[data-view-set]');
    if (viewBtn?.dataset.viewSet === 'gallery' || viewBtn?.dataset.viewSet === 'list') {
      setView(viewBtn.dataset.viewSet);
      return;
    }
    if (target.closest('[data-help-toggle]')) {
      const panel = qs<HTMLElement>('#help-panel');
      const open = panel?.hasAttribute('hidden');
      closeLayers();
      if (open && panel) {
        panel.hidden = false;
        qs('[data-help-toggle]')?.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    if (target.closest('[data-search-open]')) {
      closeLayers();
      const layer = qs<HTMLElement>('[data-search]');
      if (layer) {
        layer.hidden = false;
        qs<HTMLInputElement>('[data-search-input]')?.focus();
      }
      return;
    }
    if (target.closest('[data-enquire-open]')) {
      closeLayers();
      const layer = qs<HTMLElement>('[data-enquire]');
      if (layer) layer.hidden = false;
      return;
    }
    if (target.closest('[data-enquire-close]')) {
      qs<HTMLElement>('[data-enquire]')?.setAttribute('hidden', '');
      return;
    }
    if (target.closest('[data-menu-toggle]')) {
      const sheet = qs<HTMLElement>('[data-menu]');
      const open = sheet?.hasAttribute('hidden');
      closeLayers();
      if (open && sheet) {
        sheet.hidden = false;
        qs('[data-menu-toggle]')?.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    if (target.closest('[data-search]') && !target.closest('.search-panel')) {
      qs<HTMLElement>('[data-search]')?.setAttribute('hidden', '');
    }
    if (!target.closest('.help-panel') && !target.closest('[data-help-toggle]')) {
      qs<HTMLElement>('#help-panel')?.setAttribute('hidden', '');
      qs('[data-help-toggle]')?.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      closeLayers();
      const layer = qs<HTMLElement>('[data-search]');
      if (layer) {
        layer.hidden = false;
        qs<HTMLInputElement>('[data-search-input]')?.focus();
      }
    }
    if (event.key === 'Escape') closeLayers();
  });

  const input = qs<HTMLInputElement>('[data-search-input]');
  const results = qs<HTMLElement>('[data-search-results]');
  const dataNode = qs<HTMLScriptElement>('#search-data');
  let items: SearchItem[] = [];
  try { items = JSON.parse(dataNode?.textContent || '[]'); } catch { items = []; }

  const render = (query: string) => {
    if (!results) return;
    const q = query.trim().toLowerCase();
    const matches = (q ? items.filter((item) => `${item.title} ${item.collection}`.toLowerCase().includes(q)) : items).slice(0, 8);
    results.innerHTML = matches.map((item) => (
      `<li><a href="${item.href}"><img src="${item.src}" alt=""><span>${item.title}<br><small>${item.collection}</small></span></a></li>`
    )).join('');
  };
  input?.addEventListener('input', () => render(input.value));
  render('');

  const card = qs<HTMLElement>('[data-studio-card]');
  if (card) {
    try {
      if (sessionStorage.getItem('hartaf-card') === 'off') card.hidden = true;
    } catch {}
    window.setTimeout(() => {
      if (card.dataset.dismissed !== 'on') card.hidden = false;
    }, 7000);
    card.querySelector('[data-card-close]')?.addEventListener('click', () => {
      card.hidden = true;
      card.dataset.dismissed = 'on';
      try { sessionStorage.setItem('hartaf-card', 'off'); } catch {}
    });
  }
}

bindChrome();
document.addEventListener('astro:page-load', bindChrome);
