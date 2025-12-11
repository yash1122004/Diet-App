import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // CRITICAL FIX: Ensure PostCSS/Tailwind is explicitly loaded and processed
  css: {
    postcss: './postcss.config.js',
  }
})