import { defineConfig } from 'vite';
export default defineConfig({
  build: { rolldownOptions: { input: { main: 'index.html', hand: 'hand.html', rua: 'rua.html' } } },
});
