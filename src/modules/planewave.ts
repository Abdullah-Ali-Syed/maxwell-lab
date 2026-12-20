// Module 03: 3D uniform plane wave in an arbitrary medium, optionally incident from vacuum.
import { el, md, slider, select, segmented, button, fitCanvas, loop, readout, PageModule, COLORS } from '../ui';
import {
  MATERIALS, Medium, propagation, gammaFromVacuum, C0, ETA0, Complex, cx, cmul, cdiv, cadd, cabs, carg, si, sci,
} from '../physics/em';

type V3 = [number, number, number];

const planewave: PageModule = {
  mount(root) {
    const m: Medium = { epsr: 4, mur: 1, sigma: 0.05 };
    let f = 1e9;
    let mode: 'medium' | 'interface' = 'interface';
    let pol: 'linear' | 'circular' = 'linear';
    let playing = true;
    let yaw = -0.62, pitch = 0.32;
    let phase = 0;

    const canvas = el('canvas');
    const hud = el('div', { class: 'hud' });
    const stage = el('div', { class: 'stage' }, canvas, hud, el('div', { class: 'hint' }, 'drag to orbit'));
    const out = el('div');
    const regimeEl = el('div');

    const SIG_MIN = 1e-6;
    const sF = slider({ label: 'Frequency $f$', min: 1e6, max: 1e11, value: f, log: true, format: (v) => si(v, 'Hz'), onInput: (v) => { f = v; update(); } });
    const sE = slider({ label: 'Permittivity $\\varepsilon_r$', min: 1, max: 100, value: m.epsr, log: true, format: (v) => v.toPrecision(3), onInput: (v) => { m.epsr = v; m.tand = 0; mat.set('custom'); update(); } });
    const sM = slider({ label: 'Permeability $\\mu_r$', min: 1, max: 1000, value: m.mur, log: true, format: (v) => v.toPrecision(3), onInput: (v) => { m.mur = v; mat.set('custom'); update(); } });
    const sS = slider({ label: 'Conductivity $\\sigma$', min: SIG_MIN, max: 1e8, value: m.sigma, log: true, format: (v) => (v <= SIG_MIN * 1.001 ? '≈ 0 S/m' : `${sci(v)} S/m`), onInput: (v) => { m.sigma = v <= SIG_MIN * 1.001 ? 0 : v; m.tand = 0; mat.set('custom'); update(); } });
    const mat = select('Material', [{ value: 'custom', label: 'Custom' }, ...MATERIALS.map((x, i) => ({ value: String(i), label: x.name }))], 'custom', (v) => {
      if (v === 'custom') return;
      const p = MATERIALS[Number(v)];
      m.epsr = p.epsr; m.mur = p.mur; m.sigma = p.sigma; m.tand = p.tand ?? 0;
      sE.set(m.epsr); sM.set(m.mur); sS.set(Math.max(SIG_MIN, m.sigma));
      update();
    });
    const modeSeg = segmented([{ value: 'interface', label: 'Incident from vacuum' }, { value: 'medium', label: 'Unbounded medium' }], mode, (v) => { mode = v as typeof mode; update(); });
    const polSeg = segmented([{ value: 'linear', label: 'Linear' }, { value: 'circular', label: 'Circular' }], pol, (v) => { pol = v as typeof pol; });
    const playBtn = button('Pause', () => { playing = !playing; playBtn.textContent = playing ? 'Pause' : 'Play'; });
    const presets = el('div', { class: 'btnrow' },
      button('Lossless glass', () => preset(1e9, 4, 1, 0)),
      button('Seawater @ 1 MHz', () => preset(1e6, 81, 1, 4)),
      button('Seawater @ 10 GHz', () => preset(1e10, 81, 1, 4)),
      button('Copper @ 1 GHz', () => preset(1e9, 1, 1, 5.8e7)),
    );
    const preset = (F: number, er: number, mr: number, s: number) => {
      f = F; m.epsr = er; m.mur = mr; m.sigma = s; m.tand = 0;
      sF.set(f); sE.set(er); sM.set(mr); sS.set(Math.max(SIG_MIN, s)); mat.set('custom'); update();
    };

    root.append(
      el('header', { class: 'page-head' },
        el('div', { class: 'kicker' }, 'Module 03'),
        el('h1', {}, 'Plane-wave lab'),
        el('p', { class: 'lede', html: md('A uniform plane wave $\\mathbf{E}=\\hat{x}E_0e^{-\\gamma z}$, $\\mathbf{H}=\\hat{z}\\times\\mathbf{E}/\\eta$, drawn in 3D. Change the medium and watch the wave shorten, decay and fall out of phase. In <b>incident from vacuum</b> mode, the left half is the incident plus reflected standing wave and the right half is the transmitted wave, using the exact normal-incidence $\\Gamma$ and $\\tau=1+\\Gamma$.') }),
      ),
      el('div', { class: 'grid2 wide-side' },
        el('div', {},
          stage,
          el('div', { class: 'legend', style: 'margin-top:10px' },
            el('span', { class: 'swatch-E' }, 'E (x̂)'), el('span', { class: 'swatch-H' }, 'H (ŷ), scaled by an impedance'), el('span', { style: 'color:#a78bfa' }, 'envelope e^(−αz)'),
          ),
          el('div', { class: 'card', style: 'margin-top:14px' }, el('h3', {}, 'Try these'), presets),
        ),
        el('div', { class: 'panel' },
          el('div', { class: 'card controls' }, modeSeg.root, mat.root, sF.root, sE.root, sM.root, sS.root, el('div', { class: 'btnrow' }, polSeg.root, playBtn)),
          el('div', { class: 'card' }, regimeEl, out),
        ),
      ),
      el('div', { class: 'cols2', style: 'margin-top:18px' },
        el('div', { class: 'card', html: md(`<h3>What to look for</h3><ul class="note" style="padding-left:18px;margin:0">
          <li><b>Lossless:</b> E and H are in phase and $\\eta$ is real. Raising $\\varepsilon_r$ shortens $\\lambda$ by $\\sqrt{\\varepsilon_r}$ and lowers $\\eta$.</li>
          <li><b>Lossy:</b> H lags E by $\\theta_\\eta$, up to 45° in a good conductor. The envelope decays as $e^{-\\alpha z}$.</li>
          <li><b>Seawater:</b> at 1 MHz it acts as a conductor ($\\delta\\approx 25$ cm), which is why submarines use VLF. At 10 GHz the loss tangent is below 1 in this constant-σ model.</li>
          <li><b>Copper:</b> $|\\Gamma|\\to 1$ with a phase near 180°, so E almost cancels at the surface while H doubles. That surface H drives the skin-effect current.</li></ul>`) }),
        el('div', { class: 'card', html: md(`<h3>Equations used</h3>
          $$\\gamma=\\sqrt{j\\omega\\mu(\\sigma+j\\omega\\varepsilon)},\\quad \\eta=\\sqrt{\\frac{j\\omega\\mu}{\\sigma+j\\omega\\varepsilon}}$$
          $$\\Gamma=\\frac{\\eta-\\eta_0}{\\eta+\\eta_0},\\quad \\tau=1+\\Gamma$$
          <p class="note">Fields are drawn as $\\mathrm{Re}\\{\\tilde{\\mathbf{E}}(z)e^{j\\omega t}\\}$. In interface mode H is drawn as $\\eta_0\\mathbf{H}$; in medium mode as $|\\eta|\\mathbf{H}$, so both are on the same scale as E.</p>`) }),
      ),
    );

    let P = propagation(m, f);
    let G: Complex = cx(0);
    const update = () => {
      P = propagation(m, f);
      G = gammaFromVacuum(m, f);
      const tau = cadd(cx(1), G);
      const reg = P.regime;
      regimeEl.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b>Medium</b><span class="pill ${reg === 'good conductor' ? 'E' : reg === 'good dielectric' ? 'H' : 'acc'}">${reg}</span></div>`;
      const rows: [string, string][] = [
        ['Loss tangent $\\sigma/\\omega\\varepsilon$', sci(P.lossTangent)],
        ['Attenuation $\\alpha$', `${sci(P.alpha)} Np/m · ${sci(P.alphaDbPerM)} dB/m`],
        ['Phase constant $\\beta$', `${sci(P.beta)} rad/m`],
        ['Wavelength $\\lambda$', si(P.lambda, 'm')],
        ['Phase velocity $v_p$', `${sci(P.vp)} m/s (${(P.vp / C0).toPrecision(3)} c)`],
        ['Skin depth $\\delta=1/\\alpha$', si(P.delta, 'm')],
        ['$|\\eta|$', si(cabs(P.eta), 'Ω')],
        ['$\\theta_\\eta$ (H lags E by)', `${((carg(P.eta) * 180) / Math.PI).toFixed(2)}°`],
      ];
      if (mode === 'interface') {
        rows.push(['$|\\Gamma|$, $\\angle\\Gamma$', `${cabs(G).toFixed(4)}, ${((carg(G) * 180) / Math.PI).toFixed(1)}°`]);
        rows.push(['Reflected power $|\\Gamma|^2$', `${(cabs(G) ** 2 * 100).toFixed(2)} %`]);
        rows.push(['$|\\tau|$ (E at surface)', cabs(tau).toFixed(4)]);
      }
      out.replaceChildren(readout(rows));
    };
    update();

    // ---------- rendering ----------
    const h = fitCanvas(canvas);
    let dragging = false, lx = 0, ly = 0;
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      yaw += (e.clientX - lx) * 0.008; pitch = Math.max(-1.2, Math.min(1.2, pitch + (e.clientY - ly) * 0.006));
      lx = e.clientX; ly = e.clientY;
    });
    canvas.addEventListener('pointerup', () => (dragging = false));
    canvas.style.cursor = 'grab';

    const stop = loop((dt) => {
      if (playing) phase += dt * 2 * Math.PI * 0.45;
      const { ctx, w, h: H } = h;
      ctx.clearRect(0, 0, w, H);
      const S = Math.min(w * 0.46, H * 0.75);
      const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      // world: X = propagation (z), Y = up (E, x̂), Z = depth (H, ŷ)
      const proj = ([X, Y, Z]: V3): [number, number] => {
        const x1 = X * cyaw - Z * syaw, z1 = X * syaw + Z * cyaw;
        const y2 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp;
        const persp = 1 / (1 + z2 * 0.18);
        return [w / 2 + x1 * S * persp, H * 0.52 - y2 * S * persp];
      };
      const line = (a: V3, b: V3) => { const p = proj(a), q = proj(b); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); };

      // field model: returns complex phasors Ex, Ey, Hx, Hy (H scaled), and the envelope
      const k0 = (2 * Math.PI * f) / C0;
      const L1 = mode === 'interface' ? 1.5 * (C0 / f) : 0;
      const L2 = mode === 'interface' ? 1.5 * P.lambda : 3 * P.lambda;
      const tau = cadd(cx(1), G);
      const ex = cx(1), ey = pol === 'circular' ? cx(0, -1) : cx(0);
      const phasor = (u: number) => {
        // u ∈ [−1, 1] screen coordinate; map to z on two (possibly different) scales
        let e: Complex, hh: Complex, env: number;
        if (mode === 'interface' && u < 0) {
          const z = u * L1;
          const fw = cx(Math.cos(-k0 * z), Math.sin(-k0 * z)), bw = cx(Math.cos(k0 * z), Math.sin(k0 * z));
          e = cadd(fw, cmul(G, bw));
          hh = cadd(fw, cmul(cx(-G.re, -G.im), bw)); // η0·H
          env = NaN;
        } else {
          const z = mode === 'interface' ? u * L2 : ((u + 1) / 2) * L2;
          const a = Math.exp(-P.alpha * z);
          const pr = cx(a * Math.cos(-P.beta * z), a * Math.sin(-P.beta * z));
          if (mode === 'interface') { e = cmul(tau, pr); hh = cmul(cdiv(cx(ETA0), P.eta), e); env = cabs(tau) * a; }
          else { e = pr; hh = cmul(cdiv(cx(cabs(P.eta)), P.eta), pr); env = a; }
        }
        return { e, hh, env };
      };
      const re = (c: Complex) => c.re * Math.cos(phase) - c.im * Math.sin(phase);
      const amp = 0.42;

      // axes
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      line([-1.05, 0, 0], [1.08, 0, 0]);
      ctx.fillStyle = COLORS.dim; ctx.font = '12px ui-monospace, monospace';
      const tip = proj([1.12, 0, 0]); ctx.fillText('z', tip[0], tip[1]);
      const ex3 = proj([-1.05, 0.5, 0]); ctx.fillStyle = COLORS.E; ctx.fillText('x̂', ex3[0] - 4, ex3[1] - 4);
      ctx.strokeStyle = 'rgba(255,181,71,0.3)'; line([-1.05, 0, 0], [-1.05, 0.45, 0]);
      ctx.strokeStyle = 'rgba(76,201,240,0.3)'; line([-1.05, 0, 0], [-1.05, 0, 0.45]);
      const hy3 = proj([-1.05, 0, 0.5]); ctx.fillStyle = COLORS.H; ctx.fillText('ŷ', hy3[0], hy3[1]);

      if (mode === 'interface') {
        const c = [proj([0, -0.55, -0.55]), proj([0, 0.55, -0.55]), proj([0, 0.55, 0.55]), proj([0, -0.55, 0.55])];
        ctx.fillStyle = 'rgba(167,139,250,0.09)'; ctx.strokeStyle = 'rgba(167,139,250,0.45)';
        ctx.beginPath(); c.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = COLORS.dim;
        const a = proj([-0.55, -0.62, 0]), b = proj([0.55, -0.62, 0]);
        ctx.textAlign = 'center';
        ctx.fillText(`vacuum · ${si(L1, 'm')} shown`, a[0], a[1] + 16);
        ctx.fillText(`medium · ${si(L2, 'm')} shown`, b[0], b[1] + 16);
        ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = COLORS.dim; const b = proj([0, -0.62, 0]); ctx.textAlign = 'center';
        ctx.fillText(`${si(L2, 'm')} shown (3 λ)`, b[0], b[1] + 16); ctx.textAlign = 'left';
      }

      const N = 150;
      const pts: { u: number; E: V3; Hh: V3; env: number }[] = [];
      for (let i = 0; i <= N; i++) {
        const u = -1 + (2 * i) / N;
        const { e, hh, env } = phasor(u);
        // E = (ex x̂ + ey ŷ)·e ;  H ∝ ẑ×E = ex ŷ − ey x̂
        const Ex = re(cmul(ex, e)), Ey = re(cmul(ey, e));
        const Hx = -re(cmul(ey, hh)), Hy = re(cmul(ex, hh));
        pts.push({ u, E: [u, Ex * amp, Ey * amp], Hh: [u, Hx * amp, Hy * amp], env });
      }
      // envelope
      ctx.strokeStyle = 'rgba(167,139,250,0.65)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.2;
      for (const sgn of [1, -1]) {
        ctx.beginPath(); let pen = false;
        for (const p of pts) {
          if (!isFinite(p.env)) { pen = false; continue; }
          const q = proj([p.u, sgn * p.env * amp, 0]);
          pen ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); pen = true;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // stems
      for (let i = 0; i <= N; i += 3) {
        const p = pts[i];
        ctx.strokeStyle = 'rgba(76,201,240,0.35)'; line([p.u, 0, 0], [p.u, p.Hh[1], p.Hh[2]]);
        ctx.strokeStyle = 'rgba(255,181,71,0.45)'; line([p.u, 0, 0], [p.u, p.E[1], p.E[2]]);
      }
      const curve = (get: (p: (typeof pts)[0]) => V3, c: string) => {
        ctx.strokeStyle = c; ctx.lineWidth = 2.4; ctx.beginPath();
        pts.forEach((p, i) => { const q = proj(get(p)); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
        ctx.stroke(); ctx.lineWidth = 1;
      };
      curve((p) => p.Hh, COLORS.H);
      curve((p) => p.E, COLORS.E);

      hud.innerHTML = `f = <b>${si(f, 'Hz')}</b> · λ<sub>medium</sub> = <b>${si(P.lambda, 'm')}</b> · δ = <b>${si(P.delta, 'm')}</b><br>H drawn as <b>${mode === 'interface' ? 'η₀·H' : '|η|·H'}</b> · θ<sub>η</sub> = <b>${((carg(P.eta) * 180) / Math.PI).toFixed(1)}°</b>`;
    });
    return () => { stop(); h.dispose(); };
  },
};
export default planewave;
