import { it, expect, vi, afterEach } from 'vitest';
import { injectTemplates } from './templates/inject.js';

afterEach(() => vi.unstubAllGlobals());

// Un seul partiel perdu en route arrêtait tout : en-tête « Agence O2 », onglets vides, pas de mode hors
// ligne (défaut vu dans un vrai navigateur, 24/12/2026).
it.each([
  ['une fois, il est redemandé', 1, '<p>partiel</p>'],
  ['pour de bon, un message prend sa place', 2, "n'a pas pu se charger"],
])('un partiel perdu %s et les cinq onglets se remplissent', async (_cas, pertes, attendu) => {
  /** @type {Record<string, { innerHTML: string }>} */
  const onglets = {};
  let reste = pertes;
  vi.stubGlobal('document', { getElementById: (/** @type {string} */ id) => (onglets[id] ??= { innerHTML: '' }) });
  vi.stubGlobal('fetch', async (/** @type {string} */ chemin) => {
    if (chemin.endsWith('tab-docs.html') && reste-- > 0) throw new TypeError('Failed to fetch');
    return new Response('<p>partiel</p>');
  });
  await injectTemplates();
  expect(Object.keys(onglets).sort()).toEqual(['tab-daily', 'tab-docs', 'tab-home', 'tab-keys', 'tab-money']);
  expect(onglets['tab-docs'].innerHTML).toContain(attendu);
  expect(onglets['tab-money'].innerHTML).toBe('<p>partiel</p>'.repeat(3));
});
