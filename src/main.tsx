import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const CLOUD_BACKEND_ORIGIN =
  'https://ais-pre-m6arj66htj4uidnnbsybgd-820973686485.asia-northeast1.run.app';

// When running inside the standalone Android APK (file:///android_asset/www/index.html),
// route relative /api/* calls to the live Cloud Backend server so Jupiter, Solana RPC, and Gemini work 100% live.
if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(`${CLOUD_BACKEND_ORIGIN}${input}`, init);
    }
    return originalFetch(input, init);
  };
}

createRoot(document.getElementById('root')!).render(<App />);

