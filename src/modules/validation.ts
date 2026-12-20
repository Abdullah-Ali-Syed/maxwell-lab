// Module 06: 1D FDTD vs closed-form α, β, Γ, plus a grid-convergence study.
import { el, md, slider, button, PageModule, COLORS } from '../ui';
import { Plot, Series } from '../plot';
import { EPS0, Medium, Complex, cabs, carg, si, sci } from '../physics/em';
import type { Run1DResult } from '../physics/fdtd1d';

const F = 1e9;
const pct = (num: number, ref: number) => (ref === 0 ? NaN : (Math.abs(num - ref) / Math.abs(ref)) * 100);
const errPill = (e: number) => (!isFinite(e) ? '<span class="pill">n/a</span>' : `<span class="pill ${e < 1 ? 'good' : e < 5 ? 'acc' : 'bad'}">${e < 0.01 ? e.toExponential(1) : e.toPrecision(2)} % error</span>`);

const validation: PageModule = {
  mount(root) {
    let epsr = 4, p = 1, n = 20;
    const worker = new Worker(new URL('../physics/worker.ts', import.meta.url), { type: 'module' });
    let reqId = 0;
    const medium = (): Medium => ({ epsr, mur: 1, sigma: p * 2 * Math.PI * F * epsr * EPS0 });

    const sE = slider({ label: '$\\varepsilon_r$', min: 1, max: 20, value: epsr, step: 0.1, format: (v) => v.toFixed(1), onInput: (v) => { epsr = v; schedule(); } });
    const sP = slider({ label: 'Loss tangent $\\sigma/\\omega\\varepsilon$ at 1 GHz', min: 1e-3, max: 100, value: p, log: true, format: (v) => (v <= 1.001e-3 ? '0 (lossless)' : v.toPrecision(3)), onInput: (v) => { p = v <= 1.001e-3 ? 0 : v; schedule(); } });
    const sN = slider({ label: 'Resolution: cells per shortest $\\lambda$', min: 6, max: 60, value: n, step: 1, format: (v) => String(v), onInput: (v) => { n = v; schedule(); } });
    const presets = el('div', { class: 'btnrow' },
      ...([['Lossless', 4, 0], ['Low loss', 4, 0.05], ['Quasi-conductor', 4, 1], ['Good conductor', 4, 100]] as [string, number, number][]).map(([label, e, lp]) =>
        button(label, () => { epsr = e; p = lp; sE.set(e); sP.set(Math.max(1e-3, lp)); schedule(); })),
    );
    const status = el('div', { class: 'note' });
    const metrics = el('div', { class: 'metrics' });
    const info = el('div', { class: 'note' });
    const c1 = el('canvas'), c2 = el('canvas'), c3 = el('canvas');
    const p1 = new Plot(c1, { xlabel: 'z (m), interface at 0', ylabel: '|E| (normalised)', ylog: true, xfmt: (v) => si(v, 'm', 2), hoverFmt: (x, ys) => `z = ${si(x, 'm')}\n` + ys.filter((y) => isFinite(y.y)).map((y) => `${y.name}: ${sci(y.y)}`).join('\n') });
    const p2 = new Plot(c2, { xlabel: 'z (m)', ylabel: 'Re{E} snapshot', xfmt: (v) => si(v, 'm', 2) });
    const p3 = new Plot(c3, { xlabel: 'cells per wavelength  N_λ', ylabel: 'relative error', xlog: true, ylog: true, xfmt: (v) => String(Math.round(v)), hoverFmt: (x, ys) => `N_λ ≈ ${x.toFixed(1)}\n` + ys.filter((y) => isFinite(y.y)).map((y) => `${y.name}: ${y.y.toExponential(2)}`).join('\n') });
    const sweepBtn = button('Run convergence sweep', () => sweep(), 'primary');
    const sweepStatus = el('span', { class: 'note' });

    root.append(
      el('header', { class: 'page-head' },
        el('div', { class: 'kicker' }, 'Module 06'),
        el('h1', {}, 'Does the simulation agree with the theory?'),
        el('p', { class: 'lede', html: md('A plane wave in vacuum hits a lossy half-space. A 1D Yee FDTD runs to steady state in SI units, and a single-bin DFT extracts the complex phasor $\\tilde E(z)$. From that, $\\alpha$ and $\\beta$ are least-squares fitted inside the medium and $\\Gamma$ from the standing wave in vacuum. Each is compared with the closed form $\\gamma=\\sqrt{j\\omega\\mu(\\sigma+j\\omega\\varepsilon)}$ and $\\Gamma=(\\eta-\\eta_0)/(\\eta+\\eta_0)$.') }),
      ),
      el('div', { class: 'grid2' },
        el('div', {},
          metrics,
          el('div', { class: 'stage plot' }, c1),
          el('div', { style: 'height:12px' }),
          el('div', { class: 'stage plot short' }, c2),
        ),
        el('div', { class: 'panel' },
          el('div', { class: 'card controls' }, el('h3', {}, 'Medium (f = 1 GHz)'), sE.root, sP.root, sN.root, presets, status),
          el('div', { class: 'card', html: md(`<h3>Method</h3><ul class="note" style="padding-left:18px;margin:0">
            <li>Grid: $\\Delta x=\\lambda_{min}/N_\\lambda$; $\\Delta t$ is rounded so that one period is an integer number of steps (Courant ≈ 0.5), which makes the single-bin DFT exact.</li>
            <li>Soft CW source with a raised-cosine ramp; graded matched absorbing layers at both ends.</li>
            <li>$\\alpha$: slope of $\\ln|\\tilde E|$. $\\beta$: slope of the unwrapped phase. The fit stops where $|\\tilde E|$ falls below $10^{-6}$ of its value at the interface.</li>
            <li>$\\Gamma$: two-wave least-squares fit $Ae^{-j\\tilde k z}+Be^{+j\\tilde k z}$ using the <b>discrete</b> Yee wavenumber $\\sin(\\tilde k\\Delta x/2)=S^{-1}\\sin(\\omega\\Delta t/2)$.</li></ul>`) }),
          info,
        ),
      ),
      el('h2', {}, 'Grid convergence'),
      el('p', { class: 'note', html: md('The Yee scheme uses central differences in space and time, so its error should fall as $O(\\Delta x^2)$: halve the cell size and the error drops by four. The sweep reruns the current medium at increasing resolution. The dashed line is a reference slope of −2.') }),
      el('div', { class: 'toolbar' }, sweepBtn, sweepStatus),
      el('div', { class: 'stage plot' }, c3),
    );

    let timer = 0;
    const schedule = () => { clearTimeout(timer); status.innerHTML = '<span class="spin"></span>running…'; timer = window.setTimeout(run, 120); };
    const run = () => { worker.postMessage({ type: 'run', id: ++reqId, medium: medium(), f: F, n }); };

    const sweepData: { n: number; ea: number; eb: number; eg: number }[] = [];
    let sweepId = -1;
    const sweep = () => {
      sweepData.length = 0;
      sweepId = ++reqId;
      sweepBtn.disabled = true;
      sweepStatus.innerHTML = '<span class="spin"></span>running 8 simulations…';
      worker.postMessage({ type: 'sweep', id: sweepId, medium: medium(), f: F, ns: [8, 11, 16, 22, 32, 45, 64, 90] });
    };
    const drawSweep = () => {
      const x = sweepData.map((d) => d.n);
      const series: Series[] = [
        { name: 'β error', x, y: sweepData.map((d) => d.eb), color: COLORS.H, points: true, line: true, width: 1.5 },
        { name: '|Γ| error', x, y: sweepData.map((d) => d.eg), color: COLORS.accent, points: true, line: true, width: 1.5 },
      ];
      if (sweepData.length && sweepData.every((d) => isFinite(d.ea) && d.ea > 0)) {
        series.push({ name: 'α error', x, y: sweepData.map((d) => d.ea), color: COLORS.E, points: true, line: true, width: 1.5 });
      }
      if (sweepData.length) {
        const ref = Math.max(sweepData[0].eb, isFinite(sweepData[0].ea) ? sweepData[0].ea : 0);
        series.push({ name: 'slope −2 reference', x: [8, 90], y: [ref * 2, ref * 2 * (8 / 90) ** 2], color: '#9ca3af', dash: [5, 5], width: 1 });
      }
      p3.set(series);
      if (sweepData.length >= 2) {
        const a = sweepData[0], b = sweepData[sweepData.length - 1];
        const order = Math.log(a.eb / b.eb) / Math.log(b.n / a.n);
        sweepStatus.innerHTML = md(`Observed order of accuracy (β): <b>${order.toFixed(2)}</b>; theory: 2.`);
      }
    };

    worker.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d.type === 'run' && d.id === reqId) show(d.r as Run1DResult, d.ms);
      if (d.type === 'sweep' && d.id === sweepId) {
        sweepData.push({
          n: d.n, ea: pct(d.alphaNum, d.alphaTrue) / 100, eb: pct(d.betaNum, d.betaTrue) / 100,
          eg: Math.abs(cabs(d.gammaNum) - cabs(d.gammaTrue)) / cabs(d.gammaTrue),
        });
        drawSweep();
      }
      if (d.type === 'sweepDone' && d.id === sweepId) { sweepBtn.disabled = false; drawSweep(); }
    };

    const show = (r: Run1DResult, ms: number) => {
      const card = (k: string, ana: string, num: string, err: number) =>
        `<div class="card metric"><div class="k">${md(k)}</div><div class="v">${num}</div><div class="e note">exact ${ana}</div><div style="margin-top:6px">${errPill(err)}</div></div>`;
      const gN: Complex = r.gammaNum, gT: Complex = r.gammaTrue;
      metrics.innerHTML =
        card('Attenuation $\\alpha$ (Np/m)', sci(r.alphaTrue, 5), sci(r.alphaNum, 5), r.alphaTrue === 0 ? NaN : pct(r.alphaNum, r.alphaTrue)) +
        card('Phase constant $\\beta$ (rad/m)', sci(r.betaTrue, 5), sci(r.betaNum, 5), pct(r.betaNum, r.betaTrue)) +
        card('Reflection $\\Gamma$', `${cabs(gT).toFixed(4)} ∠${((carg(gT) * 180) / Math.PI).toFixed(1)}°`, `${cabs(gN).toFixed(4)} ∠${((carg(gN) * 180) / Math.PI).toFixed(1)}°`, pct(cabs(gN), cabs(gT)));
      if (r.alphaTrue === 0) metrics.querySelector('.metric .v')!.innerHTML += ` <span class="note">(exact 0)</span>`;
      status.innerHTML = `${r.cells} cells × ${r.steps.toLocaleString()} steps · ${ms.toFixed(0)} ms · Δx = ${si(r.dx, 'm')} · S = ${r.courant.toFixed(3)}`;

      const [k0, k1] = r.fitRange;
      const ref = r.mag[r.interface + 3];
      // drop the absorbing layers (40 cells each end) and the source cell from the plots
      const lo = 52, hi = r.cells - 40;
      const z = Array.from(r.z.slice(lo, hi)), mag = Array.from(r.mag.slice(lo, hi), (v) => v / ref);
      const ph = r.phase.slice(lo, hi);
      const zM = z.slice(r.interface - lo), theory = zM.map((zz) => Math.exp(-r.alphaTrue * (zz - r.z[k0])) * (r.mag[k0] / ref));
      const floor = 1e-9;
      p1.opts.yrange = [Math.max(floor, Math.min(...mag.filter((v) => v > 0)) * 0.5), Math.max(...mag) * 2];
      p1.set([
        { name: '|E| FDTD', x: z, y: mag.map((v) => Math.max(v, floor * 0.1)), color: COLORS.E, width: 2.5 },
        { name: 'exact e^(−αz)', x: zM, y: theory, color: '#ffffff', dash: [5, 5], width: 1.5 },
      ], [{ x: 0, label: 'interface', color: COLORS.accent }], [{ x0: r.z[k0], x1: r.z[k1], color: 'rgba(74,222,128,0.07)', label: 'fit region' }]);
      p2.set([
        { name: 'Re{Ẽ(z)}  (t = 0)', x: z, y: mag.map((v, i) => v * Math.cos(ph[i])), color: COLORS.E, width: 2 },
        { name: '|Ẽ(z)|', x: z, y: mag, color: COLORS.accent, width: 1.2, dash: [4, 4] },
      ], [{ x: 0, label: 'interface', color: COLORS.accent }]);
      const regime = p < 0.01 ? 'good dielectric' : p > 100 ? 'good conductor' : 'quasi-conductor';
      const tail = p > 0
        ? `a straight line on the log plot: $e^{-\\alpha z}$ with skin depth δ = ${si(1 / r.alphaTrue, 'm')}`
        : 'a constant envelope, since the medium is lossless';
      info.innerHTML = md(`<div class="callout ${regime === 'good conductor' ? 'warn' : 'ok'}" style="margin:0"><span class="title">Reading the plots</span>Left of the interface, the incident and reflected waves form a standing-wave ripple with ratio $(1+|\\Gamma|)/(1-|\\Gamma|)$. Right of it, ${tail}. In the ${regime} regime shown, the cells are sized to resolve the wavelength inside the medium, which is the shortest one in the problem.</div>`);
    };

    run();
    return () => { worker.terminate(); p1.dispose(); p2.dispose(); p3.dispose(); clearTimeout(timer); };
  },
};
export default validation;
