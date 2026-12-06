[![Update name in Bluesky](https://github.com/sorny92/info/actions/workflows/ci-bluesky.yml/badge.svg)](https://github.com/sorny92/info/actions/workflows/ci-bluesky.yml)

Nice reads here: https://sorny92.github.io/info/

## Site development

The site is a static [Astro](https://astro.build) build. The markdown sources
live in `markdown/`; a prebuild step (`scripts/prebuild.mjs`) turns them into
the generated content collection used by the site (titles from the
`$$------------$$` separator, mermaid gantt fences, image assets, last-modified
dates from git).

```sh
npm install
npm run dev      # prebuild + dev server at http://localhost:4321/info/
npm run build    # prebuild + static build into dist/
npm run preview  # serve the built site
```

After editing markdown files, re-run `npm run prebuild` (or just `npm run dev`)
to regenerate the content.

Deployment: `.github/workflows/deploy.yml` builds on every push to `main` and
publishes to GitHub Pages. For this to work, the repository needs
**Settings → Pages → Source: GitHub Actions** (it previously served the branch
root directly).