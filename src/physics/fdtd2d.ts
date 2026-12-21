// 2D TMz Yee FDTD (fields Ez, Hx, Hy) in normalised units: c0 = ε0 = μ0 = Δx = 1.
// Berenger split-field PML on all four sides; lossy dielectrics and PEC inside.
//
//   ∂Hx/∂t = −∂Ez/∂y                    (Hx at i,   j+½)
//   ∂Hy/∂t = +∂Ez/∂x                    (Hy at i+½, j  )
//   εr ∂Ez/∂t = ∂Hy/∂x − ∂Hx/∂y − σ Ez   (Ez = Ezx + Ezy at i, j)

export type SourceKind = 'point' | 'pulse' | 'beam';
export interface Source {
  kind: SourceKind;
  x: number; // grid cell
  y: number;
  angle?: number; // beam tilt, degrees (beam propagates +x, tilted toward +y)
  width?: number; // beam waist, cells
  phase?: number;
  t0?: number; // pulse launch time
}

export const PML_CELLS = 16;
export const COURANT = 0.5; // 2D stability limit is 1/√2

export class Fdtd2D {
  readonly nx: number;
  readonly ny: number;
  readonly dt = COURANT;
  Ez: Float64Array; Ezx: Float64Array; Ezy: Float64Array; Hx: Float64Array; Hy: Float64Array;
  epsr: Float64Array; sigma: Float64Array; pec: Uint8Array;
  private caX: Float64Array; private cbX: Float64Array; private caY: Float64Array; private cbY: Float64Array;
  private daX: Float64Array; private dbX: Float64Array; private daY: Float64Array; private dbY: Float64Array;
  private pmlX: Float64Array; private pmlY: Float64Array;
  sources: Source[] = [];
  n = 0; // time step
  lambda = 20; // free-space wavelength in cells
  dirty = true;

  constructor(nx: number, ny: number) {
    this.nx = nx; this.ny = ny;
    const N = nx * ny;
    const f = () => new Float64Array(N);
    this.Ez = f(); this.Ezx = f(); this.Ezy = f(); this.Hx = f(); this.Hy = f();
    this.epsr = f().fill(1); this.sigma = f(); this.pec = new Uint8Array(N);
    this.caX = f(); this.cbX = f(); this.caY = f(); this.cbY = f();
    this.daX = new Float64Array(nx); this.dbX = new Float64Array(nx);
    this.daY = new Float64Array(ny); this.dbY = new Float64Array(ny);
    this.pmlX = new Float64Array(nx); this.pmlY = new Float64Array(ny);
    const sMax = (0.8 * 4) / 1; // 0.8(m+1)/(η Δx), m = 3, η = 1
    const prof = (d: number) => (d > 0 ? sMax * Math.pow(d / PML_CELLS, 3) : 0);
    const half = (n: number, k: number) => prof(Math.max(PML_CELLS - k, k - (n - 1 - PML_CELLS)));
    for (let i = 0; i < nx; i++) {
      this.pmlX[i] = half(nx, i);
      const sm = half(nx, i + 0.5);
      const b = (sm * this.dt) / 2;
      this.daX[i] = (1 - b) / (1 + b); this.dbX[i] = this.dt / (1 + b);
    }
    for (let j = 0; j < ny; j++) {
      this.pmlY[j] = half(ny, j);
      const sm = half(ny, j + 0.5);
      const b = (sm * this.dt) / 2;
      this.daY[j] = (1 - b) / (1 + b); this.dbY[j] = this.dt / (1 + b);
    }
  }

  get omega() { return (2 * Math.PI) / this.lambda; }
  get periods() { return (this.n * this.dt) / this.lambda; }

  clearFields() {
    this.Ez.fill(0); this.Ezx.fill(0); this.Ezy.fill(0); this.Hx.fill(0); this.Hy.fill(0); this.n = 0;
  }
  clearMaterials() {
    this.epsr.fill(1); this.sigma.fill(0); this.pec.fill(0); this.dirty = true;
  }

  /** σ is stored as a loss tangent at the source frequency so it rescales with λ. */
  setCell(i: number, j: number, epsr: number, lossTangent: number, pec: boolean) {
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return;
    const k = j * this.nx + i;
    this.epsr[k] = epsr; this.sigma[k] = lossTangent; this.pec[k] = pec ? 1 : 0; this.dirty = true;
  }

