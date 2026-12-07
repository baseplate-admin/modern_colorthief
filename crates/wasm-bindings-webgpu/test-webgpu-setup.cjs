var webgpu = require('webgpu');

// Install WebGPU global types (GPUBufferUsage, GPUMapMode, etc.) on globalThis
Object.assign(globalThis, webgpu.globals);

// Polyfill navigator.gpu for Node.js so the JS helper code works
if (typeof globalThis.navigator === 'undefined') {
    globalThis.navigator = {};
}
var backend = { win32: 'd3d12', darwin: 'metal' }[process.platform] || 'vulkan';
var gpu = webgpu.create(['backend=' + backend]);
globalThis.navigator.gpu = gpu;

// Define getter on globalThis so Rust code can read navigator.gpu at call time.
// js_sys::global() caches the global object at WASM load time (before this polyfill runs),
// so Reflect::get on the cached object can't see navigator.gpu. A property defined via
// Object.defineProperty is on the real globalThis and survives the cache.
Object.defineProperty(globalThis, '__wt_get_gpu', {
    value: function() { return globalThis.navigator && globalThis.navigator.gpu; },
    configurable: true,
    writable: true,
});

console.log('[test-setup] WebGPU polyfill applied, navigator.gpu =', !!globalThis.navigator.gpu);
