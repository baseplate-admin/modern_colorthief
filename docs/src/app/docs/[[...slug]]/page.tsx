import { notFound } from 'next/navigation';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { source } from '../../../source';

export function generateStaticParams() {
    return source.getPages().map((page) => ({ slug: page.slugs }));
}

export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
    const { slug = [] } = await params;
    const page = source.getPage(slug);
    if (!page) notFound();
    const { body: Body, toc } = await page.data.load();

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
