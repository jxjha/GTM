import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './styles/app.css';

try {
  const z = localStorage.getItem('gtm-ui-size');
  if (z && ['s', 'm', 'l', 'xl'].includes(z)) document.documentElement.dataset.uiSize = z;
} catch { /* blocked storage */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
