import {
    createRootRoute,
    HeadContent,
    Link,
    Outlet,
    Scripts,
    useRouter,
} from '@tanstack/react-router';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { RootProvider } from 'fumadocs-ui/provider/tanstack';
import { lazy, type ComponentProps, type ReactNode } from 'react';
import { source } from '@/source';
import '@/styles/tailwind.css';

const SearchDialog = lazy(() => import('@/components/DocsSearch'));

export const Route = createRootRoute({
    component: RootLayout,
    head: () => ({
        meta: [
            { charSet: 'utf-8' },
            { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        ],
        links: [{ rel: 'icon', href: import.meta.env.PUBLIC_DOCS_BASE + 'favicon.svg' }],
    }),
    shellComponent: RootDocument,
    notFoundComponent: NotFound,
});

export function NotFound() {
    return (
        <main className="mx-auto max-w-xl space-y-4 px-6 py-20">
            <h1 className="text-2xl font-semibold">Page not found</h1>
            <Link className="underline" to="/">
                Back to the documentation
            </Link>
        </main>
    );
}

function RootDocument({ children }: { children: ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <HeadContent />
            </head>
            <body>
                {children}
                <Scripts />
            </body>
        </html>
    );
}

function RootLayout() {
    return (
        <RootProvider components={{ Link: DocsLink }} search={{ SearchDialog, preload: false }}>
            <DocsLayout
                tree={source.pageTree}
                nav={{
                    title: (
                        <>
                            <img
                                src={import.meta.env.PUBLIC_DOCS_BASE + 'favicon.svg'}
                                width={24}
                                height={24}
                                alt=""
                            />
                            Modern Colorthief
                        </>
                    ),
                    url: import.meta.env.PUBLIC_DOCS_BASE,
                }}
                githubUrl="https://github.com/baseplate-admin/modern_colorthief"
            >
                <Outlet />
            </DocsLayout>
        </RootProvider>
    );
}

function DocsLink({
    href = '',
    prefetch = true,
    ...props
}: ComponentProps<'a'> & { prefetch?: boolean }) {
    const router = useRouter();
    if (href.startsWith('#') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) {
        return <a href={href} {...props} />;
    }

    const location = new URL(href, 'http://docs.local' + router.state.location.publicHref);
    const path = location.pathname;
    if (/\.(?:pdf|txt)$/.test(path)) return <a href={href} {...props} />;

    const base = import.meta.env.PUBLIC_DOCS_BASE;
    // Fumadocs indexes public URLs. TanStack Link adds the router base itself.
    const to =
        path === base.slice(0, -1)
            ? '/'
            : path.startsWith(base)
              ? '/' + path.slice(base.length)
              : path;
    return (
        <Link
            to={to}
            hash={location.hash.slice(1) || undefined}
            search={location.search ? router.options.parseSearch(location.search) : undefined}
            preload={prefetch ? 'intent' : false}
            {...props}
        />
    );
}
