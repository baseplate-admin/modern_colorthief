import { createServer } from 'node:http';
import sirv from 'sirv';

const segments = (process.env.DOCS_BASE_PATH ?? '').split('/').filter(Boolean);
const base = segments.length ? '/' + segments.join('/') + '/' : '/';
const serve = sirv('dist/client', { dev: true });
const port = Number(process.env.PORT ?? 4173);

createServer((req, res) => {
    if (req.url?.startsWith(base)) {
        req.url = '/' + req.url.slice(base.length);
        serve(req, res, () => res.writeHead(404).end('Not found'));
        return;
    }
    res.writeHead(404).end('Not found');
}).listen(port, '127.0.0.1', () => {
    process.stdout.write(`Preview: http://127.0.0.1:${port}${base}\n`);
});
