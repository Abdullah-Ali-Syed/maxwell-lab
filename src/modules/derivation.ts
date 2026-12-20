// Module 02: step-through derivation of the wave equation, E or B, lossless or lossy.
import { el, md, tex, segmented, button, PageModule } from '../ui';
import { C0, EPS0, MU0 } from '../physics/em';

interface Step { t: string; eq: string; why: string }
const texSci = (v: number) => { const [m, e] = v.toExponential(1).split('e'); return `${m}\\times10^{${Number(e)}}`; };
const Y = (s: string) => String.raw`\textcolor{#ffb547}{${s}}`; // highlight what changed
const P = (s: string) => String.raw`\textcolor{#a78bfa}{${s}}`;

const E_LOSSLESS: Step[] = [
  { t: 'Start from Faraday', eq: String.raw`\nabla\times\mathbf{E} = -\frac{\partial\mathbf{B}}{\partial t}`, why: 'Take a source-free, linear, homogeneous, isotropic medium: $\\rho=0$, $\\mathbf{J}=0$, and constant scalar $\\varepsilon$, $\\mu$.' },
  { t: 'Take the curl of both sides', eq: String.raw`${Y(String.raw`\nabla\times(\nabla\times\mathbf{E})`)} = -\frac{\partial}{\partial t}\left(\nabla\times\mathbf{B}\right)`, why: 'Space and time derivatives commute, so the curl moves inside $\\partial/\\partial t$. That exposes $\\nabla\\times\\mathbf{B}$, which Ampère–Maxwell gives us.' },
  { t: 'Substitute Ampère–Maxwell', eq: String.raw`\nabla\times(\nabla\times\mathbf{E}) = -\frac{\partial}{\partial t}\left(${Y(String.raw`\mu\varepsilon\frac{\partial\mathbf{E}}{\partial t}`)}\right) = -\mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2}`, why: 'With $\\mathbf{J}=0$, $\\nabla\\times\\mathbf{B}=\\mu\\varepsilon\\,\\partial\\mathbf{E}/\\partial t$. The equation now involves only $\\mathbf{E}$.' },
  { t: 'Curl-of-curl identity', eq: String.raw`${Y(String.raw`\nabla(\nabla\cdot\mathbf{E}) - \nabla^2\mathbf{E}`)} = -\mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2}`, why: '$\\nabla\\times(\\nabla\\times\\mathbf{A}) = \\nabla(\\nabla\\cdot\\mathbf{A})-\\nabla^2\\mathbf{A}$, where $\\nabla^2$ is the vector Laplacian (the scalar Laplacian of each Cartesian component).' },
  { t: 'Gauss: no free charge', eq: String.raw`\nabla(\underbrace{${Y(String.raw`\nabla\cdot\mathbf{E}`)}}_{\rho/\varepsilon\,=\,0}) - \nabla^2\mathbf{E} = -\mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2}`, why: 'In a charge-free region $\\nabla\\cdot\\mathbf{E}=0$, so the gradient term drops out.' },
  { t: 'The wave equation', eq: String.raw`${Y(String.raw`\nabla^2\mathbf{E} = \mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2} = \frac{1}{v^2}\frac{\partial^2\mathbf{E}}{\partial t^2}`)},\qquad v=\frac{1}{\sqrt{\mu\varepsilon}}`, why: `Compare with the standard wave equation $\\nabla^2 f = v^{-2}\\,\\partial_t^2 f$. In vacuum, $1/\\sqrt{\\mu_0\\varepsilon_0} = ${C0.toFixed(0)}$ m/s, which is the speed of light. That is how Maxwell identified light as an electromagnetic wave.` },
  { t: 'Time-harmonic (phasor) form', eq: String.raw`\nabla^2\mathbf{E} = \mu\varepsilon\,${Y(String.raw`(j\omega)^2`)}\,\mathbf{E} = -\omega^2\mu\varepsilon\,\mathbf{E}\;\;\Longrightarrow\;\; \nabla^2\mathbf{E} + k^2\mathbf{E} = 0`, why: 'With $\\mathbf{E}(\\mathbf{r},t)=\\mathrm{Re}\\{\\mathbf{E}(\\mathbf{r})e^{j\\omega t}\\}$, each $\\partial/\\partial t$ becomes $j\\omega$. This is the vector Helmholtz equation with wavenumber $k=\\omega\\sqrt{\\mu\\varepsilon}=2\\pi/\\lambda$.' },
  { t: 'Uniform plane-wave solution', eq: String.raw`\mathbf{E}(z) = \hat{x}\,E_0\,e^{-jkz}\;\;\Longleftrightarrow\;\;\mathbf{E}(z,t)=\hat{x}\,E_0\cos(\omega t - kz)`, why: 'A wave travelling in $+z$ with no attenuation, phase velocity $v_p=\\omega/k$ and intrinsic impedance $\\eta=\\sqrt{\\mu/\\varepsilon}$ (real, so E and H are in phase). See it in the <a href="#/planewave">plane-wave lab</a>.' },
];

