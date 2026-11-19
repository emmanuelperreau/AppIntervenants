import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { FLUX_GRILLE_URL } from './grille-sirh.js';

// Exécute le vrai sw.js dans un contexte isolé : caches en mémoire, réseau simulé.
function chargerServiceWorker() {
  /** @type {Record<string, (event: any) => void>} */
  const ecouteurs = {};
  /** @type {Map<string, Map<string, Response>>} */
  const magasins = new Map();
  const caches = {
    /** @param {string} nom */
    open: async (nom) => {
      if (!magasins.has(nom)) magasins.set(nom, new Map());
      const m = /** @type {Map<string, Response>} */ (magasins.get(nom));
      return {
        /** @param {any} cle @param {Response} rep */
        put: async (cle, rep) => void m.set(String(cle.url ?? cle), rep),
        /** @param {any} cle */
        match: async (cle) => m.get(String(cle.url ?? cle))?.clone(),
        addAll: async () => {},
      };
    },
    keys: async () => [...magasins.keys()],
    /** @param {string} nom */
    delete: async (nom) => magasins.delete(nom),
    match: async () => undefined,
  };
  const reseau = { reponse: /** @type {() => Promise<Response>} */ (async () => Response.error()) };
  const contexte = {
    self: {
      location: { origin: 'https://o2loches.serviam.app' },
      addEventListener: (/** @type {string} */ t, /** @type {any} */ f) => (ecouteurs[t] = f),
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
    caches,
    fetch: () => reseau.reponse(),
    Response,
    URL,
    setTimeout,
    clearTimeout,
    Promise,
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), contexte);

  /** @returns {Promise<Response>} */
  const demanderGrille = () =>
    new Promise((resolve) => {
      ecouteurs.fetch({
        request: { method: 'GET', url: FLUX_GRILLE_URL, mode: 'cors' },
        respondWith: (/** @type {Promise<Response>} */ p) => resolve(p),
      });
    });
  return { reseau, demanderGrille, ecouteurs, magasins };
}

const attendre = () => new Promise((r) => setTimeout(r, 0));

describe('service worker et grille du SIRH', () => {
  it('hors ligne, sert la dernière grille reçue', async () => {
    const sw = chargerServiceWorker();
    sw.reseau.reponse = async () => new Response('{"jour":"2026-11-19"}', { status: 200 });
    expect(await (await sw.demanderGrille()).text()).toBe('{"jour":"2026-11-19"}');
    await attendre();

    sw.reseau.reponse = async () => Promise.reject(new TypeError('Failed to fetch'));
    expect(await (await sw.demanderGrille()).text()).toBe('{"jour":"2026-11-19"}');
  });

  it("réseau d'abord : une grille plus récente remplace la précédente", async () => {
    const sw = chargerServiceWorker();
    sw.reseau.reponse = async () => new Response('"ancienne"', { status: 200 });
    await sw.demanderGrille();
    await attendre();
    sw.reseau.reponse = async () => new Response('"nouvelle"', { status: 200 });
    expect(await (await sw.demanderGrille()).text()).toBe('"nouvelle"');
    await attendre();
    sw.reseau.reponse = async () => new Response('erreur', { status: 503 });
    expect(await (await sw.demanderGrille()).text()).toBe('"nouvelle"');
  });

  it('sans grille déjà reçue, renvoie une erreur réseau (la page prend config.js)', async () => {
    const sw = chargerServiceWorker();
    sw.reseau.reponse = async () => Promise.reject(new TypeError('Failed to fetch'));
    expect((await sw.demanderGrille()).type).toBe('error');
  });

  it("une nouvelle version de l'app ne purge pas la dernière grille", async () => {
    const sw = chargerServiceWorker();
    sw.reseau.reponse = async () => new Response('"grille"', { status: 200 });
    await sw.demanderGrille();
    await attendre();
    await new Promise((resolve) =>
      sw.ecouteurs.activate({ waitUntil: (/** @type {Promise<unknown>} */ p) => p.then(resolve) })
    );
    sw.reseau.reponse = async () => Promise.reject(new TypeError('Failed to fetch'));
    expect(await (await sw.demanderGrille()).text()).toBe('"grille"');
  });
});
