/* A light, brand-flavoured right-click for the landing: copy the section link, share it,
   or jump into the app. Never the browser's own menu. */
(function () {
  const APP = 'https://dengoo-assistant.github.io/kasto/';
  const SECTIONS = { hero: 'البداية', problem: 'المشكلة', shots: 'الشاشات', features: 'المزايا', agents: 'الوكلاء', how: 'إزاي بيشتغل', demo: 'التجربة', who: 'لمين', price: 'السعر', faq: 'الأسئلة', start: 'ابدأ' };

  const IC = {
    link: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M10 13a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11 6.3"/><path d="M14 11a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7L13 17.7"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.4 10.8 7.2-4.2M8.4 13.2l7.2 4.2"/></svg>',
    app: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/></svg>',
    top: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'
  };

  let root = null;

  function toast(msg) {
    const t = document.querySelector('[data-toast]');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  function copy(text, ok) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(ok)).catch(() => toast('المتصفح مش سامح بالنسخ'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.append(ta); ta.select();
      try { document.execCommand('copy'); toast(ok); } catch { toast('المتصفح مش سامح بالنسخ'); }
      ta.remove();
    }
  }

  function sectionAt(el) {
    const s = el.closest && el.closest('section[id]');
    return s ? s.id : 'hero';
  }

  function build(items) {
    const m = document.createElement('div');
    m.className = 'ctx';
    items.forEach((it) => {
      if (it.sep) { const d = document.createElement('div'); d.className = 'ctx-sep'; m.append(d); return; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctx-row' + (it.accent ? ' accent' : '');
      b.innerHTML = '<span class="ctx-ic">' + (it.icon || '') + '</span><span class="ctx-lb">' + it.label + '</span>' +
        (it.shortcut ? '<span class="ctx-k">' + it.shortcut + '</span>' : '');
      b.onclick = (e) => { e.stopPropagation(); close(); setTimeout(it.run, 10); };
      m.append(b);
    });
    return m;
  }

  function open(items, x, y) {
    close();
    root = document.createElement('div');
    root.className = 'ctx-root';
    const menu = build(items);
    root.append(menu);
    document.body.append(root);
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let left = x, top = y;
    if (left + w > innerWidth - 10) left = Math.max(10, x - w);
    if (top + h > innerHeight - 10) top = Math.max(10, y - h);
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    requestAnimationFrame(() => root.classList.add('on'));
    document.addEventListener('pointerdown', outside, true);
    addEventListener('resize', close);
    addEventListener('scroll', close, true);
    document.addEventListener('keydown', keys, true);
  }

  function close() {
    if (!root) return;
    const r = root; root = null;
    r.classList.remove('on');
    setTimeout(() => r.remove(), 120);
    document.removeEventListener('pointerdown', outside, true);
    removeEventListener('resize', close);
    removeEventListener('scroll', close, true);
    document.removeEventListener('keydown', keys, true);
  }

  function outside(e) { if (root && !root.contains(e.target)) close(); }

  function keys(e) {
    if (!root) return;
    const rows = [...root.querySelectorAll('.ctx-row')];
    let i = rows.findIndex(r => r.classList.contains('on'));
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); i = (i + 1) % rows.length; rows.forEach((r, n) => r.classList.toggle('on', n === i)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); i = (i - 1 + rows.length) % rows.length; rows.forEach((r, n) => r.classList.toggle('on', n === i)); }
    else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); rows[i].click(); }
  }

  document.addEventListener('contextmenu', (e) => {
    const id = sectionAt(e.target);
    const name = SECTIONS[id] || 'القسم';
    const url = location.origin + location.pathname + '#' + id;
    e.preventDefault();
    open([
      { label: 'نسخ رابط «' + name + '»', icon: IC.link, shortcut: 'L', run: () => copy(url, 'اتنسخ رابط القسم') },
      { label: 'مشاركة الصفحة', icon: IC.share, shortcut: 'S', run: () => {
          if (navigator.share) navigator.share({ title: 'كاستو', url }).catch(() => { });
          else copy(url, 'المشاركة مش متاحة — اتنسخ الرابط');
        } },
      { sep: true },
      { label: 'افتح الداشبورد', icon: IC.app, accent: true, shortcut: '↵', run: () => { location.href = APP; } },
      { label: 'ارجع لفوق', icon: IC.top, run: () => scrollTo({ top: 0, behavior: 'smooth' }) }
    ], e.clientX, e.clientY);
  });

  /* the keys the menu shows are real */
  document.addEventListener('keydown', (e) => {
    if (root) return;
    const t = e.target;
    if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName || '') || t.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const id = (document.querySelector('section:target') || {}).id || 'hero';
    const url = location.origin + location.pathname + '#' + id;
    if (e.key === 'l' || e.key === 'L') { e.preventDefault(); copy(url, 'اتنسخ رابط القسم'); }
    if (e.key === 's' || e.key === 'S') { e.preventDefault(); if (navigator.share) navigator.share({ title: 'كاستو', url }).catch(() => { }); else copy(url, 'اتنسخ الرابط'); }
  });

  /* long press on a phone opens the same menu as a sheet */
  let lp = null, start = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    start = { x: e.clientX, y: e.clientY, id: sectionAt(e.target) };
    clearTimeout(lp);
    lp = setTimeout(() => {
      if (!start) return;
      const url = location.origin + location.pathname + '#' + start.id;
      open([
        { label: 'نسخ رابط «' + (SECTIONS[start.id] || 'القسم') + '»', icon: IC.link, run: () => copy(url, 'اتنسخ رابط القسم') },
        { label: 'مشاركة الصفحة', icon: IC.share, run: () => { if (navigator.share) navigator.share({ title: 'كاستو', url }).catch(() => { }); else copy(url, 'اتنسخ الرابط'); } },
        { sep: true },
        { label: 'افتح الداشبورد', icon: IC.app, accent: true, run: () => { location.href = APP; } }
      ], Math.min(start.x, innerWidth - 220), Math.min(start.y, innerHeight - 240));
      root.classList.add('sheet');
    }, 480);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 8 || Math.abs(e.clientY - start.y) > 8) { clearTimeout(lp); start = null; }
  }, true);
  document.addEventListener('pointerup', () => { clearTimeout(lp); start = null; }, true);
})();