  private rebuild() {
    const { nx, ny, dt } = this;
    const w = this.omega;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (this.pec[k] || i === 0 || j === 0 || i === nx - 1 || j === ny - 1) {
        this.caX[k] = this.caY[k] = this.cbX[k] = this.cbY[k] = 0; continue;
      }
      const e = this.epsr[k];
      const sMat = this.sigma[k] * w * e; // σ = tanδ · ω ε
      const sx = sMat + this.pmlX[i] * e, sy = sMat + this.pmlY[j] * e;
      const ax = (sx * dt) / (2 * e), ay = (sy * dt) / (2 * e);
      this.caX[k] = (1 - ax) / (1 + ax); this.cbX[k] = dt / e / (1 + ax);
      this.caY[k] = (1 - ay) / (1 + ay); this.cbY[k] = dt / e / (1 + ay);
    }
    this.dirty = false;
  }

  step(count = 1) {
    if (this.dirty) this.rebuild();
    const { nx, ny, Ez, Ezx, Ezy, Hx, Hy, caX, cbX, caY, cbY, daX, dbX, daY, dbY } = this;
    for (let s = 0; s < count; s++) {
      for (let j = 0; j < ny - 1; j++) {
        const da = daY[j], db = dbY[j];
        const r = j * nx;
        for (let i = 0; i < nx; i++) { const k = r + i; Hx[k] = da * Hx[k] - db * (Ez[k + nx] - Ez[k]); }
      }
      for (let j = 0; j < ny; j++) {
        const r = j * nx;
        for (let i = 0; i < nx - 1; i++) { const k = r + i; Hy[k] = daX[i] * Hy[k] + dbX[i] * (Ez[k + 1] - Ez[k]); }
      }
      for (let j = 1; j < ny - 1; j++) {
        const r = j * nx;
        for (let i = 1; i < nx - 1; i++) {
          const k = r + i;
          Ezx[k] = caX[k] * Ezx[k] + cbX[k] * (Hy[k] - Hy[k - 1]);
          Ezy[k] = caY[k] * Ezy[k] - cbY[k] * (Hx[k] - Hx[k - nx]);
          Ez[k] = Ezx[k] + Ezy[k];
        }
      }
      this.n++;
      this.inject();
    }
  }

  private inject() {
    const t = this.n * this.dt;
    const w = this.omega;
    const T = this.lambda; // period in time units (c = 1)
    const ramp = t < 3 * T ? 0.5 * (1 - Math.cos((Math.PI * t) / (3 * T))) : 1;
    for (const s of this.sources) {
      if (s.kind === 'point') {
        this.add(s.x, s.y, 0.5 * ramp * Math.sin(w * t + (s.phase ?? 0)));
      } else if (s.kind === 'pulse') {
        // Ricker wavelet centred on the drive frequency
        const t0 = 1.5 * T;
        const a = (Math.PI * (t - (s.t0 ?? 0) - t0)) / T;
        if (Math.abs(a) > 6) continue;
        this.add(s.x, s.y, 2 * (1 - 2 * a * a) * Math.exp(-a * a));
      } else {
        // Gaussian beam launched from a line, with a linear phase taper for tilt
        const th = ((s.angle ?? 0) * Math.PI) / 180;
        // phase taper must use the wavenumber of the medium the source sits in: k = n·ω/c
        const nLocal = Math.sqrt(this.epsr[s.y * this.nx + s.x] || 1);
        const ky = w * nLocal * Math.sin(th);
        const wd = s.width ?? 3 * this.lambda;
        // the footprint on the launch line is wd/cosθ wide: extend far enough that the taper,
        // not the line's end, sets the beam edge (a hard cut-off adds wide-angle side lobes)
        const span = Math.ceil((2.5 * wd) / Math.max(0.3, Math.cos(th)));
        for (let dj = -span; dj <= span; dj++) {
          const j = s.y + dj;
          if (j <= PML_CELLS || j >= this.ny - PML_CELLS - 1) continue;
          const amp = Math.exp(-(((dj * Math.cos(th)) / wd) ** 2));
          this.add(s.x, j, 0.12 * ramp * amp * Math.sin(w * t - ky * dj));
        }
      }
    }
  }

  private add(i: number, j: number, v: number) {
    if (i < 1 || j < 1 || i >= this.nx - 1 || j >= this.ny - 1) return;
    const k = j * this.nx + i;
    if (this.pec[k]) return;
    this.Ezx[k] += v / 2; this.Ezy[k] += v / 2; this.Ez[k] = this.Ezx[k] + this.Ezy[k];
  }
}
