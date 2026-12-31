/* ============================================================
   Kasto landing — interactions
   - scroll reveal
   - board wires (drawn from real card geometry)
   - draggable cards
   - live cursors (scripted, respects reduced motion)
   - scatter ⇄ one-place switch
   - live demo: tabs, tools, note/task composer, agent ping run
   ============================================================ */
(() => {
  'use strict';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---------------------------------------------------------
     toast
     --------------------------------------------------------- */
  const toastEl = $('[data-toast]');
  let toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.style.animation = 'none';
    void toastEl.offsetWidth;
    toastEl.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
  }

  /* ---------------------------------------------------------
     reveal on scroll
     --------------------------------------------------------- */
  const revealItems = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduce.matches) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealItems.forEach((el) => io.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add('in'));
  }

  /* ---------------------------------------------------------
     nav shadow
     --------------------------------------------------------- */
  const nav = $('#nav');
  const onScroll = () => {
    if (!nav) return;
    nav.classList.toggle('stuck', window.scrollY > 10);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------------------------------------------------------
     boards: wires + drag
     --------------------------------------------------------- */
  const boards = new Map(); // board -> {svg}

  function initBoard(board) {
    const svg = $('.wires', board);
    if (svg) boards.set(board, { svg });
    $$('.bcard', board).forEach(bindDrag);
    drawWires(board);
  }

  function drawWires(board) {
    const entry = boards.get(board);
    if (!entry) return;
    const { svg } = entry;
    const br = board.getBoundingClientRect();
    if (!br.width || !br.height) return;

    svg.setAttribute('viewBox', `0 0 ${br.width} ${br.height}`);
    svg.setAttribute('width', br.width);
    svg.setAttribute('height', br.height);

    const paths = [];
    $$('[data-wire-to]', board).forEach((from) => {
      const to = $(`[data-card="${from.dataset.wireTo}"]`, board);
      if (!to) return;
      const a = from.getBoundingClientRect();
      const b = to.getBoundingClientRect();
      const aCx = a.left + a.width / 2;
      const bCx = b.left + b.width / 2;
      const fromLeft = aCx > bCx;
      const start = {
        x: (fromLeft ? a.left : a.right) - br.left,
        y: a.top - br.top + a.height * 0.42
      };
      const end = {
        x: (fromLeft ? b.right : b.left) - br.left,
        y: b.top - br.top + b.height * 0.42
      };
      const mid = (start.x + end.x) / 2;
      paths.push(
        `<path data-pair="${from.dataset.card}-${to.dataset.card}" d="M${start.x} ${start.y} C${mid} ${start.y}, ${mid} ${end.y}, ${end.x} ${end.y}"/>`
      );
    });
    svg.innerHTML = paths.join('');
  }

  function drawAllWires() {
    boards.forEach((_, board) => drawWires(board));
  }

  function bindDrag(card) {
    if (card.dataset.dragBound) return;
    card.dataset.dragBound = '1';
    let startX = 0, startY = 0, baseX = 0, baseY = 0, moved = false;

    card.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const board = card.closest('.board');
      if (!board) return;
      e.preventDefault();
      card.setPointerCapture(e.pointerId);
      card.classList.add('dragging');
      startX = e.clientX;
      startY = e.clientY;
      baseX = parseFloat(getComputedStyle(card).getPropertyValue('--dx')) || 0;
      baseY = parseFloat(getComputedStyle(card).getPropertyValue('--dy')) || 0;
      moved = false;
      document.body.style.userSelect = 'none';

      const move = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
        card.style.setProperty('--dx', `${baseX + dx}px`);
        card.style.setProperty('--dy', `${baseY + dy}px`);
        if (moved) drawWires(board);
      };
      const up = () => {
        card.classList.remove('dragging');
        document.body.style.userSelect = '';
        card.removeEventListener('pointermove', move);
        card.removeEventListener('pointerup', up);
        card.removeEventListener('pointercancel', up);
        drawWires(board);
        setTimeout(() => { moved = false; }, 40);
      };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerup', up);
      card.addEventListener('pointercancel', up);
    });

    // a drag shouldn't trigger card "click" behaviour
    card.addEventListener('click', (e) => { if (moved) e.stopPropagation(); }, true);
  }

  $$('[data-board]').forEach(initBoard);

  let resizeTick = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTick);
    resizeTick = setTimeout(() => {
      drawAllWires();
      positionGhosts();
    }, 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => drawAllWires());
  }

  /* ---------------------------------------------------------
     live cursors
     --------------------------------------------------------- */
  const ghostState = new Map();

  function initGhosts() {
    $$('[data-board]').forEach((board) => {
      const ghosts = $$('.ghost', board);
      if (!ghosts.length) return;
      ghosts.forEach((g) => {
        const kind = g.dataset.ghost;
        ghostState.set(g, {
          el: g,
          board,
          kind,
          anchor: kind === 'agent'
            ? (board.querySelector('.agent-card') || board)
            : (board.querySelector('.note') || board),
          base: null,
          t: Math.random() * 4000,
          visible: false
        });
      });
    });
    positionGhosts();
    if (!reduce.matches) {
      const visIO = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          ghostState.forEach((s) => {
            if (s.board === en.target) s.visible = en.isIntersecting;
          });
        });
      }, { threshold: 0.1 });
      $$('[data-board]').forEach((b) => visIO.observe(b));
      requestAnimationFrame(tickGhosts);
    }
  }

  function positionGhosts() {
    ghostState.forEach((s) => {
      const br = s.board.getBoundingClientRect();
      const ar = s.anchor.getBoundingClientRect();
      s.base = { x: ar.left - br.left, y: ar.top - br.top, w: ar.width, h: ar.height };
      placeGhost(s);
    });
  }

  function placeGhost(s) {
    if (!s.base) return;
    const t = s.t;
    let x, y;
    if (s.kind === 'agent') {
      x = s.base.x + s.base.w * 0.78 + Math.cos(t / 2300) * 22;
      y = s.base.y - 26 + Math.sin(t / 2700) * 12;
    } else {
      x = s.base.x - 12 + Math.sin(t / 2400) * 30;
      y = s.base.y + s.base.h + 6 + Math.cos(t / 2900) * 13;
    }
    s.el.style.transform = `translate(${x}px, ${y}px)`;
  }

  let lastGhostFrame = 0;
  function tickGhosts(now) {
    const dt = lastGhostFrame ? Math.min(now - lastGhostFrame, 48) : 16;
    lastGhostFrame = now;
    ghostState.forEach((s) => {
      if (!s.visible || reduce.matches) return;
      s.t += dt;
      placeGhost(s);
    });
    requestAnimationFrame(tickGhosts);
  }

  initGhosts();

  /* ---------------------------------------------------------
     scatter ⇄ one place
     --------------------------------------------------------- */
  const scatter = $('[data-scatter]');
  if (scatter) {
    const stage = $('.scatter-stage', scatter);
    const mess = $$('.mess', scatter);

    const computeOffsets = () => {
      if (!stage) return;
      const sr = stage.getBoundingClientRect();
      const cx = sr.left + sr.width / 2;
      const cy = sr.top + sr.height / 2;
      mess.forEach((m) => {
        const r = m.getBoundingClientRect();
        const dx = cx - (r.left + r.width / 2);
        const dy = cy - (r.top + r.height / 2);
        m.style.setProperty('--gx', `${dx * 0.55}px`);
        m.style.setProperty('--gy', `${dy * 0.55}px`);
      });
    };

    const setState = (state) => {
      if (state === 'unified') computeOffsets();
      scatter.dataset.state = state;
      $$('.seg', scatter).forEach((b) => {
        const on = b.dataset.scatterState === state;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      if (state === 'unified') {
        setTimeout(drawAllWires, 60);
      }
    };

    $$('.seg', scatter).forEach((b) => {
      b.addEventListener('click', () => setState(b.dataset.scatterState));
    });
    window.addEventListener('resize', () => {
      if (scatter.dataset.state === 'unified') computeOffsets();
    });
  }

  /* ---------------------------------------------------------
     demo window
     --------------------------------------------------------- */
  const demoRoot = $('[data-demo]');
  if (!demoRoot) return;

  const board = $('[data-board="demo"]', demoRoot);
  const tabButtons = $$('.tab', demoRoot);
  const views = $$('.demo-view', demoRoot);
  const toolButtons = $$('.tool', demoRoot);
  const taskCard = $('[data-card="d-task"]', demoRoot);
  const agentCard = $('[data-card="d-agent"]', demoRoot);
  const agentBody = $('[data-agent-body]', demoRoot);
  const agentAck = $('[data-agent-ack]', demoRoot);
  const agentTyping = $('[data-agent-typing]', demoRoot);
  const taskSub = $('[data-task-sub]', demoRoot);
  const taskChecks = $$('[data-task-checks] li', demoRoot);
  const assignBtn = $('[data-assign]', demoRoot);
  const logBox = $('[data-log]', demoRoot);
  const feedMini = $('[data-feed-mini]', demoRoot);
  const feedFull = $('[data-feed]', demoRoot);
  const taskList = $('[data-task-list]', demoRoot);
  const tasksCount = $('[data-tasks-count]', demoRoot);

  const state = {
    tool: 'cursor',
    running: false,
    ranOnce: false,
    tasks: [
      { id: 't1', title: 'مراجعة شاشة الكانفس', who: 'محمود', kind: 'human', status: 'شغّال', cls: 'run' },
      { id: 't2', title: 'تحديث لقطات البند', who: 'سارة', kind: 'human', status: 'مراجعة', cls: 'wait' },
      { id: 't3', title: 'ملخّص تعديلات الأسبوع', who: 'Kasto AI', kind: 'agent', status: 'خلص', cls: 'done' }
    ],
    feed: [
      { who: 'سارة', kind: 'human', text: 'عدّلت البند', time: '٢د' },
      { who: 'Kasto AI', kind: 'agent', text: 'شغّال على التاسك', time: '٤د' },
      { who: 'محمود', kind: 'human', text: 'ضاف نوت', time: '٦د' },
      { who: 'سارة', kind: 'human', text: 'فتحت البند', time: '١٢د' }
    ]
  };

  const avatarHTML = (kind, who) => {
    if (kind === 'agent') return '<span class="avatar avatar-agent xs">AI</span>';
    return `<span class="avatar avatar-human xs">${who === 'سارة' ? 'س' : 'م'}</span>`;
  };

  function renderTasks() {
    if (taskList) {
      taskList.innerHTML = state.tasks.map((t) => `
        <li>
          <span class="avatar ${t.kind === 'agent' ? 'avatar-agent' : 'avatar-human'}">${t.kind === 'agent' ? 'AI' : (t.who === 'سارة' ? 'س' : 'م')}</span>
          <span class="task-title">${t.title}</span>
          <span class="task-who">${t.who}<span class="status ${t.cls}">${t.status}</span></span>
        </li>`).join('');
    }
    if (tasksCount) tasksCount.textContent = `${state.tasks.length} مهام`;
  }

  function renderFeed() {
    const html = state.feed.map((f) => `
      <li>
        ${avatarHTML(f.kind, f.who)}
        <span><b>${f.who}</b> ${f.text}</span>
        <time>${f.time}</time>
      </li>`).join('');
    if (feedFull) feedFull.innerHTML = html;
  }

  renderTasks();
  renderFeed();

  function pushFeed(item) {
    state.feed.unshift(item);
    renderFeed();
    if (feedMini) {
      const li = document.createElement('li');
      li.innerHTML = `${avatarHTML(item.kind, item.who)}<span><b>${item.who}</b> ${item.text}</span><time>${item.time}</time>`;
      feedMini.prepend(li);
      while (feedMini.children.length > 3) feedMini.lastElementChild.remove();
    }
  }

  /* tabs */
  function switchTab(name) {
    tabButtons.forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    views.forEach((v) => v.classList.toggle('on', v.dataset.view === name));
    const toolbar = $('.demo-toolbar', demoRoot);
    if (toolbar) toolbar.hidden = name !== 'canvas';
    if (name === 'canvas') setTimeout(() => drawWires(board), 40);
  }
  tabButtons.forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  /* tools */
  function setTool(tool) {
    state.tool = tool;
    toolButtons.forEach((b) => {
      const on = b.dataset.tool === tool;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (board) board.style.cursor = tool === 'cursor' ? '' : 'crosshair';
    if (tool === 'link') {
      const url = location.href;
      const done = () => toast('اتنسخ لينك الصفحة');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => toast(url));
      } else {
        toast(url);
      }
      setTool('cursor');
    }
  }
  toolButtons.forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

  /* click on empty canvas → composer for note / task */
  let composer = null;
  function closeComposer() {
    if (composer) { composer.remove(); composer = null; }
  }

  if (board) {
    board.addEventListener('pointerdown', (e) => {
      if (state.tool !== 'note' && state.tool !== 'task') return;
      if (e.target.closest('.bcard') || e.target.closest('.composer')) return;
      const br = board.getBoundingClientRect();
      const left = Math.min(Math.max(8, e.clientX - br.left - 20), Math.max(8, br.width - 240));
      const top = Math.min(Math.max(8, e.clientY - br.top - 20), Math.max(8, br.height - 140));
      openComposer(left, top);
    });
  }

  function openComposer(left, top) {
    closeComposer();
    const isTask = state.tool === 'task';
    composer = document.createElement('div');
    composer.className = 'composer';
    composer.style.left = `${left}px`;
    composer.style.top = `${top}px`;
    composer.innerHTML = `
      <textarea rows="3" placeholder="${isTask ? 'اسم التاسك…' : 'اكتب نوت…'}" aria-label="${isTask ? 'اسم التاسك' : 'نص النوت'}"></textarea>
      <div class="composer-actions">
        <button type="button" data-cancel>إلغاء</button>
        <button type="button" class="save" data-save>حفظ</button>
      </div>`;
    board.appendChild(composer);
    const ta = $('textarea', composer);
    ta.focus();
    $('[data-cancel]', composer).addEventListener('click', closeComposer);
    $('[data-save]', composer).addEventListener('click', () => saveComposer(ta.value.trim(), left, top, isTask));
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveComposer(ta.value.trim(), left, top, isTask);
      if (e.key === 'Escape') closeComposer();
    });
  }

  function saveComposer(text, left, top, isTask) {
    if (!text) { closeComposer(); return; }
    const card = document.createElement('article');
    card.className = 'bcard new';
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    card.style.position = 'absolute';
    card.style.width = '216px';
    card.style.zIndex = '6';

    if (isTask) {
      card.classList.add('task');
      card.innerHTML = `
        <header class="bcard-head">
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 12l3 3 7-7"/></svg>
          <span class="who-name">${escapeHTML(text)}</span>
        </header>
        <p class="bcard-sub">مش متكلّف · مفتوح</p>`;
      state.tasks.push({ id: `t${Date.now()}`, title: text, who: 'مش متكلّف', kind: 'human', status: 'مفتوح', cls: '' });
      renderTasks();
      pushFeed({ who: 'محمود', kind: 'human', text: `ضاف تاسك: ${text}`, time: 'دلوقتي' });
      toast('اتضاف التاسك — شوفه في تبويب المهام');
    } else {
      card.classList.add('note', 'note-human');
      card.innerHTML = `
        <header class="bcard-head">
          <span class="avatar avatar-human">م</span>
          <span class="who-name">محمود</span>
          <span class="time">دلوقتي</span>
        </header>
        <p class="bcard-body">${escapeHTML(text)}</p>
        <footer class="bcard-foot"><span class="chip">نوت جديد</span></footer>`;
      pushFeed({ who: 'محمود', kind: 'human', text: 'ضاف نوت', time: 'دلوقتي' });
      toast('اتحفظ النوت على الكانفس');
    }

    board.appendChild(card);
    bindDrag(card);
    closeComposer();
    setTool('cursor');
    drawWires(board);
  }

  function escapeHTML(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---- agent ping run ---- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function log(text, pending = false) {
    if (!logBox) return;
    const line = document.createElement('div');
    line.className = `log-line${pending ? ' pending' : ''}`;
    line.innerHTML = `<span class="tick">${pending ? '·' : '✓'}</span><span>${text}</span>`;
    logBox.appendChild(line);
  }

  function setChecks(n) {
    taskChecks.forEach((li, i) => li.classList.toggle('done', i < n));
  }

  function resetRun() {
    setChecks(2);
    if (taskSub) taskSub.textContent = 'متكلّف لـ محمود · شغّال';
    if (agentBody) agentBody.textContent = 'مستني تاسك يتكلّف لي.';
    if (agentAck) agentAck.hidden = true;
    if (agentTyping) agentTyping.hidden = true;
    if (logBox) logBox.innerHTML = '';
    const t = state.tasks.find((x) => x.id === 't1');
    if (t) { t.who = 'محمود'; t.status = 'شغّال'; t.cls = 'run'; t.title = 'مراجعة شاشة الكانفس'; }
    renderTasks();
  }

  async function runAgentPing() {
    if (state.running || !assignBtn) return;
    state.running = true;
    const placeholder = $('.placeholder', logBox || document.createElement('div'));
    if (placeholder) placeholder.remove();
    if (state.ranOnce) resetRun();
    state.ranOnce = true;
    assignBtn.disabled = true;
    assignBtn.innerHTML = '<span>شغّال…</span>';

    // 1 — assign to the agent
    if (taskSub) taskSub.textContent = 'متكلّف لـ Kasto AI · اتكلّف';
    if (agentBody) agentBody.textContent = 'وصلني تاسك…';
    const t = state.tasks.find((x) => x.id === 't1');
    if (t) { t.who = 'Kasto AI'; t.kind = 'agent'; t.status = 'اتكلّف'; t.cls = 'wait'; }
    renderTasks();
    log('<b>التاسك اتكلّف لـ Kasto AI</b> — صف في طابور التسليم');
    await wait(750);

    // 2 — delivery over webhook
    const wire = $(`[data-pair="d-task-d-agent"]`, board);
    if (wire) wire.classList.add('pulse');
    if (agentTyping) agentTyping.hidden = false;
    log('<b>التنبيه اتبعت</b> · Webhook — بإعادة محاولة لو محتاج');
    await wait(1000);

    // 3 — ack
    if (agentTyping) agentTyping.hidden = true;
    if (agentAck) agentAck.hidden = false;
    if (agentBody) agentBody.textContent = 'استلمت. بدأت الشغل.';
    log('<b>الوكيل أكّد الاستلام</b> · ack');
    await wait(1100);

    // 4 — working
    setChecks(3);
    if (taskSub) taskSub.textContent = 'شغّال · Kasto AI';
    if (t) { t.status = 'شغّال'; t.cls = 'run'; }
    renderTasks();
    log('<b>الحالة: شغّال</b>');
    await wait(1500);

    // 5 — done
    setChecks(4);
    if (taskSub) taskSub.textContent = 'خلص · جاهز للمراجعة';
    if (agentBody) agentBody.textContent = 'خلصت. جاهز للمراجعة.';
    if (t) { t.status = 'مراجعة'; t.cls = 'done'; }
    renderTasks();
    pushFeed({ who: 'Kasto AI', kind: 'agent', text: 'خلّص مراجعة شاشة الكانفس', time: 'دلوقتي' });
    log('<b>خلص</b> — واتحفظ في النشاط');
    if (wire) wire.classList.remove('pulse');
    toast('التاسك خلص — شوف تبويب النشاط');

    state.running = false;
    assignBtn.disabled = false;
    assignBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>شغّل التاسك تاني</span>';
  }

  if (logBox) {
    logBox.innerHTML = '<div class="log-line placeholder"><span>اضغط الزرار — هتشوف التنبيه رايح والتأكيد راجع، خطوة بخطوة.</span></div>';
  }

  if (assignBtn) assignBtn.addEventListener('click', runAgentPing);

  /* keyboard: escape closes composer */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeComposer();
  });
})();

/* ---------- intro + logo hover ---------- */
(function () {
  // the intro is a fixed overlay, so the page underneath is already laid out:
  // nothing moves when it leaves
  const intro = document.getElementById('intro');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (intro) {
    if (reduce.matches) intro.remove();
    else setTimeout(() => { if (intro.parentNode) intro.remove(); }, 3300);
  }
  // the wordmark lifts letter by letter on hover
  document.querySelectorAll('.brand-latin').forEach(el => {
    if (el.dataset.split) return;
    const letters = [...el.textContent];
    el.innerHTML = letters.map((c, i) => '<span style="--i:' + i + '">' + (c === ' ' ? '&nbsp;' : c) + '</span>').join('');
    el.dataset.split = '1';
  });
})();
