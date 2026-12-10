import type { ReactNode } from 'react';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { source } from '../../source';

export default function Layout({ children }: { children: ReactNode }) {
    return (
        <DocsLayout
            tree={source.pageTree}
            nav={{
                title: (
                    <>
                        <img
                            src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/favicon.svg`}
                            width={24}
                            height={24}
                            alt=""
                        />
                        Modern Colorthief
                    </>
                ),
            }}
            githubUrl="https://github.com/baseplate-admin/modern_colorthief"
        >
            {children}
        </DocsLayout>
    );
}
