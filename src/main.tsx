import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { Safety } from './components/Safety';
// Both fonts ship with the site. No request goes to a font server.
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/newsreader';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Safety>
      <App />
    </Safety>
  </StrictMode>,
);
