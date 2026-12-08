import type { MDXContent } from 'mdx/types';
import type { StructuredData } from 'fumadocs-core/mdx-plugins';
import { loader, type MetaData, type PageData, type VirtualFile } from 'fumadocs-core/source';
import type { TOCItemType } from 'fumadocs-core/toc';

interface DocData extends PageData {
    title: string;
    body: MDXContent;
    toc: TOCItemType[];
    structuredData: StructuredData;
}

type Context<T> = {
    (key: string): T;
    keys(): string[];
};

declare const require: {
    context(directory: string, recursive: boolean, filter: RegExp): Context<unknown>;
};

const pages = require.context('./content/docs', true, /\.mdx$/) as Context<{
    default: MDXContent;
    frontmatter: { title: string; description?: string };
    toc: TOCItemType[];
    structuredData: StructuredData;
}>;
const metadata = require.context(
    './content/docs',
    true,
    /(?:^|\/)meta\.json$/
) as Context<MetaData>;

const files: VirtualFile<{ pageData: DocData; metaData: MetaData }>[] = [
    ...pages.keys().map((key) => {
        const { default: body, frontmatter, toc, structuredData } = pages(key);
        return {
            type: 'page' as const,
            path: key.slice(2),
            data: { ...frontmatter, body, toc, structuredData },
        };
    }),
    ...metadata.keys().map((key) => ({
        type: 'meta' as const,
        path: key.slice(2),
        data: metadata(key),
    })),
];

export const source = loader({
    baseUrl: import.meta.env.PUBLIC_DOCS_BASE,
    url: (slugs) => import.meta.env.PUBLIC_DOCS_BASE + (slugs.length ? slugs.join('/') + '/' : ''),
    source: { files },
});
