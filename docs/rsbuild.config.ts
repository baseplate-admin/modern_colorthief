import path from 'node:path';
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import tailwindcss from '@tailwindcss/postcss';
import { tanstackStart } from '@tanstack/react-start/plugin/rsbuild';
import { mdxPreset } from 'fumadocs-core/content/mdx/preset-bundler';

const root = fileURLToPath(new URL('.', import.meta.url));
const sourceDir = path.join(root, 'src');
const contentDir = path.join(sourceDir, 'content/docs');
const segments = (process.env.DOCS_BASE_PATH ?? '').split('/').filter(Boolean);
const base = segments.length ? '/' + segments.join('/') + '/' : '/';

const revision = createHash('sha256');
for (const file of ['modern_colorthief_webgpu.js', 'modern_colorthief_webgpu_bg.wasm']) {
    const asset = path.join(root, 'public/wasm-webgpu', file);
    if (existsSync(asset)) revision.update(readFileSync(asset));
}

const mdx = await mdxPreset();
const pages = globSync('**/*.mdx', { cwd: contentDir }).map((file) => {
    const slug = file
        .replaceAll('\\', '/')
        .replace(/\.mdx$/, '')
        .replace(/(^|\/)index$/, '');
    return { path: slug ? '/' + slug.replace(/\/$/, '') + '/' : '/' };
});

export default defineConfig({
    environments: {
        client: { output: { sourceMap: { js: 'source-map', css: true } } },
    },
    server: {
        port: 3000,
        base,
        publicDir: [{ name: 'public' }, { name: 'llms' }],
    },
    source: {
        define: {
            'import.meta.env.PUBLIC_DOCS_BASE': JSON.stringify(base),
            'import.meta.env.PUBLIC_WEBGPU_REVISION': JSON.stringify(
                revision.digest('hex').slice(0, 16)
            ),
        },
    },
    plugins: [
        pluginReact(),
        tanstackStart({
            prerender: {
                enabled: true,
                autoStaticPathsDiscovery: false,
                crawlLinks: false,
                failOnError: true,
            },
            pages: [
                ...pages,
                { path: '/search.json', prerender: { outputPath: '/search.json' } },
                { path: '/404/', prerender: { outputPath: '/404.html' } },
            ],
        }),
    ],
    tools: {
        postcss: { postcssOptions: { plugins: [tailwindcss()] } },
        rspack(config) {
            config.module?.rules?.push({
                test: /\.mdx$/,
                include: contentDir,
                use: [
                    { loader: '@mdx-js/loader', options: mdx },
                    path.join(root, 'scripts/mdx-frontmatter.cjs'),
                ],
            });
        },
    },
});
