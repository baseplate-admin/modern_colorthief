import { describe, it, expect } from 'vitest';
import { getPaletteGpu } from '../native.js';
import { createPixels, createGradientPixels } from './test_helper.js';

describe('GPU palette length bounds', () => {
    it('respects color_count=1', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 1);
        expect(palette.length).toBeLessThanOrEqual(1);
    });

    it('respects color_count=3', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 3);
        expect(palette.length).toBeLessThanOrEqual(3);
    });

    it('respects color_count=5', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 5);
        expect(palette.length).toBeLessThanOrEqual(5);
    });

    it('respects color_count=20', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 200, 200, 20);
        expect(palette.length).toBeLessThanOrEqual(20);
    });

    it('default color_count returns at least one color', async () => {
        const pixels = createPixels(100, 100, [128, 128, 128]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        expect(palette.length).toBeGreaterThanOrEqual(1);
    });
});

describe('GPU deduplication', () => {
    it('no duplicate colors in palette', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 200, 200, 10);
        const seen = new Set<string>();
        for (const color of palette) {
            const key = `${color[0]},${color[1]},${color[2]}`;
            expect(seen.has(key)).toBe(false);
            seen.add(key);
        }
    });

    it('solid color palette has no duplicates', async () => {
        const pixels = createPixels(100, 100, [100, 200, 50]);
        const palette = await getPaletteGpu(pixels, 100, 100, 10);
        const seen = new Set<string>();
        for (const color of palette) {
            const key = `${color[0]},${color[1]},${color[2]}`;
            expect(seen.has(key)).toBe(false);
            seen.add(key);
        }
    });
});

describe('GPU determinism', () => {
    it('same input produces same palette', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 255, 0]);
        const p1 = await getPaletteGpu(pixels, 200, 200, 10);
        const p2 = await getPaletteGpu(pixels, 200, 200, 10);
        expect(p1).toEqual(p2);
    });

    it('same input produces same palette with different quality', async () => {
        const pixels = createPixels(100, 100, [200, 100, 50]);
        const p1 = await getPaletteGpu(pixels, 100, 100, 5, 1);
        const p2 = await getPaletteGpu(pixels, 100, 100, 5, 1);
        expect(p1).toEqual(p2);
    });
});

describe('GPU error handling', () => {
    it('throws on empty pixel data', async () => {
        const empty = new Uint8Array(0);
        await expect(getPaletteGpu(empty, 0, 0)).rejects.toThrow();
    });

    it('accepts unknown width', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        expect(await getPaletteGpu(pixels, 0, 100)).toEqual([[255, 0, 0]]);
    });

    it('accepts unknown height', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        expect(await getPaletteGpu(pixels, 100, 0)).toEqual([[255, 0, 0]]);
    });

    it('throws when pixel data is too small for dimensions', async () => {
        // 10x10 RGBA = 400 bytes, but we only pass 100 bytes
        const small = new Uint8Array(100);
        await expect(getPaletteGpu(small, 10, 10)).rejects.toThrow();
    });

    it('accepts extra pixel data', async () => {
        // The core allows data beyond the declared dimensions.
        const pixels = createPixels(100, 100, [255, 0, 0]);
        expect(await getPaletteGpu(pixels, 10, 10)).toEqual([[255, 0, 0]]);
    });
});

describe('GPU quality parameter variation', () => {
    it('quality=1 returns valid palette', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 200, 200, 10, 1);
        expect(palette.length).toBeGreaterThan(0);
    });

    it('quality=5 returns valid palette', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 200, 200, 10, 5);
        expect(palette.length).toBeGreaterThan(0);
    });

    it('quality=10 returns valid palette', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 200, 200, 10, 10);
        expect(palette.length).toBeGreaterThan(0);
    });

    it('higher quality may return more colors', async () => {
        const pixels = createGradientPixels(400, 400, [255, 0, 0], [0, 0, 255]);
        const low = await getPaletteGpu(pixels, 400, 400, 10, 1);
        const high = await getPaletteGpu(pixels, 400, 400, 10, 10);
        // Higher quality samples more pixels, so it should find at least as many colors
        expect(high.length).toBeGreaterThanOrEqual(low.length);
    });
});

describe('GPU return value structure', () => {
    it('every color is a 3-element array of numbers', async () => {
        const pixels = createPixels(50, 50, [128, 64, 192]);
        const palette = await getPaletteGpu(pixels, 50, 50);
        for (const color of palette) {
            expect(Array.isArray(color)).toBe(true);
            expect(color.length).toBe(3);
            for (const v of color) {
                expect(typeof v).toBe('number');
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThanOrEqual(255);
            }
        }
    });
});
