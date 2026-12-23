import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { LANGUAGE } from './language.ts';
import './styles.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});

document.documentElement.lang = LANGUAGE;

// index.html lets the page reach behind a phone's own bars. That suits an iPhone's footer, but Chrome on Android would put the month behind the status bar.
if (!CSS.supports('-webkit-touch-callout', 'none')) {
	document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1');
}

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');
createRoot(root).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
