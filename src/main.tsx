import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/ui/App';
import { applySettings, loadSettings } from '@/store/settings';
import '@/styles/global.css';

// Applied before the first paint so the page never flashes an unthemed frame.
applySettings(loadSettings());

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
