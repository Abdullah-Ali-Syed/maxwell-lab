import katex from 'katex';

export const COLORS = {
  E: '#ffb547',
  H: '#4cc9f0',
  accent: '#a78bfa',
  good: '#4ade80',
  bad: '#f87171',
  text: '#e6e8ef',
  dim: '#8b93a7',
  grid: 'rgba(255,255,255,0.07)',
  axis: 'rgba(255,255,255,0.25)',
  bg: '#0b0e17',
};

export type Cleanup = () => void;
export interface PageModule {
  mount(root: HTMLElement): Cleanup;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v);
  }
  for (const c of children) e.append(c);
  return e;
}

export function tex(src: string, display = false): string {
  return katex.renderToString(src, { displayMode: display, throwOnError: false, trust: true, strict: false });
}

/** Replace $$…$$ and $…$ in an HTML string with KaTeX markup. */
export function md(html: string): string {
  return html
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, s) => tex(s, true))
    .replace(/\$([^$\n]+?)\$/g, (_, s) => tex(s, false));
}

export function html(s: string): HTMLElement {
  const d = document.createElement('div');
  d.innerHTML = md(s);
  return d;
}

export interface SliderOpts {
  label: string;
  min: number;
  max: number;
  value: number;
  step?: number;
  log?: boolean;
  format?: (v: number) => string;
  onInput: (v: number) => void;
}
export interface Slider {
  root: HTMLElement;
  get(): number;
  set(v: number, fire?: boolean): void;
}
export function slider(o: SliderOpts): Slider {
  const input = el('input', { type: 'range', min: '0', max: '1000', step: '1' });
  const out = el('span', { class: 'slider-value' });
  const lab = el('label', { class: 'slider' }, el('span', { class: 'slider-label', html: md(o.label) }), out, input);
  const toPos = (v: number) =>
    o.log ? (Math.log(v / o.min) / Math.log(o.max / o.min)) * 1000 : ((v - o.min) / (o.max - o.min)) * 1000;
  const fromPos = (p: number) => {
    let v = o.log ? o.min * Math.pow(o.max / o.min, p / 1000) : o.min + ((o.max - o.min) * p) / 1000;
    if (o.step) v = Math.round(v / o.step) * o.step;
    return v;
  };
  let value = o.value;
  const fmt = o.format ?? ((v: number) => v.toPrecision(3));
  const show = () => (out.textContent = fmt(value));
  input.value = String(toPos(value));
  show();
  input.addEventListener('input', () => {
    value = fromPos(Number(input.value));
    show();
    o.onInput(value);
  });
  return {
    root: lab,
    get: () => value,
    set(v, fire = false) {
      value = v;
      input.value = String(toPos(v));
      show();
      if (fire) o.onInput(v);
    },
  };
}

export function select<T extends string>(
  label: string,
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): { root: HTMLElement; set(v: T): void; get(): T } {
  const s = el('select');
  for (const o of options) s.append(el('option', { value: o.value }, o.label));
  s.value = value;
  s.addEventListener('change', () => onChange(s.value as T));
  return { root: el('label', { class: 'select' }, el('span', { class: 'slider-label' }, label), s), set: (v) => (s.value = v), get: () => s.value as T };
}

export function segmented<T extends string>(
  options: { value: T; label: string }[],
  value: T,
  onChange: (v: T) => void,
): { root: HTMLElement; set(v: T): void } {
  const root = el('div', { class: 'seg', role: 'tablist' });
  const btns = options.map((o) => {
    const b = el('button', { type: 'button', html: md(o.label) });
    b.addEventListener('click', () => { set(o.value); onChange(o.value); });
    root.append(b);
    return [o.value, b] as const;
  });
  const set = (v: T) => btns.forEach(([k, b]) => b.classList.toggle('on', k === v));
  set(value);
  return { root, set };
}

export function button(label: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = el('button', { type: 'button', class: `btn ${cls}`, html: md(label) });
  b.addEventListener('click', onClick);
  return b;
}

export interface CanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number; // CSS px
  h: number;
  dpr: number;
  dispose(): void;
}
/** Canvas that tracks its CSS box and renders at device pixel ratio. */
export function fitCanvas(canvas: HTMLCanvasElement, onResize?: () => void): CanvasHandle {
  const ctx = canvas.getContext('2d')!;
  const hnd: CanvasHandle = { canvas, ctx, w: 1, h: 1, dpr: 1, dispose: () => ro.disconnect() };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    hnd.w = Math.max(1, r.width);
    hnd.h = Math.max(1, r.height);
    hnd.dpr = dpr;
    canvas.width = Math.round(hnd.w * dpr);
    canvas.height = Math.round(hnd.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onResize?.();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  return hnd;
}

/** requestAnimationFrame loop; callback gets elapsed seconds since the previous frame. */
export function loop(fn: (dt: number, t: number) => void): Cleanup {
  let id = 0, last = performance.now(), alive = true;
  const tick = (now: number) => {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fn(dt, now / 1000);
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(id); };
}

export function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, head = 6) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const len = Math.hypot(x1 - x0, y1 - y0);
  const hh = Math.min(head, len * 0.5);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - hh * Math.cos(a - 0.45), y1 - hh * Math.sin(a - 0.45));
  ctx.lineTo(x1 - hh * Math.cos(a + 0.45), y1 - hh * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.fill();
}

export function readout(rows: [string, string][]): HTMLElement {
  const t = el('dl', { class: 'readout' });
  for (const [k, v] of rows) t.append(el('dt', { html: md(k) }), el('dd', { html: v }));
  return t;
}

export function pageHeader(kicker: string, title: string, lede: string): HTMLElement {
  return el('header', { class: 'page-head' },
    el('div', { class: 'kicker' }, kicker),
    el('h1', { html: md(title) }),
    el('p', { class: 'lede', html: md(lede) }),
  );
}

/** Extra hit radius (px) for fingers on touch screens. */
export const TOUCH_PAD = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 12 : 0;

/**
 * Let the page scroll when a finger lands on empty canvas, but claim the gesture
 * (block scrolling) when it starts on something draggable. The canvas keeps
 * touch-action: pan-y, so horizontal drags always reach the pointer handlers.
 */
export function grabTouches(canvas: HTMLCanvasElement, hit: (x: number, y: number) => boolean) {
  canvas.classList.add('scrollable');
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const r = canvas.getBoundingClientRect(), t = e.touches[0];
    if (hit(t.clientX - r.left, t.clientY - r.top)) e.preventDefault();
  }, { passive: false });
}
