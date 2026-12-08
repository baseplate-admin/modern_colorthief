import { useCallback, useEffect, useRef, useState } from 'react';

type Rgb = [number, number, number];

type WasmGlue = {
    default?: () => Promise<unknown>;
    getPaletteFromPixels: (
        pixels: Uint8Array,
        width: number,
        height: number,
        colorCount?: number,
        quality?: number
    ) => Promise<Rgb[]>;
};

type WasmGpuGlue = {
    default?: (options: { module_or_path: string }) => Promise<unknown>;
    getPaletteGpu?: (
        pixels: Uint8Array,
        width: number,
        height: number,
        colorCount?: number,
        quality?: number
    ) => Promise<Rgb[]>;
};

type Engine = 'wasm' | 'webgpu' | 'auto';

const BASE = import.meta.env.PUBLIC_DOCS_BASE;
const WASM_MODULE = BASE + 'wasm/modern_colorthief_wasm.js';
const WEBGPU_BUNDLE = BASE + 'wasm-webgpu/modern_colorthief_webgpu';
const WEBGPU_REVISION = '?v=' + import.meta.env.PUBLIC_WEBGPU_REVISION;
const WASM_GPU_MODULE = WEBGPU_BUNDLE + '.js' + WEBGPU_REVISION;
const WASM_GPU_BINARY = WEBGPU_BUNDLE + '_bg.wasm' + WEBGPU_REVISION;

let cpuGlue: Promise<WasmGlue> | undefined;
let gpuGlue: Promise<WasmGpuGlue> | undefined;
let webgpuAvailable: boolean | undefined;

function loadCpu(): Promise<WasmGlue> {
    cpuGlue ??= import(/* webpackIgnore: true */ WASM_MODULE).then(async (mod: WasmGlue) => {
        await mod.default?.();
        return mod;
    });
    return cpuGlue;
}

function loadGpu(): Promise<WasmGpuGlue> {
    gpuGlue ??= import(/* webpackIgnore: true */ WASM_GPU_MODULE).then(async (mod: WasmGpuGlue) => {
        await mod.default?.({ module_or_path: WASM_GPU_BINARY });
        return mod;
    });
    return gpuGlue;
}

async function detectWebGpu(): Promise<boolean> {
    if (webgpuAvailable !== undefined) return webgpuAvailable;
    if (typeof navigator === 'undefined' || !navigator.gpu) {
        webgpuAvailable = false;
        return false;
    }
    try {
        const adapter = await navigator.gpu.requestAdapter();
        webgpuAvailable = adapter !== null;
    } catch {
        webgpuAvailable = false;
    }
    return webgpuAvailable;
}

// Decoding happens here rather than in `getPalette()`: the WASM image decoder
// polls `img.complete` on the main thread, which deadlocks because the image's
// load event can never run while the poll loop holds the thread.
async function decodeImage(
    source: string | File
): Promise<{ pixels: Uint8Array; width: number; height: number }> {
    let blob: Blob;
    if (typeof source === 'string') {
        const response = await fetch(source);
        if (!response.ok) {
            throw new Error(`${response.status} ${response.statusText}`);
        }
        blob = await response.blob();
    } else {
        blob = source;
    }

    const bitmap = await createImageBitmap(blob);
    try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;

        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) {
            throw new Error('2D canvas context unavailable');
        }
        context.drawImage(bitmap, 0, 0);

        const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        return {
            pixels: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
            width,
            height,
        };
    } finally {
        bitmap.close();
    }
}

type Status = { kind: 'idle' | 'busy' | 'error'; message: string };

