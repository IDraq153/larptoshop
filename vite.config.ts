import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Rutas relativas para que funcione en GitHub Pages bajo cualquier subcarpeta.
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: {
      // React va aparte: cambia poco y el navegador lo conserva en caché.
      output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } },
    },
  },
})
