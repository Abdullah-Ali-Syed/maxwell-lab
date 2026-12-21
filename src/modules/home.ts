import { el, md, tex, fitCanvas, loop, PageModule, COLORS } from '../ui';

const LAWS = [
  { k: 'Gauss', n: 'Electric charge sources E', i: String.raw`\oint_S \mathbf{E}\cdot d\mathbf{A} = \frac{Q_{enc}}{\varepsilon}`, d: String.raw`\nabla\cdot\mathbf{E} = \frac{\rho}{\varepsilon}` },
  { k: 'Gauss (magnetism)', n: 'No magnetic monopoles', i: String.raw`\oint_S \mathbf{B}\cdot d\mathbf{A} = 0`, d: String.raw`\nabla\cdot\mathbf{B} = 0` },
  { k: 'Faraday', n: 'Changing B curls E', i: String.raw`\oint_C \mathbf{E}\cdot d\mathbf{l} = -\frac{d\Phi_B}{dt}`, d: String.raw`\nabla\times\mathbf{E} = -\frac{\partial\mathbf{B}}{\partial t}` },
  { k: 'Ampère–Maxwell', n: 'Current and changing E curl B', i: String.raw`\oint_C \mathbf{B}\cdot d\mathbf{l} = \mu I_{enc} + \mu\varepsilon\frac{d\Phi_E}{dt}`, d: String.raw`\nabla\times\mathbf{B} = \mu\mathbf{J} + \mu\varepsilon\frac{\partial\mathbf{E}}{\partial t}` },
];

const MODS = [
  ['01', 'maxwell', 'Maxwell’s equations, live', 'Drag charges and currents, move a Gaussian surface or Ampèrian loop, and watch the integral and differential forms agree numerically. Probe ∇·E and ∇×B anywhere.'],
  ['02', 'derivation', 'Deriving the wave equation', 'Step through the curl-of-curl derivation for E and B, lossless and lossy, ending at the Helmholtz equation and the complex propagation constant γ = α + jβ.'],
  ['03', 'planewave', 'Plane-wave lab', 'A 3D uniform plane wave in any medium. Set f, εr, μr and σ and watch attenuation, wavelength, impedance phase and polarisation change.'],
  ['04', 'fdtd', 'FDTD sandbox', 'A 2D Yee-grid solver of Maxwell’s curl equations with a split-field PML. Paint dielectrics, conductors and lossy material, and watch diffraction, refraction, TIR and guided modes.'],
  ['05', 'lossy', 'Lossy media explorer', 'α, β and skin depth from 1 kHz to 1 THz for copper, seawater, FR-4, tissue and more, with the good-conductor and good-dielectric approximations shown where they fail.'],
  ['06', 'validation', 'Numerical validation', 'A 1D FDTD run is checked against the exact α, β and Γ. A resolution sweep then shows the second-order convergence of the Yee scheme.'],
];

