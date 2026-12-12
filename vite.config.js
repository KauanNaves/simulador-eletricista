import { defineConfig } from 'vite';

// three.js sozinho passa de 500 kB; o aviso padrao nao ajuda aqui.
export default defineConfig({
  build: { chunkSizeWarningLimit: 900 },
});
