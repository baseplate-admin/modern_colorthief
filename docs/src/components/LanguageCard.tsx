import type { ReactNode } from 'react';

type Props = {
    title: string;
    href: string;
    logos: string[];
    children: ReactNode;
};

export default function LanguageCard({ title, href, logos, children }: Props) {
    const base = import.meta.env.PUBLIC_DOCS_BASE;
    return (
        <a
            className="not-prose flex flex-col gap-3 rounded-xl border bg-fd-card p-5 text-fd-card-foreground no-underline hover:bg-fd-accent"
            href={base + href}
        >
            <span className="flex items-center gap-3 text-base">
                <span className="flex items-center gap-2">
                    {logos.map((logo) => (
                        <img
                            key={logo}
                            className="m-0 object-contain"
                            src={`${base}language-logos/${logo}.svg`}
                            alt=""
                            width={24}
                            height={24}
                        />
                    ))}
                </span>
                <strong>{title}</strong>
            </span>
            <div>{children}</div>
        </a>
    );
}
