/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative asset paths let the static build run from a GitHub Pages project subpath.
export default defineConfig({
  plugins: [react()],
  base: './',
  // Two explorers' screen tests run side by side, so a test gets longer than the default 5 seconds.
  test: { setupFiles: ['src/test-setup.ts'], testTimeout: 20000 },
});
