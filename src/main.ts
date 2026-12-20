import 'katex/dist/katex.min.css';
import './style.css';
import { el, md, PageModule, Cleanup } from './ui';
import home from './modules/home';
import maxwell from './modules/maxwell';
import derivation from './modules/derivation';
import planewave from './modules/planewave';
import fdtd from './modules/fdtd';
import lossy from './modules/lossy';
import validation from './modules/validation';

interface Route { path: string; label: string; num?: string; mod: PageModule }
export const ROUTES: Route[] = [
  { path: '', label: 'Overview', mod: home },
  { path: 'maxwell', label: 'Maxwell’s equations', num: '01', mod: maxwell },
  { path: 'derivation', label: 'Wave equation', num: '02', mod: derivation },
  { path: 'planewave', label: 'Plane-wave lab', num: '03', mod: planewave },
  { path: 'fdtd', label: 'FDTD sandbox', num: '04', mod: fdtd },
  { path: 'lossy', label: 'Lossy media', num: '05', mod: lossy },
  { path: 'validation', label: 'Validation', num: '06', mod: validation },
];

const app = document.getElementById('app')!;
const nav = el('nav', { class: 'nav' });
const brand = el('a', { class: 'brand', href: '#/' },
  el('span', { class: 'brand-mark', html: `<svg viewBox="0 0 32 32" width="22" height="22"><path d="M3 16c3-9 6-9 9 0s6 9 9 0 6-9 8-2" fill="none" stroke="#ffb547" stroke-width="2.6" stroke-linecap="round"/><path d="M3 16c3 5 6 5 9 0s6-5 9 0 6 5 8 1" fill="none" stroke="#4cc9f0" stroke-width="1.6" stroke-linecap="round" opacity=".8"/></svg>` }),
  el('span', {}, 'Maxwell', el('b', {}, 'Lab')),
);
const links = el('div', { class: 'nav-links' });
const burger = el('button', { class: 'burger', type: 'button', 'aria-label': 'Menu' }, '☰');
burger.addEventListener('click', () => nav.classList.toggle('open'));
for (const r of ROUTES) {
  const a = el('a', { href: `#/${r.path}`, 'data-path': r.path });
  if (r.num) a.append(el('span', { class: 'num' }, r.num));
  a.append(r.label);
  a.addEventListener('click', () => nav.classList.remove('open'));
  links.append(a);
}
nav.append(brand, burger, links);
const main = el('main', { class: 'main' });
const footer = el('footer', { class: 'foot', html: md(
  `Built from first principles: Maxwell’s equations → Yee FDTD. All simulations run in your browser.
   <span class="sep">·</span> Notation: phasors use $e^{j\\omega t}$, so $\\partial/\\partial t \\to j\\omega$.`) });
app.append(nav, main);

let cleanup: Cleanup | null = null;
async function render() {
  const path = location.hash.replace(/^#\/?/, '').split('?')[0];
  const route = ROUTES.find((r) => r.path === path) ?? ROUTES[0];
  cleanup?.();
  main.innerHTML = '';
  for (const a of links.querySelectorAll('a')) a.classList.toggle('on', a.getAttribute('data-path') === route.path);
  const page = el('div', { class: `page page-${route.path || 'home'}` });
  main.append(page);
  cleanup = route.mod.mount(page);
  // pager
  const i = ROUTES.indexOf(route);
  const pager = el('div', { class: 'pager' });
  if (i > 0) pager.append(el('a', { href: `#/${ROUTES[i - 1].path}`, class: 'prev' }, `← ${ROUTES[i - 1].label}`));
  else pager.append(el('span'));
  if (i < ROUTES.length - 1) pager.append(el('a', { href: `#/${ROUTES[i + 1].path}`, class: 'next' }, `${ROUTES[i + 1].label} →`));
  main.append(pager, footer);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);
render();
