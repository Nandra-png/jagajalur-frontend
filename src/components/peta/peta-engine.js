/*
 * JagaJalur · mesin peta jalur 3D/2D (tanpa framework, tanpa WebGL, tanpa jaringan).
 * Satuan dunia: 1 unit = 50 m (radius 5 km = 100 unit). Ketinggian dalam unit yang sama, sudah dilebihkan.
 * Medan: data.terrain (DEM nyata) bila ada; jika tidak, relief ilustrasi prosedural (wajib diberi label "Relief ilustrasi").
 * Lisensi: sama dengan repo JagaJalur.
 */
const ICO = { gate: 'M6 21V4M6 4h10l-2 3.5L16 11H6', camp: 'M3 20 12 5l9 15M9 20l3-5 3 5', top: 'M3 19 9.5 8l3.5 5 2-3 6 9z' };
const FOG = [206, 212, 216]; const CLOUD_H = 24;
const kmFmt = (n) => n.toFixed(2).replace('.', ',');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angWrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const esc = (t) => String(t).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));

/* ---------- medan ---------- */
function proceduralHeight(summit) {
  const S = summit, R = 300, H = 120;
  const hsh = (i, j) => { const t = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return t - Math.floor(t); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j; const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    const a = hsh(i, j), b = hsh(i + 1, j), c = hsh(i, j + 1), d = hsh(i + 1, j + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
  const fbm = (x, y, oc = 5) => { let v = 0, am = 0.5, f = 1; for (let o = 0; o < oc; o++) { v += am * vn(x * f, y * f); f *= 2.03; am *= 0.5; } return v; };
  const h = (x, y) => { const dx = x - S.x, dy = y - S.y, d = Math.hypot(dx, dy); const th = Math.atan2(dy, dx);
    const cone = H * Math.pow(Math.max(0, 1 - d / R), 1.45);
    const gul = Math.pow(1 - Math.abs(Math.sin(7 * th + d * 0.025 + 3.5 * fbm(x * 0.008, y * 0.008, 3) + 1.5 * fbm(x * 0.03, y * 0.03, 3))), 2.2) * Math.min(1, d / 50) * Math.max(0, 1 - d / (R * 1.1)) * 9;
    const crater = d < 26 ? -14 * Math.pow(1 - d / 26, 2) : 0;
    const hills = fbm(x * 0.006 + 40, y * 0.006, 4) * 70 * Math.min(1, Math.max(0, (d - R * 0.6) / R));
    return cone + gul + crater + hills + fbm(x * 0.012, y * 0.012) * 40 * Math.min(1, 0.35 + d / R) + fbm(x * 0.06, y * 0.06, 3) * 6; };
  return { h, vn, H };
}

function buildWorld(data) {
  const P = data.trail; const S = data.summit;
  const tcx = (Math.min(...P.map((q) => q[0])) + Math.max(...P.map((q) => q[0]))) / 2;
  const tcy = (Math.min(...P.map((q) => q[1])) + Math.max(...P.map((q) => q[1]))) / 2;
  const { h: hProc, vn, H } = proceduralHeight(S);
  // dunia dipusatkan ke gunung: cukup menutup tubuh gunung + seluruh jalur
  const reach = Math.max(330, ...P.map((q) => Math.hypot(q[0] - S.x, q[1] - S.y) + 60));
  const E = Math.round(reach + 120), N1 = 384, st1 = 2 * E / N1, x0 = S.x - E, y0 = S.y - E, Hg = new Float32Array((N1 + 1) * (N1 + 1));
  const T = data.terrain;
  const hReal = T ? (x, y) => { const u = clamp((x - T.x0) / T.size * (T.n - 1), 0, T.n - 1.001), v = clamp((y - T.y0) / T.size * (T.n - 1), 0, T.n - 1.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, o = j * T.n + i, A = T.heights; return A[o] + (A[o + 1] - A[o]) * fu + (A[o + T.n] - A[o]) * fv + (A[o] - A[o + 1] - A[o + T.n] + A[o + T.n + 1]) * fu * fv; } : null;
  const h = hReal || hProc;
  const focus = reach + 30, focusW = 150; // di luar radius ini medan meredup ke kabut
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let hmax = 0;
  for (let j = 0; j <= N1; j++) for (let i = 0; i <= N1; i++) { const x = x0 + i * st1, y = y0 + j * st1; const f = sstep(focus, focus + focusW, Math.hypot(x - S.x, y - S.y));
    const v = h(x, y) * (1 - f) + CLOUD_H * f; Hg[j * (N1 + 1) + i] = v; if (v > hmax) hmax = v; }
  const hb = (x, y) => { const u = clamp((x - x0) / st1, 0, N1 - 0.001), v = clamp((y - y0) / st1, 0, N1 - 0.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, o = j * (N1 + 1) + i; const a = Hg[o], b = Hg[o + 1], c = Hg[o + N1 + 1], d = Hg[o + N1 + 2];
    return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv; };
  const topH = Math.max(H, hmax * 0.92);
  // ---- normal + oklusi di grid ketinggian (sekali), lalu tekstur warna resolusi tinggi ----
  const N1p = N1 + 1, Gx = new Float32Array(N1p * N1p), Gy = new Float32Array(N1p * N1p), Ao = new Float32Array(N1p * N1p);
  const at = (i, j) => Hg[clamp(j, 0, N1) * N1p + clamp(i, 0, N1)];
  const r1 = Math.max(1, Math.round(5 / st1)), r2 = Math.max(2, Math.round(16 / st1));
  for (let j = 0; j <= N1; j++) for (let i = 0; i <= N1; i++) { const o = j * N1p + i, hz = Hg[o];
    Gx[o] = (at(i + 1, j) - at(i - 1, j)) / (2 * st1) * 2.4; Gy[o] = (at(i, j + 1) - at(i, j - 1)) / (2 * st1) * 2.4;
    const ring = (r) => (at(i + r, j) + at(i - r, j) + at(i, j + r) + at(i, j - r) + at(i + r, j + r) + at(i - r, j - r) + at(i + r, j - r) + at(i - r, j + r)) * 0.125;
    Ao[o] = (ring(r1) - hz) * 0.7 + (ring(r2) - hz) * 0.35; }
  const bil = (A, x, y) => { const u = clamp((x - x0) / st1, 0, N1 - 0.001), v = clamp((y - y0) / st1, 0, N1 - 0.001); const i = u | 0, j = v | 0, fu = u - i, fv = v - j, o = j * N1p + i;
    return A[o] + (A[o + 1] - A[o]) * fu + (A[o + N1p] - A[o]) * fv + (A[o] - A[o + 1] - A[o + N1p] + A[o + N1p + 1]) * fu * fv; };
  const L = [-0.52, -0.58, 0.63], Ln = Math.hypot(...L);
  const mix = (A, B, u) => { u = clamp(u, 0, 1); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; };
  const paintRows = (N2, Cm, j0, j1) => { const st2 = 2 * E / N2;
  for (let j = j0; j < j1; j++) for (let i = 0; i < N2; i++) {
    const x = x0 + (i + 0.5) * st2, y = y0 + (j + 0.5) * st2, hz = hb(x, y);
    const dx = x - S.x, dy = y - S.y, dS = Math.hypot(dx, dy);
    const f = sstep(focus, focus + focusW, dS) * 0.88; const o = (j * N2 + i) * 3;
    const cl = vn(x * 0.011 + 5, y * 0.011) * 0.55 + vn(x * 0.035, y * 0.035 + 2) * 0.3 + vn(x * 0.11, y * 0.11) * 0.15;
    const cloud = [188 + 52 * cl, 194 + 50 * cl, 200 + 46 * cl];
    if (f > 0.87) { Cm[o] = cloud[0]; Cm[o + 1] = cloud[1]; Cm[o + 2] = cloud[2]; continue; }
    const ang = Math.atan2(dy, dx);
    let gx = bil(Gx, x, y), gy = bil(Gy, x, y);
    const m1 = vn(x * 0.42, y * 0.42), rough = 0.6 + 1.6 * clamp((hz - 30) / topH, 0, 1);
    gx += (vn(x * 0.42 + 0.35, y * 0.42) - m1) * rough * 1.1; gy += (vn(x * 0.42, y * 0.42 + 0.35) - m1) * rough * 1.1;
    const nl = Math.hypot(gx, gy, 1); const lam = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / (nl * Ln)); const slope = 1 - 1 / nl;
    const conc = bil(Ao, x, y); const ao = clamp(1 - conc * 0.06, 0.55, 1.08);
    const t = clamp((hz - 22) / (topH + 4), 0, 1);
    const can = vn(x * 0.33 + 7, y * 0.33) * 0.6 + m1 * 0.4;
    const streak = vn(ang * 46 + 3, dS * 0.018) * 0.7 + vn(ang * 120, dS * 0.05) * 0.3;
    const tf = t + (vn(x * 0.02, y * 0.02) - 0.5) * 0.12;
    let col;
    if (tf < 0.34) col = mix([26 + 20 * can, 44 + 26 * can, 26 + 12 * can], [74 + 18 * can, 78 + 14 * can, 52 + 8 * can], sstep(0.22, 0.34, tf));
    else if (tf < 0.55) col = mix([74 + 18 * can, 78 + 14 * can, 52 + 8 * can], [108 + 30 * streak, 100 + 27 * streak, 92 + 22 * streak], sstep(0.34, 0.55, tf));
    else col = mix([108 + 30 * streak, 100 + 27 * streak, 92 + 22 * streak], [150 + 18 * streak, 145 + 16 * streak, 138 + 14 * streak], sstep(0.62, 0.95, tf));
    col = mix(col, [86, 80, 72], sstep(0.45, 0.8, slope) * 0.7);
    if (t > 0.45) col = mix(col, [168, 160, 150], clamp(conc * 0.08, 0, 0.35) * sstep(0.45, 0.7, t));
    if (dS < 34) { const rim = Math.exp(-Math.pow((dS - 24) / 5, 2)); col = mix(col, [52, 48, 46], sstep(22, 0, dS) * 0.9); col = mix(col, [176, 168, 158], rim * 0.45); }
    const sh = (0.2 + 1.12 * lam) * ao;
    let r = col[0] * sh + 7 * (1 - lam), g = col[1] * sh + 10 * (1 - lam), b = col[2] * sh + 15 * (1 - lam);
    const fc = Math.min(1, f / 0.87); r += (cloud[0] - r) * fc; g += (cloud[1] - g) * fc; b += (cloud[2] - b) * fc;
    Cm[o] = r; Cm[o + 1] = g; Cm[o + 2] = b;
  }
  };
  const tx = { N2: 256, st2: 2 * E / 256, Cm: new Uint8ClampedArray(256 * 256 * 3), v: 0 };
  paintRows(256, tx.Cm, 0, 256);
  let total = 0; for (let i = 0; i < P.length - 1; i++) total += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
  const smp = []; let acc = 0;
  for (let i = 0; i < P.length - 1; i++) { const [xa, ya] = P[i], [xb, yb] = P[i + 1]; const Lg = Math.hypot(xb - xa, yb - ya); const n = Math.max(2, Math.round(Lg / 2));
    for (let j = 0; j <= n; j++) { if (i > 0 && j === 0) continue; const tt = j / n; const x = xa + (xb - xa) * tt, y = ya + (yb - ya) * tt; smp.push({ km: ((acc + Lg * tt) / total) * data.totalKm, x, y, h: hb(x, y) }); }
    acc += Lg; }
  // pusat pandang: antara pusat jalur dan puncak, radius mencakup gunung
  const cx = tcx * 0.5 + S.x * 0.5, cy = tcy * 0.5 + S.y * 0.5;
  const rad = Math.max(...P.map((q) => Math.hypot(q[0] - cx, q[1] - cy)), 160);
  let texCv = null;
  const tex = () => { if (texCv) return texCv; const { N2, Cm } = tx; texCv = document.createElement('canvas'); texCv.width = N2; texCv.height = N2; const ctx = texCv.getContext('2d'); const im = ctx.createImageData(N2, N2);
    for (let k = 0, o = 0; k < N2 * N2; k++, o += 3) { im.data[k * 4] = Cm[o]; im.data[k * 4 + 1] = Cm[o + 1]; im.data[k * 4 + 2] = Cm[o + 2]; im.data[k * 4 + 3] = 255; }
    ctx.putImageData(im, 0, 0); return texCv; };
  const w = { cx, cy, E, x0, y0, N1, st1, Hg, hb, hmax, tx, S, smp, rad, tex, focus, illustrative: !T };
  // pertajam tekstur bertahap tanpa membekukan halaman
  w.refine = (done) => { const N2 = 800, Cm = new Uint8ClampedArray(N2 * N2 * 3); let j = 0; let alive = true;
    const step = () => { if (!alive) return; const t0 = performance.now(); while (j < N2 && performance.now() - t0 < 12) { paintRows(N2, Cm, j, Math.min(N2, j + 8)); j += 8; }
      if (j < N2) setTimeout(step, 0); else { tx.N2 = N2; tx.st2 = 2 * E / N2; tx.Cm = Cm; tx.v++; texCv = null; done && done(); } };
    setTimeout(step, 30); return () => { alive = false; }; };
  return w;
}

/* ---------- komponen ---------- */
export class PetaJalur {
  /**
   * @param {HTMLElement} root  elemen kosong; mesin mengisi seluruh isinya.
   * @param {import('./peta-engine').PetaData} data
   */
  constructor(root, data) {
    this.root = root; this.data = data; this.st = { mode: '3d', sel: null, flying: false, rot2d: 0, zoom2d: 1 };
    this._raf = 0; this._vyaw = 0; this._drag = null; this._fly = null; this._pin = {}; this._img = null;
    this.reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.buildDom(); this.setData(data, true);
    this._ro = new ResizeObserver(() => { this._img = null; this.kick(); }); this._ro.observe(this.cv);
  }

  setData(data, first) {
    const gateChanged = first || !this.data || data.key !== this.data.key || data.trail !== this.data.trail;
    this.data = data;
    if (gateChanged) { if (this._stopRefine) this._stopRefine(); this.w = buildWorld(data); this._stopRefine = this.w.refine(() => { this._img = null; this.kick(); }); this._fly = null; this.st.flying = false; this.st.sel = null; this.cam = this.camDefault(); this.camT = Object.assign({}, this.cam); this._vyaw = 0; this.buildPins(); }
    this.renderUi(); this.kick();
  }

  destroy() { if (this._stopRefine) this._stopRefine(); cancelAnimationFrame(this._raf); this._ro.disconnect(); this.root.innerHTML = ''; }

  get mobile() { return this.root.clientWidth < 520; }

  camDefault() {
    const w = this.w, gp = this.data.pois[0]; const dx = w.S.x - gp.x, dy = w.S.y - gp.y; const mob = this.mobile;
    return { yaw: Math.atan2(dx, -dy) + (mob ? 0.16 : 0.42), el: mob ? 0.68 : 0.6, dist: w.focus * (mob ? 1.38 : 1.42), tx: w.S.x + (gp.x - w.S.x) * (mob ? 0.52 : 0.38), ty: w.S.y + (gp.y - w.S.y) * (mob ? 0.52 : 0.38) };
  }

  /* ----- DOM ----- */
  buildDom() {
    const r = this.root; r.classList.add('pj-stage');
    r.innerHTML = `
      <canvas class="pj-cv" tabindex="0" role="img"></canvas>
      <div class="pj-pins"></div>
      <div class="pj-head" aria-hidden="true"><b></b><span></span></div>
      <div class="pj-ctl">
        <button type="button" class="pj-mode" data-a="mode" aria-pressed="true">3D</button>
        <button type="button" data-a="reset" aria-label="Kembalikan tampilan"><span class="pj-needle" aria-hidden="true"></span></button>
        <button type="button" data-a="rot" aria-label="Putar 45 derajat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg></button>
        <button type="button" data-a="in" aria-label="Perbesar">+</button>
        <button type="button" data-a="out" aria-label="Perkecil">−</button>
      </div>
      <button type="button" class="pj-fly"><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span></button>
      <div class="pj-chip"><i></i><span></span></div>
      <div class="pj-pop" role="status" hidden>
        <div class="t"><b></b><span class="pj-tag"><i></i><em></em></span></div>
        <dl><div><dt>Dari gerbang</dt><dd data-f="km"></dd></div><div><dt>Keputusan</dt><dd data-f="dec"></dd></div></dl>
        <svg class="pj-mini" viewBox="0 0 200 16" aria-hidden="true"><rect x="0" y="6" width="200" height="4" rx="2" fill="#DCE3DF"/><rect data-f="ow" x="0" y="6" height="4" rx="2" fill="#0F6B70"/><rect data-f="cw" y="6" height="4" rx="2" fill="#BE2E28"/><circle data-f="mx" cy="8" r="5.5" fill="#fff" stroke="#1C2A33" stroke-width="2.5"/></svg>
        <button type="button" class="x" aria-label="Tutup keterangan">×</button>
      </div>`;
    const $ = (s) => r.querySelector(s);
    this.cv = $('.pj-cv'); this.pinsEl = $('.pj-pins'); this.popEl = $('.pj-pop'); this.chipEl = $('.pj-chip'); this.flyEl = $('.pj-fly'); this.needle = $('.pj-needle');
    r.querySelectorAll('.pj-ctl button').forEach((b) => b.addEventListener('click', () => this.action(b.dataset.a)));
    this.flyEl.addEventListener('click', () => this.toggleFly());
    this.popEl.querySelector('.x').addEventListener('click', () => this.select(null));
    const cv = this.cv;
    cv.addEventListener('pointerdown', (e) => this.ptr('down', e));
    cv.addEventListener('pointermove', (e) => this.ptr('move', e));
    cv.addEventListener('pointerup', (e) => this.ptr('up', e));
    cv.addEventListener('pointercancel', (e) => this.ptr('up', e));
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.stopFly(); this.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    cv.addEventListener('dblclick', () => { this.stopFly(); this.zoomBy(1 / 1.5); });
    cv.addEventListener('keydown', (e) => this.key(e));
  }

  buildPins() {
    const d = this.data; const z = d.zone;
    this.pinsEl.innerHTML = d.pois.map((p) => { const kind = p.km === 0 ? 'gate' : p.km >= d.totalKm ? 'top' : 'camp'; const inZ = z.cutKm != null && p.km >= z.cutKm - 0.001;
      return `<button type="button" class="pj-pin${inZ ? ' z' : ''}" data-pid="${esc(p.id)}" aria-pressed="false" aria-label="${esc(p.name + ', km ' + kmFmt(p.km) + (inZ ? ', di dalam zona' : ''))}"><span class="dot"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[kind]}"/></svg></span><span class="nm">${esc(p.name)}</span></button>`; }).join('');
    this.pinsEl.querySelectorAll('.pj-pin').forEach((b) => b.addEventListener('click', () => { if (this._drag && this._drag.moved) return; this.select(this.st.sel === b.dataset.pid ? null : b.dataset.pid); }));
  }

  renderUi() {
    const d = this.data, st = this.st, z = d.zone, r = this.root, ok = d.open.km;
    r.querySelector('.pj-head b').textContent = d.title; r.querySelector('.pj-head span').textContent = d.subtitle;
    const mb = r.querySelector('.pj-mode'); mb.textContent = st.mode === '3d' ? '3D' : '2D'; mb.classList.toggle('on', st.mode === '3d'); mb.setAttribute('aria-pressed', String(st.mode === '3d')); mb.setAttribute('aria-label', st.mode === '3d' ? 'Tampilan 3D aktif, ketuk untuk 2D' : 'Tampilan 2D aktif, ketuk untuk 3D');
    this.cv.setAttribute('aria-label', d.aria + (st.mode === '3d' ? ' Peta 3D. Panah kiri dan kanan untuk memutar, atas dan bawah untuk memiringkan, plus dan minus untuk zoom.' : ' Peta 2D, utara ke atas.'));
    this.flyEl.hidden = st.mode !== '3d';
    this.flyEl.setAttribute('aria-pressed', String(st.flying));
    this.flyEl.querySelector('path').setAttribute('d', st.flying ? 'M6 6h12v12H6z' : 'M7 4v16l13-8z');
    this.flyEl.querySelector('span').textContent = st.flying ? 'Hentikan' : 'Telusuri jalur';
    this.chipEl.classList.toggle('fly', st.flying); this.chipEl.setAttribute('role', st.flying ? 'status' : 'note');
    if (!st.flying) { this.chipEl.querySelector('i').className = z.cutKm != null ? '' : 'n';
      this.chipEl.querySelector('span').textContent = z.cutKm != null ? (ok != null && d.open.type === 'buka_sampai' ? 'Batas dibuka km ' + kmFmt(ok) + ' · zona mulai km ' + kmFmt(z.cutKm) : 'Zona mulai km ' + kmFmt(z.cutKm)) : 'Rekomendasi tanpa jarak · zona tidak dihitung'; }
    this.pinsEl.querySelectorAll('.pj-pin').forEach((b) => { const on = b.dataset.pid === st.sel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const p = d.pois.find((x) => x.id === st.sel); const pop = this.popEl; pop.hidden = !p;
    if (p) { const inZ = z.cutKm != null && p.km >= z.cutKm - 0.001; const W = (x) => clamp(x / d.totalKm * 200, 0, 200);
      pop.querySelector('.t b').textContent = p.name;
      const tag = pop.querySelector('.pj-tag'); tag.className = 'pj-tag ' + (z.cutKm == null ? 'na' : inZ ? 'in' : 'out'); tag.querySelector('em').textContent = z.cutKm == null ? 'Zona tidak dihitung' : inZ ? 'Di dalam zona' : 'Di luar zona';
      pop.querySelector('[data-f=km]').textContent = 'km ' + kmFmt(p.km);
      pop.querySelector('[data-f=dec]').textContent = !d.open.type ? 'Belum diputuskan' : ok == null ? 'Gerbang ditutup' : Math.abs(ok - p.km) < 0.001 && d.open.type === 'buka_sampai' ? 'Batas dibuka' : p.km <= ok + 0.001 ? 'Di bagian dibuka' : 'Di luar bagian dibuka';
      pop.querySelector('[data-f=ow]').setAttribute('width', ok == null ? 0 : W(ok));
      pop.querySelector('[data-f=cw]').setAttribute('x', z.cutKm != null ? W(z.cutKm) : 0); pop.querySelector('[data-f=cw]').setAttribute('width', z.cutKm != null ? 200 - W(z.cutKm) : 0);
      pop.querySelector('[data-f=mx]').setAttribute('cx', clamp(W(p.km), 6, 194)); }
    if (this.onHint) this.onHint(this.hint());
  }

  hint() { return this.st.mode === '2d' ? 'Tampak atas, utara ke atas. Geser untuk memutar, ketuk titik untuk detail.' : this.mobile ? 'Geser ke samping untuk memutar. Ketuk titik untuk detail, atau Telusuri jalur.' : 'Seret untuk memutar dan memiringkan, gulir untuk zoom. Ketuk titik untuk detail, atau Telusuri jalur.'; }

  /* ----- aksi ----- */
  setMode(m) { this.stopFly(); this.st.mode = m; if (m === '2d') { this.st.rot2d = 0; this.st.zoom2d = 1; } this.renderUi(); this.kick(); }
  select(id) { this.st.sel = id; this.renderUi(); this.kick(); }
  zoomBy(f) { if (this.st.mode === '3d') this.camT.dist = clamp(this.camT.dist * f, 90, this.w.focus * 3); else this.st.zoom2d = clamp(this.st.zoom2d / f, 0.7, 2.6); this.kick(); }
  action(a) {
    if (a === 'mode') { this.setMode(this.st.mode === '3d' ? '2d' : '3d'); return; }
    this.stopFly();
    if (a === 'in') this.zoomBy(1 / 1.3); else if (a === 'out') this.zoomBy(1.3);
    else if (a === 'rot') { if (this.st.mode === '3d') this.camT.yaw += Math.PI / 4; else this.st.rot2d += Math.PI / 4; this.kick(); }
    else if (a === 'reset') { if (this.st.mode === '3d') { Object.assign(this.camT, this.camDefault()); this._vyaw = 0; } else { this.st.rot2d = 0; this.st.zoom2d = 1; } this.select(null); }
  }
  toggleFly() {
    if (this.st.flying) { this.stopFly(); Object.assign(this.camT, this.camDefault()); this.kick(); return; }
    this._fly = { t0: 0, dur: this.reduced ? 1 : 13000, km: 0 }; this._vyaw = 0; this.st.flying = true; this.st.sel = null; this.renderUi(); this.kick();
  }
  stopFly() { if (this._fly || this.st.flying) { this._fly = null; this.st.flying = false; this.renderUi(); } }
  key(e) {
    const T = this.camT, k = e.key; let hit = true;
    if (this.st.mode === '2d') { if (k === 'ArrowLeft') this.st.rot2d -= 0.2; else if (k === 'ArrowRight') this.st.rot2d += 0.2; else if (k === '+' || k === '=') this.zoomBy(1 / 1.2); else if (k === '-') this.zoomBy(1.2); else hit = false; }
    else if (k === 'ArrowLeft') T.yaw -= 0.2; else if (k === 'ArrowRight') T.yaw += 0.2; else if (k === 'ArrowUp') T.el = Math.min(1.05, T.el + 0.08); else if (k === 'ArrowDown') T.el = Math.max(0.22, T.el - 0.08);
    else if (k === '+' || k === '=') this.zoomBy(1 / 1.2); else if (k === '-') this.zoomBy(1.2); else hit = false;
    if (hit) { e.preventDefault(); this.stopFly(); this.kick(); }
  }
  ptr(kind, e) {
    if (kind === 'down') { this.stopFly(); this._drag = { x: e.clientX, y: e.clientY, lx: e.clientX, mouse: e.pointerType === 'mouse', moved: false }; this._vyaw = 0; try { this.cv.setPointerCapture(e.pointerId); } catch (er) { /* abaikan */ } return; }
    const d = this._drag; if (!d) return;
    if (kind === 'move') { const dx = e.clientX - d.lx; if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true; if (!d.moved) return;
      if (this.st.mode === '2d') { this.st.rot2d += dx * 0.008; }
      else { const r = -dx * 0.006; this.camT.yaw += r; this._vyaw = r * 0.6 + this._vyaw * 0.4; if (d.mouse) this.camT.el = clamp(this.camT.el + (e.movementY || 0) * 0.004, 0.22, 1.05); }
      d.lx = e.clientX; d.lt = performance.now(); this.kick(); return; }
    if (kind === 'up') { if (!d.moved || performance.now() - (d.lt || 0) > 80 || this.reduced) this._vyaw = 0; const moved = d.moved; setTimeout(() => { if (this._drag === d) this._drag = null; }, 0); if (!moved) this._drag = null; this.kick(); }
  }

  /* ----- loop ----- */
  kick() { if (!this._raf) this._raf = requestAnimationFrame((ts) => this.frame(ts)); }
  frame(ts) {
    this._raf = 0; if (!this.cv.isConnected) return;
    if (this.st.mode === '2d') { this.draw2d(); return; }
    const c = this.cam, T = this.camT, w = this.w, d = this.data; let moving = false;
    if (this._fly) {
      const f = this._fly; if (!f.t0) f.t0 = ts; const p = Math.min(1, (ts - f.t0) / f.dur); const sm = w.smp; const km = p * d.totalKm;
      const at = (k) => { let i = 0; while (i < sm.length - 1 && sm[i + 1].km < k) i++; const a = sm[i], b = sm[Math.min(sm.length - 1, i + 1)]; const u = b.km > a.km ? clamp((k - a.km) / (b.km - a.km), 0, 1) : 0; return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u]; };
      const q = at(km), q2 = at(Math.min(d.totalKm, km + d.totalKm * 0.12)), q0 = at(Math.max(0, km - 0.01));
      let dx = q2[0] - q0[0], dy = q2[1] - q0[1]; if (Math.hypot(dx, dy) < 1) { dx = w.S.x - q[0]; dy = w.S.y - q[1]; }
      T.tx = q[0]; T.ty = q[1]; T.yaw = c.yaw + angWrap(Math.atan2(dx, -dy) - c.yaw); T.el = 0.36; T.dist = Math.max(110, w.rad * 0.95);
      f.km = km; moving = true;
      if (p >= 1) { this._fly = null; this.st.flying = false; this.renderUi(); }
    }
    if (!this._drag && Math.abs(this._vyaw) > 0.0004) { T.yaw += this._vyaw; this._vyaw *= 0.93; moving = true; } else if (!this._drag) this._vyaw = 0;
    const kf = this.reduced ? 1 : this._drag ? 0.4 : this._fly ? 0.08 : 0.16;
    for (const k of ['yaw', 'el', 'dist', 'tx', 'ty']) { const dv = T[k] - c[k]; if (Math.abs(dv) > (k === 'yaw' || k === 'el' ? 0.0006 : 0.05)) { c[k] += dv * kf; moving = true; } else c[k] = T[k]; }
    this.draw3d(this._fly ? this._fly.km : null);
    if (moving) this.kick();
  }

  sizeCanvas() {
    const cv = this.cv, cssW = cv.clientWidth, cssH = cv.clientHeight; if (!cssW || !cssH) return null;
    let pr = Math.min(window.devicePixelRatio || 1, 1.5); if (cssW * cssH * pr * pr > 520000) pr = Math.sqrt(520000 / (cssW * cssH));
    const W = Math.round(cssW * pr), H = Math.round(cssH * pr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this._img = null; }
    return { cssW, cssH, pr, W, H, ctx: cv.getContext('2d') };
  }

  /* ----- 3D: ray-march kolom (voxel) dengan buffer kedalaman ----- */
  draw3d(flyKm) {
    const sz = this.sizeCanvas(); if (!sz) return; const { cssW, cssH, pr, W, H: Hh, ctx } = sz;
    if (!this._img) { this._img = ctx.createImageData(W, Hh); this._u32 = new Uint32Array(this._img.data.buffer); this._zb = new Float32Array(W * Hh); this._yb = new Int32Array(W); }
    const u32 = this._u32, zb = this._zb, yb = this._yb; zb.fill(1e9); yb.fill(Hh);
    const d = this.data, w = this.w, c = this.cam; const tf = Math.tan(31 * Math.PI / 180), Sc = (W / 2) / tf;
    const d0 = Math.sin(c.yaw), d1 = -Math.cos(c.yaw), r0 = -d1, r1 = d0;
    const hT = w.hb(c.tx, c.ty), hd = c.dist * Math.cos(c.el);
    const Px = c.tx - d0 * hd, Py = c.ty - d1 * hd, Pz = hT + c.dist * Math.sin(c.el);
    const hz = Hh * (cssW < 520 ? 0.56 : 0.52) - Math.tan(c.el) * Sc;
    const { x0, y0, N1, st1, Hg, hmax } = w; const { N2, st2, Cm } = w.tx; const N1p = N1 + 1;
    const z = d.zone; const zr = z.circles.length ? z.circles[z.circles.length - 1] : 0; const Sx = w.S.x, Sy = w.S.y; const sect = !!z.sector;
    const zFar = Math.max(1300, c.dist * 2.6);
    let zz = 3, dz = 0.25 + c.dist * 0.0007;
    while (zz < zFar) {
      const lx = Px + zz * (d0 - r0 * tf), ly = Py + zz * (d1 - r1 * tf);
      const sx = 2 * zz * tf * r0 / W, sy = 2 * zz * tf * r1 / W;
      const inv = Sc / zz; const best = (Pz - hmax) * inv + hz;
      let fog = Math.pow(zz / zFar, 1.25) * 1.05; fog = fog > 1 ? 1 : fog; const fo = 1 - fog;
      const ringW = 3.4 * pr * zz / Sc; const near = zz < 700;
      let wx = lx, wy = ly;
      for (let x = 0; x < W; x++, wx += sx, wy += sy) {
        const top = yb[x]; if (top <= 0 || best >= top) continue;
        const u = (wx - x0) / st1, v = (wy - y0) / st1; let hh, cr, cg, cb;
        if (u < 0 || v < 0 || u >= N1 || v >= N1) { hh = CLOUD_H; cr = 214; cg = 219; cb = 222; }
        else {
          const i = u | 0, j = v | 0, fu = u - i, fv = v - j, o = j * N1p + i; const a = Hg[o], b = Hg[o + 1], cc = Hg[o + N1p], dd = Hg[o + N1p + 1];
          hh = a + (b - a) * fu + (cc - a) * fv + (a - b - cc + dd) * fu * fv;
          if ((((Pz - hh) * inv + hz) | 0) >= top) continue;
          let cu = (wx - x0) / st2 - 0.5, cvv = (wy - y0) / st2 - 0.5; cu = clamp(cu, 0, N2 - 1.001); cvv = clamp(cvv, 0, N2 - 1.001);
          if (near) { const ci = cu | 0, cj = cvv | 0, gu = cu - ci, gv = cvv - cj, q = (cj * N2 + ci) * 3, q2 = q + N2 * 3;
            const w00 = (1 - gu) * (1 - gv), w10 = gu * (1 - gv), w01 = (1 - gu) * gv, w11 = gu * gv;
            cr = Cm[q] * w00 + Cm[q + 3] * w10 + Cm[q2] * w01 + Cm[q2 + 3] * w11; cg = Cm[q + 1] * w00 + Cm[q + 4] * w10 + Cm[q2 + 1] * w01 + Cm[q2 + 4] * w11; cb = Cm[q + 2] * w00 + Cm[q + 5] * w10 + Cm[q2 + 2] * w01 + Cm[q2 + 5] * w11; }
          else { const q = ((cvv + 0.5 | 0) * N2 + (cu + 0.5 | 0)) * 3; cr = Cm[q]; cg = Cm[q + 1]; cb = Cm[q + 2]; }
          if (zr) { const ex = wx - Sx, ey = wy - Sy, ds2 = ex * ex + ey * ey; const ro = zr + ringW;
            if (ds2 < ro * ro) { const ds = Math.sqrt(ds2); const e2 = 1 - Math.abs(ds - zr) / ringW; const a2 = ds < zr ? Math.max(0.24, e2 > 0 ? 0.24 + 0.76 * e2 : 0.24) : Math.max(0, e2) * 0.95;
              cr = cr * (1 - a2) + 255 * a2; cg = cg * (1 - a2) + (e2 > 0 ? 100 : 62) * a2; cb = cb * (1 - a2) + (e2 > 0 ? 90 : 52) * a2; }
            else if (sect && ds2 < 260 * 260) { let an = Math.atan2(ey, ex) * 180 / Math.PI + 90; if (an < 0) an += 360; if (an >= 112.5 && an <= 157.5) { cr = cr * 0.82 + 255 * 0.18; cg = cg * 0.82 + 70 * 0.18; cb = cb * 0.82 + 60 * 0.18; } } }
        }
        let syy = ((Pz - hh) * inv + hz) | 0; if (syy >= top) continue; if (syy < 0) syy = 0;
        if (hh < 40) { const m = (40 - hh) / 40 * 0.55; cr += (212 - cr) * m; cg += (218 - cg) * m; cb += (222 - cb) * m; }
        const col = 0xFF000000 | (((cb * fo + FOG[2] * fog) | 0) << 16) | (((cg * fo + FOG[1] * fog) | 0) << 8) | ((cr * fo + FOG[0] * fog) | 0);
        for (let y = syy, o = syy * W + x; y < top; y++, o += W) { u32[o] = col; zb[o] = zz; }
        yb[x] = syy;
      }
      zz += dz; dz *= 1.0075;
    }
    for (let x = 0; x < W; x++) { const top = yb[x]; for (let y = 0, o = x; y < top; y++, o += W) { const t2 = clamp((y - hz + Hh * 0.35) / (Hh * 0.35), 0, 1); u32[o] = 0xFF000000 | (((196 + (FOG[2] - 196) * t2) | 0) << 16) | (((180 + (FOG[1] - 180) * t2) | 0) << 8) | ((160 + (FOG[0] - 160) * t2) | 0); } }
    ctx.putImageData(this._img, 0, 0);
    this.atmos(ctx, W, Hh, hz);
    const proj = (x, y, hh) => { const ex = x - Px, ey = y - Py; const q = ex * d0 + ey * d1; if (q < 2) return null; const l = ex * r0 + ey * r1; return [W / 2 + l / (q * tf) * (W / 2), (Pz - hh) * Sc / q + hz, q]; };
    const vis = (p) => { if (!p) return false; const px = p[0] | 0, py = (p[1] | 0) - 1; if (px < 0 || px >= W || py < 0 || py >= Hh) return true; return zb[py * W + px] >= p[2] * 0.97 - 3; };
    this.overlays(ctx, pr, (q) => proj(q.x, q.y, q.h + 0.6), vis, flyKm, cssW, cssH, (p) => proj(p.x, p.y, w.hb(p.x, p.y)), 30);
    this.needle.style.transform = 'rotate(' + (-c.yaw * 180 / Math.PI).toFixed(1) + 'deg)';
  }

  atmos(ctx, W, Hh, hz) {
    const hy = clamp(hz + Hh * 0.12, 0, Hh);
    let gr = ctx.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, 'rgba(210,218,214,0.30)'); gr.addColorStop(clamp(hy / Hh, 0.01, 0.99), 'rgba(210,218,214,0.10)'); gr.addColorStop(1, 'rgba(210,218,214,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
    gr = ctx.createRadialGradient(W / 2, Hh * 0.55, Math.min(W, Hh) * 0.35, W / 2, Hh * 0.55, Math.max(W, Hh) * 0.75); gr.addColorStop(0, 'rgba(8,12,10,0)'); gr.addColorStop(1, 'rgba(8,12,10,0.3)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
    gr = ctx.createLinearGradient(0, 0, 0, Hh * 0.22); gr.addColorStop(0, 'rgba(8,12,10,0.45)'); gr.addColorStop(1, 'rgba(8,12,10,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh * 0.22);
  }

  /* ----- jalur, titik km, penanda telusur, pin, kartu ----- */
  overlays(ctx, pr, projS, vis, flyKm, cssW, cssH, projP, stem) {
    const d = this.data, w = this.w, z = d.zone, ok = d.open.km, cut0 = z.cutKm;
    const pts = w.smp.map((q) => { const p = projS(q); return { p, v: vis(p), k: cut0 != null && q.km >= cut0 - 0.001 ? 'c' : ok != null && q.km <= ok + 0.001 ? 'o' : 'r' }; });
    const runs = (pred) => { const out = []; let cur = null; for (let i = 0; i < pts.length; i++) { const a = pts[i]; if (a.p && pred(a)) { if (!cur) { cur = []; out.push(cur); if (i > 0 && pts[i - 1].p) cur.push(pts[i - 1].p); } cur.push(a.p); } else cur = null; } return out; };
    const stroke = (rs, col, wd, dash, blur, bc) => { ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = wd * pr; ctx.setLineDash(dash ? dash.map((x) => x * pr) : []); if (blur) { ctx.shadowBlur = blur * pr; ctx.shadowColor = bc; }
      for (const r of rs) { if (r.length < 2) continue; ctx.beginPath(); ctx.moveTo(r[0][0], r[0][1]); for (let i = 1; i < r.length; i++) ctx.lineTo(r[i][0], r[i][1]); ctx.stroke(); } ctx.restore(); };
    stroke(runs((a) => !a.v), 'rgba(255,255,255,0.32)', 2, [3, 5]);
    stroke(runs((a) => a.v), 'rgba(10,14,12,0.6)', 9);
    stroke(runs((a) => a.v && a.k === 'r'), '#F3F5F1', 3, [7, 7]);
    stroke(runs((a) => a.v && a.k === 'o'), '#8BEFE2', 5, null, 14, 'rgba(95,227,210,0.9)');
    stroke(runs((a) => a.v && a.k === 'c'), '#FF5A4E', 5, null, 14, 'rgba(255,75,62,0.9)');
    ctx.save(); for (let k = 1; k < d.totalKm; k++) { const q = w.smp.find((x) => x.km >= k); if (!q) break; const p = projS(q); if (!p || !vis(p)) continue; ctx.beginPath(); ctx.arc(p[0], p[1], 2.6 * pr, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.5 * pr; ctx.strokeStyle = 'rgba(10,14,12,0.7)'; ctx.stroke(); } ctx.restore();
    if (flyKm != null) { const q = w.smp.find((x) => x.km >= flyKm) || w.smp[w.smp.length - 1]; const p = projS(q); const inZ = cut0 != null && flyKm >= cut0;
      if (p) { ctx.save(); ctx.beginPath(); ctx.arc(p[0], p[1], 11 * pr, 0, Math.PI * 2); ctx.fillStyle = inZ ? 'rgba(255,75,62,0.3)' : 'rgba(95,227,210,0.3)'; ctx.fill(); ctx.beginPath(); ctx.arc(p[0], p[1], 5.5 * pr, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2.5 * pr; ctx.strokeStyle = inZ ? '#FF5A4E' : '#0F6B70'; ctx.stroke(); ctx.restore(); }
      const span = this.chipEl.querySelector('span'); span.textContent = 'km ' + kmFmt(flyKm) + ' · ' + (cut0 == null ? 'zona tidak dihitung' : inZ ? 'di dalam zona rekomendasi' : 'di luar zona rekomendasi'); span.className = inZ ? 'in' : ''; }
    for (const p of d.pois) { const q = projP(p); const el = this.pinsEl.querySelector('[data-pid="' + CSS.escape(p.id) + '"]'); if (!el) continue; if (!q) { el.style.opacity = '0'; continue; }
      const v2 = vis(q); const bx = q[0] / pr, by = q[1] / pr;
      if (stem > 16) { ctx.save(); ctx.globalAlpha = v2 ? 0.9 : 0.4; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * pr; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0], q[1] - (stem - 16) * pr); ctx.stroke(); ctx.beginPath(); ctx.arc(q[0], q[1], 2.6 * pr, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore(); }
      this._pin[p.id] = { l: bx, t: by - stem }; el.style.left = bx.toFixed(1) + 'px'; el.style.top = (by - stem).toFixed(1) + 'px'; el.style.opacity = v2 ? '1' : '0.55';
      el.classList.toggle('flip', bx > cssW * 0.64); }
    const sel = this.st.sel && this._pin[this.st.sel];
    if (sel && !this.popEl.hidden) { const left = sel.l > cssW * 0.55; this.popEl.classList.toggle('l', left); this.popEl.classList.toggle('r', !left);
      this.popEl.style.left = (left ? sel.l - 26 : sel.l + 26).toFixed(1) + 'px'; this.popEl.style.top = clamp(sel.t - 30, 8, cssH - 190).toFixed(1) + 'px'; }
  }

  /* ----- 2D: tampak atas ----- */
  draw2d() {
    const sz = this.sizeCanvas(); if (!sz) return; const { cssW, cssH, pr, W, H, ctx } = sz; const w = this.w, d = this.data, z = d.zone;
    const rot = this.st.rot2d, cb = Math.cos(rot), sb = Math.sin(rot);
    const k = this.st.zoom2d * Math.min(2.6 * pr, (W * 0.78) / (2 * w.rad), (H - 150 * pr) / (2 * w.rad));
    const VX = W / 2, VY = H * 0.52;
    const pj = (x, y) => { const X = x - w.cx, Y = y - w.cy; return [VX + (X * cb - Y * sb) * k, VY + (X * sb + Y * cb) * k, 0]; };
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgb(214,219,222)'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.setTransform(k * cb, k * sb, -k * sb, k * cb, VX - (k * cb * w.cx - k * sb * w.cy), VY - (k * sb * w.cx + k * cb * w.cy)); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(w.tex(), w.x0, w.y0, 2 * w.E, 2 * w.E); ctx.restore();
    const path = (fn) => { ctx.beginPath(); fn(); };
    if (z.sector) { ctx.save(); path(() => { const c0 = pj(w.S.x, w.S.y); ctx.moveTo(c0[0], c0[1]); for (let a = 112.5; a <= 157.5; a += 4.5) { const th = (a - 90) * Math.PI / 180; const q = pj(w.S.x + 260 * Math.cos(th), w.S.y + 260 * Math.sin(th)); ctx.lineTo(q[0], q[1]); } ctx.closePath(); });
      ctx.fillStyle = 'rgba(255,90,78,0.1)'; ctx.fill(); ctx.setLineDash([6 * pr, 5 * pr]); ctx.lineWidth = 1.5 * pr; ctx.strokeStyle = 'rgba(255,128,119,0.8)'; ctx.stroke(); ctx.restore(); }
    for (const r of z.circles) { const c0 = pj(w.S.x, w.S.y); ctx.beginPath(); ctx.arc(c0[0], c0[1], r * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,75,62,0.2)'; ctx.fill(); ctx.lineWidth = 2 * pr; ctx.strokeStyle = '#FF7A70'; ctx.stroke(); }
    this.atmos(ctx, W, H, H * 0.05);
    this.overlays(ctx, pr, (q) => pj(q.x, q.y), () => true, null, cssW, cssH, (p) => pj(p.x, p.y), 8);
    this.needle.style.transform = 'rotate(' + (rot * 180 / Math.PI).toFixed(1) + 'deg)';
  }
}

export const kmTeks = kmFmt;
