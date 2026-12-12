import { defineConfig } from 'vite';

// base './': o build usa caminhos relativos e funciona servido de qualquer subpasta (pagina estatica).
// three.js sozinho passa de 500 kB; o aviso padrao nao ajuda aqui.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 },
});
