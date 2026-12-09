import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist/index.css';
import { App } from './App';
import './styles.css';
import './map/immersive.css';

createRoot(document.getElementById('root')!).render(<App />);
