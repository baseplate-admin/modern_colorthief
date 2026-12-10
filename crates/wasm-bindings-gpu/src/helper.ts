/// <reference types="webgpu" />

type CachedGlobal = typeof globalThis & { __wt_gpu_device?: Promise<GPUDevice> };

async function extractPalette(
    gpu: GPU,
    shaderCode: string,
    pixels: Uint8Array,
    colorCount: number,
    quality: number,
): Promise<Uint32Array> {
    const cache = globalThis as CachedGlobal;
    if (!cache.__wt_gpu_device) {
        const pending = (async () => {
            const adapter = await gpu.requestAdapter();
            if (!adapter) throw new Error("No GPU adapter is available on this device");
            return adapter.requestDevice();
        })();
        cache.__wt_gpu_device = pending;
        const clear = () => {
            if (cache.__wt_gpu_device === pending) delete cache.__wt_gpu_device;
        };
        pending.then((device) => { void device.lost.then(clear); }, clear);
    }
    const device = await cache.__wt_gpu_device;
    const pixelCount = Math.floor(pixels.length / 4);
    const step = Math.max(quality, 1);
    const sampleCount = Math.ceil(pixelCount / step);
    const bucketCount = Math.min(Math.max(colorCount, 1), sampleCount);
    const paletteBytes = (bucketCount + 1) * 4;
    const sortTiles = Math.min(Math.ceil(sampleCount / 2048), 128);
    const sampleGroups = Math.min(
        Math.ceil(sampleCount / 64), device.limits.maxComputeWorkgroupsPerDimension,
    );

    // Match the shared shader's workspace: palette prefix, samples and sort
    // scratch, six words per bucket, split record, lane summaries, histograms.
    const inputBytes = pixelCount * 4;
    const workspaceBytes = paletteBytes + sampleCount * 8 + bucketCount * 24
        + (3 + 8 * 8 + sortTiles * 256) * 4;
    const storageLimit = Math.min(device.limits.maxBufferSize, device.limits.maxStorageBufferBindingSize);
    if (inputBytes > storageLimit || workspaceBytes > storageLimit) {
        throw new Error("Image exceeds this device's WebGPU limits. Use the CPU engine or choose a smaller image.");
    }

    const buffers: GPUBuffer[] = [];
    function allocate(size: number, usage: GPUBufferUsageFlags): GPUBuffer {
        const buffer = device.createBuffer({ size, usage });
        buffers.push(buffer);
        return buffer;
    }

    try {
        const input = allocate(inputBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
        const params = allocate(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
        const workspace = allocate(workspaceBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
        const staging = allocate(paletteBytes, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
        const bindGroupLayout = device.createBindGroupLayout({
            entries: (["read-only-storage", "uniform", "storage"] as const).map((type, binding) => ({
                binding,
                visibility: GPUShaderStage.COMPUTE,
                buffer: { type },
            })),
        });
        const layout = device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] });
        const group = device.createBindGroup({
            layout: bindGroupLayout,
            entries: [input, params, workspace].map((buffer, binding) => ({
                binding,
                resource: { buffer },
            })),
        });
        const module = device.createShaderModule({ code: shaderCode });
        const [
            sample, initialize, choose, count, prefix, scatter, copy, measure, finish,
        ] = await Promise.all([
            "collect_samples", "initialize", "choose_bucket", "count_channels",
            "prefix_channels", "scatter_pixels", "copy_sorted_pixels", "measure_children", "finish",
        ].map((entryPoint) => device.createComputePipelineAsync({
            layout,
            compute: { module, entryPoint },
        })));

        device.queue.writeBuffer(input, 0, pixels.subarray(0, inputBytes));
        device.queue.writeBuffer(params, 0, new Uint32Array([sampleCount, step, bucketCount, sortTiles]));

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setBindGroup(0, group);
        function dispatch(pipeline: GPUComputePipeline, groups: number): void {
            pass.setPipeline(pipeline);
            pass.dispatchWorkgroups(groups);
        }
        dispatch(sample, sampleGroups);
        dispatch(initialize, 1);
        for (let bucket = 1; bucket < bucketCount; bucket++) {
            dispatch(choose, 1);
            dispatch(count, sortTiles);
            dispatch(prefix, 1);
            dispatch(scatter, sortTiles);
            dispatch(copy, sortTiles);
            dispatch(measure, 1);
        }
        dispatch(finish, 1);
        pass.end();

        encoder.copyBufferToBuffer(workspace, 0, staging, 0, paletteBytes);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        try {
            const words = new Uint32Array(staging.getMappedRange());
            const count = words[0];
            if (count === 0 || count > bucketCount) {
                throw new Error("WebGPU returned an invalid palette length");
            }
            return words.slice(1, count + 1);
        } finally {
            staging.unmap();
        }
    } finally {
        for (const buffer of buffers) buffer.destroy();
    }
}
