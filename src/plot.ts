// Minimal canvas line plot with log/linear axes, legend and a hover crosshair.
import { COLORS, fitCanvas, CanvasHandle } from './ui';

export interface Series {
  name: string;
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  color: string;
  dash?: number[];
  width?: number;
  points?: boolean;
  line?: boolean; // with points: also join them
}
export interface Marker {
  x: number;
  label: string;
  color?: string;
}
export interface Band {
  x0: number;
  x1: number;
  color: string;
  label?: string;
}
export interface PlotOpts {
  xlabel: string;
  ylabel: string;
  xlog?: boolean;
  ylog?: boolean;
  xfmt?: (v: number) => string;
  yfmt?: (v: number) => string;
  xrange?: [number, number];
  yrange?: [number, number];
  hoverFmt?: (x: number, ys: { name: string; y: number; color: string }[]) => string;
}

export class Plot {
  private h: CanvasHandle;
  private series: Series[] = [];
  private markers: Marker[] = [];
  private bands: Band[] = [];
  private hoverX: number | null = null;
  private pad = { l: 64, r: 16, t: 14, b: 40 };
  private xr: [number, number] = [0, 1];
  private yr: [number, number] = [0, 1];

  constructor(canvas: HTMLCanvasElement, public opts: PlotOpts) {
    this.h = fitCanvas(canvas, () => this.draw());
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.hoverX = e.clientX - r.left;
      this.draw();
    });
    canvas.addEventListener('pointerleave', () => { this.hoverX = null; this.draw(); });
  }
  dispose() { this.h.dispose(); }

  set(series: Series[], markers: Marker[] = [], bands: Band[] = []) {
    this.series = series; this.markers = markers; this.bands = bands;
    this.autoRange();
    this.draw();
  }

  private tx = (v: number) => (this.opts.xlog ? Math.log10(v) : v);
  private ty = (v: number) => (this.opts.ylog ? Math.log10(v) : v);

  private autoRange() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of this.series) for (let i = 0; i < s.x.length; i++) {
      const x = this.tx(s.x[i]), y = this.ty(s.y[i]);
      if (!isFinite(x) || !isFinite(y)) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (this.opts.xrange) [x0, x1] = this.opts.xrange.map(this.tx) as [number, number];
    if (this.opts.yrange) [y0, y1] = this.opts.yrange.map(this.ty) as [number, number];
    if (!isFinite(x0)) { x0 = 0; x1 = 1; }
    if (!isFinite(y0)) { y0 = 0; y1 = 1; }
    if (y1 - y0 < 1e-12) { y0 -= 1; y1 += 1; }
    if (!this.opts.yrange) {
      const m = (y1 - y0) * 0.06;
      y0 -= m; y1 += m;
      if (this.opts.ylog) { y0 = Math.floor(y0); y1 = Math.ceil(y1); }
    }
    this.xr = [x0, x1]; this.yr = [y0, y1];
  }

  private px(v: number) { const { l, r } = this.pad; return l + ((this.tx(v) - this.xr[0]) / (this.xr[1] - this.xr[0])) * (this.h.w - l - r); }
  private py(v: number) { const { t, b } = this.pad; return t + (1 - (this.ty(v) - this.yr[0]) / (this.yr[1] - this.yr[0])) * (this.h.h - t - b); }
  private invx(p: number) { const { l, r } = this.pad; const u = this.xr[0] + ((p - l) / (this.h.w - l - r)) * (this.xr[1] - this.xr[0]); return this.opts.xlog ? 10 ** u : u; }

  draw() {
    if (!this.h) return; // fitCanvas fires its first resize during construction
    const { ctx, w, h } = this.h;
    const { l, r, t, b } = this.pad;
    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';

    for (const band of this.bands) {
      const a = Math.max(l, this.px(band.x0)), c = Math.min(w - r, this.px(band.x1));
      if (c <= a) continue;
      ctx.fillStyle = band.color;
      ctx.fillRect(a, t, c - a, h - t - b);
      if (band.label) {
        ctx.fillStyle = COLORS.dim; ctx.textAlign = 'center';
        ctx.fillText(band.label, (a + c) / 2, t + 12);
      }
    }

    // grid + ticks
    ctx.strokeStyle = COLORS.grid; ctx.fillStyle = COLORS.dim; ctx.lineWidth = 1;
    const xt = ticks(this.xr, !!this.opts.xlog), yt = ticks(this.yr, !!this.opts.ylog);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const v of xt) {
      const x = this.px(v);
      ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x, h - b); ctx.stroke();
      ctx.fillText((this.opts.xfmt ?? defFmt)(v), x, h - b + 6);
    }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of yt) {
      const y = this.py(v);
      ctx.beginPath(); ctx.moveTo(l, y); ctx.lineTo(w - r, y); ctx.stroke();
      ctx.fillText((this.opts.yfmt ?? defFmt)(v), l - 6, y);
    }
    ctx.strokeStyle = COLORS.axis;
    ctx.strokeRect(l, t, w - l - r, h - t - b);

    ctx.fillStyle = COLORS.dim; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(this.opts.xlabel, l + (w - l - r) / 2, h - 4);
    ctx.save(); ctx.translate(12, t + (h - t - b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(this.opts.ylabel, 0, 0); ctx.restore();

    ctx.save();
    ctx.beginPath(); ctx.rect(l, t, w - l - r, h - t - b); ctx.clip();
    for (const m of this.markers) {
      const x = this.px(m.x);
      ctx.strokeStyle = m.color ?? COLORS.accent; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x, h - b); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = m.color ?? COLORS.accent; ctx.textAlign = 'left';
      ctx.fillText(m.label, x + 4, h - b - 6);
    }
    for (const s of this.series) {
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width ?? 2; ctx.setLineDash(s.dash ?? []);
      if (!s.points || s.line) {
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i < s.x.length; i++) {
          const X = this.px(s.x[i]), Y = this.py(s.y[i]);
          if (!isFinite(X) || !isFinite(Y)) { pen = false; continue; }
          if (!pen) { ctx.moveTo(X, Y); pen = true; } else ctx.lineTo(X, Y);
        }
        ctx.stroke();
      }
      if (s.points) {
        ctx.beginPath();
        for (let i = 0; i < s.x.length; i++) {
          const X = this.px(s.x[i]), Y = this.py(s.y[i]);
          if (!isFinite(X) || !isFinite(Y)) continue;
          ctx.moveTo(X + 3.5, Y); ctx.arc(X, Y, 3.5, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();

    // legend
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let ly = t + 12;
    const lx = l + 12;
    for (const s of this.series) {
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = 2; ctx.setLineDash(s.dash ?? []);
      if (!s.points || s.line) { ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 18, ly); ctx.stroke(); }
      if (s.points) { ctx.beginPath(); ctx.arc(lx + 9, ly, 3.5, 0, 7); ctx.fill(); }
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.text; ctx.fillText(s.name, lx + 24, ly);
      ly += 16;
    }

    if (this.hoverX !== null && this.hoverX > l && this.hoverX < w - r) {
      const xv = this.invx(this.hoverX);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.moveTo(this.hoverX, t); ctx.lineTo(this.hoverX, h - b); ctx.stroke();
      const ys = this.series.filter((s) => !s.points || s.line).map((s) => ({ name: s.name, color: s.color, y: interp(s, xv, !!this.opts.xlog) }));
      for (const y of ys) {
        if (!isFinite(y.y)) continue;
        ctx.fillStyle = y.color; ctx.beginPath(); ctx.arc(this.hoverX, this.py(y.y), 3.5, 0, 7); ctx.fill();
      }
      const text = this.opts.hoverFmt ? this.opts.hoverFmt(xv, ys) : `${(this.opts.xfmt ?? defFmt)(xv)}`;
      const lines = text.split('\n');
      const bw = Math.max(...lines.map((s) => ctx.measureText(s).width)) + 14;
      const bh = lines.length * 15 + 8;
      let bx = this.hoverX + 10;
      if (bx + bw > w - r) bx = this.hoverX - 10 - bw;
      ctx.fillStyle = 'rgba(12,15,26,0.92)'; ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(bx, h - b - bh - 8, bw, bh); ctx.strokeRect(bx, h - b - bh - 8, bw, bh);
      ctx.fillStyle = COLORS.text; ctx.textBaseline = 'top';
      lines.forEach((s, i) => ctx.fillText(s, bx + 7, h - b - bh - 4 + i * 15));
    }
  }
}

function interp(s: Series, x: number, xlog: boolean): number {
  const f = (v: number) => (xlog ? Math.log10(v) : v);
  const X = f(x);
  for (let i = 1; i < s.x.length; i++) {
    const a = f(s.x[i - 1]), b = f(s.x[i]);
    if ((X >= a && X <= b) || (X <= a && X >= b)) {
      const u = (X - a) / (b - a || 1);
      return s.y[i - 1] + u * (s.y[i] - s.y[i - 1]);
    }
  }
  return NaN;
}

function ticks([a, b]: [number, number], log: boolean): number[] {
  const out: number[] = [];
  if (log) {
    if (b - a < 1.6) {
      // short span: 1-2-5 ticks
      for (let e = Math.floor(a); e <= Math.ceil(b); e++) for (const m of [1, 2, 5]) {
        const v = m * 10 ** e, l = Math.log10(v);
        if (l >= a - 1e-9 && l <= b + 1e-9) out.push(v);
      }
      return out;
    }
    const step = Math.max(1, Math.ceil((b - a) / 8));
    for (let e = Math.ceil(a); e <= b + 1e-9; e += step) out.push(10 ** e);
    return out;
  }
  const span = b - a;
  const raw = span / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => span / s <= 7) ?? 10 * mag;
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-12; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

function defFmt(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 || a < 1e-2) {
    const e = Math.round(Math.log10(a));
    if (Math.abs(a / 10 ** e - 1) < 1e-6) return `1e${e}`;
    return v.toExponential(1);
  }
  return String(Number(v.toPrecision(4)));
}