const home: PageModule = {
  mount(root) {
    const heroCanvas = el('canvas');
    const hero = el('section', { class: 'hero' }, heroCanvas,
      el('div', { class: 'hero-inner' },
        el('div', { class: 'kicker' }, 'An interactive field guide'),
        el('h1', { html: 'From four equations<br>to a <span class="E">propagating</span> <span class="H">wave</span>' }),
        el('p', { html: md('Maxwell’s equations predict electromagnetic waves. This site takes that step by step: integral and differential laws, the curl-of-curl derivation, lossless and lossy wave equations, and <b>live finite-difference time-domain solvers</b> that are checked against the closed-form result.') }),
        el('div', { class: 'btnrow' },
          el('a', { class: 'btn primary', href: '#/fdtd' }, 'Open the FDTD sandbox →'),
          el('a', { class: 'btn', href: '#/maxwell' }, 'Start with the equations'),
        ),
      ),
    );

    const eqs = el('div', { class: 'eqgrid' });
    for (const L of LAWS) {
      eqs.append(el('div', { class: 'card eqcard' },
        el('div', { class: 'k' }, L.k),
        el('div', { class: 'n' }, L.n),
        el('div', { html: tex(L.i, true) }),
        el('div', { html: tex(L.d, true) }),
      ));
    }

    const mods = el('div', { class: 'modgrid' });
    for (const [n, p, t, d] of MODS) {
      mods.append(el('a', { class: 'card mod', href: `#/${p}` }, el('span', { class: 'num' }, n), el('h3', {}, t), el('p', {}, d)));
    }

    const notes = el('section', { class: 'notes-fig' },
      el('img', { src: './notes.webp', alt: 'Handwritten notes deriving the lossless and lossy wave equations from Maxwell’s equations', loading: 'lazy' }),
      el('div', { html: md(`
        <div class="kicker">Where this started</div>
        <h2 style="margin-top:0">One page of notes, written from memory</h2>
        <p>This project started as a single sheet: Maxwell’s four laws, then the divergence and Stokes theorems to turn them into point form, then a curl of each curl equation to get the wave equation, first for a lossless medium and then for a lossy one with $\\mathbf{J}=\\sigma\\mathbf{E}$.</p>
        <p>Here that page is worked into something you can run. Every result below is derived on the <a href="#/derivation">derivation page</a> and checked numerically on the <a href="#/validation">validation page</a>.</p>
        $$\\nabla^2\\mathbf{E} = \\underbrace{j\\omega\\mu\\sigma\\,\\mathbf{E}}_{\\text{loss}} \\; \\underbrace{-\\,\\omega^2\\mu\\varepsilon\\,\\mathbf{E}}_{\\text{propagation}} = \\gamma^2\\mathbf{E}$$
      `) }),
    );

    const tech = el('div', { class: 'card', html: md(`
      <h3>Under the hood</h3>
      <ul class="note" style="margin:0;padding-left:18px">
        <li><b>2D TMz Yee FDTD</b> in normalised units, Courant number $S=0.5$ (stable below $1/\\sqrt{2}$), with a Berenger split-field PML (cubic grading) and lossy dielectrics updated by the semi-implicit $\\sigma$ average.</li>
        <li><b>1D Yee FDTD</b> in SI units: the steady-state phasor is taken with a single-bin DFT, then $\\alpha$ and $\\beta$ are least-squares fitted and $\\Gamma$ is fitted with the <i>discrete</i> Yee wavenumber.</li>
        <li><b>Closed-form propagation</b>: $\\gamma=\\sqrt{j\\omega\\mu(\\sigma+j\\omega\\varepsilon)}$ is computed with a cancellation-free form of $\\alpha$, so it stays accurate when $\\sigma/\\omega\\varepsilon \\ll 1$.</li>
        <li>Phasors use $e^{j\\omega t}$. Fields in normalised plots are dimensionless.</li>
      </ul>`) });

    root.append(
      hero,
      el('h2', {}, 'The four laws, integral and differential'),
      el('p', { class: 'note', html: md('Each pair is linked by a vector identity: the divergence theorem $\\int_V \\nabla\\cdot\\mathbf{F}\\,dV=\\oint_S\\mathbf{F}\\cdot d\\mathbf{A}$ for the two Gauss laws, and Stokes’ theorem $\\int_S(\\nabla\\times\\mathbf{F})\\cdot d\\mathbf{A}=\\oint_C\\mathbf{F}\\cdot d\\mathbf{l}$ for Faraday and Ampère–Maxwell.') }),
      eqs,
      notes,
      el('h2', {}, 'Six modules'),
      mods,
      el('div', { style: 'height:18px' }),
      tech,
    );

    // ---- hero animation: a plane wave travelling into a lossy region ----
    const h = fitCanvas(heroCanvas);
    const stop = loop((_, t) => {
      const { ctx, w, h: H } = h;
      ctx.clearRect(0, 0, w, H);
      // phones: the text fills the card, so the wave gets its own band above it (see .hero padding-top)
      const narrow = w < 700;
      const cy = narrow ? 112 : H * 0.24;
      const x0 = w * 0.04, x1 = w;
      const lossStart = w * 0.72;
      const k = (2 * Math.PI) / Math.max(180, w / 5.5);
      const om = 2.2;
      const A = narrow ? 58 : Math.min(80, H * 0.15);
      const skew = 0.42; // oblique projection of the y (H) axis
      // lossy region
      const g = ctx.createLinearGradient(lossStart, 0, x1, 0);
      g.addColorStop(0, 'rgba(167,139,250,0.0)'); g.addColorStop(0.08, 'rgba(167,139,250,0.08)'); g.addColorStop(1, 'rgba(167,139,250,0.14)');
      ctx.fillStyle = g; ctx.fillRect(lossStart, 0, x1 - lossStart, H);
      ctx.fillStyle = 'rgba(167,139,250,0.55)'; ctx.font = '11px ui-monospace, monospace';
      ctx.fillText('σ > 0: e^(−αz)', lossStart + 12, 22);
      // axis
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x1, cy); ctx.stroke();
      const env = (x: number) => (x < lossStart ? 1 : Math.exp(-(x - lossStart) / (w * 0.09)));
      const step = 9;
      for (let x = x0; x < x1; x += step) {
        const a = env(x);
        const ph = k * x - om * t;
        const e = A * a * Math.cos(ph);
        const hv = A * a * Math.cos(ph - (x > lossStart ? 0.6 : 0));
        ctx.strokeStyle = `rgba(255,181,71,${0.16 + 0.3 * a})`;
        ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x, cy - e); ctx.stroke();
        ctx.strokeStyle = `rgba(76,201,240,${0.12 + 0.25 * a})`;
        ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x - hv * skew, cy + hv * skew * 0.8); ctx.stroke();
      }
      const curve = (col: string, f: (x: number) => [number, number]) => {
        ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath();
        for (let x = x0; x <= x1; x += 3) { const [px, py] = f(x); x === x0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
        ctx.stroke(); ctx.lineWidth = 1;
      };
      curve(COLORS.E, (x) => [x, cy - A * env(x) * Math.cos(k * x - om * t)]);
      curve(COLORS.H, (x) => { const hv = A * env(x) * Math.cos(k * x - om * t - (x > lossStart ? 0.6 : 0)); return [x - hv * skew, cy + hv * skew * 0.8]; });
    });
    return () => { stop(); h.dispose(); };
  },
};
export default home;
