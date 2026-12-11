import '@xterm/xterm/css/xterm.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';

// Ayar okunana kadar koyu.
document.documentElement.dataset.theme = 'dark';
createRoot(document.getElementById('root')!).render(<App />);
