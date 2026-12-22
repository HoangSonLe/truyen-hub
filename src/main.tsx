import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// Link kiểu cũ (…/truyen-hub/#/doc/tan-tro/12, vẫn do tiện ích vBook tạo ra) → đổi sang đường dẫn thật trước khi router chạy
const legacyRoute = window.location.hash.match(/^#(\/.*)$/);
if (legacyRoute) {
  window.history.replaceState(null, '', import.meta.env.BASE_URL.replace(/\/$/, '') + legacyRoute[1]);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
