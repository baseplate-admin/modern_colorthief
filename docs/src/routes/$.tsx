import { createFileRoute } from '@tanstack/react-router';
import { DocumentationPage, loadPage } from '@/components/DocumentationPage';

export const Route = createFileRoute('/$')({
    loader: ({ params }) => loadPage(params._splat?.split('/').filter(Boolean) ?? []),
    head: ({ loaderData }) => ({
        meta: loaderData
            ? [
                  {
                      title: loaderData.slugs.length
                          ? loaderData.title + ' | Modern Colorthief'
                          : loaderData.title,
                  },
                  { name: 'description', content: loaderData.description },
              ]
            : [],
    }),
    component: Page,
});

function Page() {
    return <DocumentationPage slugs={Route.useLoaderData().slugs} />;
}
