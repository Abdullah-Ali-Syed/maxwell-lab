// Module 01: the four laws as live, numerically-evaluated scenes.
// 2D cross-sections: sources are infinite line charges / line currents seen end-on,
// so a "Gaussian surface" is a cylinder per unit length (its flux a line integral
// around a circle) and an Ampèrian loop lies in the plane. Units: ε = μ = 1.
import { el, md, tex, fitCanvas, loop, arrow, segmented, button, PageModule, Cleanup, COLORS, CanvasHandle, grabTouches, TOUCH_PAD } from '../ui';

type V = [number, number];
interface Src { x: number; y: number; q: number }
const A_SRC = 15; // source disc radius, px
const lastPut = new WeakMap<HTMLElement, number>();
/** Update a readout at most ~8×/s (KaTeX rendering every frame is wasteful). */
function put(e: HTMLElement, html: string | (() => string)) {
  const now = performance.now();
  if (now - (lastPut.get(e) ?? 0) < 120) return;
  lastPut.set(e, now);
  e.innerHTML = typeof html === 'string' ? html : html();
}
const fmt = (v: number) => (Math.abs(v) < 5e-4 ? '0.000' : v.toFixed(3));

// ---------- shared field helpers ----------
/** E of a uniformly charged disc (line charge) with total q, 2D, ε = 1. */
function eField(s: Src, x: number, y: number): V {
  const dx = x - s.x, dy = y - s.y, r2 = dx * dx + dy * dy;
  const k = r2 > A_SRC * A_SRC ? s.q / (2 * Math.PI * r2) : s.q / (2 * Math.PI * A_SRC * A_SRC);
  return [k * dx, k * dy];
}
/** B of a uniform line current I = s.q (out of page positive), μ = 1. */
function bField(s: Src, x: number, y: number): V {
  const [ex, ey] = eField(s, x, y);
  // ẑ × r̂ with ẑ out of the screen; screen y points down, so this is (ey, −ex)
  return [ey, -ex];
}
function insideFraction(s: Src, cx: number, cy: number, R: number): number {
  const d = Math.hypot(s.x - cx, s.y - cy);
  if (d + A_SRC <= R) return 1;
  if (d - A_SRC >= R) return 0;
  let n = 0, inn = 0;
  const N = 40;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const px = -A_SRC + ((i + 0.5) * 2 * A_SRC) / N, py = -A_SRC + ((j + 0.5) * 2 * A_SRC) / N;
    if (px * px + py * py > A_SRC * A_SRC) continue;
    n++;
    if (Math.hypot(s.x + px - cx, s.y + py - cy) < R) inn++;
  }
  return inn / n;
}
function heat(v: number, scale: number): string {
  const u = Math.max(-1, Math.min(1, v / scale));
  const a = Math.abs(u) * 0.55;
  return u >= 0 ? `rgba(255,181,71,${a})` : `rgba(76,201,240,${a})`;
}
function drawArrowGrid(ctx: CanvasRenderingContext2D, w: number, h: number, F: (x: number, y: number) => V, color: string, ref: number, skip?: (x: number, y: number) => boolean) {
  const sp = 26;
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.4;
  for (let y = sp / 2; y < h; y += sp) for (let x = sp / 2; x < w; x += sp) {
    if (skip?.(x, y)) continue;
    const [fx, fy] = F(x, y);
    const m = Math.hypot(fx, fy);
    if (m < 1e-12) continue;
    const a = Math.min(1, 0.1 + 0.9 * (m / (m + ref)));
    ctx.globalAlpha = a;
    const L = 10;
    arrow(ctx, x - (fx / m) * L * 0.5, y - (fy / m) * L * 0.5, x + (fx / m) * L * 0.5, y + (fy / m) * L * 0.5, 4.5);
  }
  ctx.globalAlpha = 1; ctx.lineWidth = 1;
}