const E_LOSSY: Step[] = [
  { t: 'Start from Faraday', eq: String.raw`\nabla\times\mathbf{E} = -\frac{\partial\mathbf{B}}{\partial t}`, why: 'Now the medium conducts. Ohm’s law in point form, $\\mathbf{J}=\\sigma\\mathbf{E}$, adds a current driven by the wave’s own field.' },
  { t: 'Take the curl of both sides', eq: String.raw`${Y(String.raw`\nabla\times(\nabla\times\mathbf{E})`)} = -\frac{\partial}{\partial t}\left(\nabla\times\mathbf{B}\right)`, why: 'Same first move as the lossless case.' },
  { t: 'Substitute Ampère–Maxwell with J = σE', eq: String.raw`\nabla\times(\nabla\times\mathbf{E}) = -\frac{\partial}{\partial t}\left(${Y(String.raw`\mu\sigma\mathbf{E}`)} + \mu\varepsilon\frac{\partial\mathbf{E}}{\partial t}\right) = ${Y(String.raw`-\mu\sigma\frac{\partial\mathbf{E}}{\partial t}`)} - \mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2}`, why: 'The conduction current adds a <b>first</b> time-derivative term. First derivatives in time mean dissipation, the same as a damper in a mass–spring system.' },
  { t: 'Curl-of-curl identity', eq: String.raw`${Y(String.raw`\nabla(\nabla\cdot\mathbf{E}) - \nabla^2\mathbf{E}`)} = -\mu\sigma\frac{\partial\mathbf{E}}{\partial t} - \mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2}`, why: '$\\nabla\\times(\\nabla\\times\\mathbf{A}) = \\nabla(\\nabla\\cdot\\mathbf{A})-\\nabla^2\\mathbf{A}$.' },
  { t: 'Why ∇·E = 0 still holds in a conductor', eq: String.raw`\frac{\partial\rho}{\partial t} = -\nabla\cdot\mathbf{J} = -\frac{\sigma}{\varepsilon}\rho\;\;\Rightarrow\;\;\rho(t)=\rho_0\,e^{-t/\tau},\quad \tau=\frac{\varepsilon}{\sigma}`, why: `Continuity plus Ohm’s law plus Gauss shows that free charge inside a conductor decays exponentially. For copper $\\tau = \\varepsilon_0/\\sigma \\approx ${texSci(EPS0 / 5.8e7)}$ s. (That number is too small to take literally: the real limit is the electron collision time, about $10^{-14}$ s.) Either way it is far shorter than any RF period, so $\\nabla\\cdot\\mathbf{E}=0$ inside.` },
  { t: 'Damped wave (telegrapher’s) equation', eq: String.raw`${Y(String.raw`\nabla^2\mathbf{E} = \mu\sigma\frac{\partial\mathbf{E}}{\partial t} + \mu\varepsilon\frac{\partial^2\mathbf{E}}{\partial t^2}`)}`, why: 'Two limits are contained here. When the $\\mu\\varepsilon$ term dominates you get waves. When the $\\mu\\sigma$ term dominates you get a <b>diffusion</b> equation, which is how fields soak into a good conductor (the skin effect).' },
  { t: 'Phasor form', eq: String.raw`\nabla^2\mathbf{E} = j\omega\mu\sigma\,\mathbf{E} \;${Y(String.raw`-\;\omega^2\mu\varepsilon`)}\,\mathbf{E} = j\omega\mu(\sigma + j\omega\varepsilon)\,\mathbf{E} \equiv ${P(String.raw`\gamma^2`)}\,\mathbf{E}`, why: 'Using $\\partial_t\\to j\\omega$ and $(j\\omega)^2=-\\omega^2$. The same result follows from a <b>complex permittivity</b> $\\varepsilon_c=\\varepsilon - j\\sigma/\\omega$, giving $\\gamma = j\\omega\\sqrt{\\mu\\varepsilon_c}$. The ratio $\\sigma/\\omega\\varepsilon$ is the loss tangent.' },
  { t: 'Propagation constant γ = α + jβ', eq: String.raw`\begin{aligned}\alpha &= \omega\sqrt{\tfrac{\mu\varepsilon}{2}}\left[\sqrt{1+\left(\tfrac{\sigma}{\omega\varepsilon}\right)^2}-1\right]^{1/2}\ \text{Np/m}\\ \beta &= \omega\sqrt{\tfrac{\mu\varepsilon}{2}}\left[\sqrt{1+\left(\tfrac{\sigma}{\omega\varepsilon}\right)^2}+1\right]^{1/2}\ \text{rad/m}\end{aligned}`, why: 'Taking the square root of $\\gamma^2$ (with $\\alpha,\\beta \\ge 0$) gives these. Limits: a good dielectric has $\\alpha\\approx\\frac{\\sigma}{2}\\sqrt{\\mu/\\varepsilon}$; a good conductor has $\\alpha\\approx\\beta\\approx\\sqrt{\\pi f\\mu\\sigma}$. The <a href="#/lossy">lossy media explorer</a> shows where each approximation fails.' },
  { t: 'Attenuated plane-wave solution', eq: String.raw`\mathbf{E}(z,t) = \hat{x}\,E_0\,${Y(String.raw`e^{-\alpha z}`)}\cos(\omega t-\beta z),\qquad \delta=\frac{1}{\alpha},\qquad \eta=\sqrt{\frac{j\omega\mu}{\sigma+j\omega\varepsilon}}=|\eta|\,e^{j\theta_\eta}`, why: 'The amplitude falls by $1/e$ every skin depth $\\delta$, and the complex $\\eta$ means H lags E by $\\theta_\\eta$ (approaching 45° in a good conductor). Check it numerically on the <a href="#/validation">validation page</a>.' },
];

