import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { LANGUAGE } from './language.ts';
import './styles.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});

document.documentElement.lang = LANGUAGE;

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');
createRoot(root).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
