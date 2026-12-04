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
const stageNames = ['thought', 'structure', 'mind', 'engine'];

/* ---------------- Smooth scroll (one engine: Lenis, skipped under reduced motion) ---------------- */
let lenis: Lenis | null = null;
if (!reduceMotion) {
  lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
  lenis.on('scroll', ScrollTrigger.update);
  // page position + speed feed the 3D field (orbit, dust parallax, turbulence)
  lenis.on('scroll', (l: Lenis) => field?.setScroll(l.progress, l.velocity));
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

/* Projects: slabs assemble one per card as the section scrolls past. */
ScrollTrigger.create({
  trigger: '#work .projects',
  start: 'top 75%',
  end: 'bottom 55%',
  onUpdate: (self) => field?.setAssemble(self.progress),
  onLeave: () => field?.setAssemble(1),
  onLeaveBack: () => field?.setAssemble(0),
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

  // Elements with their own 3D choreography below skip the generic fade-up.
  const custom = '.project, .role, .timeline, .skills';
  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    if (el.matches(custom)) return;
    gsap.from(el, {
      opacity: 0,
      y: 32,
      duration: 1,
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  // Hero: the name lines split apart in depth as you leave the first screen.
  const heroScrub = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
  gsap.to('.hero-name', { yPercent: -18, opacity: 0.12, ease: 'none', scrollTrigger: heroScrub });
  gsap.to('.hero-name .line:nth-child(1)', { xPercent: -10, ease: 'none', scrollTrigger: heroScrub });
  gsap.to('.hero-name .line:nth-child(2)', { xPercent: 12, ease: 'none', scrollTrigger: heroScrub });
  gsap.to('.hero-bottom', { yPercent: 30, opacity: 0, ease: 'none', scrollTrigger: { ...heroScrub, start: '20% top' } });

  // Section titles drift against the scroll, so type and particles sit on different planes.
  gsap.utils.toArray<HTMLElement>('.section-head').forEach((el) => {
    gsap.fromTo(
      el,
      { y: 70 },
      { y: -50, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } },
    );
  });

  // Project rows swing up out of depth, tracking the scroll position.
  gsap.utils.toArray<HTMLElement>('.project').forEach((el) => {
    gsap.fromTo(
      el,
      { rotateX: -32, y: 90, z: -180, opacity: 0, transformPerspective: 1100, transformOrigin: '50% 100%' },
      {
        rotateX: 0,
        y: 0,
        z: 0,
        opacity: 1,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 100%', end: 'top 60%', scrub: 0.6 },
      },
    );
  });

  // Timeline entries fold in from the right, one after another.
  gsap.utils.toArray<HTMLElement>('.timeline li').forEach((el) => {
    gsap.fromTo(
      el,
      { rotateY: -24, x: 60, opacity: 0, transformPerspective: 1000, transformOrigin: '100% 50%' },
      {
        rotateY: 0,
        x: 0,
        opacity: 1,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 70%', scrub: 0.6 },
      },
    );
  });

  // Skills appear as a quick cascade.
  gsap.set('.skills', { opacity: 1 });
  ScrollTrigger.batch('.skill-list li', {
    start: 'top 92%',
    once: true,
    onEnter: (batch) =>
      gsap.fromTo(batch, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05 }),
  });

  // Role cards rotate in from opposite sides, like two doors opening.
  gsap.utils.toArray<HTMLElement>('.role').forEach((el, i) => {
    const dir = i % 2 === 0 ? 1 : -1;
    gsap.fromTo(
      el,
      { rotateY: 28 * dir, x: -70 * dir, z: -140, opacity: 0, transformPerspective: 1200, transformOrigin: dir > 0 ? '0% 50%' : '100% 50%' },
      {
        rotateY: 0,
        x: 0,
        z: 0,
        opacity: 1,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 100%', end: 'top 55%', scrub: 0.6 },
      },
    );
  });

  // Final call to action tips up toward the reader.
  gsap.fromTo(
    '.cta-title',
    { rotateX: -55, yPercent: 40, opacity: 0.15, transformPerspective: 900, transformOrigin: '50% 100%' },
    {
      rotateX: 0,
      yPercent: 0,
      opacity: 1,
      ease: 'power2.out',
      scrollTrigger: { trigger: '.cta-block', start: 'top 95%', end: 'top 45%', scrub: 0.6 },
    },
  );

  // Big type leans with scroll speed and settles when scrolling stops.
  if (lenis) {
    const leaners = gsap.utils.toArray<HTMLElement>('.section-title, .cta-title');
    const lean = leaners.map((el) => gsap.quickTo(el, 'skewY', { duration: 0.7, ease: 'power3.out' }));
    let moving = false;
    lenis.on('scroll', (l: Lenis) => {
      const v = gsap.utils.clamp(-4, 4, l.velocity * -0.15);
      lean.forEach((f) => f(v));
      moving = true;
    });
    gsap.ticker.add(() => {
      if (moving && lenis && Math.abs(lenis.velocity) < 0.05) {
        lean.forEach((f) => f(0));
        moving = false;
      }
    });
  }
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
