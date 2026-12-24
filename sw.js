// sw.js — Service Worker écrit main (remplace vite-plugin-pwa)
// CACHE_VERSION dérivée du contenu déployé : substituée par scripts/build-site.sh
// (via scripts/sw-version.js) au moment du build, jamais bumpée à la main.
const CACHE_VERSION = '__BUILD_VERSION__';
const CACHE_NAME = 'appintervenants-' + CACHE_VERSION;

// App shell : tous les fichiers à précacher au install
const PRECACHE_URLS = [
    './',
    './index.html',
    './simulateur.html',
    './offline.html',
    './styles/base.css',
    './styles/components.css',
    './styles/contacts.css',
    './styles/simulateur.css',
    './agence-init.js',
    './manifest-nord.json',
    './manifest-loches.json',
    './manifest-langeais.json',
    './icon.svg',
    './icon-192.png',
    './icon-384.png',
    './icon-512.png',
    './apple-touch-icon.png',
    './fonts/inter-400.woff2',
    './fonts/inter-600.woff2',
    './fonts/inter-700.woff2',
    './src/app.js',
    './src/tabs.js',
    './src/render-content.js',
    './src/salary-filter.js',
    './src/install-banner.js',
    './src/auto-reload.js',
    './src/sw-register.js',
    './src/agency-config.js',
    './src/avantages.js',
    './src/icons.js',
    './src/content.js',
    './src/calculator.js',
    './src/simulateur.js',
    './src/grille-sirh.js',
    './src/grille-rendu.js',
    './src/templates/inject.js',
    './src/templates/tab-home.html',
    './src/templates/tab-daily.html',
    './src/templates/tab-docs.html',
    './src/templates/tab-keys.html',
    './src/templates/tab-money/grille.html',
    './src/templates/tab-money/carriere.html',
    './src/templates/tab-money/primes.html',
    './config.js',
];

// Install : précacher l'app shell
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))
    );
    self.skipWaiting();
});

// Activate : purger les anciens caches
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME && key !== FLUX_CACHE)
                    .map(key => caches.delete(key))
            )
        )
    );
    self.clients.claim();
});

// Grille des métiers et niveaux publiée par le SIRH (src/grille-sirh.js) : réseau d'abord,
// dernière réponse reçue si le réseau échoue ou tarde. Gardée dans son propre cache, que la purge
// d'activation épargne : une nouvelle version de l'app n'efface pas la dernière grille connue.
const FLUX_GRILLE_URL = 'https://sirh.serviam.app/metiers-niveaux.json';
const FLUX_CACHE = 'appintervenants-flux-sirh';
const FLUX_DELAI_MS = 4000;

// Forme du contrat, avec les mêmes exigences que grilleDepuisFlux (src/grille-sirh.js) : une
// réponse que la page refuserait ne remplace jamais la dernière bonne grille gardée.
const texteNonVide = v => typeof v === 'string' && v.trim() !== '';
const tauxPositif = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
function grilleConforme(flux) {
    return Boolean(flux) && texteNonVide(flux.jour) && tauxPositif(flux.smic_horaire)
        && Array.isArray(flux.metiers) && flux.metiers.length > 0
        && flux.metiers.every(m => m && texteNonVide(m.titre) && Array.isArray(m.niveaux) && m.niveaux.length > 0
            && m.niveaux.every(n => n && texteNonVide(n.code) && texteNonVide(n.intitule) && tauxPositif(n.taux_minimum)));
}

function grilleReseauDabord(request) {
    const reseau = new Promise((resolve, reject) => {
        const minuteur = setTimeout(() => reject(new Error('délai')), FLUX_DELAI_MS);
        fetch(request).then(reponse => {
            clearTimeout(minuteur);
            if (!reponse.ok) return reject(new Error('HTTP ' + reponse.status));
            const copie = reponse.clone();
            // Seule une grille de la forme du contrat remplace la dernière gardée et part à la page.
            reponse.clone().json().then(flux => {
                if (!grilleConforme(flux)) return reject(new Error('grille non conforme'));
                caches.open(FLUX_CACHE).then(cache => cache.put(FLUX_GRILLE_URL, copie));
                resolve(reponse);
            }, () => reject(new Error('grille illisible')));
        }, err => { clearTimeout(minuteur); reject(err); });
    });
    return reseau.catch(() =>
        caches.open(FLUX_CACHE)
            .then(cache => cache.match(FLUX_GRILLE_URL))
            .then(enCache => enCache || Response.error())
    );
}

// Cloudflare Pages redirige « index.html » vers « / » et « simulateur.html » vers « simulateur » : la
// copie gardée en porte la marque, et un navigateur refuse d'ouvrir une page avec une réponse
// redirigée. Elle est donc rendue sans cette marque.
async function sansRedirection(reponse) {
    if (!reponse || !reponse.redirected) return reponse;
    return new Response(await reponse.blob(), { status: reponse.status, statusText: reponse.statusText, headers: reponse.headers });
}

// Fetch : cache-first, fallback offline.html pour les navigations
self.addEventListener('fetch', event => {
    // Ignorer les requêtes non-GET et les requêtes cross-origin (sauf la grille du SIRH)
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    if (url.origin + url.pathname === FLUX_GRILLE_URL) {
        event.respondWith(grilleReseauDabord(event.request));
        return;
    }
    if (url.origin !== self.location.origin) return;

    // La page est la même quelle que soit la suite de l'adresse (?agence=, ?jour=) : l'icône installée
    // ouvre « index.html?agence=… », que le précache ne connaît que sans cette suite.
    event.respondWith(
        caches.match(event.request, { ignoreSearch: event.request.mode === 'navigate' }).then(cached => {
            if (cached) return sansRedirection(cached);

            return fetch(event.request).then(response => {
                // Mettre en cache les nouvelles ressources valides
                if (response && response.status === 200) {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                }
                return response;
            }).catch(() => {
                // Fallback offline pour les navigations HTML
                if (event.request.mode === 'navigate') {
                    return caches.match('./offline.html').then(sansRedirection);
                }
            });
        })
    );
});
