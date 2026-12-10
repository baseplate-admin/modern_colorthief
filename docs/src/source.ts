import { defineDocs } from 'fumadocs-mdx/macro';
import { loader } from 'fumadocs-core/source';

const docs = defineDocs({ dir: 'src/content/docs' });

export const source = loader({
    source: docs.toFumadocsSource(),
    baseUrl: '/docs',
});
