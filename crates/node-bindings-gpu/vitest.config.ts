import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['tests/test_gpu_*.ts'],
        testTimeout: 10000,
    },
});
