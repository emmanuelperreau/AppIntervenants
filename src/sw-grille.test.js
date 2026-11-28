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

/** Une grille de la forme du contrat, reconnaissable à son jour. @param {string} jour */
const grille = (jour) =>
  JSON.stringify({
    jour,
    smic_horaire: 12.31,
    metiers: [{ titre: 'Garde', niveaux: [{ code: 'GE2', intitule: 'GE 2', taux_minimum: 12.4 }] }],
  });
/** @param {string} corps @param {number} [status] */
const repondre =
  (corps, status = 200) =>
  async () =>
    new Response(corps, { status });
const coupe = async () => Promise.reject(new TypeError('Failed to fetch'));

describe('service worker et grille du SIRH', () => {
  it.each([
    ['champ renommé', JSON.stringify({ jour: '2026-12-01', smic: 12.31, metiers: [] })],
    ['pas du JSON', '<!DOCTYPE html><title>Maintenance</title>'],
    [
      'taux à zéro',
      JSON.stringify({
        jour: '2026-12-01',
        smic_horaire: 12.31,
        metiers: [{ titre: 'G', niveaux: [{ code: 'GE2', intitule: 'GE 2', taux_minimum: 0 }] }],
      }),
    ],
  ])(
    "une réponse 200 qui n'a pas la forme du contrat (%s) n'écrase pas la dernière bonne grille",
    async (_cas, corps) => {
      const sw = chargerServiceWorker();
      sw.reseau.reponse = repondre(grille('2026-11-19'));
      await sw.demanderGrille();
      await attendre();
      sw.reseau.reponse = repondre(corps);
      expect(await (await sw.demanderGrille()).text()).toBe(grille('2026-11-19'));
      await attendre();
      sw.reseau.reponse = coupe;
      expect(await (await sw.demanderGrille()).text()).toBe(grille('2026-11-19'));
    }
  );
});
