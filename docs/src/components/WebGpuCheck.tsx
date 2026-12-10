'use client';

/// <reference types="@webgpu/types" />

import { useState } from 'react';

async function checkWebGpu(): Promise<string> {
    if (!navigator.gpu) {
        return 'WebGPU is unavailable in this browser context.';
    }

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return 'WebGPU is exposed, but no compatible adapter is available.';

    const device = await adapter.requestDevice();
    try {
        const output = device.createBuffer({
            size: 4,
            usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
        });
        const readback = device.createBuffer({
            size: 4,
            usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        const shader = device.createShaderModule({
            code: `
        @group(0) @binding(0) var<storage, read_write> output: u32;

        @compute @workgroup_size(1)
        fn main() {
          output = 42u;
        }
      `,
        });
        const pipeline = await device.createComputePipelineAsync({
            layout: 'auto',
            compute: { module: shader, entryPoint: 'main' },
        });
        const bindings = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: output } }],
        });

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindings);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(output, 0, readback, 0, 4);
        device.queue.submit([encoder.finish()]);

        await readback.mapAsync(GPUMapMode.READ);
        const value = new DataView(readback.getMappedRange()).getUint32(0, true);
        readback.unmap();
        if (value !== 42) throw new Error('the shader returned an unexpected value');
        return 'WebGPU compute works in this browser.';
    } finally {
        device.destroy();
    }
}

export default function WebGpuCheck() {
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState(
        'Run a compute shader and verify its output in this browser.'
    );

    async function run() {
        setRunning(true);
        setResult('Running WebGPU compute check...');
        try {
            setResult(await checkWebGpu());
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            setResult(`WebGPU compute check failed. ${detail}`);
        } finally {
            setRunning(false);
        }
    }

    return (
        <div className="rounded-lg border border-(--sl-color-gray-5) p-4">
            <button
                type="button"
                onClick={() => void run()}
                disabled={running}
                className="cursor-pointer rounded bg-(--sl-color-accent-high) px-3 py-1.5 font-semibold text-(--sl-color-black) disabled:cursor-wait disabled:opacity-70"
            >
                Run WebGPU check
            </button>
            <p role="status">{result}</p>
        </div>
    );
}
