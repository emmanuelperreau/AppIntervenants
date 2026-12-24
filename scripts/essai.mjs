#!/usr/bin/env node
// Essai réel de l'application dans Chromium, sur le site assemblé (_site) servi en local.
//   bash scripts/build-site.sh && node scripts/essai.mjs [--jour AAAA-MM-JJ] [--images dossier]
// Rien ne sort de la machine : toute adresse extérieure passe par un mandataire mort, et le flux de la
// grille est rendu par l'exemple du dépôt. Le serveur imite les hébergeurs : Cloudflare Pages (les domaines
// d'agence) redirige « x.html » vers « x » et « index.html » vers « / », GitHub Pages sert tel quel.
// Sort en 1 si un contrôle échoue.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENCY_CONFIGS } from '../config.js';

const option = nom => { const i = process.argv.indexOf(nom); return i > 0 ? process.argv[i + 1] : null; };
const RACINE = fileURLToPath(new URL('../', import.meta.url));
const [JOUR, IMAGES] = [option('--jour'), option('--images')];
const ONGLETS = ['home', 'daily', 'money', 'docs', 'keys'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const { chromium } = await import('playwright').catch(() => import('/opt/node22/lib/node_modules/playwright/index.mjs'));

let echecs = 0, version = 1, redirige = true, serveur, port = 0;
const dire = (bon, texte, detail = '') => { if (!bon) echecs++; console.log(`${bon ? 'OK   ' : 'ÉCHEC'} ${texte}${detail && !bon ? ' : ' + detail : ''}`); };
const liens = new Set();
const demarrer = () => new Promise(pret => {
  serveur = http.createServer(async (q, r) => {
    const { pathname, search } = new URL(q.url, 'http://x');
    if (redirige && pathname.endsWith('.html')) return r.writeHead(308, { location: pathname.replace(/(index)?\.html$/, '') + search }).end();
    let chemin = normalize(pathname).replace(/\/$/, '/index.html');
    if (redirige && !extname(chemin)) chemin += '.html';
    try {
      let corps = await readFile(join(RACINE, '_site', chemin));
      // Une nouvelle version : le numéro du cache change, et la page d'accueil porte la sienne.
      if (version > 1 && /^\/(sw\.js|index\.html)$/.test(chemin)) corps = String(corps).replace(/CACHE_VERSION = '[^']*'/, `CACHE_VERSION = 'essai-${version}'`).replace('<html', `<html data-version="${version}"`);
      r.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(corps);
    } catch { r.writeHead(404).end(); }
  }).on('connection', s => { liens.add(s); s.on('close', () => liens.delete(s)); });
  serveur.listen(port, '127.0.0.1', () => { port = serveur.address().port; pret(); });
});
const couper = () => new Promise(fait => { for (const s of liens) s.destroy(); serveur.close(fait); });

await demarrer();
const navigateur = await chromium.launch({ proxy: { server: 'http://127.0.0.1:9', bypass: '127.0.0.1,localhost,.localhost' } });
const exemple = await readFile(join(RACINE, 'src/flux-metiers-niveaux.exemple.json'), 'utf8');
const ouvrir = async (options = {}) => {
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block', ...options });
  await contexte.route(/^https:\/\/sirh\./, r => r.fulfill({ body: exemple, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }));
  const page = await contexte.newPage(), erreurs = [];
  page.on('console', m => m.type() === 'error' && erreurs.push(m.text().slice(0, 120)));
  page.on('pageerror', e => erreurs.push(String(e).slice(0, 120)));
  return { contexte, page, erreurs };
};
// Textes visibles dont le contraste avec leur fond uni est sous 2 : illisibles à l'œil (la norme demande 4,5).
const illisibles = () => {
  const lire = c => c.match(/[\d.]+/g).map(Number), lum = c => c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const vus = [], marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (marche.nextNode()) {
    const e = marche.currentNode.parentElement, texte = marche.currentNode.textContent.trim();
    if (texte.length < 3 || !e.checkVisibility({ visibilityProperty: true }) || e.closest('.sr-only')) continue;
    let f = e, fond = null;
    for (; f; f = f.parentElement) { const s = getComputedStyle(f); if (s.backgroundImage !== 'none') break; const b = lire(s.backgroundColor); if ((b[3] ?? 1) > .95) { fond = b; break; } }
    if (!fond) continue;
    const [a, b] = [lum(lire(getComputedStyle(e).color)), lum(fond)].sort((x, y) => y - x);
    if ((a + .05) / (b + .05) < 2) vus.push(texte.slice(0, 30));
  }
  return vus;
};

for (const [agence, config] of Object.entries(AGENCY_CONFIGS)) for (const theme of ['light', 'dark']) {
  const { contexte, page, erreurs } = await ouvrir({ colorScheme: theme });
  const base = `http://o2${agence.replace('-', '')}.localhost:${port}`, suite = JOUR ? `?jour=${JOUR}` : '';
  await page.goto(`${base}/${suite}`);
  await page.waitForSelector('#salary-grid [data-niveau]', { state: 'attached' });
  dire(await page.textContent('#header-agency-name') === config.name, `${agence}, ${theme} : l'adresse ouvre la bonne agence`);
  const morts = await page.$$eval('main a', l => l.filter(a => a.getAttribute('href') === '#').map(a => a.id || a.textContent.trim()));
  dire(!morts.length, `${agence}, ${theme} : chaque lien a une destination`, morts.join(', '));
  if (theme === 'light') {
    // L'icône posée sur le téléphone : l'adresse de départ du manifeste que cette page annonce.
    const depart = await page.evaluate(() => fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json()).then(m => m.start_url));
    const voisin = await contexte.newPage();
    await voisin.goto(new URL(depart, `http://localhost:${port}/`).href);
    await voisin.waitForSelector('#salary-grid [data-niveau]', { state: 'attached' });
    const nom = await voisin.textContent('#header-agency-name');
    dire(nom === config.name, `${agence} : l'icône installée ouvre la bonne agence`, `${depart} ouvre ${nom}`);
    await voisin.close();
  }
  const caches = [], larges = [], vides = [];
  const photo = async nom => { if (!IMAGES) return; await mkdir(IMAGES, { recursive: true }); await page.screenshot({ path: join(IMAGES, `${agence}-${theme}-${nom}.png`), fullPage: true, animations: 'disabled' }); };
  for (const o of ONGLETS) {
    await page.click('#btn-' + o); await page.waitForTimeout(350);
    if (!await page.isVisible('#tab-' + o) || await page.locator('.tab-content.active').count() !== 1) vides.push(o);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) larges.push(o);
    caches.push(...await page.evaluate(illisibles));
    await photo(o);
  }
  await page.goto(`${base}/simulateur.html${suite}`); await page.waitForTimeout(500);
  dire(/\d/.test(await page.textContent('.sim-total-amount')), `${agence}, ${theme} : le simulateur donne un montant`);
  caches.push(...await page.evaluate(illisibles)); await photo('simulateur');
  dire(!vides.length && !larges.length, `${agence}, ${theme} : les cinq onglets s'ouvrent sans déborder`, [...vides, ...larges].join(', '));
  dire(!caches.length, `${agence}, ${theme} : tout le texte se lit`, `${caches.length} textes illisibles, dont ${caches.slice(0, 4).join(' | ')}`);
  dire(!erreurs.length, `${agence}, ${theme} : aucune erreur de page`, erreurs[0]);
  await contexte.close();
}

