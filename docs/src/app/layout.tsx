import type { ReactNode } from 'react';
import { Providers } from '../components/Providers';
import './globals.css';

export const metadata = {
    title: 'Modern Colorthief',
    description: 'Fast, Rust-powered color palette extraction for every language.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body>
                <Providers>{children}</Providers>
            </body>
        </html>
    );
}
