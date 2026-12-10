import { base } from '../base';

const docsUrl = base + 'docs/';
const releasesUrl = 'https://github.com/baseplate-admin/modern_colorthief/releases/latest';

const features = [
    {
        number: '01',
        title: 'One API across languages',
        body: 'Use getPalette and getColor in Python, Node.js, WebAssembly, Java, Kotlin, Ruby, and PHP.',
    },
    {
        number: '02',
        title: 'A fast Rust core',
        body: 'A hand-built median-cut implementation with parallel pixel processing at its core.',
    },
    {
        number: '03',
        title: 'CPU and GPU paths',
        body: 'Choose a CPU binding, native Vulkan acceleration, or browser WebGPU for your project.',
    },
];

const swatches = [
    { color: '#f0a17a', label: 'Apricot' },
    { color: '#d4655a', label: 'Terracotta' },
    { color: '#783f52', label: 'Mulberry' },
    { color: '#426a70', label: 'Slate teal' },
    { color: '#b5ad76', label: 'Olive' },
];

export function HomePage() {
    return (
        <main className="min-h-screen overflow-hidden bg-fd-background text-fd-foreground">
            <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6 sm:px-10">
                <a className="flex items-center gap-3 font-semibold tracking-tight" href={base}>
                    <img src={base + 'favicon.svg'} width={30} height={30} alt="" />
                    Modern Colorthief
                </a>
                <nav className="flex items-center gap-3 text-sm">
                    <a
                        className="rounded-full px-4 py-2 text-fd-muted-foreground transition hover:text-fd-foreground"
                        href="https://github.com/baseplate-admin/modern_colorthief"
                    >
                        GitHub
                    </a>
                    <a
                        className="rounded-full border border-fd-border px-4 py-2 font-medium transition hover:border-fd-primary hover:text-fd-primary"
                        href={docsUrl}
                    >
                        Documentation
                    </a>
                </nav>
            </header>

            <section className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-6 pb-20 pt-12 sm:px-10 sm:pb-28 sm:pt-20 lg:grid-cols-[1.08fr_0.92fr]">
                <div className="pointer-events-none absolute -left-48 -top-32 h-96 w-96 rounded-full bg-fd-primary/10 blur-3xl" />
                <div className="relative">
                    <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-fd-border bg-fd-card px-3 py-1.5 text-xs font-medium text-fd-muted-foreground">
                        <span className="h-2 w-2 rounded-full bg-fd-primary" />
                        Rust-powered color extraction
                    </p>
                    <h1 className="max-w-3xl text-5xl font-semibold leading-[1.04] tracking-[-0.045em] sm:text-6xl lg:text-7xl">
                        Find the colors that make an image{' '}
                        <span className="text-fd-primary">feel like itself.</span>
                    </h1>
                    <p className="mt-7 max-w-2xl text-lg leading-8 text-fd-muted-foreground sm:text-xl">
                        Extract beautiful, representative palettes with one consistent API across
                        your favorite languages. Fast Rust core, ready for apps, scripts, and the
                        browser.
                    </p>
                    <div className="mt-9 flex flex-wrap gap-3">
                        <a
                            className="rounded-full bg-fd-primary px-6 py-3 text-sm font-semibold text-fd-primary-foreground shadow-sm transition hover:opacity-90"
                            href={docsUrl}
                        >
                            Explore the docs <span aria-hidden="true">→</span>
                        </a>
                        <a
                            className="rounded-full border border-fd-border bg-fd-card px-6 py-3 text-sm font-semibold transition hover:border-fd-primary hover:text-fd-primary"
                            href={releasesUrl}
                        >
                            Download CLI
                        </a>
                    </div>
                    <p className="mt-5 text-xs text-fd-muted-foreground">
                        CPU and GPU builds for supported platforms are listed in GitHub Releases.
                    </p>
                </div>

                <div className="relative mx-auto w-full max-w-lg lg:justify-self-end">
                    <div className="absolute -inset-5 rounded-[2rem] bg-gradient-to-br from-fd-primary/15 via-transparent to-fd-primary/5 blur-2xl" />
                    <div className="relative overflow-hidden rounded-3xl border border-fd-border bg-fd-card shadow-2xl shadow-black/10">
                        <div className="flex items-center justify-between border-b border-fd-border px-5 py-4">
                            <div>
                                <p className="text-sm font-semibold">A palette from your image</p>
                                <p className="mt-1 text-xs text-fd-muted-foreground">
                                    Five colors, ready to use
                                </p>
                            </div>
                            <span className="rounded-full bg-fd-primary/10 px-3 py-1 text-xs font-medium text-fd-primary">
                                RGB
                            </span>
                        </div>
                        <div className="grid grid-cols-5 gap-2 p-5">
                            {swatches.map((swatch) => (
                                <div className="space-y-3" key={swatch.color}>
                                    <div
                                        aria-label={swatch.label}
                                        className="aspect-[0.72] rounded-2xl shadow-inner"
                                        style={{ backgroundColor: swatch.color }}
                                    />
                                    <p className="truncate text-[10px] text-fd-muted-foreground">
                                        {swatch.color.toUpperCase()}
                                    </p>
                                </div>
                            ))}
                        </div>
                        <div className="border-t border-fd-border bg-fd-background/70 px-5 py-5">
                            <div className="mb-3 flex items-center gap-2 text-xs text-fd-muted-foreground">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                Drop into your app
                            </div>
                            <pre className="overflow-x-auto text-xs leading-6 sm:text-sm">
                                <code>
                                    <span className="text-fd-muted-foreground">const </span>
                                    palette = <span className="text-fd-primary">getPalette</span>
                                    (image, <span className="text-amber-600">5</span>);
                                </code>
                            </pre>
                        </div>
                    </div>
                </div>
            </section>

            <section className="border-y border-fd-border bg-fd-card/45">
                <div className="mx-auto grid w-full max-w-7xl gap-8 px-6 py-12 sm:px-10 md:grid-cols-3 md:gap-10 md:py-16">
                    {features.map((feature) => (
                        <article key={feature.number}>
                            <p className="mb-5 font-mono text-xs text-fd-primary">
                                {feature.number}
                            </p>
                            <h2 className="text-lg font-semibold tracking-tight">
                                {feature.title}
                            </h2>
                            <p className="mt-3 text-sm leading-6 text-fd-muted-foreground">
                                {feature.body}
                            </p>
                        </article>
                    ))}
                </div>
            </section>

            <footer className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-8 text-sm text-fd-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-10">
                <p>Open source color extraction, built in Rust.</p>
                <div className="flex gap-5">
                    <a className="transition hover:text-fd-foreground" href={docsUrl}>
                        Read the docs
                    </a>
                    <a className="transition hover:text-fd-foreground" href={releasesUrl}>
                        Downloads
                    </a>
                    <a
                        className="transition hover:text-fd-foreground"
                        href="https://github.com/baseplate-admin/modern_colorthief"
                    >
                        GitHub
                    </a>
                </div>
            </footer>
        </main>
    );
}
