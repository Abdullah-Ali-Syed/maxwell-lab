// 1D Yee FDTD in SI units, used to validate the analytic propagation constant.
//
//   ∂Ex/∂t = −(1/ε) ∂Hy/∂z − (σ/ε) Ex
//   ∂Hy/∂t = −(1/μ) ∂Ex/∂z − (σm/μ) Hy      (σm ≠ 0 only inside the absorbing layers)
//
// Layout: [PML | vacuum, source | interface | medium ... | PML]
// A CW source is ramped on, the run goes to steady state, then a running DFT at
// the drive frequency gives the complex phasor E(z). α and β are fitted from
// ln|E| and the unwrapped phase inside the medium; Γ is fitted from the
// standing wave in the vacuum region.

import {
  C0, EPS0, MU0, ETA0, Complex, cx, cadd, csub, cmul, cdiv, cabs, carg, Medium, propagation, gammaFromVacuum,
} from './em';

export interface Run1DOptions {
  medium: Medium;
  f: number;
  cellsPerLambda: number; // resolution of the shortest wavelength in the problem
  courant?: number; // S = c0 Δt / Δx  (≤ 1 in 1D)
}

export interface Run1DResult {
  z: Float64Array; // E-node positions, m (0 at interface)
  mag: Float64Array; // |E| phasor
  phase: Float64Array; // unwrapped phase, rad
  dx: number;
  dt: number;
  steps: number;
  courant: number;
  interface: number; // index of interface node
  fitRange: [number, number];
  alphaNum: number;
  betaNum: number;
  gammaNum: Complex;
  alphaTrue: number;
  betaTrue: number;
  gammaTrue: Complex;
  cells: number;
}

const PML = 40;

