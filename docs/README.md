# Documentation site

The docs use Fumadocs with TanStack Start and Rsbuild. TanStack Start prerenders each documentation route, and Fumadocs emits a search index that the browser can use on GitHub Pages.

## Develop

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Edit pages in `src/content/docs/`. MDX filenames define the URL, `index.mdx` is the directory landing page, and `meta.json` controls the sidebar order and sections. See the [Fumadocs page conventions](https://www.fumadocs.dev/docs/next/page-conventions).

## Build and preview

```sh
npm run build
npm run check
npm run preview
```

The deployable files are in `dist/client/`. Set `DOCS_BASE_PATH=/modern_colorthief/` for both build and preview to test the GitHub Pages project URL locally.

The CPU WASM assets are committed. To build both demo engines from source, install Rust's `wasm32-unknown-unknown` target and `wasm-pack`, then run `npm run wasm:sync` before building the site.

## Deploy to GitHub Pages

With **GitHub Actions** selected under **Settings ? Pages**, the Docs workflow publishes changes from the default branch. To deploy manually, open **Actions ? Docs ? Run workflow** on the default branch and enable **Deploy to GitHub Pages**.

The workflow builds both WASM demo engines and publishes `dist/client/`, including JavaScript and CSS source maps. See [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
