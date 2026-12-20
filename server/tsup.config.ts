import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    seed: 'src/scripts/seed.ts',
  },
  format: ['esm'],
  platform: 'node',
  target: 'node24',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // The shared workspace ships TypeScript source; inline it so the runtime image
  // only needs the server's own npm dependencies.
  noExternal: ['@campusspace/shared'],
});
