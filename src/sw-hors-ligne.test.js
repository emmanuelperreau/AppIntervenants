import { it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Deux défauts vus dans un vrai navigateur le 24/12/2026. L'icône installée ouvre l'adresse `start_url` du
// manifeste, avec `?agence=`, que le précache ne connaît pas. Et Cloudflare Pages redirige « index.html »
// vers « / » : la copie gardée en porte la marque, avec laquelle un navigateur refuse d'ouvrir une page.

/**
 * Ouvre une adresse sans réseau, avec le vrai sw.js.
 * @param {string} adresse
 * @param {boolean} redirigee les pages du précache ont été gardées après une redirection
 */
async function ouvrirHorsLigne(adresse, redirigee) {
  /** @type {Record<string, (event: any) => void>} */
  const ecouteurs = {};
  const precache = new Map([['/index.html', 'application'], ['/offline.html', 'secours']]);
  const caches = {
    /** @param {any} demande @param {{ ignoreSearch?: boolean }} [options] */
    match: async (demande, options) => {
      const u = new URL(demande.url ?? demande, 'https://exemple.test/');
      const page = precache.get(u.pathname + (options?.ignoreSearch ? '' : u.search));
      return page && Object.defineProperty(new Response(page), 'redirected', { value: redirigee });
    },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), {
    self: { location: { origin: 'https://exemple.test' }, addEventListener: (/** @type {string} */ t, /** @type {any} */ f) => (ecouteurs[t] = f) },
    caches, URL, Response, fetch: async () => { throw new Error('hors ligne'); },
  });
  const reponse = await new Promise((resolve) => ecouteurs.fetch({
    request: { method: 'GET', mode: 'navigate', url: new URL(adresse, 'https://exemple.test/').href },
    respondWith: resolve,
  }));
  return { page: await reponse.text(), redirigee: reponse.redirected };
}

it.each([['nord', false], ['loches', false], ['langeais', false], ['loches', true]])(
  "hors ligne, l'icône installée ouvre l'application (%s, page gardée après une redirection : %s)",
  async (agence, redirigee) => {
    const manifeste = JSON.parse(readFileSync(new URL(`../manifest-${agence}.json`, import.meta.url), 'utf8'));
    expect(await ouvrirHorsLigne(manifeste.start_url, redirigee)).toEqual({ page: 'application', redirigee: false });
  }
);

it("hors ligne, une page jamais vue ouvre la page de secours", async () => {
  expect(await ouvrirHorsLigne('/inconnue', true)).toEqual({ page: 'secours', redirigee: false });
});
