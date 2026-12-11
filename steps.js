// «Хід побудови»: покрокова побудова перерізу за правилами шкільної стереометрії
// (зʼєднати дві точки однієї грані, паралельні грані, метод слідів).
(function (G) {
  'use strict';
  const { v, lab } = G.Geo;
  const EPS = 1e-6;
  const NEW_NAMES = ['P', 'Q', 'R', 'T', 'U', 'V', 'W'];
  const AUX_NAMES = ['X', 'Y', 'Z', 'X₁', 'Y₁', 'Z₁', 'X₂', 'Y₂'];

  // перетин двох прямих (a1,a2) і (b1,b2) у просторі, якщо вони в одній площині й не паралельні
  function lineX(a1, a2, b1, b2) {
    const d1 = v.sub(a2, a1), d2 = v.sub(b2, b1), w = v.sub(b1, a1);
    const c = v.cross(d1, d2), cc = v.dot(c, c);
    if (cc < 1e-12) return null;
    if (Math.abs(v.dot(w, c)) > 1e-6 * Math.sqrt(cc) * (v.len(w) + 1)) return null; // мимобіжні
    const t = v.dot(v.cross(w, d2), c) / cc;
    return v.add(a1, v.mul(d1, t));
  }

  function build(body, given, plane, sec) {
    const faceName = (f) => f.labels.map(lab).join('');
    const onFace = (f, p) => Math.abs(v.dot(f.n, p) - f.d) < EPS;
    // сторона перерізу в кожній грані
    const sides = body.faceData.map((f) => {
      const ends = sec.pts.filter((q) => onFace(f, q.p));
      return ends.length === 2 ? { ends: ends.map((q) => q.p), done: false } : null;
    });
    const named = []; // {p, name}
    const nameOf = (p) => { const x = named.find((n) => v.dist(n.p, p) < EPS); return x && x.name; };
    let newIdx = 0, auxIdx = 0;
    const vertexName = (p) => { const l = Object.keys(body.V).find((k) => v.dist(body.V[k], p) < EPS); return l ? lab(l) : null; };
    const addNamed = (p, aux) => {
      let n = nameOf(p) || vertexName(p);
      if (!n) n = aux ? AUX_NAMES[auxIdx++ % AUX_NAMES.length] : NEW_NAMES[newIdx++ % NEW_NAMES.length];
      if (!nameOf(p)) named.push({ p, name: n, aux });
      return n;
    };
    given.forEach((g) => named.push({ p: g.pos, name: g.name }));
    // відомі точки січної площини в площині кожної грані (включно з точками поза гранню)
    const known = body.faceData.map(() => []);
    const addKnown = (p) => body.faceData.forEach((f, i) => { if (onFace(f, p) && !known[i].some((q) => v.dist(q, p) < EPS)) known[i].push(p); });
    given.forEach((g) => addKnown(g.pos));
    const edgeName = (p) => {
      const e = body.edges.find((e) => { const A = body.V[e.a], B = body.V[e.b]; return Math.abs(v.dist(A, p) + v.dist(p, B) - v.dist(A, B)) < EPS; });
      return e ? lab(e.a) + lab(e.b) : '';
    };
    const steps = [];
    const segs = []; // накопичені допоміжні відрізки
    const isKnownEnd = (i, p) => known[i].some((q) => v.dist(q, p) < EPS);

    for (let guard = 0; guard < 40; guard++) {
      if (sides.every((s) => !s || s.done)) break;
      let progressed = false;

      // 1) дві відомі точки в площині грані
      for (let i = 0; i < sides.length && !progressed; i++) {
        const s = sides[i];
        if (!s || s.done || known[i].length < 2) continue;
        const f = body.faceData[i];
        const [P, Q] = s.ends;
        const bothEnds = isKnownEnd(i, P) && isKnownEnd(i, Q);
        if (bothEnds) {
          const nP = addNamed(P), nQ = addNamed(Q);
          steps.push({
            rule: 'connect',
            title: `Зʼєднуємо ${nP} і ${nQ}`,
            text: `Точки ${nP} і ${nQ} лежать в одній грані ${faceName(f)}, тому відрізок ${nP}${nQ} — сторона перерізу.`,
            side: i, segs: [], newPts: [],
          });
        } else {
          // слід: пряма через дві відомі точки площини грані дає кінці сторони
          const [A, B] = known[i];
          const isSec = (p) => sec.pts.some((q) => v.dist(q.p, p) < EPS);
          const nA = addNamed(A, !isSec(A)), nB = addNamed(B, !isSec(B));
          const fresh = [P, Q].filter((p) => !named.some((n) => v.dist(n.p, p) < EPS));
          const names = fresh.map((p) => addNamed(p));
          // відрізок від допоміжної точки до найдальшого кінця сторони
          const far = [P, Q, A, B].reduce((acc, p) => { [P, Q, A, B].forEach((r) => { if (v.dist(p, r) > acc.d) acc = { d: v.dist(p, r), a: p, b: r }; }); return acc; }, { d: -1 });
          segs.push({ a: far.a, b: far.b, aux: true });
          steps.push({
            rule: 'line',
            title: `Пряма ${nA}${nB} у грані ${faceName(f)}`,
            text: `Точки ${nA} і ${nB} лежать і в січній площині, і в площині грані ${faceName(f)}. Проводимо пряму ${nA}${nB}` +
              (names.length ? `: вона перетинає ${fresh.map((p, k) => `ребро ${edgeName(p)} в точці ${names[k]}`).join(', ')}.` : '.') +
              ` Отримуємо сторону ${addNamed(P)}${addNamed(Q)}.`,
            side: i, segs: [{ a: far.a, b: far.b, aux: true }], newPts: fresh,
          });
        }
        s.done = true;
        addKnown(P); addKnown(Q);
        progressed = true;
      }
      if (progressed) continue;

      // 2) паралельні грані
      for (let i = 0; i < sides.length && !progressed; i++) {
        const s = sides[i];
        if (!s || s.done) continue;
        const f = body.faceData[i];
        const P = s.ends.find((p) => isKnownEnd(i, p));
        if (!P) continue;
        const j = body.faceData.findIndex((g, k) => k !== i && sides[k] && sides[k].done && v.dot(g.n, f.n) < -1 + 1e-9);
        if (j < 0) continue;
        const Q = s.ends.find((p) => v.dist(p, P) > EPS);
        const [R, S] = sides[j].ends;
        const nP = addNamed(P), nQ = addNamed(Q), nR = addNamed(R), nS = addNamed(S);
        steps.push({
          rule: 'parallel',
          title: `Паралельна пряма через ${nP}`,
          text: `Грані ${faceName(f)} і ${faceName(body.faceData[j])} паралельні, тому січна площина перетинає їх по паралельних відрізках. Через ${nP} проводимо пряму, паралельну ${nR}${nS}; вона перетинає ребро ${edgeName(Q)} в точці ${nQ}.`,
          side: i, segs: [], newPts: [Q],
        });
        s.done = true;
        addKnown(P); addKnown(Q);
        progressed = true;
      }
      if (progressed) continue;

      // 3) метод слідів: продовжуємо сторону і ребро однієї грані до перетину
      let best = null;
      for (const minKnown of [1, 0]) {
      if (best) break;
      sides.forEach((s, i) => {
        if (!s || !s.done || best) return;
        const f = body.faceData[i];
        const [P, Q] = s.ends;
        f.labels.forEach((a, k) => {
          if (best) return;
          const b = f.labels[(k + 1) % f.labels.length];
          const A = body.V[a], B = body.V[b];
          const X = lineX(P, Q, A, B);
          if (!X) return;
          // сусідня грань через ребро AB
          const h = body.faceData.findIndex((g, m) => m !== i && onFace(g, A) && onFace(g, B));
          if (h < 0 || !sides[h] || sides[h].done) return;
          if (known[h].some((q) => v.dist(q, X) < EPS)) return;
          if (known[h].length < minKnown) return; // спершу — грані, де вже є точка
          if (Math.abs(v.dot(plane.n, X) - plane.d) > 1e-5) return;
          best = { i, h, P, Q, A, B, a, b, X };
        });
      });
      }
      if (!best) break;
      const { i, h, P, Q, A, B, a, b, X } = best;
      const nP = addNamed(P), nQ = addNamed(Q), nX = addNamed(X, true);
      const nearPQ = v.dist(X, P) < v.dist(X, Q) ? P : Q;
      const nearAB = v.dist(X, A) < v.dist(X, B) ? A : B;
      segs.push({ a: nearPQ, b: X, aux: true }, { a: nearAB, b: X, aux: true });
      steps.push({
        rule: 'trace',
        title: `Метод слідів: точка ${nX}`,
        text: `Пряма ${nP}${nQ} і ребро ${lab(a)}${lab(b)} лежать в одній грані ${faceName(body.faceData[i])}, тому їх можна продовжити до перетину. Отримуємо точку ${nX}. Вона лежить на прямій ${lab(a)}${lab(b)}, отже, і в площині грані ${faceName(body.faceData[h])}.`,
        side: -1, segs: [{ a: nearPQ, b: X, aux: true }, { a: nearAB, b: X, aux: true }], newPts: [X], aux: X,
      });
      addKnown(X);
    }

    const complete = sides.every((s) => !s || s.done);
    steps.push({
      rule: 'done',
      title: complete ? 'Переріз побудовано' : 'Далі — координатний метод',
      text: complete
        ? `Усі сторони знайдено: ${sec.pts.map((q) => nameOf(q.p) || vertexName(q.p) || '•').join('')} — ${G.Geo.shapeName(sec)}.`
        : 'Цю конфігурацію простіше добудувати координатним методом. Повний переріз показано на кресленні.',
      side: -1, segs: [], newPts: [], final: true,
    });
    return { steps, sides, named, complete };
  }

  // стан креслення після кроку k
  function stateAt(res, k) {
    const doneSides = [], aux = [], pts = new Map();
    for (let s = 0; s <= k; s++) {
      const st = res.steps[s];
      if (st.side >= 0) doneSides.push(res.sides[st.side].ends);
      st.segs.forEach((g) => aux.push(g));
    }
    // підписи точок, які вже зʼявилися
    const shown = [];
    res.steps.slice(0, k + 1).forEach((st) => {
      if (st.side >= 0) res.sides[st.side].ends.forEach((p) => shown.push(p));
      st.newPts.forEach((p) => shown.push(p));
    });
    shown.forEach((p) => {
      const n = res.named.find((x) => v.dist(x.p, p) < EPS);
      if (n) pts.set(n.name, { p, name: n.name, aux: n.aux });
    });
    return { doneSides, aux, points: [...pts.values()], final: res.steps[k].final };
  }

  G.Steps = { build, stateAt };
})(window);
