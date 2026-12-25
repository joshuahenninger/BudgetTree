// Keeps the newest page on the device, so that BudgetTree opens with no signal. It touches only the
// page's own files. Budget data and calls to GitHub never go through it.
const CACHE = 'budgettree-page';
const PAGE = new URL('./', location.href).href;
/** How long a weak signal may hold up opening. */
const PATIENCE_MS = 3_000;

/** Gets the newest page and stores it with every file it uses, or changes nothing. */
async function refresh() {
	const page = await fetch(PAGE, { cache: 'no-cache' });
	if (!page.ok) throw new Error(`The page answered ${page.status}`);
	const html = await page.clone().text();
	const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(([, path]) => new URL(path, PAGE).href);
	const cache = await caches.open(CACHE);
	const kept = (await cache.keys()).map(({ url }) => url);
	// Only a file in assets gets a new name when it changes. The logo and the manifest keep theirs.
	const needed = files.filter((file) => !kept.includes(file) || !file.includes('/assets/'));
	await cache.addAll(needed.map((file) => new Request(file, { cache: 'no-cache' })));
	await cache.put(PAGE, page.clone());
	await Promise.all(kept.filter((url) => url !== PAGE && !files.includes(url)).map((url) => cache.delete(url)));
	return page;
}

async function openPage(newest) {
	const waited = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
	const page = await Promise.race([newest.catch(() => undefined), waited]);
	return page ?? (await caches.match(PAGE)) ?? newest;
}

addEventListener('install', (event) => event.waitUntil(refresh().then(() => skipWaiting())));
addEventListener('activate', (event) => event.waitUntil(clients.claim()));
addEventListener('fetch', (event) => {
	const { method, mode, url } = event.request;
	if (method !== 'GET' || !url.startsWith(PAGE)) return;
	if (mode === 'navigate' && url.split(/[?#]/)[0] === PAGE) {
		const newest = refresh();
		event.waitUntil(newest.catch(() => {}));
		event.respondWith(openPage(newest));
	} else {
		event.respondWith(caches.match(url).then((stored) => stored ?? fetch(event.request)));
	}
});