const B_LOSSLESS: Step[] = [
  { t: 'Start from Ampère–Maxwell', eq: String.raw`\nabla\times\mathbf{B} = \mu\varepsilon\frac{\partial\mathbf{E}}{\partial t}`, why: 'Source-free medium, $\\mathbf{J}=0$.' },
  { t: 'Take the curl of both sides', eq: String.raw`${Y(String.raw`\nabla\times(\nabla\times\mathbf{B})`)} = \mu\varepsilon\frac{\partial}{\partial t}\left(\nabla\times\mathbf{E}\right)`, why: 'This exposes $\\nabla\\times\\mathbf{E}$, which Faraday gives us.' },
  { t: 'Substitute Faraday', eq: String.raw`\nabla\times(\nabla\times\mathbf{B}) = \mu\varepsilon\frac{\partial}{\partial t}\left(${Y(String.raw`-\frac{\partial\mathbf{B}}{\partial t}`)}\right) = -\mu\varepsilon\frac{\partial^2\mathbf{B}}{\partial t^2}`, why: 'The equation now involves only $\\mathbf{B}$.' },
  { t: 'Identity + ∇·B = 0', eq: String.raw`\nabla(\underbrace{${Y(String.raw`\nabla\cdot\mathbf{B}`)}}_{=\,0}) - \nabla^2\mathbf{B} = -\mu\varepsilon\frac{\partial^2\mathbf{B}}{\partial t^2}`, why: 'Unlike the E case, no charge-free assumption is needed: $\\nabla\\cdot\\mathbf{B}=0$ always holds.' },
  { t: 'The wave equation', eq: Y(String.raw`\nabla^2\mathbf{B} = \mu\varepsilon\frac{\partial^2\mathbf{B}}{\partial t^2}`), why: 'B obeys exactly the same equation as E, with the same speed $v=1/\\sqrt{\\mu\\varepsilon}$.' },
  { t: 'Phasor form', eq: String.raw`\nabla^2\mathbf{B} = \mu\varepsilon\,${Y(String.raw`(j\omega)^2`)}\,\mathbf{B} = -\omega^2\mu\varepsilon\,\mathbf{B}`, why: 'So $\\nabla^2\\mathbf{B}+k^2\\mathbf{B}=0$, the Helmholtz equation again.' },
];

