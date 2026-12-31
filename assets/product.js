/* ============================================================
   Kasto product page — nav drawer + screenshot tabs
   ============================================================ */
(() => {
  'use strict';

  /* ---------- mobile nav drawer ---------- */
  const burger = document.getElementById('navBurger');
  const drawer = document.getElementById('navDrawer');

  if (burger && drawer) {
    const setOpen = (open) => {
      burger.setAttribute('aria-expanded', String(open));
      drawer.hidden = !open;
    };
    setOpen(false);

    burger.addEventListener('click', () => {
      setOpen(drawer.hidden);
    });

    drawer.addEventListener('click', (e) => {
      if (e.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !drawer.hidden) {
        setOpen(false);
        burger.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (drawer.hidden) return;
      if (e.target.closest('#navDrawer') || e.target.closest('#navBurger')) return;
      setOpen(false);
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && !drawer.hidden) setOpen(false);
    });
  }

  /* ---------- screenshot tabs ---------- */
  const shots = document.querySelector('[data-shots]');
  if (shots) {
    const tabs = Array.from(shots.querySelectorAll('[data-shot]'));
    const figs = Array.from(shots.querySelectorAll('[data-fig]'));

    const show = (key) => {
      tabs.forEach((t) => {
        const on = t.dataset.shot === key;
        t.classList.toggle('on', on);
        t.setAttribute('aria-selected', String(on));
      });
      figs.forEach((f) => {
        const on = f.dataset.fig === key;
        f.hidden = !on;
        f.classList.toggle('on', on);
      });
    };

    tabs.forEach((t) => {
      t.addEventListener('click', () => show(t.dataset.shot));
      t.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const i = tabs.indexOf(t);
        const next = e.key === 'ArrowRight' ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length;
        tabs[next].focus();
        show(tabs[next].dataset.shot);
      });
    });
  }
})();
