import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { SITE_BASE, SITE_URL } from './scripts/site-url.mjs';

export default defineConfig({
  // Base tuyệt đối (/truyen-hub/) để trang lồng nhau như /truyen-hub/doc/tan-tro/1/ vẫn tải đúng asset và dữ liệu
  base: SITE_BASE,
  define: {
    __SITE_URL__: JSON.stringify(SITE_URL),
  },
  plugins: [react(), tailwindcss()],
});
