import '@xterm/xterm/css/xterm.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';

// Uygulama yalnız koyu temalı.
document.documentElement.dataset.theme = 'dark';
createRoot(document.getElementById('root')!).render(<App />);
