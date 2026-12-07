export function getPaletteGpu(
    pixels: Uint8Array,
    width: number,
    height: number,
    colorCount?: number,
    quality?: number,
): Promise<number[][]>;

export function getColorGpu(
    pixels: Uint8Array,
    width: number,
    height: number,
    quality?: number,
): Promise<number[]>;
