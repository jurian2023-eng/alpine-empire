import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installErrorCapture } from './app/diagnostics';
import { gameController } from './app/gameController';
import { registerServiceWorker } from './app/pwa';
import './ui/styles/app.css';

installErrorCapture();
gameController.init();
registerServiceWorker();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
