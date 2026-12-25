import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/bodoni-moda/500.css';
import '@fontsource/bodoni-moda/700.css';
import '@fontsource-variable/manrope';
import './index.css';
import { configured } from './lib/supabase';
import { AppProvider } from './lib/app';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? (
      <BrowserRouter><AppProvider><App /></AppProvider></BrowserRouter>
    ) : (
      <main className="wrap py-20">
        <h1>Connect Supabase to continue</h1>
        <p className="mt-4 text-silver">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README.md), then rebuild.</p>
      </main>
    )}
  </StrictMode>,
);
