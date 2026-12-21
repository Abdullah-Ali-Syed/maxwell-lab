// Module 04: interactive 2D TMz FDTD sandbox.
import { el, md, slider, select, segmented, button, fitCanvas, loop, PageModule, COLORS } from '../ui';
import { Fdtd2D, PML_CELLS, COURANT, Source } from '../physics/fdtd2d';

const NX = 300, NY = 180;
type Tool = 'dielectric' | 'lossy' | 'pec' | 'erase' | 'source';
type View = 'Ez' | 'I' | 'H';

// --- colour maps ---
const LUT_D = new Uint8ClampedArray(512 * 3); // diverging, index 0..511 ↔ −1..1
const LUT_S = new Uint8ClampedArray(256 * 3); // sequential
(() => {
  const bg = [7, 9, 16], pos = [255, 181, 71], neg = [76, 201, 240];
  for (let i = 0; i < 512; i++) {
    const u = (i - 255.5) / 255.5;
    const c = u >= 0 ? pos : neg;
    const a = Math.pow(Math.abs(u), 0.85);
    for (let k = 0; k < 3; k++) LUT_D[i * 3 + k] = bg[k] + (c[k] - bg[k]) * a + (u > 0.85 || u < -0.85 ? (255 - c[k]) * (Math.abs(u) - 0.85) * 2 : 0);
  }
  const stops: [number, number[]][] = [[0, [7, 9, 16]], [0.25, [60, 30, 110]], [0.5, [167, 60, 140]], [0.75, [255, 140, 60]], [1, [255, 245, 200]]];
  for (let i = 0; i < 256; i++) {
    const u = i / 255;
    let s = 0; while (s < stops.length - 2 && u > stops[s + 1][0]) s++;
    const [u0, c0] = stops[s], [u1, c1] = stops[s + 1];
    const t = (u - u0) / (u1 - u0);
    for (let k = 0; k < 3; k++) LUT_S[i * 3 + k] = c0[k] + (c1[k] - c0[k]) * t;
  }
})();

interface Preset { name: string; lambda?: number; view?: View; build(s: Fdtd2D): void; note: string }
const disc = (s: Fdtd2D, cx: number, cy: number, r: number, er: number, tand = 0, pec = false) => {
  for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++)
    if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) s.setCell(i, j, er, tand, pec);
};
const rect = (s: Fdtd2D, x0: number, y0: number, x1: number, y1: number, er: number, tand = 0, pec = false) => {
  for (let j = Math.round(y0); j < y1; j++) for (let i = Math.round(x0); i < x1; i++) s.setCell(i, j, er, tand, pec);
};
const beam = (s: Fdtd2D, x: number, y: number, angle = 0, width?: number): Source => ({ kind: 'beam', x, y, angle, width: width ?? 2.2 * s.lambda });

