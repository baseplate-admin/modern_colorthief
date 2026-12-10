import { cp, mkdir } from 'node:fs/promises';

const target = new URL(
    process.argv.includes('--public') ? '../public/docs/llms/' : '../out/docs/llms/',
    import.meta.url
);
await mkdir(target, { recursive: true });
await cp(new URL('../llms/', import.meta.url), target, { recursive: true });
