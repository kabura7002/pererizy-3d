(function () {
  'use strict';
  const { v, BODIES, planeFrom, section, shapeName, fmt, nice, lab } = Geo;
  const tg = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData !== undefined ? window.Telegram.WebApp : null;
  const $ = (s) => document.querySelector(s);
  const haptic = (kind) => { try { tg && tg.HapticFeedback && (kind === 'tap' ? tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.notificationOccurred(kind)); } catch (e) {} };
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800); };

  // ---------- Telegram ----------
  if (tg) {
    tg.ready();
    tg.expand();
    try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) {}
    try { tg.setHeaderColor && tg.setHeaderColor('secondary_bg_color'); tg.setBackgroundColor && tg.setBackgroundColor('secondary_bg_color'); } catch (e) {}
    const u = tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (u && u.first_name) $('#hello').textContent = `Привіт, ${u.first_name}! Побудуйте переріз — поставте 3 точки на ребрах.`;
  }
  if (!$('#hello').textContent) $('#hello').textContent = 'Побудуйте переріз: поставте 3 точки на ребрах многогранника.';

  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const colors = () => ({ line: css('--text') || '#111', accent: css('--accent') || '#2481cc', section: '#f59e0b' });

  // ---------- Хранилище (Telegram CloudStorage + localStorage) ----------
  const Store = {
    data: { solved: 0, tries: 0, streak: 0, best: 0, byType: {}, built: 0, days: {} },
    load(cb) {
      try { const l = localStorage.getItem('stereo'); if (l) Object.assign(this.data, JSON.parse(l)); } catch (e) {}
      if (tg && tg.CloudStorage && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9')) {
        tg.CloudStorage.getItem('stereo', (err, val) => { if (!err && val) { try { Object.assign(this.data, JSON.parse(val)); } catch (e) {} } cb && cb(); });
      } else cb && cb();
    },
    save() {
      const s = JSON.stringify(this.data);
      try { localStorage.setItem('stereo', s); } catch (e) {}
      try { tg && tg.CloudStorage && tg.isVersionAtLeast('6.9') && tg.CloudStorage.setItem('stereo', s); } catch (e) {}
    },
  };

  // ---------- Навигация ----------
  let current = 'build';
  function show(name) {
    current = name;
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 's-' + name));
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.s === name));
    window.scrollTo(0, 0);
    if (name === 'train' && !task) nextTask();
    if (name === 'stats') renderStats();
    if (name !== 'theory') closeArticle();
    updateMainButton();
    setTimeout(() => { buildViewer.resize(); trainViewer.resize(); }, 30);
  }
  document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => { haptic('tap'); show(b.dataset.s); }));

  // ---------- Конструктор ----------
  let bodyId = 'cube';
  const params = {};
  Object.keys(BODIES).forEach((k) => { params[k] = {}; BODIES[k].params.forEach((p) => (params[k][p.key] = p.def)); });
  let body, pts = [];
  const NAMES = ['M', 'N', 'K'];
  const RATIO_OPTS = [[0, 'вершина 1'], [1 / 4, '1 : 3'], [1 / 3, '1 : 2'], [1 / 2, 'середина'], [2 / 3, '2 : 1'], [3 / 4, '3 : 1'], [1, 'вершина 2']];

  const buildViewer = new Viewer($('#buildBox'), { colors: colors(), onTap: onBuildTap });
  const trainViewer = new Viewer($('#trainBox'), { colors: colors() });

  function renderBodyChips() {
    $('#bodyChips').innerHTML = Object.keys(BODIES).map((k) => `<button class="chip ${k === bodyId ? 'on' : ''}" data-b="${k}">${BODIES[k].title}</button>`).join('');
    $('#bodyChips').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { haptic('tap'); bodyId = b.dataset.b; renderBodyChips(); makeBody(true); }));
    $('#params').innerHTML = BODIES[bodyId].params.map((p) => `<label>${p.label} <input type="number" min="1" max="20" step="1" data-p="${p.key}" value="${params[bodyId][p.key]}"></label>`).join('');
    $('#params').querySelectorAll('input').forEach((i) => i.addEventListener('change', () => {
      const x = parseFloat(i.value.replace(',', '.'));
      if (x > 0 && x <= 100) { params[bodyId][i.dataset.p] = x; makeBody(false); } else i.value = params[bodyId][i.dataset.p];
    }));
  }

  function makeBody(clear) {
    const old = pts.map((p) => ({ a: p.edge.a, b: p.edge.b, t: p.t }));
    body = BODIES[bodyId].make(params[bodyId]);
    buildViewer.setBody(body);
    pts = [];
    if (!clear) old.forEach((o) => { const e = body.edges.find((e) => e.a === o.a && e.b === o.b); e && pts.push(mkPoint(e, o.t)); });
    update();
  }

  function mkPoint(edge, t) {
    return { edge, t, pos: v.lerp(body.V[edge.a], body.V[edge.b], t) };
  }

  function onBuildTap(hit) {
    if (!hit) return;
    if (hit.pointIndex !== undefined) { pts.splice(hit.pointIndex, 1); haptic('tap'); update(); return; }
    const p = mkPoint(hit.edge, hit.t);
    if (pts.some((q) => v.dist(q.pos, p.pos) < 1e-6)) return;
    if (pts.length >= 3) pts.shift();
    pts.push(p);
    haptic('tap');
    update();
  }

  function renderPointList() {
    const opts = body.edges.map((e, i) => `<option value="${i}">${lab(e.a)}${lab(e.b)}</option>`).join('');
    $('#pointList').innerHTML = pts.length
      ? pts.map((p, i) => `<div class="pt"><b>${NAMES[i]}</b>
          <select data-i="${i}" data-f="e">${opts}</select>
          <select data-i="${i}" data-f="t">${RATIO_OPTS.map(([t, s]) => `<option value="${t}">${s.replace('вершина 1', lab(p.edge.a)).replace('вершина 2', lab(p.edge.b))}</option>`).join('')}</select>
          <button class="x" data-del="${i}">✕</button></div>`).join('')
      : '<div class="empty">Торкніться ребра на кресленні або «Випадково»</div>';
    pts.forEach((p, i) => {
      $(`select[data-i="${i}"][data-f="e"]`).value = body.edges.indexOf(p.edge);
      const tSel = $(`select[data-i="${i}"][data-f="t"]`);
      const best = RATIO_OPTS.reduce((b, o) => (Math.abs(o[0] - p.t) < Math.abs(b[0] - p.t) ? o : b));
      tSel.value = best[0];
    });
    $('#pointList').querySelectorAll('select').forEach((s) => s.addEventListener('change', () => {
      const i = +s.dataset.i;
      const e = s.dataset.f === 'e' ? body.edges[+s.value] : pts[i].edge;
      const t = s.dataset.f === 't' ? parseFloat(s.value) : pts[i].t;
      pts[i] = mkPoint(e, t);
      update();
    }));
    $('#pointList').querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { pts.splice(+b.dataset.del, 1); update(); }));
  }

  function pointText(p) {
    if (p.t < 1e-9) return lab(p.edge.a);
    if (p.t > 1 - 1e-9) return lab(p.edge.b);
    return `${lab(p.edge.a)}${lab(p.edge.b)}, ${nice(p.t / (1 - p.t), 12).replace('/', ':')}${nice(p.t / (1 - p.t), 12).includes('/') ? '' : ':1'}`;
  }

  let lastSec = null, curSec = null, curPlane = null, stepsRes = null, stepIdx = 0;
  function update() {
    pts.forEach((p, i) => (p.name = NAMES[i]));
    renderPointList();
    buildViewer.setPoints(pts.map((p) => ({ name: p.name, pos: p.pos })));
    const R = $('#results');
    let sec = null, plane = null;
    if (pts.length === 3) {
      plane = planeFrom(pts[0].pos, pts[1].pos, pts[2].pos);
      if (plane) sec = section(body, plane);
    }
    buildViewer.setOverlay(null);
    buildViewer.setSection(sec);
    $('#stepBar').style.display = 'none'; $('#buildHint').style.display = '';
    curSec = sec; curPlane = plane; stepsRes = null;
    $('#stepsBody').style.display = 'none';
    $('#bSteps').style.display = '';
    $('#stepsCard').style.display = sec && !sec.onFace ? '' : 'none';
    $('#buildHint').textContent = pts.length < 3 ? `Торкніться ребра, щоб поставити точку (${pts.length}/3). Дотик до точки — видалити.` : 'Обертайте пальцем, щипок — масштаб.';
    if (pts.length < 3) { R.innerHTML = `<div class="empty">Поставте ще ${3 - pts.length} ${pts.length === 2 ? 'точку' : 'точки'}, і переріз побудується автоматично.</div>`; return; }
    if (!plane) { R.innerHTML = '<div class="empty">Точки лежать на одній прямій — площину не визначено.</div>'; haptic('warning'); return; }
    if (!sec) { R.innerHTML = '<div class="empty">Площина лише дотикається до многогранника.</div>'; return; }
    if (sec !== lastSec) { Store.data.built = (Store.data.built || 0) + 1; Store.save(); lastSec = sec; }
    const cos = Math.abs(plane.n[2]);
    const tgA = cos > 1e-9 ? Math.sqrt(Math.max(0, 1 - cos * cos)) / cos : Infinity;
    const angDeg = Math.acos(Math.min(1, cos)) * 180 / Math.PI;
    const eq = Geo.planeEq(plane.raw, pts[0].pos).text;
    const dists = Object.keys(body.V).map((l) => [l, v.dot(plane.n, body.V[l]) - plane.d]).filter(([, x]) => Math.abs(x) > 1e-9);
    const cut = sec.pts.filter((q) => q.edge && !pts.some((p) => v.dist(p.pos, q.p) < 1e-6));
    R.innerHTML = `
      <h3 style="margin-bottom:10px">Переріз: ${shapeName(sec)}</h3>
      <div class="stats">
        <div class="stat"><div class="k">Площа</div><div class="val">${fmt(sec.area)}</div></div>
        <div class="stat"><div class="k">Периметр</div><div class="val">${fmt(sec.per)}</div></div>
        <div class="stat"><div class="k">Кут з основою</div><div class="val">${angDeg.toFixed(1).replace('.', ',')}°</div></div>
        <div class="stat"><div class="k">tg кута</div><div class="val">${isFinite(tgA) ? fmt(tgA) : '∞ (90°)'}</div></div>
        ${cut.length ? `<div class="stat full"><div class="k">Площина перетинає ребра</div><div class="val" style="font-size:14px;font-weight:600">${cut.map((q) => `${lab(q.edge.a)}${lab(q.edge.b)} у відношенні ${Tasks.ratioStr(q.t / (1 - q.t))}`).join('<br>')}</div></div>` : ''}
        <div class="stat full"><div class="k">Рівняння площини (початок координат — ${body.id === 'cube' || body.id === 'box' ? 'A' : 'центр основи'})</div><div class="val" style="font-size:14px">${eq}</div></div>
        <div class="stat full"><div class="k">Відстані від вершин до площини</div><div class="val" style="font-size:14px;font-weight:600">${dists.map(([l, x]) => `${lab(l)}: ${fmt(Math.abs(x))}`).join(' · ')}</div></div>
      </div>`;
    haptic('success');
  }

  function randomSection() {
    for (let i = 0; i < 200; i++) {
      const es = [...body.edges].sort(() => Math.random() - 0.5).slice(0, 3);
      const ts = [1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4];
      pts = es.map((e) => mkPoint(e, ts[Math.floor(Math.random() * ts.length)]));
      const pl = planeFrom(pts[0].pos, pts[1].pos, pts[2].pos);
      const s = pl && section(body, pl);
      if (s && !s.onFace && s.pts.length >= 3 && !body.faceData.some((f) => pts.every((p) => Math.abs(v.dot(f.n, p.pos) - f.d) < 1e-6))) break;
    }
    update();
  }
  $('#bRandom').addEventListener('click', randomSection);

  // ---------- Хід побудови ----------
  const RULES = { connect: 'Дві точки в одній грані', line: 'Пряма в площині грані', parallel: 'Паралельні грані', trace: 'Метод слідів', done: 'Готово' };
  function showStep() {
    const st = stepsRes.steps[stepIdx];
    const S = Steps.stateAt(stepsRes, stepIdx);
    buildViewer.setOverlay({ sides: S.doneSides, aux: S.aux, points: S.points });
    buildViewer.setSection(S.final ? curSec : null);
    $('#stepBox').innerHTML = `<span class="rule">${RULES[st.rule]}</span><b>${st.title}</b>${st.text}`;
    $('#sCnt').textContent = `Крок ${stepIdx + 1} з ${stepsRes.steps.length}`;
    $('#stepBar').style.display = 'flex';
    $('#buildHint').style.display = 'none';
    $('#stepBarT').textContent = `${stepIdx + 1}/${stepsRes.steps.length} · ${st.title}`;
    $('#sPrev').disabled = stepIdx === 0;
    $('#sNext').disabled = stepIdx === stepsRes.steps.length - 1;
    $('#sPrev').style.opacity = stepIdx === 0 ? .4 : 1;
    $('#sNext').style.opacity = stepIdx === stepsRes.steps.length - 1 ? .4 : 1;
  }
  $('#bSteps').addEventListener('click', () => {
    if (!curSec) return;
    stepsRes = Steps.build(body, pts, curPlane, curSec);
    stepIdx = 0;
    $('#stepsBody').style.display = '';
    $('#bSteps').style.display = 'none';
    haptic('tap');
    showStep();
  });
  $('#bPrev2').addEventListener('click', () => $('#sPrev').click());
  $('#bNext2').addEventListener('click', () => $('#sNext').click());
  const hideBar = () => { $('#stepBar').style.display = 'none'; $('#buildHint').style.display = ''; };
  $('#sPrev').addEventListener('click', () => { if (stepIdx > 0) { stepIdx--; haptic('tap'); showStep(); } });
  $('#sNext').addEventListener('click', () => { if (stepIdx < stepsRes.steps.length - 1) { stepIdx++; haptic('tap'); showStep(); } });
  $('#sExit').addEventListener('click', () => { hideBar(); $('#stepsBody').style.display = 'none'; $('#bSteps').style.display = ''; buildViewer.setOverlay(null); buildViewer.setSection(curSec); });

  // ---------- Досліди ----------
  const EXPERIMENTS = [
    {
      t: 'Шестикутник', bodyId: 'cube', setup: [['A', 'B', 1 / 2], ['B', 'C', 1 / 2], ['C', 'C1', 1 / 2]],
      q: 'Площина проходить через середини ребер AB, BC і CC₁ куба. Яка фігура вийде в перерізі?',
      opts: ['Квадрат', 'Правильний шестикутник', 'Рівнобедрений трикутник'], ok: 1,
      why: 'Площина проходить через середини шести ребер куба, і всі сторони перерізу рівні — це правильний шестикутник.',
    },
    {
      t: 'Піраміда', bodyId: 'pyr3', setup: [['S', 'A', 1 / 2], ['A', 'B', 1 / 2], ['B', 'C', 1 / 2]],
      q: 'Чи може переріз трикутної піраміди SABC бути пʼятикутником?',
      opts: ['Так, якщо площина проходить через вершину', 'Ні: у піраміди 4 грані, а в кожній грані не більше однієї сторони перерізу', 'Так, якщо взяти точки ближче до основи'], ok: 1,
      why: 'Кожна сторона перерізу лежить у своїй грані. Граней чотири, отже, сторін не більше чотирьох.',
    },
    {
      t: 'Призма', bodyId: 'prism3', setup: 'pentagon',
      q: 'Скільки найбільше сторін може мати переріз трикутної призми?',
      opts: ['3', '4', '5'], ok: 2,
      why: 'У трикутної призми 5 граней (2 основи і 3 бічні), тож переріз може бути пʼятикутником — як на кресленні.',
    },
    {
      t: 'Паралельні грані', bodyId: 'cube', setup: [['A', 'B', 1 / 4], ['B', 'C', 1 / 2], ['A1', 'D1', 1 / 2]],
      q: 'Площина перетинає нижню і верхню грані куба. Як розташовані сторони перерізу в цих гранях?',
      opts: ['Паралельні', 'Перпендикулярні', 'Мимобіжні'], ok: 0,
      why: 'Якщо дві паралельні площини перетнути третьою, лінії перетину паралельні. Саме цим правилом будують сторону в протилежній грані.',
    },
  ];
  let expIdx = 0;
  function findEdge(a, b) {
    const e = body.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
    return e;
  }
  function setupExperiment(ex) {
    bodyId = ex.bodyId;
    renderBodyChips();
    body = BODIES[bodyId].make(params[bodyId]);
    buildViewer.setBody(body);
    if (ex.setup === 'pentagon') {
      for (let i = 0; i < 500; i++) {
        randomSection();
        if (curSec && curSec.pts.length === 5) break;
      }
    } else {
      pts = ex.setup.map(([a, b, t]) => { const e = findEdge(a, b); return mkPoint(e, e.a === a ? t : 1 - t); });
      update();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function renderExperiments() {
    $('#expChips').innerHTML = EXPERIMENTS.map((e, i) => `<button class="chip ${i === expIdx ? 'on' : ''}" data-x="${i}">${i + 1}. ${e.t}</button>`).join('');
    $('#expChips').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { expIdx = +b.dataset.x; haptic('tap'); renderExperiments(); }));
    const ex = EXPERIMENTS[expIdx];
    $('#expBody').innerHTML = `<div style="font-weight:600">${ex.q}</div>
      <button class="btn" id="xSet" style="margin-top:8px">📍 Поставити</button>
      ${ex.opts.map((o, i) => `<button class="opt" data-o="${i}">${o}</button>`).join('')}
      <div class="sub" id="xWhy" style="margin-top:8px"></div>`;
    $('#xSet').addEventListener('click', () => { haptic('tap'); setupExperiment(ex); });
    $('#expBody').querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
      const ok = +b.dataset.o === ex.ok;
      b.classList.add(ok ? 'ok' : 'bad');
      if (ok) $('#expBody').querySelector(`[data-o="${ex.ok}"]`).classList.add('ok');
      $('#xWhy').textContent = (ok ? '✅ Так! ' : '❌ Не зовсім. ') + (ok ? ex.why : 'Поставте точки й подивіться на креслення.');
      haptic(ok ? 'success' : 'error');
    }));
  }
  renderExperiments();
  $('#bClear').addEventListener('click', () => { pts = []; update(); });
  $('#bReset').addEventListener('click', () => buildViewer.resetView());
  $('#bEye').addEventListener('click', () => { buildViewer.hideHidden = !buildViewer.hideHidden; buildViewer.dirty = true; $('#bEye').style.opacity = buildViewer.hideHidden ? .45 : .92; haptic('tap'); });
  $('#bSpin').addEventListener('click', () => { buildViewer.autoRotate = !buildViewer.autoRotate; buildViewer.dirty = true; });

  // ---------- Тренажёр ----------
  let task = null, typeFilter = null, answered = false, hinted = false;
  let level = null;
  function renderLevelChips() {
    const all = [[null, 'Будь-яка складність'], ...Object.entries(Tasks.LEVELS).map(([k, l]) => [k, l.title])];
    $('#levelChips').innerHTML = all.map(([k, t]) => `<button class="chip ${k === level ? 'on' : ''}" data-l="${k || ''}">${t}</button>`).join('');
    $('#levelChips').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { haptic('tap'); level = b.dataset.l || null; renderLevelChips(); nextTask(); }));
  }
  function renderTypeChips() {
    const all = [[null, 'Усі типи'], ...Object.entries(Tasks.TYPES)];
    $('#typeChips').innerHTML = all.map(([k, t]) => `<button class="chip ${k === typeFilter ? 'on' : ''}" data-t="${k || ''}">${t}</button>`).join('');
    $('#typeChips').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { haptic('tap'); typeFilter = b.dataset.t || null; renderTypeChips(); nextTask(); }));
  }
  function nextTask() {
    task = Tasks.generate(typeFilter, level);
    $('#taskBadge').dataset.level = level || '';
    answered = false; hinted = false;
    $('#taskBadge').textContent = Tasks.TYPES[task.type];
    $('#taskText').textContent = task.text;
    $('#ans').value = '';
    $('#ans').className = '';
    $('#verdict').textContent = '';
    $('#verdict').className = 'verdict';
    $('#solution').innerHTML = task.solution;
    $('#solution').classList.remove('show');
    trainViewer.setBody(task.body);
    trainViewer.setPoints(task.pts.map((p) => ({ name: p.name, pos: p.pos })));
    trainViewer.resetView();
    updateMainButton();
  }
  function checkAnswer() {
    if (!task) return;
    const val = $('#ans').value;
    const ok = Tasks.check(task, val);
    if (ok === null) { toast('Не розумію відповідь. Приклади: 12, 2√3, 3/4, 1:2'); haptic('warning'); return; }
    const D = Store.data;
    const bt = D.byType[task.type] || (D.byType[task.type] = [0, 0]);
    if (!answered) {
      D.tries++; bt[1]++;
      if (ok) { D.solved++; bt[0]++; if (!hinted) { D.streak++; D.best = Math.max(D.best, D.streak); } }
      else D.streak = 0;
      const day = new Date().toISOString().slice(0, 10);
      D.days[day] = (D.days[day] || 0) + 1;
      Store.save();
    }
    answered = true;
    $('#ans').className = ok ? 'ok' : 'bad';
    const v = $('#verdict');
    v.className = 'verdict ' + (ok ? 'ok' : 'bad');
    v.textContent = ok ? `Правильно! ${D.streak > 1 ? '🔥 Серія: ' + D.streak : '🎉'}` : 'Поки неправильно. Спробуйте ще раз або відкрийте розвʼязання.';
    haptic(ok ? 'success' : 'error');
    if (ok) { trainViewer.setSection(task.sec); $('#solution').classList.add('show'); }
    updateMainButton(ok);
  }
  $('#bCheck').addEventListener('click', checkAnswer);
  $('#ans').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); checkAnswer(); } });
  $('#bNext').addEventListener('click', () => { haptic('tap'); nextTask(); });
  $('#bHint').addEventListener('click', () => { hinted = true; trainViewer.setSection(task.sec); haptic('tap'); toast('Переріз: ' + shapeName(task.sec)); });
  $('#bSol').addEventListener('click', () => { hinted = true; $('#solution').classList.toggle('show'); trainViewer.setSection(task.sec); });
  $('#tReset').addEventListener('click', () => trainViewer.resetView());
  document.querySelectorAll('.keys button').forEach((b) => b.addEventListener('click', () => {
    const i = $('#ans');
    if (b.dataset.k === 'back') i.value = i.value.slice(0, -1); else i.value += b.dataset.k;
    i.className = '';
  }));

  // Главная кнопка Telegram
  let mbHandler = null;
  function updateMainButton(solved) {
    if (!tg || !tg.MainButton) return;
    const MB = tg.MainButton;
    if (mbHandler) MB.offClick(mbHandler);
    if (current === 'train') {
      const next = solved || (answered && $('#ans').classList.contains('ok'));
      MB.setText(next ? 'Наступна задача' : 'Перевірити відповідь');
      mbHandler = next ? nextTask : checkAnswer;
      MB.onClick(mbHandler);
      MB.show();
    } else MB.hide();
  }

  // ---------- Теория ----------
  $('#theoryList').innerHTML = THEORY.map((t, i) => `<button class="theory-item" data-i="${i}" style="width:100%;text-align:left"><span class="ic">${t.ic}</span><span><div class="t">${t.t}</div><div class="sub">${t.s}</div></span></button>`).join('');
  $('#theoryList').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => openArticle(+b.dataset.i)));
  function openArticle(i) {
    haptic('tap');
    $('#article').innerHTML = THEORY[i].html + `<div style="margin-top:14px"><button class="btn wide" id="aBack">← До списку тем</button></div>`;
    $('#article').style.display = 'block';
    $('#theoryList').style.display = 'none';
    $('#aBack').addEventListener('click', closeArticle);
    window.scrollTo(0, 0);
    if (tg && tg.BackButton) { tg.BackButton.show(); }
  }
  function closeArticle() {
    $('#article').style.display = 'none';
    $('#theoryList').style.display = '';
    if (tg && tg.BackButton) tg.BackButton.hide();
  }
  if (tg && tg.BackButton) tg.BackButton.onClick(closeArticle);

  // ---------- Прогресс ----------
  function renderStats() {
    const D = Store.data;
    const pct = D.tries ? Math.round((D.solved / D.tries) * 100) : 0;
    const rows = Object.entries(Tasks.TYPES).map(([k, t]) => {
      const [ok, all] = D.byType[k] || [0, 0];
      const p = all ? Math.round((ok / all) * 100) : 0;
      return `<div style="margin-top:12px"><div class="row" style="justify-content:space-between"><span>${t}</span><span class="sub">${ok} / ${all}</span></div><div class="bar"><i style="width:${p}%"></i></div></div>`;
    }).join('');
    const today = D.days[new Date().toISOString().slice(0, 10)] || 0;
    $('#statsBox').innerHTML = `
      <div class="stats">
        <div class="stat"><div class="k">Розвʼязано правильно</div><div class="val">${D.solved}</div></div>
        <div class="stat"><div class="k">Точність</div><div class="val">${pct}%</div></div>
        <div class="stat"><div class="k">Серія / рекорд</div><div class="val">🔥 ${D.streak} / ${D.best}</div></div>
        <div class="stat"><div class="k">Задач сьогодні</div><div class="val">${today}</div></div>
        <div class="stat full"><div class="k">Побудовано перерізів у конструкторі</div><div class="val">${D.built || 0}</div></div>
      </div>
      <h3 style="margin-top:16px">За типами задач</h3>${rows}
      <button class="btn wide" id="bResetStats" style="margin-top:16px">Скинути прогрес</button>`;
    $('#bResetStats').addEventListener('click', () => {
      const doIt = () => { Store.data = { solved: 0, tries: 0, streak: 0, best: 0, byType: {}, built: 0, days: {} }; Store.save(); renderStats(); };
      if (tg && tg.showConfirm && tg.isVersionAtLeast('6.2')) tg.showConfirm('Скинути весь прогрес?', (ok) => ok && doIt());
      else if (confirm('Скинути весь прогрес?')) doIt();
    });
  }

  // тема Telegram могла смениться
  if (tg) tg.onEvent('themeChanged', () => { buildViewer.setColors(colors()); trainViewer.setColors(colors()); });

  // ---------- Старт ----------
  Store.load(() => { if (current === 'stats') renderStats(); });
  renderBodyChips();
  renderTypeChips();
  renderLevelChips();
  makeBody(true);
  // открыть нужный раздел по параметру запуска (t.me/bot?startapp=train)
  const sp = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || new URLSearchParams(location.search).get('tab');
  if (sp && document.getElementById('s-' + sp)) show(sp);
  else randomSection();
})();
