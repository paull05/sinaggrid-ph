import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { registerSinagGridServiceWorker } from './lib/pwa';
import './index.css';

registerSinagGridServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
