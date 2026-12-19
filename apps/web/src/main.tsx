import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { CursorAura } from './components/CursorAura';
import { ErrorBoundary } from './components/ErrorBoundary';
import { registerSinagGridServiceWorker } from './lib/pwa';
import './index.css';

registerSinagGridServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <CursorAura />
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
