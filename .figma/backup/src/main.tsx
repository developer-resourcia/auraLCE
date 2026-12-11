// Standard Vite/React entry point for deploying AuraOCE outside Figma Make
// (e.g. Vercel). Figma Make uses `__figma__entrypoint__.ts` instead and ignores
// this file, so both environments can coexist until you fully migrate.
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './styles/index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root not found in index.html');
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
