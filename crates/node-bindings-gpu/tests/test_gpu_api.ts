import { describe, it, expect } from 'vitest';
import { getColorGpu, getPaletteGpu } from '../native.js';
import { createPixels, createGradientPixels, createTwoColorPixels, createCheckerboardPixels } from './test_helper.js';

describe('GPU API surface', () => {
    it('getPaletteGpu is a function', () => {
        expect(typeof getPaletteGpu).toBe('function');
    });

    it('getColorGpu is a function', () => {
        expect(typeof getColorGpu).toBe('function');
    });
});

describe('GPU palette extraction', () => {
    it('returns a palette for solid red pixels', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        expect(Array.isArray(palette)).toBe(true);
        expect(palette.length).toBeGreaterThan(0);
    });

    it('returns a palette for solid green pixels', async () => {
        const pixels = createPixels(100, 100, [0, 128, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        expect(Array.isArray(palette)).toBe(true);
        expect(palette.length).toBeGreaterThan(0);
    });

    it('returns a palette for solid blue pixels', async () => {
        const pixels = createPixels(100, 100, [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        expect(Array.isArray(palette)).toBe(true);
        expect(palette.length).toBeGreaterThan(0);
    });

    it('palette contains valid RGB values', async () => {
        const pixels = createPixels(200, 200, [100, 150, 200]);
        const palette = await getPaletteGpu(pixels, 200, 200);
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

    it('dominant color of solid red is close to red', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        const dominant = palette[0];
        expect(dominant[0]).toBeGreaterThan(200);
        expect(dominant[1]).toBeLessThan(55);
        expect(dominant[2]).toBeLessThan(55);
    });

    it('dominant color of solid green is close to green', async () => {
        const pixels = createPixels(100, 100, [0, 255, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        const dominant = palette[0];
        expect(dominant[0]).toBeLessThan(55);
        expect(dominant[1]).toBeGreaterThan(200);
        expect(dominant[2]).toBeLessThan(55);
    });

    it('dominant color of solid blue is close to blue', async () => {
        const pixels = createPixels(100, 100, [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 100, 100);
        const dominant = palette[0];
        expect(dominant[0]).toBeLessThan(55);
        expect(dominant[1]).toBeLessThan(55);
        expect(dominant[2]).toBeGreaterThan(200);
    });

    it('gradient image returns multiple distinct colors', async () => {
        const pixels = createGradientPixels(200, 200, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 200, 200, 10);
        expect(palette.length).toBeGreaterThan(1);
    });

    // -- Two-color detection --

    it('detects both red and blue', async () => {
        const pixels = createTwoColorPixels(50, 50, [255, 0, 0], [0, 0, 255]);
        const palette = await getPaletteGpu(pixels, 10, 10, 5, 1);
        expect(palette.some(c => c[0] > 200 && c[1] < 55 && c[2] < 55)).toBe(true);
        expect(palette.some(c => c[0] < 55 && c[1] < 55 && c[2] > 200)).toBe(true);
    });

    // -- Checkerboard --

    it('checkerboard returns palette', async () => {
        const pixels = createCheckerboardPixels(10, 10, [200, 50, 50], [50, 50, 200]);
        const palette = await getPaletteGpu(pixels, 10, 10, 5, 1);
        expect(palette.length).toBeGreaterThan(0);
    });

    // -- 1x1 single pixel --

    it('single pixel returns that color', async () => {
        const pixel = new Uint8Array([42, 100, 200, 255]);
        const palette = await getPaletteGpu(pixel, 1, 1, 5, 1);
        expect(palette.length).toBeGreaterThan(0);
        expect(palette).toContainEqual([42, 100, 200]);
    });

    // -- Non-square wide --

    it('wide image returns palette', async () => {
        const pixels = createPixels(200, 50, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 200, 50);
        expect(palette.length).toBeGreaterThan(0);
    });

    // -- Non-square tall --

    it('tall image returns palette', async () => {
        const pixels = createPixels(50, 200, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 50, 200);
        expect(palette.length).toBeGreaterThan(0);
    });

    // -- Quality=0 clamped --

    it('quality=0 clamped works', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 5, 0);
        expect(palette.length).toBeGreaterThan(0);
    });

    // -- Quality=100 --

    it('quality=100 works', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 5, 100);
        expect(palette.length).toBeGreaterThan(0);
    });

    // -- Different images produce different palettes --

    it('different images different palette', async () => {
        const red = createPixels(100, 100, [255, 0, 0]);
        const blue = createPixels(100, 100, [0, 0, 255]);
        const p1 = await getPaletteGpu(red, 100, 100);
        const p2 = await getPaletteGpu(blue, 100, 100);
        expect(p1).not.toEqual(p2);
    });

    // -- Dominant color appears in palette --

    it('dominant color in palette', async () => {
        const pixels = createTwoColorPixels(50, 50, [255, 0, 0], [0, 0, 255]);
        const color = await getColorGpu(pixels, 10, 10, 1);
        const palette = await getPaletteGpu(pixels, 10, 10, 5, 1);
        expect(palette).toContainEqual(color);
    });
});

describe('GPU dominant color extraction', () => {
    it('getColorGpu returns a 3-element array', async () => {
        const pixels = createPixels(100, 100, [255, 128, 64]);
        const color = await getColorGpu(pixels, 100, 100);
        expect(Array.isArray(color)).toBe(true);
        expect(color.length).toBe(3);
    });

    it('getColorGpu returns valid RGB values', async () => {
        const pixels = createPixels(100, 100, [50, 100, 150]);
        const color = await getColorGpu(pixels, 100, 100);
        for (const v of color) {
            expect(typeof v).toBe('number');
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(255);
        }
    });

    it('dominant color matches solid color input', async () => {
        const pixels = createPixels(100, 100, [200, 50, 100]);
        const color = await getColorGpu(pixels, 100, 100);
        expect(color[0]).toBeGreaterThan(150);
        expect(color[1]).toBeLessThan(100);
        expect(color[2]).toBeGreaterThan(50);
    });

    // -- Solid green dominant --

    it('solid green dominant color', async () => {
        const pixels = createPixels(100, 100, [0, 255, 0]);
        const color = await getColorGpu(pixels, 100, 100);
        expect(color[0]).toBeLessThan(55);
        expect(color[1]).toBeGreaterThan(200);
        expect(color[2]).toBeLessThan(55);
    });

    // -- Solid blue dominant --

    it('solid blue dominant color', async () => {
        const pixels = createPixels(100, 100, [0, 0, 255]);
        const color = await getColorGpu(pixels, 100, 100);
        expect(color[0]).toBeLessThan(55);
        expect(color[1]).toBeLessThan(55);
        expect(color[2]).toBeGreaterThan(200);
    });

    // -- 1x1 single pixel --

    it('single pixel returns exact color', async () => {
        const pixel = new Uint8Array([200, 100, 50, 255]);
        const color = await getColorGpu(pixel, 1, 1);
        expect(color).toEqual([200, 100, 50]);
    });

    // -- Different images different color --

    it('different images different color', async () => {
        const red = createPixels(100, 100, [255, 0, 0]);
        const green = createPixels(100, 100, [0, 255, 0]);
        const c1 = await getColorGpu(red, 100, 100);
        const c2 = await getColorGpu(green, 100, 100);
        expect(c1).not.toEqual(c2);
    });

    // -- Determinism --

    it('deterministic dominant color', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const c1 = await getColorGpu(pixels, 100, 100);
        const c2 = await getColorGpu(pixels, 100, 100);
        expect(c1).toEqual(c2);
    });

    // -- GC stress --

    it('gc stress palette', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        for (let i = 0; i < 50; i++) {
            const palette = await getPaletteGpu(pixels, 100, 100);
            expect(palette.length).toBeGreaterThan(0);
        }
    });

    it('gc stress color', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        for (let i = 0; i < 50; i++) {
            const color = await getColorGpu(pixels, 100, 100);
            expect(color.length).toBe(3);
        }
    });

    it('gc stress mixed', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        for (let i = 0; i < 25; i++) {
            const palette = await getPaletteGpu(pixels, 100, 100);
            const color = await getColorGpu(pixels, 100, 100);
            expect(palette.length).toBeGreaterThan(0);
            expect(color.length).toBe(3);
        }
    });
});

