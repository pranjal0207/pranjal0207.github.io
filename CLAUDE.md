# Claude Project Guide

## Project overview

This repository contains Pranjal Rane's static personal portfolio. It uses Astro 4, strict TypeScript, Tailwind CSS, and small client-side scripts for the theme toggle and mobile navigation. GitHub Pages deploys the site from `main`.

Keep changes simple and static. There is no backend, database, authentication layer, or runtime API in this repository.

## Repository map

- `src/pages/` defines routes; `index.astro` is `/`.
- `src/layouts/Base.astro` supplies the shared page shell.
- `src/components/` contains shared UI, metadata, navigation, and theme behavior.
- `src/consts.ts` is the source for metadata, navigation, social links, experience, skills, and the short `ALSO_BUILT` project list.
- `src/content/projects/*.mdx` holds the project case studies (a content collection, like `src/content/blog`). Diagrams are Excalidraw scenes: edit `diagrams/*.excalidraw` and render to `public/diagrams/*.svg` with `tools/diagrams` (see its README); do not hand-edit the SVGs. Reusable parts are in `src/components/project/`.
- `src/styles/global.css` defines theme variables and shared Tailwind classes.
- `src/utils/date.ts` formats dates with the `en-GB` locale.
- `public/` contains assets served from the site root.
- `.github/workflows/deploy.yml` builds with Node 20 and npm before deploying to GitHub Pages.

Do not edit generated or installed content in `dist/`, `.astro/`, or `node_modules/`.

## Commands

Use npm because the deployment workflow uses npm and `package-lock.json` is present.

```bash
npm install
npm run dev
npm run build
npm run preview
```

- `npm run build` runs `astro check` and generates `dist/`; it is the main validation command.
- There is no separate test, lint, or formatting script. Do not claim those checks ran.
- Do not update `pnpm-lock.yaml` unless intentionally migrating the project to pnpm.

## Architecture

Pages are statically rendered. Shared content generally follows this path:

```text
src/consts.ts -> page or component -> Base.astro -> static HTML
                                  `-> BaseHead.astro -> metadata + global CSS
```

The header and footer both consume `NAV_LINKS`. The home page summarizes work and skills; `/work` renders its full array; `/projects` lists the case-study collection plus `ALSO_BUILT`. Browser JavaScript is limited to theme persistence in `ThemeToggle.astro` and mobile-menu state in `Header.astro`.

## Editing conventions

- Reuse `Base.astro` for pages and provide accurate titles, descriptions, and preview images.
- Preserve strict TypeScript types and update types and consumers together when shared data shapes change.
- Prefer semantic Tailwind colors such as `bgColor`, `textColor`, `accent`, `accent-2`, and `surface`; their values live in `global.css`.
- Use Astro markup and CSS instead of client-side JavaScript when possible.
- Use `class:list` for conditional classes.
- External links opened in a new tab must include `rel="noopener noreferrer"`.
- Preserve accessible names, `aria-current`, screen-reader text, and synchronized `aria-expanded` state.
- Keep portfolio claims, dates, metrics, and URLs aligned with `/Users/pranjalrane/Documents/Resume/Resume/main.tex`.
- Do not reformat unrelated files or overwrite unrelated user changes.

## Content constraints

- `WORK_EXPERIENCE` IDs become page anchors; keep them unique and stable. Project case studies are addressed by their file slug under `/projects/`.
- A design idea that is not built must use the `<Proposal>` component (and `<Figure kind="proposed">` for its diagram), so it is labelled in the page. Do not present a proposal as an achievement. Every case study ends with `<Evidence>`; list only what was actually checked.
- Current work entries use `end: null` and `isPresent: true`; other dates are formatted in UTC by `getFormattedDate` so date-only strings do not shift months across local time zones.
- Work links use `companyLink`. Keep types, data entries, and consumers aligned.
- Header and footer treat a navigation item titled exactly `Resume` as an external resume link; update both components if that convention changes.
- Social icons use Iconify-style names through `astro-icon`, such as `mdi:github`.
- Metadata URLs depend on the `site` value in `astro.config.mjs`.

## Common change paths

- Profile details, navigation, work, skills, or the short project list: `src/consts.ts`. Case studies: `src/content/projects/`.
- Home introduction or About copy: the matching file in `src/pages/`.
- Shared framing or SEO: `src/layouts/Base.astro` and `src/components/BaseHead.astro`.
- Theme colors and global layout: `src/styles/global.css` and `tailwind.config.mjs`.
- Responsive navigation, theme behavior, footer, or social icons: `src/components/`.
- New route: add `src/pages/<route>.astro`, wrap it in `Base.astro`, and add it to `NAV_LINKS` only when it belongs in global navigation.

## Validation checklist

1. Run `npm run build` and resolve Astro and TypeScript errors.
2. Inspect visual changes at mobile and desktop widths.
3. Check light and dark themes after styling changes.
4. Test the mobile menu and theme toggle after header or script changes.
5. Check internal routes, external links, anchor links, and active navigation.
6. Verify metadata and social preview images after SEO changes.
7. Review `git diff` and exclude generated or unrelated files.

## Deployment

Pushing to `main` runs the GitHub Pages workflow with `withastro/action@v2`, Node 20, npm, and `actions/deploy-pages@v4`. A successful local production build is the closest pre-deployment check.
