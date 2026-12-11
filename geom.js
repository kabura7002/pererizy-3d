// Геометрическое ядро: многогранники, сечения, измерения, форматирование чисел.
// Математические координаты: x вправо, y вглубь, z вверх.
(function (G) {
  'use strict';
  const EPS = 1e-7;
  const v = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  };
  v.norm = (a) => { const l = v.len(a) || 1; return v.mul(a, 1 / l); };
  v.dist = (a, b) => v.len(v.sub(a, b));

  // ---------- Многогранники ----------
  function finalize(body) {
    const labels = Object.keys(body.V);
    const c = labels.reduce((s, l) => v.add(s, body.V[l]), [0, 0, 0]).map((x) => x / labels.length);
    body.center = c;
    body.faceData = body.faces.map((f) => {
      const P = f.map((l) => body.V[l]);
      let n = v.norm(v.cross(v.sub(P[1], P[0]), v.sub(P[2], P[0])));
      const fc = P.reduce((s, p) => v.add(s, p), [0, 0, 0]).map((x) => x / P.length);
      if (v.dot(n, v.sub(fc, c)) < 0) n = v.mul(n, -1);
      return { labels: f, n, center: fc, d: v.dot(n, P[0]) };
    });
    const seen = new Set();
    body.edges = [];
    body.faces.forEach((f, fi) => {
      f.forEach((a, i) => {
        const b = f[(i + 1) % f.length];
        const key = [a, b].sort().join('|');
        if (!seen.has(key)) {
          seen.add(key);
          // AA₁, а не A₁A; SA → AS не нужно: вершина пирамиды идёт второй
          const swap = a === b + '1' || b === 'S' || (a.length === b.length && a > b && a !== 'S');
          body.edges.push(swap ? { a: b, b: a, faces: [fi] } : { a, b, faces: [fi] });
        } else {
          body.edges.find((e) => [e.a, e.b].sort().join('|') === key).faces.push(fi);
        }
      });
    });
    let r = 0;
    labels.forEach((l) => (r = Math.max(r, v.dist(body.V[l], c))));
    body.radius = r;
    return body;
  }

  const BODIES = {
    cube: {
      title: 'Куб', params: [{ key: 'a', label: 'ребро', def: 4 }],
      make: ({ a }) => box(a, a, a, 'cube', 'куб ABCDA₁B₁C₁D₁'),
    },
    box: {
      title: 'Паралелепіпед', params: [{ key: 'a', label: 'AB', def: 4 }, { key: 'b', label: 'AD', def: 3 }, { key: 'c', label: 'AA₁', def: 2 }],
      make: ({ a, b, c }) => box(a, b, c, 'box', 'прямокутний паралелепіпед ABCDA₁B₁C₁D₁'),
    },
    prism3: {
      title: 'Трик. призма', params: [{ key: 'a', label: 'AB', def: 4 }, { key: 'h', label: 'AA₁', def: 4 }],
      make: ({ a, h }) => prism(3, a, h),
    },
    prism6: {
      title: '6-кутна призма', params: [{ key: 'a', label: 'AB', def: 2 }, { key: 'h', label: 'AA₁', def: 3 }],
      make: ({ a, h }) => prism(6, a, h),
    },
    pyr4: {
      title: '4-кутна піраміда', params: [{ key: 'a', label: 'AB', def: 4 }, { key: 'h', label: 'висота', def: 3 }],
      make: ({ a, h }) => pyramid(4, a, h),
    },
    pyr3: {
      title: '3-кутна піраміда', params: [{ key: 'a', label: 'AB', def: 6 }, { key: 'h', label: 'висота', def: 4 }],
      make: ({ a, h }) => pyramid(3, a, h),
    },
    tetra: {
      title: 'Тетраедр', params: [{ key: 'a', label: 'ребро', def: 6 }],
      make: ({ a }) => tetra(a),
    },
  };

  function box(a, b, c, id, name) {
    return finalize({
      id, name,
      V: { A: [0, 0, 0], B: [a, 0, 0], C: [a, b, 0], D: [0, b, 0], A1: [0, 0, c], B1: [a, 0, c], C1: [a, b, c], D1: [0, b, c] },
      faces: [['A', 'B', 'C', 'D'], ['A1', 'B1', 'C1', 'D1'], ['A', 'B', 'B1', 'A1'], ['B', 'C', 'C1', 'B1'], ['C', 'D', 'D1', 'C1'], ['D', 'A', 'A1', 'D1']],
      baseZ: 0,
    });
  }
  const LET = 'ABCDEF';
  function polyBase(n, a) {
    const R = a / (2 * Math.sin(Math.PI / n));
    const pts = [];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 - Math.PI / n + (2 * Math.PI * i) / n;
      pts.push([R * Math.cos(ang), R * Math.sin(ang), 0]);
    }
    return pts;
  }
  function prism(n, a, h) {
    const base = polyBase(n, a);
    const V = {};
    base.forEach((p, i) => { V[LET[i]] = p; V[LET[i] + '1'] = [p[0], p[1], h]; });
    const L = LET.slice(0, n).split('');
    const faces = [L, L.map((l) => l + '1')];
    L.forEach((l, i) => { const m = L[(i + 1) % n]; faces.push([l, m, m + '1', l + '1']); });
    const nm = n === 3 ? 'правильна трикутна призма ABCA₁B₁C₁' : 'правильна шестикутна призма ABCDEFA₁B₁C₁D₁E₁F₁';
    return finalize({ id: 'prism' + n, name: nm, V, faces, baseZ: 0 });
  }
  function pyramid(n, a, h) {
    const base = polyBase(n, a);
    const V = {};
    base.forEach((p, i) => (V[LET[i]] = p));
    V.S = [0, 0, h];
    const L = LET.slice(0, n).split('');
    const faces = [L];
    L.forEach((l, i) => faces.push([l, L[(i + 1) % n], 'S']));
    const nm = n === 3 ? 'правильна трикутна піраміда SABC' : 'правильна чотирикутна піраміда SABCD';
    return finalize({ id: 'pyr' + n, name: nm, V, faces, baseZ: 0 });
  }
  function tetra(a) {
    const base = polyBase(3, a);
    const h = a * Math.sqrt(2 / 3);
    const V = { A: base[0], B: base[1], C: base[2], D: [0, 0, h] };
    return finalize({ id: 'tetra', name: 'правильний тетраедр ABCD', V, faces: [['A', 'B', 'C'], ['A', 'B', 'D'], ['B', 'C', 'D'], ['C', 'A', 'D']], baseZ: 0 });
  }

  // ---------- Плоскость и сечение ----------
  function planeFrom(P1, P2, P3) {
    const n = v.cross(v.sub(P2, P1), v.sub(P3, P1));
    const L = v.len(n);
    if (L < 1e-9) return null;
    const nn = v.mul(n, 1 / L);
    return { n: nn, d: v.dot(nn, P1), raw: n };
  }

  function section(body, plane) {
    const pts = [];
    const add = (p, info) => {
      if (!pts.some((q) => v.dist(q.p, p) < 1e-6)) pts.push({ p, ...info });
    };
    body.edges.forEach((e) => {
      const A = body.V[e.a], B = body.V[e.b];
      const sa = v.dot(plane.n, A) - plane.d, sb = v.dot(plane.n, B) - plane.d;
      if (Math.abs(sa) < EPS) add(A, { vertex: e.a });
      if (Math.abs(sb) < EPS) add(B, { vertex: e.b });
      if (sa * sb < 0 && Math.abs(sa) > EPS && Math.abs(sb) > EPS) {
        const t = sa / (sa - sb);
        add(v.lerp(A, B, t), { edge: e, t });
      }
    });
    if (pts.length < 3) return null;
    const c = pts.reduce((s, q) => v.add(s, q.p), [0, 0, 0]).map((x) => x / pts.length);
    const e1 = v.norm(v.sub(pts[0].p, c));
    const e2 = v.cross(plane.n, e1);
    pts.forEach((q) => { const r = v.sub(q.p, c); q.ang = Math.atan2(v.dot(r, e2), v.dot(r, e1)); });
    pts.sort((a, b) => a.ang - b.ang);
    let area = 0, per = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i].p, b = pts[(i + 1) % pts.length].p;
      area += v.len(v.cross(v.sub(a, c), v.sub(b, c))) / 2;
      per += v.dist(a, b);
    }
    // проверка: сечение совпадает с гранью?
    const onFace = body.faceData.some((f) => Math.abs(Math.abs(v.dot(f.n, plane.n)) - 1) < 1e-9 && Math.abs(v.dot(f.n, pts[0].p) - f.d) < 1e-6);
    return { pts, area, per, center: c, onFace };
  }

  // какой грани принадлежит отрезок (для видимости)
  function faceOfSegment(body, a, b) {
    const m = v.lerp(a, b, 0.5);
    let best = -1, bd = 1e9;
    body.faceData.forEach((f, i) => {
      const d = Math.abs(v.dot(f.n, m) - f.d) + Math.abs(v.dot(f.n, a) - f.d) + Math.abs(v.dot(f.n, b) - f.d);
      if (d < bd) { bd = d; best = i; }
    });
    return bd < 1e-5 ? best : -1;
  }

  const SHAPE = { 3: 'трикутник', 4: 'чотирикутник', 5: 'пʼятикутник', 6: 'шестикутник' };
  function shapeName(sec) {
    const n = sec.pts.length;
    if (n === 4) {
      const P = sec.pts.map((q) => q.p);
      const s = [0, 1, 2, 3].map((i) => v.sub(P[(i + 1) % 4], P[i]));
      const par = (a, b) => v.len(v.cross(a, b)) < 1e-6 * v.len(a) * v.len(b);
      const p1 = par(s[0], s[2]), p2 = par(s[1], s[3]);
      if (p1 && p2) {
        const rect = Math.abs(v.dot(s[0], s[1])) < 1e-6;
        const rh = Math.abs(v.len(s[0]) - v.len(s[1])) < 1e-6;
        return rect && rh ? 'квадрат' : rect ? 'прямокутник' : rh ? 'ромб' : 'паралелограм';
      }
      if (p1 || p2) return 'трапеція';
    }
    if (n === 3) {
      const P = sec.pts.map((q) => q.p);
      const a = v.dist(P[0], P[1]), b = v.dist(P[1], P[2]), c = v.dist(P[2], P[0]);
      if (Math.abs(a - b) < 1e-6 && Math.abs(b - c) < 1e-6) return 'правильний трикутник';
      if (Math.abs(a - b) < 1e-6 || Math.abs(b - c) < 1e-6 || Math.abs(a - c) < 1e-6) return 'рівнобедрений трикутник';
    }
    if (n >= 5) {
      const P = sec.pts.map((q) => q.p);
      const L = P.map((p, i) => v.dist(p, P[(i + 1) % n]));
      const Rr = P.map((p) => v.dist(p, sec.center));
      if (L.every((x) => Math.abs(x - L[0]) < 1e-6) && Rr.every((x) => Math.abs(x - Rr[0]) < 1e-6)) return 'правильний ' + SHAPE[n];
    }
    return SHAPE[n] || n + '-кутник';
  }

  // ---------- Форматирование чисел ----------
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }
  function nice(x, maxDen = 36) {
    if (!isFinite(x)) return '∞';
    if (Math.abs(x) < 1e-9) return '0';
    const sg = x < 0 ? '−' : '';
    const ax = Math.abs(x);
    for (let q = 1; q <= maxDen; q++) {
      const p = ax * q;
      if (Math.abs(p - Math.round(p)) < 1e-7 * Math.max(1, p)) {
        const P = Math.round(p), g = gcd(P, q);
        return sg + (q / g === 1 ? String(P / g) : `${P / g}/${q / g}`);
      }
    }
    for (let q = 1; q <= maxDen; q++) {
      const s = (ax * q) ** 2;
      const n = Math.round(s);
      if (n > 0 && n < 20000 && Math.abs(s - n) < 1e-7) {
        let a = 1, b = n;
        for (let k = Math.floor(Math.sqrt(n)); k > 1; k--) if (b % (k * k) === 0) { a *= k; b /= k * k; break; }
        if (b === 1) continue;
        const g = gcd(a, q);
        const A = a / g, Q = q / g;
        const num = (A === 1 ? '' : A) + '√' + b;
        return sg + (Q === 1 ? num : `${num}/${Q}`);
      }
    }
    return null;
  }
  function fmt(x, digits = 3) {
    const n = nice(x);
    const dec = (Math.round(x * 10 ** digits) / 10 ** digits).toString().replace('.', ',').replace('-', '−');
    if (n && n !== dec.replace(',', '.')) return n.includes('√') || n.includes('/') ? `${n} ≈ ${dec}` : n;
    return n || '≈ ' + dec;
  }
  // Рівняння площини з цілими коефіцієнтами (якщо можливо): ax + by + cz + d = 0
  function planeEq(raw, P) {
    let k = [...raw, -(raw[0] * P[0] + raw[1] * P[1] + raw[2] * P[2])];
    const mx = Math.max(...k.map(Math.abs));
    k = k.map((x) => x / mx);
    let ints = null;
    for (let m = 1; m <= 120 && !ints; m++) {
      const t = k.map((x) => x * m);
      if (t.every((x) => Math.abs(x - Math.round(x)) < 1e-7)) ints = t.map(Math.round);
    }
    if (ints) {
      const g = ints.reduce((a, b) => gcd(a, b), 0) || 1;
      k = ints.map((x) => x / g);
      if (k.find((x) => x !== 0) < 0) k = k.map((x) => -x);
    }
    const num = (x) => nice(Math.abs(x)) || Math.abs(x).toFixed(3);
    let out = '';
    ['x', 'y', 'z'].forEach((name, i) => {
      const c = k[i];
      if (Math.abs(c) < 1e-9) return;
      const n = num(c), body = (n === '1' ? '' : n) + name;
      out += out ? (c < 0 ? ' − ' : ' + ') + body : (c < 0 ? '−' : '') + body;
    });
    if (Math.abs(k[3]) > 1e-9) out += (k[3] < 0 ? ' − ' : ' + ') + num(k[3]);
    return { k, text: out + ' = 0' };
  }
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
  const lab = (s) => String(s).replace(/\d/g, (d) => SUB[d]);

  // ---------- Разбор ответа: 2√3, 4sqrt(2)/3, 1:2, 0,75 ----------
  function parseAnswer(str) {
    let s = String(str).trim().toLowerCase().replace(/,/g, '.').replace(/\s+/g, '').replace(/−/g, '-').replace(/корінь/g, '√').replace(/корень/g, '√').replace(/sqrt/g, '√').replace(/×/g, '*').replace(/÷/g, '/');
    if (!s) return NaN;
    if (/^[^:]+:[^:]+$/.test(s)) { const [a, b] = s.split(':'); return parseAnswer(a) / parseAnswer(b); }
    let i = 0;
    const peek = () => s[i];
    function expr() { let x = term(); while (peek() === '+' || peek() === '-') { const op = s[i++]; const y = term(); x = op === '+' ? x + y : x - y; } return x; }
    function term() {
      let x = factor();
      for (;;) {
        const c = peek();
        if (c === '*' || c === '/') { i++; const y = factor(); x = c === '*' ? x * y : x / y; }
        else if (c === '√' || c === '(' || (c && /[0-9.]/.test(c))) { x = x * factor(); }
        else break;
      }
      return x;
    }
    function factor() {
      let x = unary();
      if (peek() === '^') { i++; x = Math.pow(x, factor()); }
      return x;
    }
    function unary() {
      const c = peek();
      if (c === '-') { i++; return -unary(); }
      if (c === '+') { i++; return unary(); }
      if (c === '√') { i++; return Math.sqrt(unary()); }
      if (c === '(') { i++; const x = expr(); if (peek() !== ')') throw 0; i++; return x; }
      const m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i));
      if (!m) throw 0;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    try { const x = expr(); return i === s.length ? x : NaN; } catch (e) { return NaN; }
  }

  G.Geo = { planeEq, v, BODIES, planeFrom, section, faceOfSegment, shapeName, nice, fmt, lab, parseAnswer, gcd };
})(window);
