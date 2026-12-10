'use client';

import { useEffect, useMemo, useState } from 'react';

type OperatingSystem = 'linux' | 'macos' | 'windows';
type Architecture = 'x86_64' | 'aarch64';
type Variant = 'cpu' | 'gpu';
type LinuxFormat = 'archive' | 'deb' | 'rpm' | 'arch';

type ReleaseAsset = { name: string; browser_download_url: string };
type Release = { assets: ReleaseAsset[]; html_url: string };
type UserAgentData = {
    platform?: string;
    getHighEntropyValues?: (hints: string[]) => Promise<{
        architecture?: string;
        bitness?: string;
    }>;
};

const allReleases = 'https://github.com/baseplate-admin/modern_colorthief/releases';
const latestRelease =
    'https://api.github.com/repos/baseplate-admin/modern_colorthief/releases/latest';

function detectOs(platform: string): OperatingSystem {
    if (/win/i.test(platform)) return 'windows';
    if (/mac|iphone|ipad/i.test(platform)) return 'macos';
    return 'linux';
}

function targetFor(os: OperatingSystem, arch: Architecture): string | undefined {
    if (os === 'windows') return arch === 'x86_64' ? 'x86_64-pc-windows-msvc' : undefined;
    if (os === 'macos') return `${arch}-apple-darwin`;
    return `${arch}-unknown-linux-gnu`;
}

function binaryName(
    variant: Variant,
    target: string,
    os: OperatingSystem,
    format: LinuxFormat
): string {
    const suffix =
        os === 'windows' || format === 'arch'
            ? '.exe'
            : os === 'macos' || format === 'archive'
              ? '.tar.gz'
              : `.${format}`;
    return `modern-colorthief-${variant}-${target}${suffix}`;
}

export function DownloadCli() {
    const [os, setOs] = useState<OperatingSystem>('linux');
    const [arch, setArch] = useState<Architecture>('x86_64');
    const [variant, setVariant] = useState<Variant>('cpu');
    const [linuxFormat, setLinuxFormat] = useState<LinuxFormat>('deb');
    const [release, setRelease] = useState<Release>();
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function detectAndLoad() {
            const nav = navigator as Navigator & { userAgentData?: UserAgentData };
            const platform =
                nav.userAgentData?.platform ?? navigator.platform ?? navigator.userAgent;
            setOs(detectOs(platform));

            try {
                const hints = await nav.userAgentData?.getHighEntropyValues?.([
                    'architecture',
                    'bitness',
                ]);
                const isArm =
                    /arm|aarch64/i.test(hints?.architecture ?? '') && hints?.bitness !== '32';
                const isX64 = /x86/i.test(hints?.architecture ?? '') && hints?.bitness === '64';
                if (isArm) setArch('aarch64');
                else if (isX64 || /x86_64|arm64|Win64|WOW64|amd64/i.test(navigator.userAgent)) {
                    setArch(/arm64/i.test(navigator.userAgent) ? 'aarch64' : 'x86_64');
                }

                const response = await fetch(latestRelease, {
                    headers: { Accept: 'application/vnd.github+json' },
                });
                if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
                const data = (await response.json()) as Release;
                if (!cancelled) setRelease(data);
            } catch {
                if (!cancelled) setFailed(true);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void detectAndLoad();
        return () => {
            cancelled = true;
        };
    }, []);

    const target = targetFor(os, arch);
    const asset = useMemo(() => {
        if (!target || !release) return undefined;
        return release.assets.find(
            (item) => item.name === binaryName(variant, target, os, linuxFormat)
        );
    }, [linuxFormat, os, arch, release, target, variant]);

    const platformLabel = `${os === 'macos' ? 'macOS' : os === 'windows' ? 'Windows' : 'Linux'} · ${arch === 'aarch64' ? 'ARM64' : 'x86_64'}`;

    return (
        <div className="mt-9 w-full max-w-xl rounded-2xl border border-fd-border bg-fd-card p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-xs text-fd-muted-foreground">
                    Operating system
                    <select
                        className="rounded-lg border border-fd-border bg-fd-background px-2 py-1.5 text-fd-foreground"
                        onChange={(event) => setOs(event.target.value as OperatingSystem)}
                        value={os}
                    >
                        <option value="linux">Linux</option>
                        <option value="macos">macOS</option>
                        <option value="windows">Windows</option>
                    </select>
                </label>
                <label className="grid gap-1 text-xs text-fd-muted-foreground">
                    Architecture
                    <select
                        className="rounded-lg border border-fd-border bg-fd-background px-2 py-1.5 text-fd-foreground"
                        onChange={(event) => setArch(event.target.value as Architecture)}
                        value={arch}
                    >
                        <option value="x86_64">x86_64</option>
                        <option value="aarch64">ARM64</option>
                    </select>
                </label>
                <label className="grid gap-1 text-xs text-fd-muted-foreground">
                    Build
                    <select
                        className="rounded-lg border border-fd-border bg-fd-background px-2 py-1.5 text-fd-foreground"
                        onChange={(event) => setVariant(event.target.value as Variant)}
                        value={variant}
                    >
                        <option value="cpu">CPU</option>
                        <option value="gpu">GPU</option>
                    </select>
                </label>
                {os === 'linux' && (
                    <label className="grid gap-1 text-xs text-fd-muted-foreground">
                        Package
                        <select
                            className="rounded-lg border border-fd-border bg-fd-background px-2 py-1.5 text-fd-foreground"
                            onChange={(event) => setLinuxFormat(event.target.value as LinuxFormat)}
                            value={linuxFormat}
                        >
                            <option value="deb">Ubuntu / Debian (.deb)</option>
                            <option value="rpm">Fedora / RPM (.rpm)</option>
                            <option value="archive">Linux archive (.tar.gz)</option>
                            <option value="arch">Arch Linux PKGBUILD</option>
                        </select>
                    </label>
                )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
                {os === 'linux' && linuxFormat === 'arch' ? (
                    <a
                        className="rounded-full bg-fd-primary px-5 py-2.5 text-sm font-semibold text-fd-primary-foreground transition hover:opacity-90"
                        href="https://github.com/baseplate-admin/modern_colorthief/blob/master/packaging/arch/PKGBUILD"
                    >
                        Get PKGBUILD
                    </a>
                ) : asset ? (
                    <a
                        className="rounded-full bg-fd-primary px-5 py-2.5 text-sm font-semibold text-fd-primary-foreground transition hover:opacity-90"
                        href={asset.browser_download_url}
                    >
                        Download {variant.toUpperCase()}
                    </a>
                ) : (
                    <span className="rounded-full bg-fd-muted px-5 py-2.5 text-sm font-semibold text-fd-muted-foreground">
                        {loading ? 'Checking releases…' : 'Binary not available yet'}
                    </span>
                )}
                <a
                    className="text-sm font-medium text-fd-muted-foreground underline decoration-fd-border underline-offset-4 hover:text-fd-foreground"
                    href={release?.html_url ?? allReleases}
                >
                    All releases
                </a>
            </div>

            <p aria-live="polite" className="mt-3 text-xs leading-5 text-fd-muted-foreground">
                {failed
                    ? 'Could not check the latest release. Browse all releases to choose a download.'
                    : !loading && !asset
                      ? os === 'linux' && linuxFormat === 'arch'
                          ? 'Build the Arch package from the maintained PKGBUILD with makepkg -si.'
                          : `No ${variant.toUpperCase()} binary is attached to the latest release for ${platformLabel}.`
                      : `Detected platform: ${platformLabel}. Choose CPU for portability or GPU for Vulkan acceleration.`}
            </p>
        </div>
    );
}