export function run1D(o: Run1DOptions): Run1DResult {
  const { medium: m, f } = o;
  const prop = propagation(m, f);
  const omega = 2 * Math.PI * f;
  const lambda0 = C0 / f;
  const lambdaMin = Math.min(lambda0, prop.lambda);
  const dx = lambdaMin / o.cellsPerLambda;
  const T = 1 / f;
  const S0 = o.courant ?? 0.5;
  // integer number of steps per period → exact single-bin DFT
  const stepsPerPeriod = Math.ceil(T / ((S0 * dx) / C0));
  const dt = T / stepsPerPeriod;
  const courant = (C0 * dt) / dx;

  const vacCells = Math.max(60, Math.ceil((1.6 * lambda0) / dx));
  // enough medium to see ≥ 12 decades of decay or ≥ 6 wavelengths, whichever is shorter (min 6λ if lossless)
  const decayLen = prop.alpha > 0 ? 28 / prop.alpha : Infinity;
  const medLen = Math.min(decayLen, 8 * prop.lambda);
  const medCells = Math.max(80, Math.ceil(medLen / dx));
  const N = PML + vacCells + medCells + PML;
  const kI = PML + vacCells; // interface node
  const kS = PML + 10; // source node

  const eps = new Float64Array(N);
  const sig = new Float64Array(N);
  const mu = new Float64Array(N); // at H nodes k+½
  for (let k = 0; k < N; k++) {
    if (k < kI) { eps[k] = EPS0; sig[k] = 0; }
    else if (k === kI) { eps[k] = EPS0 * (1 + m.epsr) / 2; sig[k] = prop.sigmaEff / 2; }
    else { eps[k] = EPS0 * m.epsr; sig[k] = prop.sigmaEff; }
    mu[k] = k >= kI ? MU0 * m.mur : MU0;
  }

  // graded matched absorbing layers (σm/μ = σe/ε)
  const etaL = ETA0;
  const etaR = Math.sqrt((MU0 * m.mur) / (EPS0 * m.epsr));
  const sigMaxL = (0.8 * 4) / (etaL * dx);
  const sigMaxR = (0.8 * 4) / (etaR * dx);
  const pmlE = new Float64Array(N);
  const pmlH = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const dlE = PML - k, drE = k - (N - 1 - PML);
    const dlH = PML - (k + 0.5), drH = k + 0.5 - (N - 1 - PML);
    if (dlE > 0) pmlE[k] = sigMaxL * (dlE / PML) ** 3;
    if (drE > 0) pmlE[k] = sigMaxR * (drE / PML) ** 3;
    if (dlH > 0) pmlH[k] = sigMaxL * (dlH / PML) ** 3;
    if (drH > 0) pmlH[k] = sigMaxR * (drH / PML) ** 3;
  }

  const ca = new Float64Array(N), cb = new Float64Array(N);
  const da = new Float64Array(N), db = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const s = sig[k] + pmlE[k];
    const a = (s * dt) / (2 * eps[k]);
    ca[k] = (1 - a) / (1 + a);
    cb[k] = dt / (eps[k] * dx) / (1 + a);
    const epsH = k >= kI ? EPS0 * m.epsr : EPS0;
    const sm = (pmlH[k] * mu[k]) / epsH;
    const b = (sm * dt) / (2 * mu[k]);
    da[k] = (1 - b) / (1 + b);
    db[k] = dt / (mu[k] * dx) / (1 + b);
  }

  const E = new Float64Array(N);
  const H = new Float64Array(N);
  const Pre = new Float64Array(N), Pim = new Float64Array(N);

  // time budget: traverse vacuum + medium (group velocity ≥ ~vp/2 in conductors) a few times
  const vg = Math.min(C0 / Math.sqrt(m.epsr * m.mur), prop.vp) / 2.2;
  const travel = (vacCells * dx) / C0 + (medCells * dx) / vg;
  const rampPeriods = 4;
  const settle = Math.ceil((2.5 * travel) / dt) + rampPeriods * stepsPerPeriod;
  const dftPeriods = 6;
  const steps = settle + dftPeriods * stepsPerPeriod;

  for (let n = 0; n < steps; n++) {
    for (let k = 0; k < N - 1; k++) H[k] = da[k] * H[k] - db[k] * (E[k + 1] - E[k]);
    for (let k = 1; k < N - 1; k++) E[k] = ca[k] * E[k] - cb[k] * (H[k] - H[k - 1]);
    const t = (n + 1) * dt;
    const ramp = t < rampPeriods * T ? 0.5 * (1 - Math.cos((Math.PI * t) / (rampPeriods * T))) : 1;
    E[kS] += ramp * Math.sin(omega * t);
    if (n >= settle) {
      const c = Math.cos(omega * t), s = Math.sin(omega * t);
      for (let k = 0; k < N; k++) { Pre[k] += E[k] * c; Pim[k] -= E[k] * s; }
    }
  }

  const z = new Float64Array(N), mag = new Float64Array(N), phase = new Float64Array(N);
  let prev = 0, offset = 0;
  for (let k = 0; k < N; k++) {
    z[k] = (k - kI) * dx;
    mag[k] = Math.hypot(Pre[k], Pim[k]);
    let ph = Math.atan2(Pim[k], Pre[k]);
    if (k > 0) {
      const d = ph + offset - prev;
      if (d > Math.PI) offset -= 2 * Math.PI;
      else if (d < -Math.PI) offset += 2 * Math.PI;
    }
    phase[k] = ph + offset;
    prev = phase[k];
  }

  // --- fit α, β inside the medium ---
  const k0 = kI + 3;
  const ref = mag[k0];
  let k1 = N - PML - 6;
  for (let k = k0; k < N - PML - 6; k++) {
    if (mag[k] < ref * 1e-6) { k1 = k; break; }
  }
  // the phase of the vanishing tail is noisy; also stay within 6 medium wavelengths
  k1 = Math.min(k1, k0 + Math.ceil((6 * prop.lambda) / dx));
  const [sa] = linfit(z, mag.map(Math.log), k0, k1);
  const [sb] = linfit(z, phase, k0, k1);
  const alphaNum = -sa;
  const betaNum = -sb;

  // --- fit Γ in vacuum: E = A e^{−jk̃z} + B e^{+jk̃z}, with the Yee-discrete k̃ ---
  const kTilde = (2 / dx) * Math.asin(Math.sin((omega * dt) / 2) / courant);
  let suu = 0, svv = 0;
  let suv = cx(0), su_p = cx(0), sv_p = cx(0);
  for (let k = kS + 8; k <= kI - 4; k++) {
    const u = cx(Math.cos(-kTilde * z[k]), Math.sin(-kTilde * z[k]));
    const v = cx(Math.cos(kTilde * z[k]), Math.sin(kTilde * z[k]));
    const p = cx(Pre[k], Pim[k]);
    const ub = cx(u.re, -u.im), vb = cx(v.re, -v.im);
    suu += 1; svv += 1;
    suv = cadd(suv, cmul(ub, v));
    su_p = cadd(su_p, cmul(ub, p));
    sv_p = cadd(sv_p, cmul(vb, p));
  }
  // [suu suv; conj(suv) svv][A;B] = [su_p; sv_p]
  const svu = cx(suv.re, -suv.im);
  const det = csub(cx(suu * svv), cmul(suv, svu));
  const A = cdiv(csub(cmul(cx(svv), su_p), cmul(suv, sv_p)), det);
  const B = cdiv(csub(cmul(cx(suu), sv_p), cmul(svu, su_p)), det);
  const gammaNum = cdiv(B, A);

  return {
    z, mag, phase, dx, dt, steps, courant, interface: kI, fitRange: [k0, k1],
    alphaNum, betaNum, gammaNum,
    alphaTrue: prop.alpha, betaTrue: prop.beta, gammaTrue: gammaFromVacuum(m, f),
    cells: N,
  };
}

function linfit(x: ArrayLike<number>, y: ArrayLike<number>, a: number, b: number): [number, number] {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = a; k <= b; k++) {
    if (!isFinite(y[k])) continue;
    n++; sx += x[k]; sy += y[k]; sxx += x[k] * x[k]; sxy += x[k] * y[k];
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  return [slope, (sy - slope * sx) / n];
}

export const relErr = (num: number, ref: number) => (ref === 0 ? Math.abs(num) : Math.abs(num - ref) / Math.abs(ref));
export { cabs, carg };
