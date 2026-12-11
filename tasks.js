// Генератор задач в стиле №14 ЕГЭ с автоматической проверкой и решением координатным методом.
(function (G) {
  'use strict';
  const { v, BODIES, planeFrom, section, nice, fmt, lab } = G.Geo;
  const R = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const RATIOS = [[1, 1], [1, 2], [2, 1], [1, 3], [3, 1]];
  const NAMES = ['M', 'N', 'K'];

  const PRESETS = [
    { id: 'cube', p: () => ({ a: R([2, 4, 6]) }) },
    { id: 'box', p: () => R([{ a: 4, b: 3, c: 2 }, { a: 6, b: 4, c: 3 }, { a: 4, b: 4, c: 6 }, { a: 3, b: 3, c: 4 }]) },
    { id: 'prism3', p: () => R([{ a: 4, h: 4 }, { a: 6, h: 4 }, { a: 2, h: 3 }]) },
    { id: 'pyr4', p: () => R([{ a: 4, h: 3 }, { a: 6, h: 4 }, { a: 2, h: 1 }]) },
    { id: 'pyr3', p: () => R([{ a: 6, h: 4 }, { a: 6, h: 3 }]) },
    { id: 'tetra', p: () => ({ a: R([4, 6]) }) },
  ];

  const TYPES = {
    area: 'Площадь сечения',
    dist: 'Расстояние до плоскости',
    angle: 'Угол с основанием',
    ratio: 'Отношение на ребре',
  };

  function bodyIntro(id, P) {
    switch (id) {
      case 'cube': return `Дан куб ABCDA₁B₁C₁D₁ с ребром ${P.a}.`;
      case 'box': return `Дан прямоугольный параллелепипед ABCDA₁B₁C₁D₁, в котором AB = ${P.a}, AD = ${P.b}, AA₁ = ${P.c}.`;
      case 'prism3': return `Дана правильная треугольная призма ABCA₁B₁C₁, сторона основания которой равна ${P.a}, а боковое ребро равно ${P.h}.`;
      case 'pyr4': return `Дана правильная четырёхугольная пирамида SABCD, сторона основания которой равна ${P.a}, а высота равна ${P.h}.`;
      case 'pyr3': return `Дана правильная треугольная пирамида SABC, сторона основания которой равна ${P.a}, а высота равна ${P.h}.`;
      case 'tetra': return `Дан правильный тетраэдр ABCD с ребром ${P.a}.`;
    }
  }

  function describePoint(name, edge, r) {
    const [a, b] = [lab(edge.a), lab(edge.b)];
    if (r[0] === r[1]) return `${name} — середина ребра ${a}${b}`;
    return `точка ${name} лежит на ребре ${a}${b}, причём ${a}${name} : ${name}${b} = ${r[0]} : ${r[1]}`;
  }

  function generate(typeWanted) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const pre = R(PRESETS);
      const P = pre.p();
      const body = BODIES[pre.id].make(P);
      const type = typeWanted || R(Object.keys(TYPES));
      const edges = [...body.edges].sort(() => Math.random() - 0.5).slice(0, 3);
      const pts = edges.map((e, i) => {
        const useVertex = i === 2 && Math.random() < 0.3;
        if (useVertex) {
          const l = Math.random() < 0.5 ? e.a : e.b;
          return { name: NAMES[i], vertex: l, pos: body.V[l], text: `${NAMES[i]} — вершина ${lab(l)}` };
        }
        const r = R(RATIOS);
        const t = r[0] / (r[0] + r[1]);
        return { name: NAMES[i], edge: e, t, pos: v.lerp(body.V[e.a], body.V[e.b], t), text: describePoint(NAMES[i], e, r) };
      });
      // вершина не должна совпасть с другими точками
      if (pts.some((p, i) => pts.some((q, j) => i < j && v.dist(p.pos, q.pos) < 1e-6))) continue;
      const plane = planeFrom(pts[0].pos, pts[1].pos, pts[2].pos);
      if (!plane) continue;
      const sec = section(body, plane);
      if (!sec || sec.onFace || sec.pts.length < 3) continue;
      // все три точки в одной грани -> сечение тривиально
      if (body.faceData.some((f) => pts.every((p) => Math.abs(v.dot(f.n, p.pos) - f.d) < 1e-6))) continue;

      const intro = bodyIntro(pre.id, P) + ' ' + cap(pts.map((p) => p.text).join(', ')) + '.';
      let q, answer, extra = {};
      if (type === 'area') {
        q = 'Найдите площадь сечения многогранника плоскостью MNK.';
        answer = sec.area;
      } else if (type === 'dist') {
        const cands = Object.keys(body.V).filter((l) => Math.abs(v.dot(plane.n, body.V[l]) - plane.d) > 1e-6);
        if (!cands.length) continue;
        const X = R(cands);
        answer = Math.abs(v.dot(plane.n, body.V[X]) - plane.d);
        q = `Найдите расстояние от вершины ${lab(X)} до плоскости MNK.`;
        extra.X = X;
      } else if (type === 'angle') {
        const cos = Math.abs(plane.n[2]);
        if (cos < 1e-6 || cos > 1 - 1e-9) continue;
        answer = Math.sqrt(1 - cos * cos) / cos;
        if (answer > 20) continue;
        q = 'Найдите тангенс угла между плоскостью MNK и плоскостью основания.';
      } else if (type === 'ratio') {
        const inner = sec.pts.filter((s) => s.edge && !pts.some((p) => p.edge === s.edge || (p.vertex && (s.edge.a === p.vertex || s.edge.b === p.vertex))));
        const good = inner.filter((s) => nice(s.t / (1 - s.t), 12) && !nice(s.t / (1 - s.t), 12).includes('√'));
        if (!good.length) continue;
        const s = R(good);
        answer = s.t / (1 - s.t);
        q = `В каком отношении плоскость MNK делит ребро ${lab(s.edge.a)}${lab(s.edge.b)}, считая от вершины ${lab(s.edge.a)}? В ответ запишите отношение (например, 1:2) или число.`;
        extra.edge = s.edge;
      }
      if (!isFinite(answer) || answer <= 0) continue;
      if (attempt < 300 && !nice(answer)) continue; // предпочитаем «экзаменационные» ответы
      const task = { type, body, bodyId: pre.id, params: P, pts, plane, sec, text: intro + ' ' + q, answer, extra };
      task.solution = solve(task);
      return task;
    }
    return generate();
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // Решение координатным методом
  function solve(t) {
    const { body, pts, plane, sec } = t;
    const c = (p) => `(${p.map((x) => nice(x) || x.toFixed(3)).join('; ')})`;
    const lines = [];
    lines.push(`<b>1. Введём систему координат</b> с началом в точке ${body.id.startsWith('pyr') || body.id === 'tetra' || body.id === 'prism3' || body.id === 'prism6' ? 'центра основания' : 'A'}, ось Oz — вверх.`);
    lines.push('Координаты точек: ' + pts.map((p) => `${p.name}${c(p.pos)}`).join(', ') + '.');
    // нормаль: красиво масштабируем
    let n = plane.raw.slice();
    const nn = n.map((x) => nice(x));
    lines.push(`<b>2. Нормаль к плоскости MNK</b>: n = MN × MK = ${c(n)}.`);
    const d = v.dot(n, pts[0].pos);
    const eq = `${fmtCoef(n[0], 'x', true)}${fmtCoef(n[1], 'y')}${fmtCoef(n[2], 'z')}${Math.abs(d) < 1e-9 ? '' : ` ${d >= 0 ? '−' : '+'} ${nice(Math.abs(d)) || Math.abs(d).toFixed(3)}`} = 0`;
    lines.push(`Уравнение плоскости: ${eq}.`);
    const name = G.Geo.shapeName(sec);
    lines.push(`<b>3. Сечение</b> — ${name}: ` + sec.pts.map((q) => (q.vertex ? lab(q.vertex) : pointName(q, pts)) + c(q.p)).join(', ') + '.');
    const L = v.len(n);
    if (t.type === 'area') {
      const cos = Math.abs(plane.n[2]);
      if (cos > 1e-6) {
        lines.push(`<b>4. Площадь через проекцию</b>: S = S<sub>пр</sub> / cos φ, где cos φ = |n<sub>z</sub>| / |n| = ${fmt(cos)}, S<sub>пр</sub> = ${fmt(sec.area * cos)}.`);
      }
      lines.push(`<b>Ответ:</b> S = ${fmt(t.answer)}.`);
    } else if (t.type === 'dist') {
      const X = body.V[t.extra.X];
      lines.push(`<b>4. Формула расстояния</b>: ρ = |n·${lab(t.extra.X)} + d| / |n|, |n| = ${fmt(L)}.`);
      lines.push(`<b>Ответ:</b> ρ = ${fmt(t.answer)}.`);
    } else if (t.type === 'angle') {
      const cos = Math.abs(plane.n[2]);
      lines.push(`<b>4. Угол между плоскостями</b>: нормаль основания k = (0; 0; 1), cos φ = |n·k| / |n| = ${fmt(cos)}, tg φ = √(1 − cos²φ) / cos φ.`);
      lines.push(`<b>Ответ:</b> tg φ = ${fmt(t.answer)}.`);
    } else if (t.type === 'ratio') {
      lines.push(`<b>4.</b> Параметризуем ребро ${lab(t.extra.edge.a)}${lab(t.extra.edge.b)} и подставим в уравнение плоскости — получим точку пересечения.`);
      lines.push(`<b>Ответ:</b> ${ratioStr(t.answer)}.`);
    }
    return lines.join('<br>');
  }
  function pointName(q, pts) {
    const p = pts.find((p) => v.dist(p.pos, q.p) < 1e-6);
    return p ? p.name : '•';
  }
  function fmtCoef(k, x, first) {
    if (Math.abs(k) < 1e-9) return '';
    const s = nice(Math.abs(k)) || Math.abs(k).toFixed(3);
    const body = (s === '1' ? '' : s) + x;
    if (first) return (k < 0 ? '−' : '') + body;
    return (k < 0 ? ' − ' : ' + ') + body;
  }
  function ratioStr(x) {
    const n = nice(x, 12);
    if (n && n.includes('/')) return n.replace('/', ' : ');
    return n ? `${n} : 1` : x.toFixed(3);
  }

  function check(task, input) {
    const x = G.Geo.parseAnswer(input);
    if (!isFinite(x)) return null;
    return Math.abs(x - task.answer) <= Math.max(0.011, Math.abs(task.answer) * 0.005);
  }

  G.Tasks = { generate, check, TYPES, ratioStr };
})(window);
