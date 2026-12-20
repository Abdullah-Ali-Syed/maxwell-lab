// Module 05: α, β, δ and η over frequency for real materials, with asymptotes.
import { el, md, slider, select, readout, PageModule, COLORS } from '../ui';
import { Plot } from '../plot';
import {
  MATERIALS, Medium, propagation, goodConductorAlpha, goodDielectricAlpha, losslessBeta, EPS0, cabs, carg, si, sci,
} from '../physics/em';

const F0 = 1e3, F1 = 1e12, NPTS = 400;
const freqs = Array.from({ length: NPTS }, (_, i) => F0 * Math.pow(F1 / F0, i / (NPTS - 1)));
const fmtF = (v: number) => si(v, 'Hz', 2).replace('.0 ', ' ');
const fmtL = (v: number) => si(v, 'm', 2);

const lossy: PageModule = {
  mount(root) {
    const m: Medium = { ...MATERIALS[7] }; // seawater
    let f = 1e6, thick = 35e-6;
    let note = MATERIALS[7].note ?? '';

    const c1 = el('canvas'), c2 = el('canvas'), c3 = el('canvas');
    const p1 = new Plot(c1, { xlabel: 'frequency', ylabel: 'α (Np/m), β (rad/m)', xlog: true, ylog: true, xfmt: fmtF, hoverFmt: (x, ys) => `${si(x, 'Hz')}\n` + ys.filter((y) => isFinite(y.y)).map((y) => `${y.name}: ${sci(y.y)}`).join('\n') });
    const p2 = new Plot(c2, { xlabel: 'frequency', ylabel: 'skin depth δ', xlog: true, ylog: true, xfmt: fmtF, yfmt: fmtL, hoverFmt: (x, ys) => `${si(x, 'Hz')}\n` + ys.map((y) => `${y.name}: ${si(y.y, 'm')}`).join('\n') });
    const p3 = new Plot(c3, { xlabel: 'frequency', ylabel: 'θη (deg)', xlog: true, xfmt: fmtF, yrange: [0, 50], hoverFmt: (x, ys) => `${si(x, 'Hz')}\n` + ys.map((y) => `${y.name}: ${y.y.toFixed(2)}°`).join('\n') });

    const SIG_MIN = 1e-6;
    const sE = slider({ label: '$\\varepsilon_r$', min: 1, max: 100, value: m.epsr, log: true, format: (v) => v.toPrecision(3), onInput: (v) => { m.epsr = v; custom(); } });
    const sM = slider({ label: '$\\mu_r$', min: 1, max: 1000, value: m.mur, log: true, format: (v) => v.toPrecision(3), onInput: (v) => { m.mur = v; custom(); } });
    const sS = slider({ label: '$\\sigma$', min: SIG_MIN, max: 1e8, value: m.sigma, log: true, format: (v) => (v <= SIG_MIN * 1.001 ? '≈ 0 S/m' : `${sci(v)} S/m`), onInput: (v) => { m.sigma = v <= SIG_MIN * 1.001 ? 0 : v; custom(); } });
    const sT = slider({ label: 'Dielectric $\\tan\\delta$', min: 1e-5, max: 1, value: Math.max(1e-5, m.tand ?? 1e-5), log: true, format: (v) => (v <= 1.001e-5 ? '≈ 0' : v.toPrecision(2)), onInput: (v) => { m.tand = v <= 1.001e-5 ? 0 : v; custom(); } });
    const sF = slider({ label: 'Evaluate at $f$', min: F0, max: F1, value: f, log: true, format: (v) => si(v, 'Hz'), onInput: (v) => { f = v; calc(); } });
    const sD = slider({ label: 'Thickness $d$', min: 1e-7, max: 10, value: thick, log: true, format: (v) => si(v, 'm'), onInput: (v) => { thick = v; calc(); } });
    const mat = select('Material', [{ value: 'custom', label: 'Custom' }, ...MATERIALS.map((x, i) => ({ value: String(i), label: x.name }))], '7', (v) => {
      if (v === 'custom') return;
      const p = MATERIALS[Number(v)];
      Object.assign(m, { epsr: p.epsr, mur: p.mur, sigma: p.sigma, tand: p.tand ?? 0 });
      note = p.note ?? '';
      sE.set(m.epsr); sM.set(m.mur); sS.set(Math.max(SIG_MIN, m.sigma)); sT.set(Math.max(1e-5, m.tand ?? 0));
      redraw();
    });
    const custom = () => { mat.set('custom'); note = ''; redraw(); };
    const calcOut = el('div');
    const noteEl = el('div');

    root.append(
      el('header', { class: 'page-head' },
        el('div', { class: 'kicker' }, 'Module 05'),
        el('h1', {}, 'Lossy media explorer'),
        el('p', { class: 'lede', html: md('Whether a material behaves as a conductor or a dielectric depends on the loss tangent $\\sigma/\\omega\\varepsilon$, so it depends on frequency. Seawater is a conductor at 1 MHz and much closer to a lossy dielectric at 10 GHz. The plots show the exact $\\alpha$ and $\\beta$ (solid) against the textbook approximations (dashed), so you can see where each approximation stops being valid.') }),
      ),
      el('div', { class: 'grid2 wide-side' },
        el('div', {},
          el('div', { class: 'stage plot' }, c1),
          el('p', { class: 'note', style: 'margin-top:8px', html: md('Shaded: the conductor regime, $\\sigma/\\omega\\varepsilon > 1$. The dashed purple line marks the crossover frequency $f_t = \\sigma/2\\pi\\varepsilon$. A pure $\\tan\\delta$ loss model has the same loss tangent at every frequency, so it has no crossover.') }),
        ),
        el('div', { class: 'panel' },
          el('div', { class: 'card controls' }, mat.root, sE.root, sM.root, sS.root, sT.root, noteEl),
          el('div', { class: 'card controls' }, el('h3', {}, 'Calculator'), sF.root, sD.root, calcOut),
        ),
      ),
      el('div', { class: 'cols2', style: 'margin-top:18px' },
        el('div', {}, el('h3', {}, 'Skin depth across materials'), el('div', { class: 'stage plot short' }, c2),
          el('p', { class: 'note', style: 'margin-top:8px', html: md('In a good conductor $\\delta \\approx 1/\\sqrt{\\pi f\\mu\\sigma}$, a line of slope −½ on log–log axes. Copper’s δ is about 66 µm at 1 MHz and 1.3 µm at 2.4 GHz: RF current flows in a skin thinner than a 1 oz (35 µm) PCB trace.') })),
        el('div', {}, el('h3', {}, 'Phase of the intrinsic impedance'), el('div', { class: 'stage plot short' }, c3),
          el('p', { class: 'note', style: 'margin-top:8px', html: md('$\\theta_\\eta$ goes from 0° (lossless, E and H in phase) to 45° (good conductor, $\\eta\\approx(1+j)\\sqrt{\\pi f\\mu/\\sigma}$). It is the phase lag of H behind E in the <a href="#/planewave">plane-wave lab</a>.') })),
      ),
      el('div', { class: 'callout warn', html: md('<span class="title">Model limits</span>These are constant-parameter models: $\\varepsilon_r$, $\\mu_r$ and $\\sigma$ do not change with frequency. Real materials are dispersive. Water has a Debye relaxation near 20 GHz, metals follow a Drude response into the THz range, and the μr of iron collapses well before microwave frequencies. Read curves far from a material’s reference frequency as the model’s answer, not the material’s.') }),
    );

    const calc = () => {
      const P = propagation(m, f);
      const absorption = 20 * Math.LOG10E * P.alpha * thick; // dB = 8.686 d/δ
      calcOut.replaceChildren(readout([
        ['Regime', `<span class="pill ${P.regime === 'good conductor' ? 'E' : P.regime === 'good dielectric' ? 'H' : 'acc'}">${P.regime}</span>`],
        ['Loss tangent', sci(P.lossTangent)],
        ['$\\alpha$', `${sci(P.alpha)} Np/m`],
        ['$\\beta$', `${sci(P.beta)} rad/m`],
        ['$\\delta$', si(P.delta, 'm')],
        ['$\\lambda$ in medium', si(P.lambda, 'm')],
        ['$\\eta$', `${si(cabs(P.eta), 'Ω')} ∠ ${((carg(P.eta) * 180) / Math.PI).toFixed(1)}°`],
        [`Loss through $d$ ($8.686\\,d/\\delta$)`, `${absorption < 1e4 ? absorption.toPrecision(3) : sci(absorption)} dB`],
      ]));
    };

    const redraw = () => {
      const a = freqs.map((F) => propagation(m, F).alpha);
      const b = freqs.map((F) => propagation(m, F).beta);
      const gc = freqs.map((F) => goodConductorAlpha(m, F));
      const gd = freqs.map((F) => goodDielectricAlpha(m, F));
      const bl = freqs.map((F) => losslessBeta(m, F));
      const series = [
        { name: 'α exact', x: freqs, y: a, color: COLORS.E, width: 2.5 },
        { name: 'β exact', x: freqs, y: b, color: COLORS.H, width: 2.5 },
        { name: 'α ≈ β ≈ √(πfμσ)  (good conductor)', x: freqs, y: gc, color: '#f87171', dash: [6, 5], width: 1.5 },
        { name: 'α ≈ (σ/2)√(μ/ε)  (good dielectric)', x: freqs, y: gd, color: '#4ade80', dash: [6, 5], width: 1.5 },
        { name: 'β ≈ ω√(με)  (lossless)', x: freqs, y: bl, color: '#9ca3af', dash: [2, 4], width: 1.5 },
      ].filter((s) => s.y.some((v) => v > 0));
      const ft = m.sigma > 0 && !(m.tand && m.tand > 0) ? m.sigma / (2 * Math.PI * m.epsr * EPS0) : NaN;
      const bands = [];
      const pmin = propagation(m, F1).lossTangent;
      if (isFinite(ft)) bands.push({ x0: F0, x1: Math.min(F1, ft), color: 'rgba(248,113,113,0.06)', label: 'conductor-like' });
      else if (pmin > 1) bands.push({ x0: F0, x1: F1, color: 'rgba(248,113,113,0.06)', label: 'conductor-like' });
      const ymin = Math.max(1e-8, Math.min(...a.filter((v) => v > 0), ...b) * 0.5);
      p1.opts.yrange = [ymin, Math.max(...b, ...a) * 2];
      p1.set(series, isFinite(ft) && ft > F0 && ft < F1 ? [{ x: ft, label: `f_t = ${si(ft, 'Hz')}` }] : [], bands);

      const cmp = [MATERIALS[13], MATERIALS[11], MATERIALS[10], MATERIALS[7], MATERIALS[5]];
      const palette = ['#ffb547', '#e5e7eb', '#a78bfa', '#4cc9f0', '#4ade80'];
      const s2 = cmp.map((M, i) => ({ name: M.name, x: freqs, y: freqs.map((F) => propagation(M, F).delta), color: palette[i], width: 2 }));
      if (mat.get() === 'custom' || !cmp.includes(MATERIALS[Number(mat.get())])) s2.push({ name: 'Selected', x: freqs, y: freqs.map((F) => propagation(m, F).delta), color: '#f87171', width: 2.5 });
      p2.opts.yrange = [1e-8, 1e4];
      p2.set(s2, [{ x: 2.4e9, label: '2.4 GHz', color: COLORS.dim }]);

      const s3 = [
        { name: 'Selected', x: freqs, y: freqs.map((F) => (carg(propagation(m, F).eta) * 180) / Math.PI), color: COLORS.accent, width: 2.5 },
        { name: 'Seawater', x: freqs, y: freqs.map((F) => (carg(propagation(MATERIALS[7], F).eta) * 180) / Math.PI), color: COLORS.H, width: 1.5, dash: [5, 4] },
      ];
      p3.set(s3, isFinite(ft) && ft > F0 && ft < F1 ? [{ x: ft, label: 'f_t' }] : []);
      noteEl.innerHTML = note ? `<div class="note">⚠ ${note}</div>` : '';
      calc();
    };
    redraw();
    return () => { p1.dispose(); p2.dispose(); p3.dispose(); };
  },
};
export default lossy;