export const PRESETS: Preset[] = [
  { name: 'Point source in free space', build: (s) => { s.sources = [{ kind: 'point', x: NX / 2, y: NY / 2 }]; },
    note: 'A cylindrical wave from a line source (Ez out of the page). The PML absorbs it at the edges with almost no reflection.' },
  { name: 'Single-slit diffraction', build: (s) => {
      const L = s.lambda, g = 1.5 * L;
      rect(s, 110, 0, 113, NY / 2 - g / 2, 1, 0, true); rect(s, 110, NY / 2 + g / 2, 113, NY, 1, 0, true);
      s.sources = [beam(s, PML_CELLS + 6, NY / 2, 0, 4 * L)];
    }, note: 'A 1.5λ slit in a PEC screen. Past the slit the wave spreads into a diffraction pattern.' },
  { name: 'Double-slit interference', view: 'I', build: (s) => {
      const L = s.lambda, g = Math.max(4, 0.5 * L), d = 2.5 * L;
      rect(s, 100, 0, 103, NY / 2 - d / 2 - g / 2, 1, 0, true);
      rect(s, 100, NY / 2 - d / 2 + g / 2, 103, NY / 2 + d / 2 - g / 2, 1, 0, true);
      rect(s, 100, NY / 2 + d / 2 + g / 2, 103, NY, 1, 0, true);
      s.sources = [beam(s, PML_CELLS + 6, NY / 2, 0, 4 * L)];
    }, note: 'Young’s experiment. In time-averaged intensity view the fringes fan out at angles sin θₘ = mλ/d, with d = 2.5λ.' },
  { name: 'Refraction (Snell’s law)', build: (s) => {
      rect(s, 140, 0, NX, NY, 4);
      s.sources = [beam(s, PML_CELLS + 8, Math.round(NY * 0.3), 30, 1.3 * s.lambda)];
    }, note: 'A beam at 30° enters εr = 4 (n = 2). Snell gives θt = asin(sin30°/2) ≈ 14.5°, and the wavelength halves.' },
  { name: 'Total internal reflection', build: (s) => {
      // glass (n = 2) fills the top; the beam strikes the horizontal interface at 55° from the normal
      rect(s, 0, 0, NX, 100, 4);
      s.sources = [beam(s, PML_CELLS + 8, 50, 35, 0.8 * s.lambda)];
    }, note: 'Inside glass (n = 2) a beam meets the glass–air interface at 55°, beyond the 30° critical angle. All of it reflects; only an evanescent field, decaying within a fraction of a wavelength, reaches into the air below.' },
  { name: 'Lossy slab (skin depth)', build: (s) => {
      rect(s, 150, 0, 195, NY, 2, 0.6);
      s.sources = [beam(s, PML_CELLS + 6, NY / 2, 0, 3 * s.lambda)];
    }, note: 'A slab with εr = 2 and tanδ = 0.6. Part of the wave reflects, the rest decays as e^(−αz) inside, and a weak wave exits.' },
  { name: 'Parallel-plate waveguide', build: (s) => {
      const a = 1.4 * s.lambda;
      rect(s, 60, NY / 2 - a / 2 - 2, NX - 40, NY / 2 - a / 2, 1, 0, true);
      rect(s, 60, NY / 2 + a / 2, NX - 40, NY / 2 + a / 2 + 2, 1, 0, true);
      s.sources = [{ kind: 'point', x: 75, y: Math.round(NY / 2 - a / 5) }];
    }, note: 'Plate spacing a = 1.4λ, so TE₁ (cutoff a > λ/2) and TE₂ (a > λ) both propagate. They travel at different phase velocities, so the pattern beats.' },
  { name: 'Dielectric slab waveguide', build: (s) => {
      const t = 0.6 * s.lambda;
      rect(s, 30, NY / 2 - t / 2, NX, NY / 2 + t / 2, 4);
      s.sources = [{ kind: 'point', x: 50, y: NY / 2 }];
    }, note: 'A high-index core (εr = 4) guides light by total internal reflection, the same principle as optical fibre. Rays outside the acceptance cone radiate away.' },
  { name: 'Ball lens focusing', view: 'I', build: (s) => {
      disc(s, 110, NY / 2, 2.2 * s.lambda, 2.5);
      s.sources = [beam(s, PML_CELLS + 6, NY / 2, 0, 3 * s.lambda)];
    }, note: 'A dielectric cylinder (n ≈ 1.58) brings a plane wave to a focus near its back surface. The intensity view shows the hotspot.' },
  { name: 'Photonic-crystal waveguide', lambda: 32, build: (s) => {
      const a = 0.37 * s.lambda, r = 0.2 * a;
      const cy = NY / 2;
      for (let x = 70; x < NX - PML_CELLS - 4; x += a) for (let k = -12; k <= 12; k++) {
        if (k === 0) continue;
        const y = cy + k * a;
        if (y < PML_CELLS + r || y > NY - PML_CELLS - r) continue;
        disc(s, x, y, r, 8.9);
      }
      s.sources = [{ kind: 'point', x: 60, y: cy }];
    }, note: 'A square lattice of rods (εr = 8.9, r = 0.2a) has a TM band gap near a/λ ≈ 0.30–0.44 (here 0.37). Removing one row makes a line defect, and light is confined to it because the crystal forbids propagation at this frequency.' },
];

