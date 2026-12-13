/* Service worker : application utilisable hors connexion, mises à jour en douceur. */

const VERSION = "gt-2.59.4";
const SHELL = `${VERSION}-shell`;
/* Images et sons : cache gardé d'une version à l'autre (les exercices du patient restent sur le téléphone) */
const MEDIA = "gt-media-v1";
const MEDIA_MAX = 600;   // nombre d'images gardées au plus

const PRECACHE = [
  "/", "/index.html", "/cloud.html", "/timer.html", "/fin.html", "/progression.html", "/suivi.html", "/conseils.html",
  "/prebilan.html", "/assets/prebilan.js", "/assets/lecons.js", "/assets/accompagnement.js", "/assets/encouragements.js", "/assets/rechute.js", "/assets/test-maison.js",
  "/assets/suivi.js", "/assets/marches.js", "/assets/messages.js", "/assets/smileys.js", "/assets/bodychart.js", "/assets/nerfs-data.js", "/assets/nerfs-ui.js", "/assets/evolution.js", "/assets/questionnaires.js", "/assets/conseils-data.js", "/assets/fiches-patho.js",
  "/historique.html", "/mes_programmes.html", "/reglages.html", "/respir/index.html",
  "/manifest.json", "/logo.png", "/icon-192.png", "/icon-512.png",
  "/assets/app.css", "/assets/app.js", "/assets/nav-instant.js", "/assets/icons.js", "/assets/config.js", "/assets/cloud.js", "/assets/noms.js", "/assets/dossiers.js", "/assets/bilan-photos.js",
  "/assets/patient.js", "/assets/library.js", "/assets/classement.js", "/assets/cabinet-seul.js", "/assets/settings.js", "/assets/rappels.js", "/assets/variantes.js", "/assets/installer.js", "/assets/mode-seance.js", "/assets/tests-catalogue.js", "/assets/inactivite.js", "/assets/chart.js", "/assets/programmes-view.js", "/assets/tiles-reorder.js", "/assets/horaires.js",
  "/assets/pages/home.css", "/assets/pages/home.js", "/assets/pages/cloud.js", "/assets/pages/timer.css",
  "/assets/pages/timer.js", "/assets/pages/fin.js", "/assets/pages/progression.js", "/assets/pages/local.js",
  "/images/eva/0.png", "/images/eva/1.png", "/images/eva/2.png", "/images/eva/3.png", "/images/eva/4.png", "/images/eva/5.png"
];

/* Espace kiné : tout le reste de l'appli, mis de côté dès que le kiné est connecté
   (pas sur les téléphones des patients). Un fichier oublié ici est gardé à sa première ouverture. */
const KINE_EN_PLUS = [
  "/admin_tools.html", "/audios-respir.html", "/maiia.html", "/assets/vers-maiia.js", "/contenu-bilan.html", "/aide.html", "/entretien.html", "/assets/bilan-core.js", "/assets/bilan-guide.js", "/assets/bilan-recap.js",
  "/assets/bilan-traitement.js", "/assets/exercise-editor.js", "/assets/faire-evoluer.js", "/assets/filter-drawer.js", "/assets/global-search.js", "/assets/info-mois.js",
  "/assets/kine-ui.js", "/assets/kine.js", "/assets/dictee.js", "/assets/manuel.js", "/assets/resultats.js", "/assets/library-ui.js", "/assets/modeles-base.js", "/assets/modeles-ui.js", "/assets/modeles.js",
  "/assets/pages/bilan.js", "/assets/pages/config.css", "/assets/pages/config.js", "/assets/pathologies.js", "/assets/photos-cabinet.js", "/assets/qr.js",
  "/assets/questionnaire-pdf.js", "/assets/retour.js", "/bilan-kine/conseils-patient.js", "/bilan-kine/data.js", "/bilan-kine/entretien.js", "/bilan-kine/fonctionnels.js",
  "/bilan-kine/guide.js", "/bilan-kine/index.html", "/bilan-kine/traitements.js", "/bilan.html", "/cabinet.html", "/compte-rendu.html",
  "/confidentialite.html", "/config.html", "/conseils-bilan.html", "/corbeille.html", "/courrier.html", "/coursepdf.html",
  "/exercises/data/exercises.json", "/exercises/data/hep_exercises.json", "/exercises/data/hep_nettoyage.json", "/exercises/data/hep_programmes.json", "/exercises/data/progressions.json", "/exercises/data/variantes.json",
  "/exercises/glossary.html", "/exercises/historique.html", "/folder.html", "/glossary.html", "/impression.html", "/liste_pathologies.html",
  "/login.html", "/messages.html", "/nerfs.html", "/ordonnance.html", "/pathologies.html", "/patients.html",
  "/program_pdf.html", "/programmes_admin.html", "/programmescourse.html", "/programs.html", "/questionnaires.html", "/reglages_cabinet.html",
  "/recherche-ia.html", "/assets/ia.js", "/ressources.html", "/salle-attente.html", "/stats.html", "/tests.html"
];

