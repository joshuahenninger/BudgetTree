import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages can't send headers, so the policy goes in the page. The dev server needs inline
// scripts for live reload, so only the build gets it.
const POLICY = [
	"default-src 'none'",
	"script-src 'self'",
	"style-src 'self'",
	"img-src 'self'",
	"manifest-src 'self'",
	"worker-src 'self'",
	"connect-src 'self' https://api.github.com",
	"base-uri 'none'",
	"form-action 'none'",
].join('; ');

export default defineConfig(({ isSsrBuild }) => ({
	base: './',
	// The commands ship as one file with the site, so running them needs only Node.
	ssr: { noExternal: true },
	build: isSsrBuild ? { copyPublicDir: false, rolldownOptions: { output: { entryFileNames: 'budgettree.mjs' } } } : {},
	plugins: [
		react(),
		{
			name: 'content-security-policy',
			apply: 'build',
			transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
		},
	],
}));
