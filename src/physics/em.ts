// Core electromagnetics: constants, complex arithmetic and the plane-wave
// propagation constant of a homogeneous, isotropic, linear medium.
//
//   ∇²E − γ²E = 0,   γ² = jωμ(σ + jωε),   γ = α + jβ
//   η = sqrt( jωμ / (σ + jωε) )

export const EPS0 = 8.8541878128e-12; // F/m
export const MU0 = 1.25663706212e-6; // H/m
export const C0 = 1 / Math.sqrt(EPS0 * MU0); // m/s
export const ETA0 = Math.sqrt(MU0 / EPS0); // Ω

export interface Complex {
  re: number;
  im: number;
}
export const cx = (re: number, im = 0): Complex => ({ re, im });
export const cadd = (a: Complex, b: Complex): Complex => cx(a.re + b.re, a.im + b.im);
export const csub = (a: Complex, b: Complex): Complex => cx(a.re - b.re, a.im - b.im);
export const cmul = (a: Complex, b: Complex): Complex =>
  cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const cdiv = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
};
export const cabs = (a: Complex): number => Math.hypot(a.re, a.im);
export const carg = (a: Complex): number => Math.atan2(a.im, a.re);
/** Principal square root (Re ≥ 0). */
export const csqrt = (a: Complex): Complex => {
  const r = cabs(a);
  const re = Math.sqrt((r + a.re) / 2);
  const im = Math.sign(a.im || 1) * Math.sqrt(Math.max(0, (r - a.re) / 2));
  return cx(re, im);
};

export interface Medium {
  epsr: number; // relative permittivity ε'
  mur: number; // relative permeability
  sigma: number; // conductivity, S/m
  tand?: number; // dielectric loss tangent (adds ωε'·tanδ to σ)
}

export interface Propagation {
  omega: number;
  sigmaEff: number; // σ + ωε tanδ
  lossTangent: number; // σ_eff / ωε
  alpha: number; // Np/m
  beta: number; // rad/m
  alphaDbPerM: number;
  lambda: number; // m
  vp: number; // m/s
  delta: number; // skin depth 1/α, m
  eta: Complex; // intrinsic impedance, Ω
  regime: 'good dielectric' | 'quasi-conductor' | 'good conductor';
}

export function effectiveSigma(m: Medium, f: number): number {
  const omega = 2 * Math.PI * f;
  return m.sigma + omega * m.epsr * EPS0 * (m.tand ?? 0);
}

export function propagation(m: Medium, f: number): Propagation {
  const omega = 2 * Math.PI * f;
  const eps = m.epsr * EPS0;
  const mu = m.mur * MU0;
  const sigmaEff = effectiveSigma(m, f);
  const p = sigmaEff / (omega * eps);
  const root = Math.sqrt(1 + p * p);
  const k = omega * Math.sqrt((mu * eps) / 2);
  // √(1+p²) − 1 written as p²/(√(1+p²)+1) to avoid cancellation when p ≪ 1
  const alpha = k * Math.sqrt((p * p) / (root + 1));
  const beta = k * Math.sqrt(root + 1);
  const eta = csqrt(cdiv(cx(0, omega * mu), cx(sigmaEff, omega * eps)));
  const regime = p < 0.01 ? 'good dielectric' : p > 100 ? 'good conductor' : 'quasi-conductor';
  return {
    omega,
    sigmaEff,
    lossTangent: p,
    alpha,
    beta,
    alphaDbPerM: alpha * 20 * Math.LOG10E,
    lambda: (2 * Math.PI) / beta,
    vp: omega / beta,
    delta: alpha > 0 ? 1 / alpha : Infinity,
    eta,
    regime,
  };
}

/** Asymptotic forms, used to show where textbook approximations hold and break. */
export function goodConductorAlpha(m: Medium, f: number): number {
  return Math.sqrt(Math.PI * f * m.mur * MU0 * effectiveSigma(m, f));
}
export function goodDielectricAlpha(m: Medium, f: number): number {
  return (effectiveSigma(m, f) / 2) * Math.sqrt((m.mur * MU0) / (m.epsr * EPS0));
}
export function losslessBeta(m: Medium, f: number): number {
  return 2 * Math.PI * f * Math.sqrt(m.mur * MU0 * m.epsr * EPS0);
}

/** Normal-incidence reflection coefficient from vacuum onto the medium. */
export function gammaFromVacuum(m: Medium, f: number): Complex {
  const eta = propagation(m, f).eta;
  return cdiv(csub(eta, cx(ETA0)), cadd(eta, cx(ETA0)));
}

export interface MaterialPreset extends Medium {
  name: string;
  note?: string;
}

// Representative values. Real materials are dispersive: treat these as
// single-frequency snapshots, not broadband models.
export const MATERIALS: MaterialPreset[] = [
  { name: 'Vacuum / air', epsr: 1, mur: 1, sigma: 0 },
  { name: 'PTFE (Teflon)', epsr: 2.1, mur: 1, sigma: 0, tand: 0.0002 },
  { name: 'Rogers RO4003C', epsr: 3.55, mur: 1, sigma: 0, tand: 0.0027 },
  { name: 'FR-4', epsr: 4.4, mur: 1, sigma: 0, tand: 0.02 },
  { name: 'Dry soil', epsr: 4, mur: 1, sigma: 1e-4 },
  { name: 'Wet soil', epsr: 20, mur: 1, sigma: 1e-2 },
  { name: 'Fresh water', epsr: 80, mur: 1, sigma: 5e-3, note: 'Static εr; water relaxes above ~10 GHz' },
  { name: 'Seawater', epsr: 81, mur: 1, sigma: 4, note: 'Static εr; water relaxes above ~10 GHz' },
  { name: 'Muscle tissue (2.45 GHz)', epsr: 52.7, mur: 1, sigma: 1.74, note: 'Values at 2.45 GHz only' },
  { name: 'Silicon (intrinsic)', epsr: 11.7, mur: 1, sigma: 4.3e-4 },
  { name: 'Stainless steel 304', epsr: 1, mur: 1, sigma: 1.45e6 },
  { name: 'Aluminium', epsr: 1, mur: 1, sigma: 3.77e7 },
  { name: 'Gold', epsr: 1, mur: 1, sigma: 4.1e7 },
  { name: 'Copper', epsr: 1, mur: 1, sigma: 5.8e7 },
  { name: 'Iron (μr ≈ 1000)', epsr: 1, mur: 1000, sigma: 1.0e7, note: 'μr depends strongly on field and frequency' },
];

// ---------- formatting helpers ----------
const PREFIX: [number, string][] = [
  [1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'],
];
export function si(v: number, unit: string, digits = 3): string {
  if (!isFinite(v)) return '∞ ' + unit;
  if (v === 0) return '0 ' + unit;
  const a = Math.abs(v);
  for (const [s, p] of PREFIX) {
    if (a >= s * 0.9995) {
      let t = (v / s).toPrecision(digits);
      if (t.includes('e')) t = String(Number(t)); // 100 at 2 digits → "100", not "1.0e+2"
      return `${t} ${p}${unit}`;
    }
  }
  return `${v.toExponential(digits - 1)} ${unit}`;
}
export function sci(v: number, digits = 3): string {
  if (!isFinite(v)) return '∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e5) return v.toPrecision(digits);
  const e = Math.floor(Math.log10(a));
  return `${(v / 10 ** e).toPrecision(digits)}×10${sup(e)}`;
}
function sup(n: number): string {
  const m: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(n).split('').map((c) => m[c] ?? c).join('');
}