/* « no-cache » : on demande toujours au serveur la dernière version (jamais une copie périmée du navigateur) */
const precacher = cache => Promise.all(PRECACHE.map(url => cache.add(new Request(url, { cache:"no-cache" })).catch(() => null)));

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL).then(precacher)
      .then(() => self.skipWaiting()) // la nouvelle version prend la main tout de suite
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION) && k !== MEDIA).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", event => {
  if(event.data === "skipWaiting") self.skipWaiting();
  /* Accueil du patient : met de côté les images de ses prochaines séances, pour s'en servir sans réseau */
  if(event.data?.type === "precache-kine") event.waitUntil(precacheKine());
  if(event.data?.type === "precache-media" && Array.isArray(event.data.urls)) event.waitUntil(precacheMedia(event.data.urls));
});

async function precacheKine(){
  const cache = await caches.open(SHELL);
  if(await cache.match(PERIME)) return;   // nouvelle version en attente : tout sera repris à la page suivante
  for(const url of KINE_EN_PLUS){
    try{
      if(await cache.match(url)) continue;
      const r = await fetch(url, { cache:"no-cache" });
      if(r.ok && !r.redirected) await cache.put(url, r);
    }catch(e){ /* hors ligne : on réessaiera à la prochaine connexion */ }
  }
}

async function precacheMedia(urls){
  const cache = await caches.open(MEDIA);
  for(const u of urls.slice(0, 300)){
    try{
      const url = new URL(u, self.location.origin);
      if(url.origin !== self.location.origin) continue;
      if(await cache.match(url.href)) continue;
      const r = await fetch(url.href);
      if(r.ok) await cache.put(url.href, r);
    }catch(e){ /* hors ligne ou image absente : on réessaiera à la prochaine visite */ }
  }
  const keys = await cache.keys();
  if(keys.length > MEDIA_MAX) await Promise.all(keys.slice(0, keys.length - MEDIA_MAX).map(k => cache.delete(k)));
}

/* Rappels de séance : notification envoyée par le cabinet (voir assets/rappels.js) */
self.addEventListener("push", event => {
  let d = {};
  try{ d = event.data ? event.data.json() : {}; }catch(e){ d = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "Votre séance du jour", {
    body: d.body || "Votre séance d'exercices vous attend.",
    icon: "/icon-192.png", badge: "/icon-192.png",
    tag: d.tag || "seance", renotify: false,
    data: { url: d.url || "/index.html" }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/index.html", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type:"window", includeUncontrolled:true }).then(list => {
    const win = list.find(c => c.url.startsWith(self.location.origin));
    if(win){ return win.focus().then(w => (w || win).navigate ? (w || win).navigate(url).catch(() => null) : null); }
    return self.clients.openWindow(url);
  }));
});

