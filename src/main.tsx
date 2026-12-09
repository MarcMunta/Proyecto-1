import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree/wght.css';
import { App } from './App';
import { IdiomaProvider } from './i18n';
import './styles.css';
import './map/immersive.css';

createRoot(document.getElementById('root')!).render(<IdiomaProvider><App /></IdiomaProvider>);
