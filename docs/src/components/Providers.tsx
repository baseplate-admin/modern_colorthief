'use client';

import type { ReactNode } from 'react';
import { RootProvider } from 'fumadocs-ui/provider/next';
import DocsSearch from './DocsSearch';

export function Providers({ children }: { children: ReactNode }) {
    return (
        <RootProvider search={{ SearchDialog: DocsSearch, preload: false }}>
            {children}
        </RootProvider>
    );
}