const fdtd: PageModule = {
  mount(root) {
    const sim = new Fdtd2D(NX, NY);
    let tool: Tool = 'dielectric';
    let view: View = 'Ez';
    let playing = true;
    let brush = 5, er = 4, tand = 0.5;
    let srcKind: 'point' | 'pulse' | 'beam' = 'point';
    let beamAngle = 0;
    let stepsPerFrame = 6;
    let gain = 1;
    let ref = 1e-3; // auto-normalisation level (EMA of the 97th-percentile magnitude)
    const samp = new Float32Array(1200);
    const avg = new Float32Array(NX * NY);

    const canvas = el('canvas');
    const hud = el('div', { class: 'hud' });
    const stage = el('div', { class: 'stage' }, canvas, hud, el('div', { class: 'hint' }, 'click & drag to paint · choose “Source” to place emitters'));
    const noteEl = el('div', { class: 'callout' });

    const off = document.createElement('canvas'); off.width = NX; off.height = NY;
    const octx = off.getContext('2d')!;
    const img = octx.createImageData(NX, NY);

    // ---- controls ----
    const toolSeg = segmented<Tool>([
      { value: 'dielectric', label: 'Dielectric' }, { value: 'lossy', label: 'Lossy' }, { value: 'pec', label: 'Conductor' },
      { value: 'erase', label: 'Erase' }, { value: 'source', label: 'Source' },
    ], tool, (v) => { tool = v; syncTool(); });
    const sEr = slider({ label: 'Paint $\\varepsilon_r$', min: 1, max: 12, value: er, step: 0.1, format: (v) => v.toFixed(1), onInput: (v) => (er = v) });
    const sTd = slider({ label: 'Paint loss tangent $\\sigma/\\omega\\varepsilon$', min: 0.02, max: 20, value: tand, log: true, format: (v) => v.toPrecision(2), onInput: (v) => (tand = v) });
    const sBrush = slider({ label: 'Brush radius (cells)', min: 1, max: 14, value: brush, step: 1, format: (v) => String(v), onInput: (v) => (brush = v) });
    const srcSel = segmented([{ value: 'point', label: 'CW point' }, { value: 'pulse', label: 'Pulse' }, { value: 'beam', label: 'Gaussian beam' }], srcKind, (v) => { srcKind = v as typeof srcKind; syncTool(); });
    const sAng = slider({ label: 'Beam angle', min: -60, max: 60, value: 0, step: 1, format: (v) => `${v}°`, onInput: (v) => (beamAngle = v) });
    const srcBox = el('div', { class: 'controls' }, srcSel.root, sAng.root, button('Clear sources', () => { sim.sources = []; }));
    const paintBox = el('div', { class: 'controls' }, sEr.root, sTd.root, sBrush.root);
    const syncTool = () => {
      paintBox.style.display = tool === 'source' ? 'none' : '';
      srcBox.style.display = tool === 'source' ? '' : 'none';
      sTd.root.style.display = tool === 'lossy' ? '' : 'none';
      sEr.root.style.display = tool === 'dielectric' || tool === 'lossy' ? '' : 'none';
      sAng.root.style.display = srcKind === 'beam' ? '' : 'none';
    };

    const sLam = slider({ label: 'Cells per free-space wavelength', min: 12, max: 40, value: sim.lambda, step: 1, format: (v) => String(v), onInput: (v) => { sim.lambda = v; sim.dirty = true; } });
    const sSpeed = slider({ label: 'Steps per frame', min: 1, max: 12, value: stepsPerFrame, step: 1, format: (v) => String(v), onInput: (v) => (stepsPerFrame = v) });
    const sGain = slider({ label: 'Display gain (auto-normalised)', min: 0.2, max: 8, value: gain, log: true, format: (v) => v.toFixed(1) + '×', onInput: (v) => (gain = v) });
    const viewSeg = segmented<View>([{ value: 'Ez', label: '$E_z$' }, { value: 'I', label: '$\\langle E_z^2\\rangle$' }, { value: 'H', label: '$|\\mathbf{H}|$' }], view, (v) => { view = v; avg.fill(0); });
    const playBtn = button('Pause', () => { playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play'; }, 'primary');

    const presetSel = select('Scenario', PRESETS.map((p, i) => ({ value: String(i), label: p.name })), '0', (v) => loadPreset(Number(v)));
    const loadPreset = (i: number) => {
      const p = PRESETS[i];
      sim.clearMaterials(); sim.clearFields(); avg.fill(0);
      sim.lambda = p.lambda ?? 20; sLam.set(sim.lambda); sim.dirty = true;
      p.build(sim);
      view = p.view ?? 'Ez'; viewSeg.set(view);
      noteEl.innerHTML = md(`<span class="title">${p.name}</span>${p.note}`);
    };

    root.append(
      el('header', { class: 'page-head' },
        el('div', { class: 'kicker' }, 'Module 04'),
        el('h1', {}, 'FDTD sandbox'),
        el('p', { class: 'lede', html: md('This is a full-wave solver for Maxwell’s two curl equations on a staggered Yee grid, running live in your browser. Nothing in the scenarios is scripted: diffraction, refraction, total internal reflection and guided modes all come out of the numerics. Paint materials and see what happens.') }),
      ),
      el('div', { class: 'toolbar' }, presetSel.root, viewSeg.root, playBtn, button('Step', () => { sim.step(1); }), button('Reset fields', () => { sim.clearFields(); avg.fill(0); }), button('Clear all', () => { sim.clearMaterials(); sim.clearFields(); sim.sources = []; avg.fill(0); })),
      el('div', { class: 'grid2' },
        el('div', {}, stage,
          el('div', { style: 'margin-top:10px' }, el('div', { class: 'colorbar' }), el('div', { class: 'colorbar-labels' }, el('span', {}, '−Ez'), el('span', {}, '0'), el('span', {}, '+Ez'))),
          noteEl),
        el('div', { class: 'panel' },
          el('div', { class: 'card controls tools' }, el('h3', {}, 'Tool'), toolSeg.root, paintBox, srcBox),
          el('div', { class: 'card controls' }, el('h3', {}, 'Simulation'), sLam.root, sSpeed.root, sGain.root),
        ),
      ),
      el('div', { class: 'cols2', style: 'margin-top:18px' },
        el('div', { class: 'card', html: md(`<h3>The update equations (TMz)</h3>
          $$H_x^{n+\\frac12}=H_x^{n-\\frac12}-\\frac{\\Delta t}{\\mu\\Delta y}\\left(E_z|_{j+1}-E_z|_j\\right)$$
          $$H_y^{n+\\frac12}=H_y^{n-\\frac12}+\\frac{\\Delta t}{\\mu\\Delta x}\\left(E_z|_{i+1}-E_z|_i\\right)$$
          $$E_z^{n+1}=C_a E_z^{n}+C_b\\left[\\frac{\\Delta H_y}{\\Delta x}-\\frac{\\Delta H_x}{\\Delta y}\\right]$$
          $$C_a=\\frac{1-\\frac{\\sigma\\Delta t}{2\\varepsilon}}{1+\\frac{\\sigma\\Delta t}{2\\varepsilon}}$$
          <p class="note">E and H are staggered by half a cell in space and half a step in time (leapfrog), which makes the scheme second-order accurate. Loss uses a semi-implicit average of $\\sigma E$, so it stays stable at any conductivity.</p>`) }),
        el('div', { class: 'card', html: md(`<h3>Numerical details</h3><ul class="note" style="padding-left:18px;margin:0">
          <li>Grid ${NX} × ${NY}, normalised so $c_0=\\varepsilon_0=\\mu_0=\\Delta x=1$.</li>
          <li>Courant number $S=c\\Delta t/\\Delta x=${COURANT}$; the 2D stability limit is $1/\\sqrt{2}\\approx0.707$.</li>
          <li>Berenger split-field PML, ${PML_CELLS} cells thick, cubic grading, $\\sigma_{max}=0.8(m+1)/\\eta\\Delta x$, with matched magnetic loss $\\sigma^*/\\mu=\\sigma/\\varepsilon$ (the dimmed border).</li>
          <li>Loss is stored as a loss tangent at the source frequency: $\\sigma=\\tan\\delta\\cdot\\omega\\varepsilon$.</li>
          <li><b>Polarisation:</b> TMz has E normal to the plane of incidence (s/TE in optics). That is why the refraction scenario shows no Brewster angle.</li>
          <li>Below about 10 cells per wavelength, numerical dispersion becomes visible. The <a href="#/validation">validation page</a> measures it.</li></ul>`) }),
      ),
    );
    syncTool();
    loadPreset(0);

    // ---- painting ----
    const h = fitCanvas(canvas);
    let painting = false;
    const toGrid = (e: PointerEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [Math.floor(((e.clientX - r.left) / r.width) * NX), Math.floor(((e.clientY - r.top) / r.height) * NY)];
    };
    const paint = (i: number, j: number) => {
      if (tool === 'erase') disc(sim, i, j, brush, 1, 0, false);
      else if (tool === 'pec') disc(sim, i, j, brush, 1, 0, true);
      else if (tool === 'dielectric') disc(sim, i, j, brush, er, 0, false);
      else if (tool === 'lossy') disc(sim, i, j, brush, er, tand, false);
    };
    canvas.addEventListener('pointerdown', (e) => {
      const [i, j] = toGrid(e);
      if (tool === 'source') {
        if (srcKind === 'beam') sim.sources.push({ kind: 'beam', x: i, y: j, angle: beamAngle, width: 2 * sim.lambda });
        else sim.sources.push({ kind: srcKind, x: i, y: j, t0: sim.n * sim.dt });
        return;
      }
      painting = true; canvas.setPointerCapture(e.pointerId); paint(i, j);
    });
    canvas.addEventListener('pointermove', (e) => { if (painting) { const [i, j] = toGrid(e); paint(i, j); } });
    canvas.addEventListener('pointerup', () => (painting = false));

    // ---- render loop ----
    let sps = 0, acc = 0, accSteps = 0, stepMs = 1;
    const stop = loop((dt) => {
      if (playing) {
        // keep the solver inside a ~12 ms/frame budget so slower machines stay responsive
        const n = Math.max(1, Math.min(stepsPerFrame, Math.floor(12 / stepMs)));
        const t0 = performance.now();
        sim.step(n);
        stepMs = stepMs * 0.9 + 0.1 * ((performance.now() - t0) / n);
        accSteps += n;
      }
      acc += dt; if (acc > 0.5) { sps = accSteps / acc; acc = 0; accSteps = 0; }
      const d = img.data;
      const { Ez, Hx, Hy, epsr, sigma, pec } = sim;
      const wAvg = Math.min(1, (stepsPerFrame * COURANT) / sim.lambda / 2);
      if (view === 'I' && playing) for (let k = 0; k < NX * NY; k++) avg[k] += (Ez[k] * Ez[k] - avg[k]) * wAvg;
      const mag = (k: number) => (view === 'Ez' ? Math.abs(Ez[k]) : view === 'I' ? Math.sqrt(2 * avg[k]) : Math.hypot(Hx[k], Hy[k]));
      // robust auto-scale: 97th percentile of |field| over the interior
      for (let q = 0; q < samp.length; q++) {
        const i = PML_CELLS + Math.floor(Math.random() * (NX - 2 * PML_CELLS)), j = PML_CELLS + Math.floor(Math.random() * (NY - 2 * PML_CELLS));
        samp[q] = mag(j * NX + i);
      }
      samp.sort();
      const p97 = samp[Math.floor(samp.length * 0.97)];
      ref = ref * 0.9 + 0.1 * Math.max(p97, 1e-6);
      const sc = (gain * 0.9) / ref;
      for (let k = 0; k < NX * NY; k++) {
        let r: number, g: number, b: number;
        if (view === 'Ez') {
          const v = Math.tanh(Ez[k] * sc);
          const li = Math.max(0, Math.min(511, Math.round((v + 1) * 255.5))) * 3;
          r = LUT_D[li]; g = LUT_D[li + 1]; b = LUT_D[li + 2];
        } else {
          const li = Math.min(255, Math.round(Math.tanh(mag(k) * sc * 0.8) * 255)) * 3;
          r = LUT_S[li]; g = LUT_S[li + 1]; b = LUT_S[li + 2];
        }
        if (pec[k]) { r = 150; g = 156; b = 172; }
        else if (sigma[k] > 0) { const a = Math.min(0.55, 0.18 + 0.12 * Math.log10(1 + sigma[k] * 10)); r += (180 - r) * a; g += (90 - g) * a; b += (230 - b) * a; }
        else if (epsr[k] > 1) { const a = Math.min(0.3, 0.05 + 0.025 * (epsr[k] - 1)); r += (120 - r) * a; g += (150 - g) * a; b += (210 - b) * a; }
        const o = k * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      const { ctx, w, h: H } = h;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, 0, 0, w, H);
      // PML border
      const px = (PML_CELLS / NX) * w, py = (PML_CELLS / NY) * H;
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, 0, w, py); ctx.fillRect(0, H - py, w, py); ctx.fillRect(0, py, px, H - 2 * py); ctx.fillRect(w - px, py, px, H - 2 * py);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.setLineDash([4, 4]); ctx.strokeRect(px, py, w - 2 * px, H - 2 * py); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.font = '10px ui-monospace, monospace'; ctx.fillText('PML', w - px + 2, H - 4);
      // sources
      const sx = w / NX, sy = H / NY;
      for (const s of sim.sources) {
        ctx.strokeStyle = COLORS.good; ctx.lineWidth = 2;
        if (s.kind === 'beam') {
          const wd = s.width ?? 40, th = ((s.angle ?? 0) * Math.PI) / 180;
          ctx.beginPath(); ctx.moveTo((s.x + 0.5) * sx, (s.y - wd) * sy); ctx.lineTo((s.x + 0.5) * sx, (s.y + wd) * sy); ctx.stroke();
          ctx.fillStyle = COLORS.good; ctx.beginPath();
          const ax = (s.x + 0.5) * sx, ay = (s.y + 0.5) * sy;
          ctx.moveTo(ax, ay); ctx.lineTo(ax + 22 * Math.cos(th), ay + 22 * Math.sin(th)); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc((s.x + 0.5) * sx, (s.y + 0.5) * sy, 5, 0, 7); ctx.stroke();
          if (s.kind === 'pulse') { ctx.beginPath(); ctx.arc((s.x + 0.5) * sx, (s.y + 0.5) * sy, 9, 0, 7); ctx.stroke(); }
        }
        ctx.lineWidth = 1;
      }
      hud.innerHTML = `t = <b>${sim.periods.toFixed(1)}</b> periods · Δx = λ₀/<b>${sim.lambda}</b> · S = <b>${COURANT}</b><br>${NX}×${NY} cells · <b>${Math.round(sps)}</b> steps/s`;
    });
    return () => { stop(); h.dispose(); };
  },
};
export default fdtd;