const isImmutableCdn = url =>
  url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/") ||
  url.hostname === "fonts.gstatic.com" || url.hostname === "fonts.googleapis.com";

/* ---------- Pages et fichiers de l'appli : affichage immédiat ----------
   La page est servie tout de suite depuis la copie gardée sur l'appareil (aucune attente au clic),
   puis chaque fichier est revérifié auprès du site en arrière-plan.
   Si un fichier a changé (nouvelle version du site), on ne mélange jamais : la page en cours garde
   l'ancienne version complète, et à la page suivante toute la copie est jetée et reprise sur le réseau. */
const PERIME = "/__gt-nouvelle-version__";
const REVERIF_MS = 30000;          // un même fichier n'est revérifié qu'une fois toutes les 30 s
const verifies = new Map();
const signature = r => r.headers.get("etag") || r.headers.get("last-modified") || "";

async function reverifier(url, cache, cached){
  const t = verifies.get(url) || 0;
  if(Date.now() - t < REVERIF_MS) return;
  verifies.set(url, Date.now());
  if(await cache.match(PERIME)) return;
  const r = await fetch(url, { cache:"no-cache", credentials:"same-origin" });
  if(!r.ok) return;
  const a = signature(cached), b = signature(r);
  const change = a && b ? a !== b : (await cached.clone().text()) !== (await r.clone().text());
  if(!change) return;
  await cache.put(PERIME, new Response("1"));
  const pages = await self.clients.matchAll({ type:"window" });
  pages.forEach(c => c.postMessage({ type:"gt-nouvelle-version" }));
}

async function rapide(event){
  const request = event.request;
  const nav = request.mode === "navigate";
  let cache = await caches.open(SHELL);
  if(nav && await cache.match(PERIME)){
    // Nouvelle version du site : on repart d'une copie neuve (puis on remet de côté l'essentiel pour le hors connexion)
    await caches.delete(SHELL);
    verifies.clear();
    cache = await caches.open(SHELL);
    event.waitUntil(precacher(cache));
  }
  const cached = await cache.match(request, { ignoreSearch: nav });
  if(cached){
    event.waitUntil(reverifier(nav ? request.url.split("?")[0] : request.url, cache, cached).catch(() => {}));
    return cached;
  }
  try{
    const response = await fetch(request, nav ? undefined : { cache:"no-cache" });
    if(response && response.ok && !response.redirected) cache.put(nav ? request.url.split("?")[0] : request, response.clone()).catch(() => {});
    return response;
  }catch(err){
    if(nav) return (await cache.match("/index.html")) || Response.error();
    throw err;
  }
}

async function staleWhileRevalidate(request, cacheName){
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fresh = fetch(request).then(response => {
    if(response && (response.ok || response.type === "opaque")) cache.put(request, response.clone());
    return response;
  }).catch(() => cached);
  return cached || fresh;
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if(request.method !== "GET") return;
  const url = new URL(request.url);

  if(url.origin !== self.location.origin){
    if(isImmutableCdn(url)) event.respondWith(staleWhileRevalidate(request, SHELL));
    return; // Firestore, vidéos… : directement sur le réseau
  }
  if(url.pathname.startsWith("/musimix/")) return;
  if(url.pathname.startsWith("/recettes-top/")) return;   // appli Recettes Top : elle a son propre service worker
  if(url.pathname.startsWith("/respir/audio/")) return;   // audios guidés (30 min) : lus directement en continu, jamais mis de côté

  if(request.mode === "navigate" || url.pathname.startsWith("/assets/") || url.pathname.startsWith("/exercises/data/") || url.pathname.endsWith(".html") || url.pathname === "/manifest.json"){
    event.respondWith(rapide(event));
    return;
  }
  if(/\.(png|jpe?g|webp|gif|svg|wav|mp3|pdf)$/i.test(url.pathname)){
    event.respondWith(staleWhileRevalidate(request, MEDIA));
  }
});
