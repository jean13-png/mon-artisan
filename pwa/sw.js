/* Mon Artisan — PWA service worker (version test iPhone)
 * Met l'application en cache pour un usage hors-ligne et une
 * ouverture rapide depuis l'écran d'accueil.
 * À chaque nouvelle version publiée, changer la valeur de CACHE
 * (par ex. v2, v3...) pour forcer le rafraîchissement du cache.
 */
const CACHE = "monartisan-pwa-v15";

const ASSETS = [
  "./",
  "./index.html",
  "./offline.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./js/config.js",
  "./js/data.js",
  "./js/app.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-192.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./assets/images/image3.jpg",
  "./assets/images/image2.jpg",
  "./assets/images/image1.jpg",
  "./assets/images/banner.jpg",
  "./assets/images/logo_mon_artisan.png",
  "./assets/images/app_icon.png",
  "./fonts/fonts.css"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  if (url.pathname.includes("/api/")) return; // données dynamiques : jamais en cache

  // Navigations : réseau d'abord, repli sur le cache hors-ligne.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          return res;
        })
        .catch(async () => {
          const cached = await caches.match("./index.html");
          return cached || caches.match("./offline.html");
        })
    );
    return;
  }

  // Ressources statiques même origine : réseau d'abord (toujours la dernière
  // version publiée), repli sur le cache uniquement hors-ligne.
  if (isSameOrigin) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
  }
});
