import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './': o build usa caminhos relativos e funciona servido de qualquer subpasta (pagina estatica,
// GitHub Pages em /simulador-eletricista/). O manifest e o service worker tambem usam './'.
// three.js sozinho passa de 500 kB; o aviso padrao nao ajuda aqui.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  // .claude/ guarda as worktrees dos agentes: os testes delas nao entram no npm test daqui.
  test: { exclude: ['**/node_modules/**', '**/dist/**', '.claude/**'] },
  plugins: [
    VitePWA({
      registerType: 'prompt', // versao nova: aviso "Nova versao disponivel — atualizar" (src/pwa.js)
      injectRegister: null, // o registro e feito por src/pwa.js, dentro de try/catch
      includeAssets: ['icones/apple-touch-icon.png', 'icones/icone.svg'],
      manifest: {
        id: './',
        name: 'Simulador de Eletricista',
        short_name: 'Eletricista',
        description: 'Simulador em primeira pessoa do eletricista residencial: marque pontos, chumbe caixas, passe eletrodutos e fios, dimensione e teste dentro da norma.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: '#15171b',
        theme_color: '#15171b',
        categories: ['education', 'games'],
        icons: [
          { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icones/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache de todo o build: o jogo abre sem internet.
        globPatterns: ['**/*.{js,css,html,png,svg,jpg,jpeg,webp,ktx2,glb,gltf,bin,json,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
      devOptions: { enabled: false },
    }),
  ],
});
