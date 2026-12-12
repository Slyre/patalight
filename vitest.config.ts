import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['paquets/*/test/**/*.test.ts'],
  },
});
