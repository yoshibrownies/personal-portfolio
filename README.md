# Yehoshua Briones — Portfolio

Single-page portfolio: **Home → Projects → About → Roles**, scrolled in that order.

**Live:** https://yoshibrownies.github.io/personal-portfolio/

A procedural Three.js particle field sits behind the page and morphs once per chapter:

| Chapter | Field shape | Meaning |
|---|---|---|
| 00 Home | soft folded cloud | thought |
| 01 Projects | five project slabs that fly in and lock into a stack as each card scrolls past | structure |
| 02 About | brain with thick winding gyri, Sylvian fissure, temporal lobe and a cerebellum on one continuous surface, turning as you scroll | mind |
| 03 Roles | two meshing gears that turn with scroll | engine |

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm run build      # type-check (tsc --noEmit) + production build to dist/
npm run preview    # serve the production build
npm run typecheck
```

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`: it builds the site and publishes `dist/` to
GitHub Pages. The production build is served from `/personal-portfolio/` (set as `base` in
`vite.config.ts`); `npm run preview` serves it the same way at http://localhost:4173/personal-portfolio/.

## Stack

- Vite + TypeScript (no framework; content is static HTML in `index.html`, so it reads with JS off)
- Three.js with a custom point shader (`src/field.ts`, shapes in `src/shapes.ts`), lazy-loaded as its own chunk
- GSAP + ScrollTrigger for the intro, word reveals and chapter progress (`src/main.ts`)
- Lenis for smooth scrolling (the only scroll engine; skipped under `prefers-reduced-motion`)
- Self-hosted fonts via Fontsource: Inter Tight, Instrument Serif, JetBrains Mono

No images, stock assets or icon fonts. Every visual is code.

## Accessibility and fallbacks

- Reduced motion: no smooth scroll, no intro or reveals, the field draws one static frame per chapter.
- No WebGL or a lost context: the canvas is hidden; the page is complete without it.
- Split headings keep an `aria-label` with the real text; split words are `aria-hidden`.
- Skip link, visible focus, keyboard-operable chapter rail.