const B_LOSSY: Step[] = [
  { t: 'Start from Ampère–Maxwell with J = σE', eq: String.raw`\nabla\times\mathbf{B} = ${Y(String.raw`\mu\sigma\mathbf{E}`)} + \mu\varepsilon\frac{\partial\mathbf{E}}{\partial t}`, why: 'Conducting medium: $\\mathbf{J}=\\sigma\\mathbf{E}$.' },
  { t: 'Take the curl of both sides', eq: String.raw`${Y(String.raw`\nabla\times(\nabla\times\mathbf{B})`)} = \mu\sigma\,(\nabla\times\mathbf{E}) + \mu\varepsilon\frac{\partial}{\partial t}(\nabla\times\mathbf{E})`, why: 'Both terms on the right now contain $\\nabla\\times\\mathbf{E}$.' },
  { t: 'Substitute Faraday in both terms', eq: String.raw`\nabla\times(\nabla\times\mathbf{B}) = ${Y(String.raw`-\mu\sigma\frac{\partial\mathbf{B}}{\partial t}`)} ${Y(String.raw`-\,\mu\varepsilon\frac{\partial^2\mathbf{B}}{\partial t^2}`)}`, why: '<b>Both</b> terms pick up the minus sign from Faraday’s law. Keeping the second one negative is what makes the next steps come out right.' },
  { t: 'Identity + ∇·B = 0', eq: String.raw`-\nabla^2\mathbf{B} = -\mu\sigma\frac{\partial\mathbf{B}}{\partial t} - \mu\varepsilon\frac{\partial^2\mathbf{B}}{\partial t^2}`, why: 'Multiply through by $-1$ in the next step.' },
  { t: 'Damped wave equation', eq: Y(String.raw`\nabla^2\mathbf{B} = \mu\sigma\frac{\partial\mathbf{B}}{\partial t} + \mu\varepsilon\frac{\partial^2\mathbf{B}}{\partial t^2}`), why: 'This is identical in form to the equation for E. Both fields share one propagation constant.' },
  { t: 'Phasor form', eq: String.raw`\nabla^2\mathbf{B} = j\omega\mu\sigma\,\mathbf{B} + \mu\varepsilon${Y(String.raw`(j\omega)^2`)}\mathbf{B} = j\omega\mu\sigma\,\mathbf{B} ${Y(String.raw`-\;\omega^2\mu\varepsilon`)}\,\mathbf{B} = ${P(String.raw`\gamma^2`)}\,\mathbf{B}`, why: '<b>Sign check:</b> $(j\\omega)^2=-\\omega^2$, so the $\\mu\\varepsilon$ term must have the same sign as in the lossless case. Setting $\\sigma=0$ must give back $\\nabla^2\\mathbf{B}=-\\omega^2\\mu\\varepsilon\\mathbf{B}$. A $+\\omega^2\\mu\\varepsilon$ here would make $\\gamma$ real at $\\sigma=0$: pure exponential growth or decay with no propagation, which is unphysical.' },
];

const SETS: Record<string, Step[]> = { 'E-lossless': E_LOSSLESS, 'E-lossy': E_LOSSY, 'B-lossless': B_LOSSLESS, 'B-lossy': B_LOSSY };

