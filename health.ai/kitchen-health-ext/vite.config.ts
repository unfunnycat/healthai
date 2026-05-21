import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const removeCrossorigin = () => {
  return {
    name: 'remove-crossorigin',
    transformIndexHtml(html: string) {
      return html.replace(/crossorigin/g, '');
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  base: './', // Fixes the white box issue by using relative paths
  plugins: [react(), tailwindcss(), removeCrossorigin()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        background: 'src/background.js',
        content: 'src/content.js'
      },
      output: {
        entryFileNames: 'src/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]'
      }
    }
  }
})
