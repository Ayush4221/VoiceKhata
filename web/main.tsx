import { createRoot } from 'react-dom/client';
import { App } from './App';
import { LanguageProvider } from './components/LanguageProvider';

const root = document.getElementById('root');
if (!root) throw new Error('Voice Khata mount point is missing.');

createRoot(root).render(<LanguageProvider><App /></LanguageProvider>);