describe('GPU edge cases', () => {
    // -- Solid white detection --

    it('solid white dominant color', async () => {
        const pixels = createPixels(100, 100, [255, 255, 255]);
        const color = await getColorGpu(pixels, 100, 100);
        expect(color[0]).toBeGreaterThan(200);
        expect(color[1]).toBeGreaterThan(200);
        expect(color[2]).toBeGreaterThan(200);
    });

    // -- Solid black detection --

    it('solid black dominant color', async () => {
        const pixels = createPixels(100, 100, [0, 0, 0]);
        const color = await getColorGpu(pixels, 100, 100);
        expect(color[0]).toBeLessThan(55);
        expect(color[1]).toBeLessThan(55);
        expect(color[2]).toBeLessThan(55);
    });

    // -- Dominant reflects majority --

    it('dominant reflects 90/10 majority', async () => {
        const pixels = createTwoColorPixels(90, 10, [255, 0, 0], [0, 0, 255]);
        const color = await getColorGpu(pixels, 10, 10, 1);
        expect(color[0]).toBeGreaterThan(200);
    });

    // -- Color count bound --

    it('color count bound count=1', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 1, 1);
        expect(palette.length).toBeLessThanOrEqual(1);
    });

    it('color count bound count=5', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 5, 1);
        expect(palette.length).toBeLessThanOrEqual(5);
    });

    // -- Deduplication --

    it('no duplicate colors with high color_count', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const palette = await getPaletteGpu(pixels, 100, 100, 255, 1);
        const unique = new Set(palette.map(c => c.join(',')));
        expect(palette.length).toBe(unique.size);
    });

    // -- Palette determinism --

    it('deterministic palette', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const p1 = await getPaletteGpu(pixels, 100, 100);
        const p2 = await getPaletteGpu(pixels, 100, 100);
        expect(p1).toEqual(p2);
    });

    // -- Quality parameter for dominant color --

    it('quality=1 dominant color', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const color = await getColorGpu(pixels, 100, 100, 1);
        expect(color.length).toBe(3);
    });

    it('quality=10 dominant color', async () => {
        const pixels = createPixels(100, 100, [255, 0, 0]);
        const color = await getColorGpu(pixels, 100, 100, 10);
        expect(color.length).toBe(3);
    });

    // -- Error handling --

    it('empty pixels throws', async () => {
        await expect(getPaletteGpu(new Uint8Array(0), 0, 0, 5, 1)).rejects.toThrow();
    });

    it('empty pixels throws for color', async () => {
        await expect(getColorGpu(new Uint8Array(0), 0, 0, 1)).rejects.toThrow();
    });

    // -- Single row image --

    it('single row image', async () => {
        const pixels = createPixels(20, 1, [255, 0, 0]);
        const color = await getColorGpu(pixels, 20, 1, 1);
        expect(color.length).toBe(3);
    });

    // -- Single column image --

    it('single column image', async () => {
        const pixels = createPixels(1, 20, [255, 0, 0]);
        const color = await getColorGpu(pixels, 1, 20, 1);
        expect(color.length).toBe(3);
    });
});