// ---------- static field scene (laws 1, 2, 4a) ----------
type SceneKind = 'gaussE' | 'gaussB' | 'ampere';
class StaticScene {
  srcs: Src[];
  cx = 0; cy = 0; R = 90;
  view: 'integral' | 'differential' = 'integral';
  probe: V | null = null;
  private drag: { type: 'src'; s: Src; ox: number; oy: number } | { type: 'move'; ox: number; oy: number } | { type: 'resize' } | null = null;
  private placed = false;
  constructor(public kind: SceneKind, public h: CanvasHandle, public out: HTMLElement) {
    this.srcs = this.defaults();
    const c = h.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    grabTouches(c, (x, y) => {
      if (this.srcs.some((q) => Math.hypot(x - q.x, y - q.y) < A_SRC + 5 + TOUCH_PAD)) return true;
      if (this.view === 'differential') return false;
      return Math.hypot(x - this.cx, y - this.cy) < this.R + 12 + TOUCH_PAD;
    });
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', () => (this.drag = null));
    c.addEventListener('pointerleave', () => { this.drag = null; this.probe = null; });
  }
  defaults(): Src[] {
    const { w, h } = this.h;
    if (this.kind === 'gaussE') return [{ x: w * 0.38, y: h * 0.5, q: 1 }, { x: w * 0.68, y: h * 0.42, q: -1 }];
    if (this.kind === 'gaussB') return [{ x: w * 0.42, y: h * 0.5, q: 1 }, { x: w * 0.58, y: h * 0.5, q: -1 }];
    return [{ x: w * 0.42, y: h * 0.5, q: 1 }, { x: w * 0.72, y: h * 0.5, q: 1 }];
  }
  reset() { this.srcs = this.defaults(); this.placed = false; this.layout(); }
  layout() {
    if (!this.placed) { this.cx = this.h.w * 0.42; this.cy = this.h.h * 0.5; this.R = Math.min(this.h.w, this.h.h) * 0.27; this.placed = true; }
  }
  add(q: number) {
    this.srcs.push({ x: this.h.w * (0.2 + 0.6 * Math.random()), y: this.h.h * (0.2 + 0.6 * Math.random()), q });
  }
  field = (x: number, y: number): V => {
    let fx = 0, fy = 0;
    for (const s of this.srcs) {
      const [a, b] = this.kind === 'gaussE' ? eField(s, x, y) : bField(s, x, y);
      fx += a; fy += b;
    }
    return [fx, fy];
  };
  /** Numerical div (gauss) or curl_z (ampere) by central differences. */
  diff(x: number, y: number): number {
    const d = 0.5;
    const [ax] = this.field(x + d, y), [bx] = this.field(x - d, y);
    const [, ay] = this.field(x, y + d), [, by] = this.field(x, y - d);
    const [, cy1] = this.field(x + d, y), [, cy0] = this.field(x - d, y);
    const [cx1] = this.field(x, y + d), [cx0] = this.field(x, y - d);
    // screen y is down, so (∇×B)·ẑ_out = −(∂By/∂x − ∂Bx/∂y) in screen coordinates
    if (this.kind === 'ampere') return -((cy1 - cy0) / (2 * d) - (cx1 - cx0) / (2 * d));
    return (ax - bx) / (2 * d) + (ay - by) / (2 * d);
  }
  density(x: number, y: number): number {
    let r = 0;
    for (const s of this.srcs) if (Math.hypot(x - s.x, y - s.y) < A_SRC) r += s.q / (Math.PI * A_SRC * A_SRC);
    return r;
  }
  integral(): number {
    const N = 720;
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const th = ((i + 0.5) * 2 * Math.PI) / N;
      const x = this.cx + this.R * Math.cos(th), y = this.cy + this.R * Math.sin(th);
      const [fx, fy] = this.field(x, y);
      const n: V = [Math.cos(th), Math.sin(th)];
      const t: V = [-Math.sin(th), Math.cos(th)];
      // canvas y points down: counter-clockwise on screen is θ decreasing; use ẑ out of the screen
      const dl = (this.R * 2 * Math.PI) / N;
      sum += this.kind === 'ampere' ? -(fx * t[0] + fy * t[1]) * dl : (fx * n[0] + fy * n[1]) * dl;
    }
    return sum;
  }
  enclosed(): number {
    let q = 0;
    for (const s of this.srcs) q += s.q * insideFraction(s, this.cx, this.cy, this.R);
    return q;
  }
  private pos(e: PointerEvent): V { const r = this.h.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  private down(e: PointerEvent) {
    const [x, y] = this.pos(e);
    this.h.canvas.setPointerCapture(e.pointerId);
    for (const s of [...this.srcs].reverse()) if (Math.hypot(x - s.x, y - s.y) < A_SRC + 5 + TOUCH_PAD) { this.drag = { type: 'src', s, ox: x - s.x, oy: y - s.y }; return; }
    if (this.view === 'differential') return;
    const d = Math.hypot(x - this.cx, y - this.cy);
    if (Math.abs(d - this.R) < 12 + TOUCH_PAD) this.drag = { type: 'resize' };
    else if (d < this.R) this.drag = { type: 'move', ox: x - this.cx, oy: y - this.cy };
  }
  private move(e: PointerEvent) {
    const [x, y] = this.pos(e);
    this.probe = [x, y];
    const d = this.drag;
    if (!d) {
      const near = this.srcs.some((s) => Math.hypot(x - s.x, y - s.y) < A_SRC + 5);
      const edge = this.view === 'integral' && Math.abs(Math.hypot(x - this.cx, y - this.cy) - this.R) < 12;
      this.h.canvas.style.cursor = near || (this.view === 'integral' && Math.hypot(x - this.cx, y - this.cy) < this.R) ? 'grab' : edge ? 'ew-resize' : 'crosshair';
      if (edge) this.h.canvas.style.cursor = 'nwse-resize';
      return;
    }
    if (d.type === 'src') { d.s.x = x - d.ox; d.s.y = y - d.oy; }
    else if (d.type === 'move') { this.cx = x - d.ox; this.cy = y - d.oy; }
    else this.R = Math.max(24, Math.hypot(x - this.cx, y - this.cy));
  }

  draw(t: number) {
    const { ctx, w, h } = this.h;
    this.layout();
    ctx.clearRect(0, 0, w, h);
    const isE = this.kind === 'gaussE';
    const col = isE ? COLORS.E : COLORS.H;
    const scaleD = 1 / (Math.PI * A_SRC * A_SRC);

    if (this.view === 'differential') {
      const c = 6;
      for (let y = 0; y < h; y += c) for (let x = 0; x < w; x += c) {
        const v = this.diff(x + c / 2, y + c / 2);
        if (Math.abs(v) < scaleD * 0.02) continue;
        ctx.fillStyle = heat(v, scaleD); ctx.fillRect(x, y, c, c);
      }
    }
    drawArrowGrid(ctx, w, h, this.field, col, 1 / (2 * Math.PI * 70));

    // closed curve
    if (this.view === 'integral') {
      ctx.save();
      ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t * 20;
      ctx.beginPath(); ctx.arc(this.cx, this.cy, this.R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(167,139,250,0.05)'; ctx.fill();
      // integrand ticks: F·n (flux) or F·t (circulation)
      const N = 64;
      const ref = 1 / (2 * Math.PI * this.R);
      for (let i = 0; i < N; i++) {
        const th = (i * 2 * Math.PI) / N;
        const x = this.cx + this.R * Math.cos(th), y = this.cy + this.R * Math.sin(th);
        const [fx, fy] = this.field(x, y);
        const val = this.kind === 'ampere' ? -(fx * -Math.sin(th) + fy * Math.cos(th)) : fx * Math.cos(th) + fy * Math.sin(th);
        const L = Math.max(-26, Math.min(26, (val / ref) * 9));
        ctx.strokeStyle = val >= 0 ? COLORS.good : COLORS.bad; ctx.lineWidth = 2.2;
        ctx.beginPath();
        if (this.kind === 'ampere') {
          // tangent ticks, drawn as short radial bars whose length is F·t
          ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(th) * L, y + Math.sin(th) * L);
        } else { ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(th) * L, y + Math.sin(th) * L); }
        ctx.stroke();
      }
      ctx.fillStyle = COLORS.accent; ctx.beginPath(); ctx.arc(this.cx + this.R, this.cy, 5, 0, 7); ctx.fill();
      ctx.restore();
    }

    // sources
    for (const s of this.srcs) {
      const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, A_SRC);
      const pos = s.q > 0;
      const c = isE ? (pos ? '255,120,90' : '90,160,255') : '220,225,240';
      g.addColorStop(0, `rgba(${c},0.95)`); g.addColorStop(1, `rgba(${c},0.35)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, A_SRC, 0, 7); ctx.fill();
      ctx.strokeStyle = `rgba(${c},1)`; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#0b0e17'; ctx.strokeStyle = '#0b0e17'; ctx.lineWidth = 2.2;
      if (isE) {
        ctx.beginPath(); ctx.moveTo(s.x - 6, s.y); ctx.lineTo(s.x + 6, s.y); if (pos) { ctx.moveTo(s.x, s.y - 6); ctx.lineTo(s.x, s.y + 6); } ctx.stroke();
      } else if (pos) { ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, 7); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x + 5, s.y + 5); ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x - 5, s.y + 5); ctx.stroke(); }
      ctx.lineWidth = 1;
    }

    // probe
    if (this.probe && !this.drag) {
      const [px, py] = this.probe;
      const dv = this.diff(px, py), rho = this.density(px, py);
      const sym = isE ? '∇·E' : this.kind === 'gaussB' ? '∇·B' : '(∇×B)z';
      const rhs = isE ? 'ρ/ε' : this.kind === 'gaussB' ? '0' : 'μJz';
      const rv = this.kind === 'gaussB' ? 0 : rho;
      ctx.font = '11px ui-monospace, monospace';
      const text = `${sym} = ${(dv / scaleD).toFixed(3)}   ${rhs} = ${(rv / scaleD).toFixed(3)}`;
      const tw = ctx.measureText(text).width + 12;
      let bx = px + 12, by = py + 12;
      if (bx + tw > w) bx = px - tw - 8;
      if (by + 22 > h) by = py - 30;
      ctx.fillStyle = 'rgba(10,12,20,0.9)'; ctx.fillRect(bx, by, tw, 20);
      ctx.fillStyle = COLORS.text; ctx.fillText(text, bx + 6, by + 14);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(px, py, 3, 0, 7); ctx.stroke();
    }

    // readout
    if (this.view === 'integral') {
      const I = this.integral(), Q = this.enclosed();
      const lhs = isE ? '∮ E·dA' : this.kind === 'gaussB' ? '∮ B·dA' : '∮ B·dl';
      const rhs = isE ? 'Q_enc / ε' : this.kind === 'gaussB' ? '(no monopoles)' : 'μ I_enc';
      const rv = this.kind === 'gaussB' ? 0 : Q;
      put(this.out, `<div class="readout-big"><span>${lhs} <small>(720-pt numerical)</small></span><b>${fmt(I)}</b></div>
        <div class="readout-big"><span>${rhs}</span><b>${fmt(rv)}</b></div>
        <div class="note">${Math.abs(I - rv) < 2e-3 ? '<span class="pill good">match</span>' : '<span class="pill bad">mismatch</span>'} ${this.kind === 'gaussB' ? 'Every B line that enters the surface also leaves it, wherever you put it.' : 'Drag the sources across the boundary: a partly enclosed source counts by the fraction inside.'}</div>`);
    } else {
      put(this.out, `<div class="note">Heat map: numerical ${isE ? '∇·E' : this.kind === 'gaussB' ? '∇·B' : '(∇×B)·ẑ'} by central differences, normalised to one unit source. ${this.kind === 'gaussB'
        ? 'It is zero everywhere, even <b>inside</b> the current-carrying wires: B field lines never start or end.'
        : 'It is non-zero only where the sources are. Away from the sources the field is non-zero but its ' + (isE ? 'divergence' : 'curl') + ' is zero.'} Hover to probe.</div>`);
    }
  }
}

// ---------- Faraday scene ----------
class FaradayScene {
  lx = 0; ly = 0; lr = 60; placed = false;
  freq = 0.35; // Hz (animation)
  view: 'integral' | 'differential' = 'integral';
  hist: { phi: number; emf: number; emfNum: number }[] = [];
  private drag: { type: 'move'; ox: number; oy: number } | { type: 'resize' } | null = null;
  constructor(public h: CanvasHandle, public out: HTMLElement) {
    const c = h.canvas;
    c.addEventListener('pointerdown', (e) => {
      const [x, y] = this.pos(e); c.setPointerCapture(e.pointerId);
      const d = Math.hypot(x - this.lx, y - this.ly);
      if (Math.abs(d - this.lr) < 12 + TOUCH_PAD) this.drag = { type: 'resize' };
      else if (d < this.lr) this.drag = { type: 'move', ox: x - this.lx, oy: y - this.ly };
    });
    c.addEventListener('pointermove', (e) => {
      const [x, y] = this.pos(e);
      const d = this.drag;
      if (!d) { const dd = Math.hypot(x - this.lx, y - this.ly); c.style.cursor = Math.abs(dd - this.lr) < 12 ? 'nwse-resize' : dd < this.lr ? 'grab' : 'default'; return; }
      if (d.type === 'move') { this.lx = x - d.ox; this.ly = y - d.oy; } else this.lr = Math.max(20, Math.hypot(x - this.lx, y - this.ly));
    });
    c.addEventListener('pointerup', () => (this.drag = null));
    grabTouches(c, (x, y) => Math.hypot(x - this.lx, y - this.ly) < this.lr + 12 + TOUCH_PAD);
  }
  private pos(e: PointerEvent): V { const r = this.h.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  get sol() { const { w, h } = this.h; return { x: w * 0.45, y: (h - 90) * 0.5, a: Math.min(w, h - 90) * 0.24 }; }
  reset() { this.placed = false; this.hist = []; }
  /** E_φ of an ideal solenoid (uniform B inside radius a) with dB/dt = bd. */
  E(x: number, y: number, bd: number): V {
    const s = this.sol;
    const dx = x - s.x, dy = y - s.y, r = Math.hypot(dx, dy) || 1e-9;
    const Ephi = r < s.a ? (-r / 2) * bd : ((-s.a * s.a) / (2 * r)) * bd;
    // φ̂ with ẑ out of the screen and screen y down: φ̂ = (dy, −dx)/r
    return [(Ephi * dy) / r, (-Ephi * dx) / r];
  }
  overlap(): number {
    const s = this.sol, d = Math.hypot(this.lx - s.x, this.ly - s.y), r1 = this.lr, r2 = s.a;
    if (d >= r1 + r2) return 0;
    if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
    const a1 = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
    const a2 = r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
    const k = 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
    return a1 + a2 - k;
  }
  draw(t: number) {
    const { ctx, w, h } = this.h;
    const s = this.sol;
    if (!this.placed) { this.lx = s.x + s.a * 0.2; this.ly = s.y; this.lr = s.a * 0.75; this.placed = true; }
    const om = 2 * Math.PI * this.freq;
    const B = Math.sin(om * t), Bd = om * Math.cos(om * t);
    ctx.clearRect(0, 0, w, h);
    const plotH = 90, H = h - plotH;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, H); ctx.clip();

    if (this.view === 'differential') {
      ctx.fillStyle = heat(-Bd, om); ctx.beginPath(); ctx.arc(s.x, s.y, s.a, 0, 7); ctx.fill();
    }
    // B region
    ctx.strokeStyle = 'rgba(76,201,240,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y, s.a, 0, 7); ctx.stroke();
    ctx.fillStyle = `rgba(76,201,240,${0.08 + 0.12 * Math.abs(B)})`; ctx.fill();
    const sp = 22;
    for (let y = s.y - s.a; y <= s.y + s.a; y += sp) for (let x = s.x - s.a; x <= s.x + s.a; x += sp) {
      if (Math.hypot(x - s.x, y - s.y) > s.a - 6) continue;
      ctx.globalAlpha = Math.abs(B);
      ctx.strokeStyle = COLORS.H; ctx.fillStyle = COLORS.H; ctx.lineWidth = 1.5;
      if (B > 0) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(x - 3.5, y - 3.5); ctx.lineTo(x + 3.5, y + 3.5); ctx.moveTo(x + 3.5, y - 3.5); ctx.lineTo(x - 3.5, y + 3.5); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    drawArrowGrid(ctx, w, H, (x, y) => this.E(x, y, Bd), COLORS.E, s.a * om * 0.15);

    // loop
    const phi = B * this.overlap();
    const emfTheory = -Bd * this.overlap();
    let emfNum = 0;
    const N = 720;
    for (let i = 0; i < N; i++) {
      const th = ((i + 0.5) * 2 * Math.PI) / N;
      const x = this.lx + this.lr * Math.cos(th), y = this.ly + this.lr * Math.sin(th);
      const [ex, ey] = this.E(x, y, Bd);
      // counter-clockwise about ẑ (out of screen) with screen-y down: tangent (sin, −cos)
      emfNum += (ex * Math.sin(th) - ey * Math.cos(th)) * (this.lr * 2 * Math.PI) / N;
    }
    if (this.view === 'integral') {
      ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2.5; ctx.setLineDash([7, 6]); ctx.lineDashOffset = emfNum > 0 ? t * 30 : -t * 30;
      ctx.beginPath(); ctx.arc(this.lx, this.ly, this.lr, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = COLORS.accent; ctx.beginPath(); ctx.arc(this.lx + this.lr, this.ly, 5, 0, 7); ctx.fill();
    }
    ctx.restore();

    // time traces
    this.hist.push({ phi, emf: emfTheory, emfNum });
    if (this.hist.length > 360) this.hist.shift();
    const mPhi = Math.PI * s.a * s.a, mEmf = mPhi * om;
    ctx.fillStyle = 'rgba(255,255,255,0.02)'; ctx.fillRect(0, H, w, plotH);
    ctx.strokeStyle = COLORS.grid; ctx.beginPath(); ctx.moveTo(0, H + plotH / 2); ctx.lineTo(w, H + plotH / 2); ctx.stroke();
    const trace = (get: (p: (typeof this.hist)[0]) => number, m: number, c: string) => {
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath();
      this.hist.forEach((p, i) => { const x = w - (this.hist.length - i) * (w / 360); const y = H + plotH / 2 - (get(p) / m) * (plotH * 0.42); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.lineWidth = 1;
    };
    trace((p) => p.phi, mPhi, COLORS.H);
    trace((p) => p.emfNum, mEmf, COLORS.E);
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = COLORS.H; ctx.fillText('Φ_B through loop', 10, H + 15);
    ctx.fillStyle = COLORS.E; ctx.fillText('EMF = ∮E·dl  (= −dΦ_B/dt, 90° behind)', 10, H + 29);

    if (this.view === 'integral') {
      put(this.out, () => md(`<div class="readout-big"><span>∮ E·dl <small>(720-pt numerical)</small></span><b>${(emfNum / mEmf).toFixed(3)}</b></div>
      <div class="readout-big"><span>−dΦ<sub>B</sub>/dt</span><b>${(emfTheory / mEmf).toFixed(3)}</b></div>
      <div class="note"><span class="pill good">match</span> Normalised to the peak EMF of a loop enclosing the whole flux tube. Move the loop <b>outside</b> the flux tube but still around it: the EMF is unchanged, even though $\\nabla\\times\\mathbf{E}=0$ everywhere on the loop.</div>`));
    } else {
      put(this.out, () => md(`<div class="note">Heat map: $(\\nabla\\times\\mathbf{E})_z = -\\partial B_z/\\partial t$, non-zero only inside the flux tube. Outside it E still circulates, but it is curl-free there, falling off as $a^2/2r$.</div>`));
    }
  }
}

// ---------- Ampère–Maxwell: charging capacitor ----------
class CapacitorScene {
  lx = 0; placed = false;
  surface: 'flat' | 'bag' = 'flat';
  maxwell = true;
  freq = 0.3;
  private dragging = false;
  constructor(public h: CanvasHandle, public out: HTMLElement) {
    const c = h.canvas;
    c.addEventListener('pointerdown', (e) => { const r = c.getBoundingClientRect(); if (Math.abs(e.clientX - r.left - this.lx) < 30 + TOUCH_PAD) { this.dragging = true; c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect(); const x = e.clientX - r.left;
      c.style.cursor = Math.abs(x - this.lx) < 30 ? 'ew-resize' : 'default';
      if (this.dragging) this.lx = Math.max(this.h.w * 0.08, Math.min(this.h.w * 0.92, x));
    });
    c.addEventListener('pointerup', () => (this.dragging = false));
    grabTouches(c, (x) => Math.abs(x - this.lx) < 30 + TOUCH_PAD);
  }
  reset() { this.placed = false; }
  draw(t: number) {
    const { ctx, w, h } = this.h;
    const cy = h * 0.46;
    const p1 = w * 0.47, p2 = w * 0.55, ph = h * 0.2; // plates and half-height
    const loopRy = h * 0.27, loopRx = 16;
    if (!this.placed) { this.lx = w * 0.27; this.placed = true; }
    const om = 2 * Math.PI * this.freq;
    const I = Math.cos(om * t); // conduction current (normalised)
    const Q = Math.sin(om * t); // plate charge ∝ ∫I
    ctx.clearRect(0, 0, w, h);

    // wire
    ctx.strokeStyle = 'rgba(220,225,240,0.75)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w * 0.03, cy); ctx.lineTo(p1, cy); ctx.moveTo(p2, cy); ctx.lineTo(w * 0.97, cy); ctx.stroke();
    // moving current dashes
    ctx.strokeStyle = COLORS.good; ctx.lineWidth = 2.5; ctx.setLineDash([6, 12]); ctx.lineDashOffset = -((t * 60 * Math.sin(om * t)) % 18);
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(I);
    ctx.beginPath(); ctx.moveTo(w * 0.03, cy); ctx.lineTo(p1, cy); ctx.moveTo(p2, cy); ctx.lineTo(w * 0.97, cy); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    // plates
    ctx.lineWidth = 6; ctx.strokeStyle = Q >= 0 ? '#ff7a5a' : '#5aa0ff';
    ctx.beginPath(); ctx.moveTo(p1, cy - ph); ctx.lineTo(p1, cy + ph); ctx.stroke();
    ctx.strokeStyle = Q >= 0 ? '#5aa0ff' : '#ff7a5a';
    ctx.beginPath(); ctx.moveTo(p2, cy - ph); ctx.lineTo(p2, cy + ph); ctx.stroke();
    // E between plates and ∂E/∂t
    ctx.lineWidth = 1.5;
    for (let y = cy - ph + 10; y <= cy + ph - 8; y += 16) {
      ctx.globalAlpha = Math.abs(Q); ctx.strokeStyle = COLORS.E; ctx.fillStyle = COLORS.E;
      if (Q >= 0) arrow(ctx, p1 + 6, y, p2 - 6, y, 5); else arrow(ctx, p2 - 6, y, p1 + 6, y, 5);
    }
    ctx.globalAlpha = 1;
    if (this.maxwell) {
      ctx.strokeStyle = COLORS.accent; ctx.setLineDash([3, 4]); ctx.globalAlpha = 0.3 + 0.7 * Math.abs(I);
      ctx.beginPath(); ctx.moveTo(p1 + 4, cy - 4); ctx.lineTo(p2 - 4, cy - 4); ctx.moveTo(p1 + 4, cy + 4); ctx.lineTo(p2 - 4, cy + 4); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // surface bounded by the loop
    const inGap = this.lx > p1 && this.lx < p2;
    ctx.fillStyle = 'rgba(167,139,250,0.13)'; ctx.strokeStyle = 'rgba(167,139,250,0.7)'; ctx.lineWidth = 1.5;
    if (this.surface === 'flat') {
      ctx.beginPath(); ctx.ellipse(this.lx, cy, loopRx, loopRy, 0, 0, 7); ctx.fill();
    } else {
      // bag reaching to the middle of the gap (or, from inside the gap, back across the wire)
      const tip = inGap ? w * 0.3 : (p1 + p2) / 2;
      ctx.beginPath();
      ctx.moveTo(this.lx, cy - loopRy);
      ctx.bezierCurveTo(tip, cy - loopRy * 1.05, tip, cy - loopRy * 0.2, tip, cy);
      ctx.bezierCurveTo(tip, cy + loopRy * 0.2, tip, cy + loopRy * 1.05, this.lx, cy + loopRy);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // loop + B arrows
    const cut = (this.lx < p1 || this.lx > p2) !== (this.surface === 'bag') ? 'cond' : 'disp';
    const Ic = cut === 'cond' ? I : 0;
    const Id = cut === 'disp' ? I : 0;
    const Bcirc = Ic + (this.maxwell ? Id : 0);
    ctx.strokeStyle = COLORS.H; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(this.lx, cy, loopRx, loopRy, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = COLORS.H; ctx.lineWidth = 2;
    for (const k of [0, 1, 2, 3]) {
      const th = (k * Math.PI) / 2 + Math.PI / 4;
      const x = this.lx + loopRx * Math.cos(th), y = cy + loopRy * Math.sin(th);
      const tx = -loopRx * Math.sin(th), ty = loopRy * Math.cos(th);
      const n = Math.hypot(tx, ty), L = 22 * Bcirc;
      if (Math.abs(L) > 1) arrow(ctx, x, y, x + (tx / n) * L, y + (ty / n) * L, 7);
    }

    ctx.font = '12px ui-monospace, monospace'; ctx.fillStyle = COLORS.dim; ctx.textAlign = 'center';
    ctx.fillText('drag the loop ↔', this.lx, cy + loopRy + 22);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.good; ctx.fillText('conduction current I', w * 0.04, cy - 14);
    ctx.fillStyle = COLORS.E; ctx.fillText('E between plates', p2 + 10, cy - ph - 8);

    const bothSurfaces = (s: 'flat' | 'bag') => {
      const c = (this.lx < p1 || this.lx > p2) !== (s === 'bag');
      return c ? I : this.maxwell ? I : 0;
    };
    const flat = bothSurfaces('flat'), bag = bothSurfaces('bag');
    const ok = Math.abs(flat - bag) < 1e-9;
    put(this.out, () => md(`
      <div class="readout-big"><span>$\\mu I_{enc}$ through surface</span><b>${Ic.toFixed(3)}</b></div>
      <div class="readout-big"><span>$\\mu\\varepsilon\\, d\\Phi_E/dt$ through surface</span><b>${this.maxwell ? Id.toFixed(3) : '<s>' + Id.toFixed(3) + '</s>'}</b></div>
      <div class="readout-big"><span>$\\oint \\mathbf{B}\\cdot d\\mathbf{l}$: flat vs bag</span><b style="color:${ok ? COLORS.good : COLORS.bad}">${flat.toFixed(3)} / ${bag.toFixed(3)}</b></div>
      <div class="note">${ok
        ? '<span class="pill good">consistent</span> Both surfaces share the same boundary loop, so they must give the same circulation. The displacement current makes that true.'
        : '<span class="pill bad">contradiction</span> Without Maxwell’s term the circulation depends on which surface you pick, but the loop has not changed. This inconsistency is what Maxwell fixed.'}</div>`));
  }
}

// ---------- page ----------
interface LawDef {
  n: string; title: string; integral: string; differential: string; phasor?: string;
  textI: string; textD: string;
}
const LAWS: LawDef[] = [
  {
    n: '01', title: 'Gauss’s law',
    integral: String.raw`\oint_S \mathbf{E}\cdot d\mathbf{A} = \frac{Q_{enc}}{\varepsilon}`,
    differential: String.raw`\nabla\cdot\mathbf{E} = \frac{\rho}{\varepsilon}`,
    textI: 'Net electric flux out of any closed surface equals the enclosed charge over $\\varepsilon$. The surface’s size and shape do not matter, and neither do charges outside it: their flux enters and leaves.',
    textD: 'Shrink the surface to a point and divide by its volume: by the divergence theorem $\\oint_S \\mathbf{E}\\cdot d\\mathbf{A} = \\int_V \\nabla\\cdot\\mathbf{E}\\, dV$, so the flux per unit volume is the local charge density.',
  },
  {
    n: '02', title: 'Gauss’s law for magnetism',
    integral: String.raw`\oint_S \mathbf{B}\cdot d\mathbf{A} = 0`,
    differential: String.raw`\nabla\cdot\mathbf{B} = 0`,
    textI: 'There are no magnetic charges. Whatever B flux enters a closed surface also leaves it. The sources here are a ⊙/⊗ current pair (a 2D magnetic dipole). Drag the surface anywhere.',
    textD: 'B is solenoidal, so field lines close on themselves. This is also why B can be written as $\\mathbf{B}=\\nabla\\times\\mathbf{A}$, because $\\nabla\\cdot(\\nabla\\times\\mathbf{A})\\equiv 0$.',
  },
  {
    n: '03', title: 'Faraday’s law',
    integral: String.raw`\oint_C \mathbf{E}\cdot d\mathbf{l} = -\frac{d\Phi_B}{dt}`,
    differential: String.raw`\nabla\times\mathbf{E} = -\frac{\partial\mathbf{B}}{\partial t}`,
    phasor: String.raw`\nabla\times\mathbf{E} = -j\omega\mathbf{B}`,
    textI: 'A changing magnetic flux drives a circulating electric field (an EMF). The minus sign is Lenz’s law: the EMF lags the flux by 90°. Here a long solenoid’s flux tube points out of the screen with $B(t)=B_0\\sin\\omega t$.',
    textD: 'Apply Stokes’ theorem $\\oint_C\\mathbf{E}\\cdot d\\mathbf{l}=\\int_S(\\nabla\\times\\mathbf{E})\\cdot d\\mathbf{A}$ to every surface. The curl of E is set locally by $\\partial\\mathbf{B}/\\partial t$. With phasors $e^{j\\omega t}$, $\\partial/\\partial t\\to j\\omega$.',
  },
  {
    n: '04', title: 'Ampère–Maxwell law',
    integral: String.raw`\oint_C \mathbf{B}\cdot d\mathbf{l} = \mu I_{enc} + \mu\varepsilon\frac{d\Phi_E}{dt}`,
    differential: String.raw`\nabla\times\mathbf{B} = \mu\mathbf{J} + \mu\varepsilon\frac{\partial\mathbf{E}}{\partial t}`,
    phasor: String.raw`\nabla\times\mathbf{B} = \mu\mathbf{J} + j\omega\mu\varepsilon\mathbf{E}`,
    textI: 'Currents (and changing E) curl B. <b>Steady currents</b>: drag wires in and out of the loop. <b>Charging capacitor</b>: the same loop bounds two different surfaces, which only agree once the displacement current $\\varepsilon\\,\\partial\\mathbf{E}/\\partial t$ is included.',
    textD: 'The displacement current is the term that couples E and B both ways, which is what makes waves possible: a changing B makes E (Faraday), and a changing E makes B (Maxwell).',
  },
];

const maxwell: PageModule = {
  mount(root) {
    const cleanups: Cleanup[] = [];
    root.append(
      el('header', { class: 'page-head' },
        el('div', { class: 'kicker' }, 'Module 01'),
        el('h1', {}, 'Maxwell’s equations, live'),
        el('p', { class: 'lede', html: md('Every number on this page is computed: flux and circulation are summed over 720 points around the curve, and divergence and curl come from finite differences of the field. Switch between <b>integral</b> (global) and <b>differential</b> (local) form to see the same law from both sides.') }),
      ),
    );
    const style = el('style', {}, `.readout-big{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:6px 0;border-bottom:1px solid var(--line);font-size:.9rem;color:var(--dim)}.readout-big b{font-family:var(--mono);color:var(--text);font-size:1.05rem;font-weight:500}.readout-big small{color:var(--faint)}`);
    root.append(style);

    LAWS.forEach((L, idx) => {
      const canvas = el('canvas');
      const stage = el('div', { class: 'stage' }, canvas, el('div', { class: 'hint' }, idx === 2 ? 'drag the loop · drag its edge to resize' : 'drag sources · drag inside/edge of the curve · hover to probe'));
      const eq = el('div', { class: 'eq' });
      const text = el('p', { class: 'note' });
      const out = el('div', {});
      const extra = el('div', { class: 'btnrow' });
      let mode: 'integral' | 'differential' = 'integral';
      const render = () => {
        eq.innerHTML = tex(mode === 'integral' ? L.integral : L.differential, true) + (mode === 'differential' && L.phasor ? `<div class="note">phasor form: ${tex(L.phasor)}</div>` : '');
        text.innerHTML = md(mode === 'integral' ? L.textI : L.textD);
      };
      const seg = segmented([{ value: 'integral', label: 'Integral form' }, { value: 'differential', label: 'Differential form' }], mode, (v) => { mode = v; render(); setView(v); });
      const side = el('div', { class: 'card' }, el('div', { class: 'num' }, `LAW ${L.n}`), el('h2', {}, L.title), seg.root, eq, text, out, el('div', { style: 'height:10px' }), extra);
      root.append(el('section', { class: 'law' }, stage, side));
      render();

      const h = fitCanvas(canvas);
      let setView: (v: 'integral' | 'differential') => void = () => {};
      if (idx === 0 || idx === 1) {
        const sc = new StaticScene(idx === 0 ? 'gaussE' : 'gaussB', h, out);
        setView = (v) => (sc.view = v);
        if (idx === 0) extra.append(button('+ charge', () => sc.add(1)), button('− charge', () => sc.add(-1)));
        else extra.append(button('+ current ⊙', () => sc.add(1)), button('+ current ⊗', () => sc.add(-1)));
        extra.append(button('Reset', () => sc.reset()));
        cleanups.push(loop((_, t) => sc.draw(t)));
      } else if (idx === 2) {
        const sc = new FaradayScene(h, out);
        setView = (v) => (sc.view = v);
        extra.append(button('Reset loop', () => sc.reset()));
        cleanups.push(loop((_, t) => sc.draw(t)));
      } else {
        const st = new StaticScene('ampere', h, out);
        const cap = new CapacitorScene(h, out);
        let sub: 'wires' | 'cap' = 'wires';
        setView = (v) => (st.view = v);
        const wiresBtns = el('div', { class: 'btnrow' }, button('+ current ⊙', () => st.add(1)), button('+ current ⊗', () => st.add(-1)), button('Reset', () => st.reset()));
        const surf = segmented([{ value: 'flat', label: 'Flat disc' }, { value: 'bag', label: 'Bag surface' }], 'flat', (v) => (cap.surface = v as 'flat' | 'bag'));
        const mx = segmented([{ value: 'on', label: 'With $\\varepsilon\\,\\partial E/\\partial t$' }, { value: 'off', label: 'Ampère only' }], 'on', (v) => (cap.maxwell = v === 'on'));
        const capBtns = el('div', { class: 'btnrow' }, surf.root, mx.root);
        capBtns.style.display = 'none';
        const subSeg = segmented([{ value: 'wires', label: 'Steady currents' }, { value: 'cap', label: 'Charging capacitor' }], 'wires', (v) => {
          sub = v as 'wires' | 'cap';
          wiresBtns.style.display = sub === 'wires' ? '' : 'none';
          capBtns.style.display = sub === 'cap' ? '' : 'none';
          seg.root.style.display = sub === 'wires' ? '' : 'none';
          (stage.querySelector('.hint') as HTMLElement).textContent = sub === 'wires' ? 'drag wires · drag inside/edge of the loop · hover to probe' : '';
          if (sub === 'cap') { mode = 'integral'; seg.set('integral'); render(); }
        });
        (stage.querySelector('.hint') as HTMLElement).textContent = 'drag wires · drag inside/edge of the loop · hover to probe';
        extra.append(subSeg.root, wiresBtns, capBtns);
        extra.style.flexDirection = 'column'; extra.style.alignItems = 'flex-start';
        cleanups.push(loop((_, t) => (sub === 'wires' ? st.draw(t) : cap.draw(t))));
      }
      cleanups.push(() => h.dispose());
    });

    root.append(el('div', { class: 'callout', html: md(`<span class="title">Why the 2D picture is honest</span>The sources are infinitely long line charges and line currents seen end-on, so the fields fall off as $1/r$ instead of $1/r^2$. In 2D the Gaussian “surface” is a cylinder of unit length, and its flux is the line integral of $\\mathbf{E}\\cdot\\hat{n}$ around the circle. Both theorems still hold exactly, as the numerical readouts show.`) }));
    return () => cleanups.forEach((c) => c());
  },
};
export default maxwell;
