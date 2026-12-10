import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();
const basePath = (process.env.DOCS_BASE_PATH ?? '').replace(/\/$/, '');

export default withMDX({
    output: 'export',
    basePath,
    assetPrefix: basePath || undefined,
    env: { NEXT_PUBLIC_BASE_PATH: basePath },
    productionBrowserSourceMaps: true,
    trailingSlash: true,
    images: { unoptimized: true },
    pageExtensions: ['ts', 'tsx', 'md', 'mdx'],
});
