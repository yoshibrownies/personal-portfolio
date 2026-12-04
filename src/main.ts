import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { Field } from './field';

declare global {
  interface Window {
    __introStarted?: boolean;
  }
}

window.__introStarted = true;
gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections = Array.from(document.querySelectorAll<HTMLElement>('main > section[data-stage]'));
const stageNames = ['thought', 'structure', 'identity', 'signal'];

/* ---------------- Smooth scroll (one engine: Lenis, skipped under reduced motion) ---------------- */
let lenis: Lenis | null = null;
if (!reduceMotion) {
  lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: id === 'home' ? 0 : -8 });
  else el.scrollIntoView({ behavior: 'auto' });
  history.replaceState(null, '', id === 'home' ? location.pathname : `#${id}`);
}

document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!.slice(1);
    if (!id || !document.getElementById(id)) return;
    e.preventDefault();
    scrollToId(id);
    if (id === 'main') document.getElementById('main')?.focus({ preventScroll: true });
  });
});
document.getElementById('main')?.setAttribute('tabindex', '-1');

document.querySelectorAll<HTMLButtonElement>('.rail-item').forEach((btn) => {
  btn.addEventListener('click', () => scrollToId(btn.dataset.target!));
});

/* ---------------- 3D field ---------------- */
let field: Field | null = null;
let pendingProgress = 0;
const canvas = document.getElementById('field') as HTMLCanvasElement | null;
// Three.js loads as its own chunk so the text paints first.
import('./field')
  .then(({ Field, webglAvailable }) => {
    if (!canvas || !webglAvailable()) throw new Error('WebGL unavailable');
    field = new Field(canvas, reduceMotion);
    field.setProgress(pendingProgress);
    if (import.meta.env.DEV) (window as unknown as { __field: Field }).__field = field;
    field.start();
    startHud();
  })
  .catch((err) => {
    console.info('Particle field disabled:', err?.message ?? err);
    root.classList.add('no-webgl');
  });

function setFieldProgress(p: number) {
  pendingProgress = p;
  field?.setProgress(p);
}

/* Global chapter progress: 0 at hero, 1 at Work, 2 at About, 3 at Roles. */
sections.slice(1).forEach((section, i) => {
  ScrollTrigger.create({
    trigger: section,
    start: 'top 85%',
    end: 'top 15%',
    onUpdate: (self) => setFieldProgress(i + self.progress),
    onLeave: () => setFieldProgress(i + 1),
    onLeaveBack: () => setFieldProgress(i),
  });
});

/* Active chapter for header nav, rail and HUD. */
const railItems = Array.from(document.querySelectorAll<HTMLButtonElement>('.rail-item'));
const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.site-nav a'));
const hudState = document.getElementById('hud-state');
function setActive(index: number) {
  railItems.forEach((b, i) => (i === index ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  const id = sections[index]?.id;
  navLinks.forEach((a) =>
    a.getAttribute('href') === `#${id}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'),
  );
  if (hudState) hudState.textContent = stageNames[index] ?? '';
}
sections.forEach((section, i) => {
  ScrollTrigger.create({
    trigger: section,
    start: 'top 50%',
    end: 'bottom 50%',
    onToggle: (self) => self.isActive && setActive(i),
  });
});

/* Hero HUD: live pointer readout (decorative, aria-hidden). */
const hudXY = document.getElementById('hud-xy');
function startHud() {
  if (!hudXY || !field || reduceMotion) return;
  let last = '';
  gsap.ticker.add(() => {
    if (!field) return;
    const p = field.getPointer();
    const s = `x ${p.x.toFixed(2)} y ${p.y.toFixed(2)}`;
    if (s !== last) {
      hudXY.textContent = s;
      last = s;
    }
  });
}

/* ---------------- Choreography ---------------- */
function splitWords(el: HTMLElement) {
  const label = el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  el.setAttribute('aria-label', label);
  const walk = (node: Node): Node[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = (node.textContent ?? '').split(/(\s+)/);
      return parts.map((part) => {
        if (/^\s+$/.test(part) || part === '') return document.createTextNode(part);
        const outer = document.createElement('span');
        outer.className = 'word';
        outer.setAttribute('aria-hidden', 'true');
        const inner = document.createElement('span');
        inner.className = 'word-inner';
        inner.textContent = part;
        outer.appendChild(inner);
        return outer;
      });
    }
    if (node instanceof HTMLElement) {
      const clone = node.cloneNode(false) as HTMLElement;
      Array.from(node.childNodes).flatMap(walk).forEach((c) => clone.appendChild(c));
      return [clone];
    }
    return [node.cloneNode(true)];
  };
  const children = Array.from(el.childNodes).flatMap(walk);
  el.replaceChildren(...children);
}

if (!reduceMotion) {
  // Hero intro: nav is already usable; only the name and lede animate.
  const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
  intro
    .fromTo('.hero-name .line-inner', { yPercent: 105, y: 0 }, { yPercent: 0, y: 0, duration: 1.4, stagger: 0.09, clearProps: 'transform' }, 0.15)
    .fromTo('[data-intro]', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1, stagger: 0.06 }, 0.55);
  // fromTo has applied its start values inline, so the CSS pre-hide can go now.
  root.classList.remove('motion-ready');

  document.querySelectorAll<HTMLElement>('[data-split]').forEach((el) => {
    splitWords(el);
    gsap.from(el.querySelectorAll('.word-inner'), {
      yPercent: 110,
      duration: 1.1,
      ease: 'expo.out',
      stagger: 0.06,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });

  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      opacity: 0,
      y: 32,
      duration: 1,
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  // Hero name drifts up and fades as the first chapter takes over.
  gsap.to('.hero-name', {
    yPercent: -18,
    opacity: 0.15,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });
} else {
  root.classList.remove('motion-ready');
}

/* Refresh trigger positions once fonts have settled. */
document.fonts?.ready.then(() => ScrollTrigger.refresh());

if (location.hash) {
  const id = location.hash.slice(1);
  requestAnimationFrame(() => document.getElementById(id) && scrollToId(id));
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    field?.dispose();
    lenis?.destroy();
    ScrollTrigger.getAll().forEach((t) => t.kill());
  });
}
