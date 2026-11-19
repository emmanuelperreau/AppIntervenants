import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { FLUX_GRILLE_URL } from './grille-sirh.js';

// Relecture : app.js (index.html) et simulateur.js (simulateur.html) lisent la grille par fetch()
// sur https://sirh.serviam.app. Le navigateur applique la CSP de la page AVANT le service worker :
// si connect-src ne permet pas cette origine, fetch() échoue toujours et la page prend config.js.

/** @param {string} page */
function connectSrc(page) {
  const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
  const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
  const directives = Object.fromEntries(
    csp
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([nom, ...sources]) => [nom, sources])
  );
  return directives['connect-src'] ?? directives['default-src'] ?? [];
}

/**
 * Une source CSP permet-elle l'URL ? (cas utiles : 'self' depuis un hôte de l'app, origine exacte,
 * schéma seul, joker de sous-domaine)
 * @param {string[]} sources
 * @param {string} url
 */
function permet(sources, url) {
  const cible = new URL(url);
  const appli = 'https://o2loches.serviam.app';
  return sources.some((s) => {
    if (s === "'self'") return cible.origin === appli;
    if (s === '*' || s === `${cible.protocol}`) return true;
    if (s.startsWith('https://*.')) return cible.hostname.endsWith(s.slice('https://*'.length));
    return s.replace(/\/$/, '') === cible.origin;
  });
}

describe('CSP et flux du SIRH', () => {
  it.each(['index.html', 'simulateur.html'])(
    '%s laisse fetch() joindre le flux des métiers et niveaux',
    (page) => {
      expect(connectSrc(page), page).not.toEqual([]);
      expect(permet(connectSrc(page), FLUX_GRILLE_URL), `connect-src de ${page}`).toBe(true);
    }
  );
});
