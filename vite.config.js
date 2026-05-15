import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Serve index.html for any URL path so the app can read the path and
    // pre-populate the text input (e.g. /Te_amo_con_todo_mi_corazón)
    historyApiFallback: true,
  },
})