// Installée, puis hors ligne : le serveur s'arrête vraiment ; l'adresse est celle de l'icône (start_url du manifeste).
const icone = JSON.parse(await readFile(join(RACINE, 'manifest-loches.json'), 'utf8')).start_url.slice(1);
for (redirige of [true, false]) {
  version = 1;
  const { contexte, page } = await ouvrir({ serviceWorkers: 'allow' });
  const base = `http://o2loches.localhost:${port}`, hote = redirige ? 'Cloudflare' : 'GitHub Pages';
  const lancer = async (chemin, attendu, texte) => {
    const refus = await page.goto(base + chemin).then(() => '', e => String(e).split('\n')[0]);
    await page.locator('h1', { hasText: attendu }).waitFor({ timeout: 3000 }).catch(() => {});
    const h1 = await page.textContent('h1', { timeout: 1000 }).catch(() => 'page vide');
    dire(h1 === attendu, `${hote}, ${texte}`, refus || h1);
  };
  await page.goto(base + '/'); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(700);
  await couper(); await lancer(icone, 'O2 Loches', "hors ligne : l'application s'ouvre depuis l'icône");
  const muets = [];
  for (const o of ONGLETS) {
    await page.click('#btn-' + o, { timeout: 1000 }).catch(() => {});
    const texte = await page.innerText('#tab-' + o, { timeout: 1000 }).catch(() => '');
    if (!await page.isVisible('#tab-' + o) || texte.trim().length < 80 || texte.includes("n'a pas pu se charger")) muets.push(o);
  }
  dire(!muets.length, `${hote}, hors ligne : les cinq onglets montrent leur contenu`, muets.join(', '));
  await lancer('/simulateur.html?agence=loches', 'Simulateur de Salaire', "hors ligne : le simulateur s'ouvre");
  await demarrer(); await lancer(icone, 'O2 Loches', "réseau revenu : l'application s'ouvre depuis l'icône");
  // Une nouvelle version est publiée : l'ouverture suivante la télécharge, celle d'après la montre.
  version = 2; await page.goto(base + icone).catch(() => {});
  const gardee = () => page.evaluate(() => caches.keys().then(noms => noms.filter(n => !n.includes('flux')).join())).catch(() => '');
  for (let i = 0; i < 60 && await gardee() !== 'appintervenants-essai-2'; i++) await page.waitForTimeout(250);
  await couper(); await lancer(icone, 'O2 Loches', "hors ligne juste après une mise à jour : l'application s'ouvre depuis l'icône");
  await demarrer(); await page.goto(base + icone).catch(() => {});
  dire(await page.getAttribute('html', 'data-version', { timeout: 1000 }).catch(() => null) === '2', `${hote}, mise à jour : la version installée laisse la place à la nouvelle`);
  await contexte.close();
}
await couper(); await navigateur.close();
console.log(echecs ? `→ ${echecs} échec(s)` : '→ tout passe'); process.exit(echecs ? 1 : 0);
