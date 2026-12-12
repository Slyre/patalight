/*
 * Le service de Patalight : le jeu se rejoue hors connexion (section 9.1, application installable).
 * Écrit par la construction (vite.config.ts) : VERSION est l'empreinte de tous les fichiers du jeu construit,
 * FICHIERS leur liste. Une version s'installe complète, puis ne prend la main qu'au lancement suivant
 * (pas de skipWaiting) : une partie en cours garde jusqu'au bout le code et les images de sa version.
 */
const VERSION = 'patalight-__VERSION__';
const FICHIERS = __FICHIERS__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((cles) => Promise.all(cles.filter((k) => k.startsWith('patalight-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (c) => {
      // la page vient de la version installée (les paramètres d'adresse n'y changent rien)
      // ignoreVary : un script de module part avec un en-tête Origin que la copie mise de côté n'avait pas
      const garde = await c.match(r, { ignoreSearch: r.mode === 'navigate', ignoreVary: true });
      if (garde) return garde;
      if (r.mode === 'navigate') {
        const page = await c.match('./index.html', { ignoreVary: true });
        if (page) return page;
      }
      try {
        return await fetch(r);
      } catch {
        return new Response('Hors connexion : ce fichier n’est pas dans la version installée.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    }),
  );
});
