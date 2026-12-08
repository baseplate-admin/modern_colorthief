import { notFound } from '@tanstack/react-router';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { source } from '@/source';

export function loadPage(slugs: string[]) {
    const page = source.getPage(slugs);
    if (!page) throw notFound();
    return { slugs, title: page.data.title, description: page.data.description };
}

export function DocumentationPage({ slugs }: { slugs: string[] }) {
    const page = source.getPage(slugs);
    if (!page) throw notFound();
    const { body: Body, toc } = page.data;
    return (
        <DocsPage toc={toc}>
            <DocsTitle>{page.data.title}</DocsTitle>
            {page.data.description && <DocsDescription>{page.data.description}</DocsDescription>}
            <DocsBody>
                <Body components={defaultMdxComponents} />
            </DocsBody>
        </DocsPage>
    );
}