const derivation: PageModule = {
  mount(root) {
    let field: 'E' | 'B' = 'E', medium: 'lossless' | 'lossy' = 'lossless', idx = 0;
    const list = el('ol', { class: 'steps' });
    const big = el('div', { class: 'big' });
    const title = el('h3', {});
    const why = el('p', { class: 'why' });
    const counter = el('span', { class: 'note mono' });
    const prev = button('← Previous', () => go(idx - 1));
    const next = button('Next step →', () => go(idx + 1), 'primary');
    const view = el('div', { class: 'card stepview' }, title, big, why, el('div', { class: 'nav2' }, prev, counter, next));

    const steps = () => SETS[`${field}-${medium}`];
    const go = (i: number) => {
      const s = steps();
      idx = Math.max(0, Math.min(s.length - 1, i));
      const st = s[idx];
      title.innerHTML = md(st.t);
      big.innerHTML = tex(st.eq, true);
      why.innerHTML = md(st.why);
      counter.textContent = `step ${idx + 1} / ${s.length}`;
      prev.disabled = idx === 0; next.disabled = idx === s.length - 1;
      list.querySelectorAll('li').forEach((li, k) => { li.classList.toggle('on', k === idx); li.classList.toggle('done', k < idx); });
    };
    const rebuild = () => {
      list.innerHTML = '';
      steps().forEach((s, k) => {
        const li = el('li', {}, el('span', { class: 'i' }, String(k + 1).padStart(2, '0')), el('span', { html: md(s.t) }));
        li.addEventListener('click', () => go(k));
        list.append(li);
      });
      go(0);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') go(idx + 1);
      if (e.key === 'ArrowLeft') go(idx - 1);
    };
    window.addEventListener('keydown', onKey);

    const toolbar = el('div', { class: 'toolbar' },
      segmented([{ value: 'E', label: 'Derive for $\\mathbf{E}$' }, { value: 'B', label: 'Derive for $\\mathbf{B}$' }], field, (v) => { field = v as 'E' | 'B'; rebuild(); }).root,
      segmented([{ value: 'lossless', label: 'Lossless ($\\sigma=0$)' }, { value: 'lossy', label: 'Lossy ($\\mathbf{J}=\\sigma\\mathbf{E}$)' }], medium, (v) => { medium = v as 'lossless' | 'lossy'; rebuild(); }).root,
      el('span', { class: 'note' }, 'Use ← → keys to step'),
    );

    const summary = el('div', { class: 'card table-wrap', html: `
      <h3>Side by side</h3>
      <table class="summary-table">
        <tr><th></th><th>Lossless (σ = 0)</th><th>Lossy (J = σE)</th></tr>
        <tr><td class="note">Time domain</td><td>${tex(String.raw`\nabla^2\mathbf{E}=\mu\varepsilon\,\partial_t^2\mathbf{E}`)}</td><td>${tex(String.raw`\nabla^2\mathbf{E}=\mu\sigma\,\partial_t\mathbf{E}+\mu\varepsilon\,\partial_t^2\mathbf{E}`)}</td></tr>
        <tr><td class="note">Phasor</td><td>${tex(String.raw`\nabla^2\mathbf{E}=-\omega^2\mu\varepsilon\,\mathbf{E}`)}</td><td>${tex(String.raw`\nabla^2\mathbf{E}=(j\omega\mu\sigma-\omega^2\mu\varepsilon)\,\mathbf{E}`)}</td></tr>
        <tr><td class="note">Propagation</td><td>${tex(String.raw`\gamma=jk,\;k=\omega\sqrt{\mu\varepsilon}`)}</td><td>${tex(String.raw`\gamma=\sqrt{j\omega\mu(\sigma+j\omega\varepsilon)}=\alpha+j\beta`)}</td></tr>
        <tr><td class="note">Impedance</td><td>${tex(String.raw`\eta=\sqrt{\mu/\varepsilon}\ \ (\text{real})`)}</td><td>${tex(String.raw`\eta=\sqrt{j\omega\mu/(\sigma+j\omega\varepsilon)}\ \ (\text{complex})`)}</td></tr>
        <tr><td class="note">Solution</td><td>${tex(String.raw`E_0\cos(\omega t-kz)`)}</td><td>${tex(String.raw`E_0e^{-\alpha z}\cos(\omega t-\beta z)`)}</td></tr>
        <tr><td class="note">Vacuum speed</td><td colspan="2">${tex(String.raw`c=1/\sqrt{\mu_0\varepsilon_0}`)} = ${(1 / Math.sqrt(MU0 * EPS0)).toFixed(0)} m/s, computed from the CODATA ${tex('\\mu_0')} and ${tex('\\varepsilon_0')} used in this site</td></tr>
      </table>` });

    root.append(
      el('header', { class: 'page-head' },
        el('div', { class: 'kicker' }, 'Module 02'),
        el('h1', {}, 'Deriving the wave equation'),
        el('p', { class: 'lede', html: md('Two curl equations become one second-order wave equation. Take the curl of one, substitute the other, and use the vector identity. Then add $\\mathbf{J}=\\sigma\\mathbf{E}$ to see where loss enters. The term that changed at each step is <span class="hl">highlighted</span>.') }),
      ),
      toolbar,
      el('div', { class: 'deriv' }, el('div', { class: 'card' }, list), view),
      el('div', { class: 'callout warn', html: md('<span class="title">The sign trap: $(j\\omega)^2 = -\\omega^2$</span>When taking the lossy B equation to phasor form, it is easy to write $+\\mu\\varepsilon\\omega^2\\mathbf{B}$. A quick check catches it: set $\\sigma = 0$ and you must get back the lossless Helmholtz equation $\\nabla^2\\mathbf{B} = -\\omega^2\\mu\\varepsilon\\mathbf{B}$. Limiting cases are the cheapest error check there is.') }),
      summary,
    );
    rebuild();
    return () => window.removeEventListener('keydown', onKey);
  },
};
export default derivation;
