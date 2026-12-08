import type { ReactNode } from 'react';

type Props = {
    title: string;
    href: string;
    logos: string[];
    children: ReactNode;
};

export default function LanguageCard({ title, href, logos, children }: Props) {
    const base = import.meta.env.BASE_URL;
    return (
        <a
            className="card flex flex-col gap-3 p-5 text-(--sl-color-text) no-underline hover:border-(--sl-color-gray-4) hover:bg-(--docs-hover)"
            href={base + href}
        >
            <span className="flex items-center gap-3 text-(length:--sl-text-h4) text-(--sl-color-white)">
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
