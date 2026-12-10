type Props = {
    /** Path under `public/`, without a leading slash (e.g. `pdfs/mediancut.pdf`). */
    src: string;
    title: string;
    height?: string;
};

export default function PdfEmbed({ src, title, height = 'min(85vh, 900px)' }: Props) {
    const href = base + src.replace(/^\.?\//, '');

    return (
        <figure className="my-6">
            <object
                className="block min-h-120 w-full rounded-lg border border-(--sl-color-hairline) bg-(--sl-color-bg-nav)"
                data={href}
                type="application/pdf"
                title={title}
                aria-label={title}
                style={{ height }}
            >
                <p>
                    Your browser cannot display PDFs inline. <a href={href}>Download “{title}”</a>.
                </p>
            </object>
            <figcaption className="mt-2 text-(length:--sl-text-xs) text-(--sl-color-gray-3)">
                {title} — <a href={href}>open in a new tab</a>
            </figcaption>
        </figure>
    );
}

import { base } from '../base';