function toHex([r, g, b]: Rgb): string {
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export default function PaletteDemo() {
    const [status, setStatus] = useState<Status>({
        kind: 'idle',
        message: 'Loading WebAssembly…',
    });
    const [engine, setEngine] = useState<Engine>('auto');
    const [gpuSupported, setGpuSupported] = useState<boolean | undefined>(undefined);
    const [colors, setColors] = useState<Rgb[]>([]);
    const [copied, setCopied] = useState<number | null>(null);
    const [dragging, setDragging] = useState(false);
    const latestExtraction = useRef(0);
    const urlInput = useRef<HTMLInputElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const [cpu, gpu] = await Promise.allSettled([loadCpu(), detectWebGpu()]);
            if (cancelled) return;
            setGpuSupported(gpu.status === 'fulfilled' ? gpu.value : false);
            if (latestExtraction.current !== 0) return;
            if (cpu.status === 'fulfilled') {
                setStatus({ kind: 'idle', message: 'Ready - drop an image or paste a URL.' });
            } else {
                setStatus({ kind: 'error', message: `Failed to load WASM: ${cpu.reason}` });
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const effectiveEngine: Engine = engine === 'webgpu' && gpuSupported === false ? 'wasm' : engine;

    const extract = useCallback(
        async (image: string | File) => {
            const extraction = ++latestExtraction.current;
            setStatus({ kind: 'busy', message: 'Extracting palette…' });
            setColors([]);
            try {
                const { pixels, width, height } = await decodeImage(image);
                let palette: Rgb[] = [];
                let usedEngine: 'wasm' | 'webgpu' = 'wasm';

                if (effectiveEngine === 'webgpu') {
                    const glue = await loadGpu();
                    const fn = glue.getPaletteGpu;
                    if (!fn) throw new Error('WebGPU bundle does not expose getPaletteGpu');
                    palette = await fn.call(glue, pixels, width, height, 10, 10);
                    usedEngine = 'webgpu';
                } else if (effectiveEngine === 'wasm') {
                    const glue = await loadCpu();
                    palette = await glue.getPaletteFromPixels(pixels, width, height, 10, 10);
                    usedEngine = 'wasm';
                } else {
                    // auto: prefer WebGPU when available, fall back to WASM
                    if (gpuSupported) {
                        try {
                            const glue = await loadGpu();
                            const fn = glue.getPaletteGpu;
                            if (fn) {
                                palette = await fn.call(glue, pixels, width, height, 10, 10);
                                usedEngine = 'webgpu';
                            }
                        } catch {
                            // fall through to WASM
                        }
                    }
                    if (palette.length === 0) {
                        const glue = await loadCpu();
                        palette = await glue.getPaletteFromPixels(pixels, width, height, 10, 10);
                        usedEngine = 'wasm';
                    }
                }

                if (extraction !== latestExtraction.current) return;
                const backend = usedEngine === 'webgpu' ? 'WebGPU' : 'CPU (WASM)';
                const colorLabel = palette.length === 1 ? 'color' : 'colors';
                setColors(palette);
                setStatus({
                    kind: 'idle',
                    message: `Image decoded by the browser (Canvas 2D). ${palette.length} ${colorLabel} extracted with ${backend}. Click a swatch to copy its hex.`,
                });
            } catch (error) {
                if (extraction === latestExtraction.current) {
                    setStatus({ kind: 'error', message: `Failed: ${error}` });
                }
            }
        },
        [effectiveEngine, gpuSupported]
    );

    const copy = useCallback(async (index: number, hex: string) => {
        try {
            await navigator.clipboard.writeText(hex);
            setCopied(index);
            window.setTimeout(
                () => setCopied((current) => (current === index ? null : current)),
                800
            );
        } catch {
            setStatus({ kind: 'error', message: `Could not copy ${hex}` });
        }
    }, []);

    const engineLabel =
        effectiveEngine === 'webgpu'
            ? 'WebGPU (GPU)'
            : effectiveEngine === 'wasm'
              ? 'WASM (CPU)'
              : 'Auto';

    return (
        <div className="my-6">
            <div
                className="relative cursor-pointer rounded-lg border-2 border-dashed border-(--sl-color-hairline) px-4 py-10 text-center transition-[border-color,background] duration-150 data-[over=true]:border-(--sl-color-accent) data-[over=true]:bg-[color-mix(in_srgb,var(--sl-color-accent)_10%,transparent)]"
                data-over={dragging}
                onDragEnter={(event) => {
                    event.preventDefault();
                    setDragging(true);
                }}
                onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    const file = event.dataTransfer.files[0];
                    if (file?.type.startsWith('image/')) {
                        void extract(file);
                    } else if (file) {
                        setStatus({ kind: 'error', message: 'That file is not an image.' });
                    }
                }}
            >
                <input
                    ref={fileInput}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void extract(file);
                        event.target.value = '';
                    }}
                />
                <span className="opacity-85">
                    Drop an image here, or{' '}
                    <strong className="text-(--sl-color-text-accent)">browse</strong>
                </span>
            </div>

            <form
                className="mt-3 flex gap-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    const url = urlInput.current?.value.trim();
                    if (url) void extract(url);
                }}
            >
                <input
                    ref={urlInput}
                    className="min-w-0 flex-1 rounded-md border border-(--sl-color-hairline) bg-(--sl-color-bg) px-3 py-[0.55rem] text-[0.9rem] text-(--sl-color-text)"
                    type="text"
                    placeholder="…or paste an image URL"
                    aria-label="Image URL"
                />
                <button
                    type="submit"
                    className="cursor-pointer rounded-md border-0 bg-(--sl-color-accent-high) px-4 py-[0.55rem] text-[0.9rem] font-semibold text-(--sl-color-black)"
                >
                    Extract
                </button>
            </form>

            <div className="mt-3 flex items-center justify-between gap-3 text-[0.85rem]">
                <label className="inline-flex items-center gap-[0.4rem] opacity-90">
                    Engine:{' '}
                    <select
                        className="rounded-md border border-(--sl-color-hairline) bg-(--sl-color-bg) px-2 py-[0.35rem] text-[0.85rem] text-(--sl-color-text)"
                        value={engine}
                        onChange={(event) => setEngine(event.target.value as Engine)}
                        disabled={engine === 'webgpu' && gpuSupported === false}
                    >
                        <option value="auto">Auto (WebGPU first)</option>
                        <option value="webgpu" disabled={gpuSupported === false}>
                            WebGPU {gpuSupported === false ? '(unavailable)' : ''}
                        </option>
                        <option value="wasm">WASM (CPU)</option>
                    </select>
                </label>
                <span className="text-[0.8rem] opacity-65" title={engineLabel}>
                    {gpuSupported === undefined
                        ? 'Checking WebGPU…'
                        : gpuSupported
                          ? 'WebGPU available'
                          : 'WebGPU unavailable - using WASM'}
                </span>
            </div>

            <p
                className="mt-3 min-h-6 text-[0.85rem] opacity-90 data-[kind=error]:text-(--sl-color-red-high)"
                data-kind={status.kind}
                role={status.kind === 'error' ? 'alert' : 'status'}
            >
                {status.message}
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
                {colors.map((color, index) => {
                    const hex = toHex(color);
                    return (
                        <button
                            key={`${hex}-${index}`}
                            type="button"
                            className="flex h-18 min-w-22.5 flex-[1_1_120px] cursor-pointer items-end rounded-lg border-0 p-2 shadow-[inset_0_0_0_1px_rgb(0_0_0/15%)]"
                            style={{ background: `rgb(${color[0]}, ${color[1]}, ${color[2]})` }}
                            title={`rgb(${color[0]}, ${color[1]}, ${color[2]})`}
                            onClick={() => void copy(index, hex)}
                        >
                            <span className="rounded bg-black/50 px-[0.4rem] py-[0.15rem] text-[0.78rem] font-(family-name:--sl-font-mono,ui-monospace,monospace) text-white">
                                {copied === index ? 'copied!' : hex}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
