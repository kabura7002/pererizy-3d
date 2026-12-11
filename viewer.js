// 3D-просмотрщик на three.js: вращение пальцем, зум, видимые/невидимые рёбра, выбор точек на рёбрах.
(function (G) {
  'use strict';
  const { v, faceOfSegment, lab } = G.Geo;
  const T = (p) => new THREE.Vector3(p[0], p[2], -p[1]); // мат. координаты -> three.js
  const SNAPS = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];

  class Viewer {
    constructor(host, opts = {}) {
      this.host = host;
      this.opts = opts;
      this.wrap = document.createElement('div');
      this.wrap.className = 'viewer';
      host.appendChild(this.wrap);
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
      this.wrap.appendChild(this.renderer.domElement);
      this.labels = document.createElement('div');
      this.labels.className = 'labels';
      this.wrap.appendChild(this.labels);
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1000);
      this.theta = -0.55; this.phi = 1.15; this.zoom = 1;
      this.group = new THREE.Group();
      this.scene.add(this.group);
      this.points = [];
      this.sec = null;
      this.colors = opts.colors || {};
      this._bindInput();
      this._resize = () => this.resize();
      window.addEventListener('resize', this._resize);
      new ResizeObserver(this._resize).observe(this.wrap);
      this.autoRotate = false;
      const loop = () => { this.frame(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    setColors(c) { this.colors = c; this.rebuild(); }

    resize() {
      const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.dirty = true;
    }

    setBody(body) {
      this.body = body;
      this.points = [];
      this.sec = null;
      this.rebuild();
    }
    setPoints(points) { this.points = points; this.rebuild(); }
    setSection(sec) { this.sec = sec; this.rebuild(); }
    // покрокова побудова: {sides:[[a,b]], aux:[{a,b}], points:[{p,name,aux}]}
    setOverlay(ov) {
      this.overlay = ov;
      // підлаштувати масштаб, щоб було видно допоміжні точки поза тілом
      this.fitR = 0;
      if (ov && this.body) ov.points.forEach((q) => (this.fitR = Math.max(this.fitR, v.dist(q.p, this.body.center))));
      this.rebuild();
    }

    rebuild() {
      const g = this.group;
      while (g.children.length) { const o = g.children.pop(); o.geometry && o.geometry.dispose(); }
      this.labels.innerHTML = '';
      this.labelEls = [];
      if (!this.body) return;
      const B = this.body, C = this.colors;
      const line = C.line || '#1f2937', accent = C.accent || '#2481cc', secCol = C.section || '#f59e0b';
      // грани (полупрозрачные)
      const faceMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false });
      B.faceData.forEach((f) => {
        const pts = f.labels.map((l) => T(B.V[l]));
        const geo = new THREE.BufferGeometry();
        const arr = [];
        for (let i = 1; i < pts.length - 1; i++) [pts[0], pts[i], pts[i + 1]].forEach((p) => arr.push(p.x, p.y, p.z));
        geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
        g.add(new THREE.Mesh(geo, faceMat));
      });
      // рёбра: сплошная и штриховая версии
      this.edgeObjs = B.edges.map((e) => this._seg(B.V[e.a], B.V[e.b], line, e.faces));
      // сечение
      this.secObjs = [];
      if (this.sec) {
        const P = this.sec.pts.map((q) => q.p);
        const geo = new THREE.BufferGeometry();
        const arr = [];
        const c = this.sec.center;
        for (let i = 0; i < P.length; i++) [c, P[i], P[(i + 1) % P.length]].forEach((p) => { const t = T(p); arr.push(t.x, t.y, t.z); });
        geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
        g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(secCol), transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })));
        for (let i = 0; i < P.length; i++) {
          const a = P[i], b = P[(i + 1) % P.length];
          const fi = faceOfSegment(B, a, b);
          this.secObjs.push(this._seg(a, b, secCol, fi >= 0 ? [fi] : null, 2));
        }
        this.sec.pts.forEach((q) => { if (!q.vertex && !this.points.some((p) => v.dist(p.pos, q.p) < 1e-6)) this._dot(q.p, secCol, 0.6); });
      }
      // хід побудови
      if (this.overlay) {
        const ov = this.overlay, auxCol = C.aux || '#8b5cf6';
        ov.sides.forEach(([a, b]) => { const fi = faceOfSegment(B, a, b); this.secObjs.push(this._seg(a, b, secCol, fi >= 0 ? [fi] : null, 2)); });
        ov.aux.forEach(({ a, b }) => {
          const geo = new THREE.BufferGeometry().setFromPoints([T(a), T(b)]);
          const l = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: new THREE.Color(auxCol), dashSize: B.radius * 0.05, gapSize: B.radius * 0.03, linewidth: 2 }));
          l.computeLineDistances();
          g.add(l);
        });
        const vlabels = Object.keys(B.V).map((l) => B.V[l]);
        ov.points.forEach((q) => {
          this._dot(q.p, q.aux ? auxCol : secCol, q.aux ? 0.8 : 0.7);
          const isVertex = vlabels.some((p) => v.dist(p, q.p) < 1e-6);
          const isUser = this.points.some((p) => v.dist(p.pos, q.p) < 1e-6);
          if (!isVertex && !isUser) this._label(q.p, q.name, q.aux ? 'x' : 's');
        });
      }
      // вершины
      Object.keys(B.V).forEach((l) => this._label(B.V[l], lab(l), 'v'));
      // точки пользователя
      this.points.forEach((p) => { this._dot(p.pos, accent, 1); this._label(p.pos, p.name, 'p'); });
      this.dirty = true;
    }

    _seg(a, b, color, faces, w) {
      const geo = new THREE.BufferGeometry().setFromPoints([T(a), T(b)]);
      const solid = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(color), linewidth: w || 1 }));
      const dashed = new THREE.Line(geo.clone(), new THREE.LineDashedMaterial({ color: new THREE.Color(color), dashSize: this.body.radius * 0.05, gapSize: this.body.radius * 0.04, transparent: true, opacity: 0.55 }));
      dashed.computeLineDistances();
      this.group.add(solid, dashed);
      return { solid, dashed, faces };
    }
    _dot(p, color, k) {
      const r = this.body.radius * 0.028 * k;
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(color) }));
      m.position.copy(T(p));
      this.group.add(m);
    }
    _label(p, text, cls) {
      const el = document.createElement('div');
      el.className = 'lbl ' + cls;
      el.textContent = text;
      this.labels.appendChild(el);
      this.labelEls.push({ el, p, cls });
    }

    _camPos() {
      const fit = 1.12 / Math.tan((this.camera.fov / 2) * Math.PI / 180) / Math.min(1, this.camera.aspect || 1);
      const r = this.body ? Math.max(this.body.radius, this.fitR || 0) * fit / this.zoom : 10;
      const c = this.body ? T(this.body.center) : new THREE.Vector3();
      return new THREE.Vector3(c.x + r * Math.sin(this.phi) * Math.sin(this.theta), c.y + r * Math.cos(this.phi), c.z + r * Math.sin(this.phi) * Math.cos(this.theta));
    }

    frame() {
      if (!this.body) return;
      if (this.autoRotate && !this.dragging) { this.theta += 0.004; this.dirty = true; }
      if (!this.dirty) return;
      this.dirty = false;
      const cam = this.camera, cp = this._camPos();
      cam.position.copy(cp);
      cam.lookAt(T(this.body.center));
      cam.updateMatrixWorld();
      // камера в мат. координатах
      const cm = [cp.x, -cp.z, cp.y];
      const front = this.body.faceData.map((f) => v.dot(f.n, v.sub(cm, f.center)) > 0);
      const vis = (o) => !o.faces || o.faces.some((fi) => front[fi]);
      [...this.edgeObjs, ...this.secObjs].forEach((o) => { const s = vis(o); o.solid.visible = s; o.dashed.visible = !s && !this.hideHidden; });
      this.renderer.render(this.scene, cam);
      // подписи
      const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
      const c3 = T(this.body.center).project(cam);
      this.labelEls.forEach(({ el, p, cls }) => {
        const s = T(p).project(cam);
        let x = (s.x + 1) / 2 * w, y = (1 - s.y) / 2 * h;
        const cx = (c3.x + 1) / 2 * w, cy = (1 - c3.y) / 2 * h;
        const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1;
        const off = cls === 'v' ? 13 : 12;
        x += (dx / L) * off; y += (dy / L) * off;
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      });
    }

    _project(p) {
      const s = T(p).project(this.camera);
      return [(s.x + 1) / 2 * this.wrap.clientWidth, (1 - s.y) / 2 * this.wrap.clientHeight];
    }

    pick(x, y) {
      if (!this.body) return null;
      let best = null;
      this.body.edges.forEach((e) => {
        const A = this._project(this.body.V[e.a]), Bp = this._project(this.body.V[e.b]);
        const dx = Bp[0] - A[0], dy = Bp[1] - A[1];
        const L2 = dx * dx + dy * dy || 1;
        let t = ((x - A[0]) * dx + (y - A[1]) * dy) / L2;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(A[0] + dx * t - x, A[1] + dy * t - y);
        if (d < 26 && (!best || d < best.d)) best = { d, e, t };
      });
      if (!best) return null;
      let ts = SNAPS[0];
      SNAPS.forEach((s) => { if (Math.abs(s - best.t) < Math.abs(ts - best.t)) ts = s; });
      return { edge: best.e, t: ts };
    }

    _bindInput() {
      const el = this.wrap;
      const ptrs = new Map();
      let start = null, pinch = null;
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        ptrs.set(e.pointerId, [e.clientX, e.clientY]);
        this.dragging = true;
        this.autoRotate = false;
        if (ptrs.size === 1) start = { x: e.clientX, y: e.clientY, th: this.theta, ph: this.phi, moved: false };
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.zoom }; start && (start.moved = true); }
      });
      el.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, [e.clientX, e.clientY]);
        if (ptrs.size === 2 && pinch) {
          const [a, b] = [...ptrs.values()];
          this.zoom = Math.max(0.6, Math.min(3, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d));
          this.dirty = true;
        } else if (start) {
          const dx = e.clientX - start.x, dy = e.clientY - start.y;
          if (Math.hypot(dx, dy) > 6) start.moved = true;
          this.theta = start.th - dx * 0.008;
          this.phi = Math.max(0.15, Math.min(Math.PI - 0.15, start.ph - dy * 0.008));
          this.dirty = true;
        }
      });
      const up = (e) => {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.delete(e.pointerId);
        if (ptrs.size < 2) pinch = null;
        if (ptrs.size === 0) {
          this.dragging = false;
          if (start && !start.moved && this.opts.onTap) {
            const r = el.getBoundingClientRect();
            const x = e.clientX - r.left, y = e.clientY - r.top;
            const hitPoint = this.points.findIndex((p) => { const s = this._project(p.pos); return Math.hypot(s[0] - x, s[1] - y) < 18; });
            this.opts.onTap(hitPoint >= 0 ? { pointIndex: hitPoint } : this.pick(x, y));
          }
          start = null;
        }
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.max(0.6, Math.min(3, this.zoom * (e.deltaY < 0 ? 1.08 : 0.93))); this.dirty = true; }, { passive: false });
    }

    resetView() { this.theta = -0.55; this.phi = 1.15; this.zoom = 1; this.dirty = true; }
  }
  G.Viewer = Viewer;
})(window);
