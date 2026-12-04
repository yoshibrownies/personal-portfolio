# personal-portfolio

Yehoshua (Yoshi) Briones's single-page portfolio. Vite + TypeScript, Three.js, GSAP, Lenis.

- Content lives as static HTML in `index.html` (it must read with JS off). Every fact comes from
  `~/Downloads/OS/context/` or the GitHub API; never invent stats, dates, roles or testimonials.
- `src/field.ts` + `src/shapes.ts`: the particle field (one canvas, morphs per section).
- `src/main.ts`: Lenis, ScrollTrigger chapter progress, intro and reveals.
- `src/styles.css`: tokens at the top; only animate transform/opacity; hover rules inside
  `@media (hover: hover) and (pointer: fine)`.
- Checks before "done": `npm run build` (runs `tsc --noEmit`), no console errors, no horizontal
  overflow at 320px, reduced-motion path still shows all content.
- Open placeholder: email in the Roles CTA.
