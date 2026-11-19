import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { GRILLE_SALARIALE } from '../config.js';
import {
  FLUX_GRILLE_URL,
  chargerGrille,
  cleDuMetier,
  grilleDeSecours,
  grilleDepuisFlux,
  postesDuSimulateur,
} from './grille-sirh.js';

// Exemple du flux GET /metiers-niveaux.json, construit comme le SIRH (lib/contrats/niveaux_internes.py)
// depuis son référentiel des emplois.
const EXEMPLE = JSON.parse(
  readFileSync(new URL('./flux-metiers-niveaux.exemple.json', import.meta.url), 'utf8')
);

/** @param {unknown} corps @param {number} [status] */
const repondre = (corps, status = 200) =>
  /** @type {typeof fetch} */ (vi.fn(async () => new Response(JSON.stringify(corps), { status })));

describe('grilleDepuisFlux', () => {
  it('reprend chaque niveau du flux avec son taux minimum du jour, sans SMIC ni bonus recalculés', () => {
    const grille = grilleDepuisFlux(EXEMPLE, '2026-11-19');
    expect(grille.source).toBe('sirh');
    expect(grille.jour).toBe('2026-11-19');
    expect(grille.smicHoraire).toBe(12.31);
    expect(grille.metiers.map((m) => [m.titre, m.cle])).toEqual([
      ['Assistant(e) ménager(ère)', 'am'],
      ["Garde d'enfant(s)", 'ge'],
      ['Assistant(e) de vie', 'av'],
    ]);
    const parCode = Object.fromEntries(
      grille.metiers.flatMap((m) => m.niveaux).map((n) => [n.code, n])
    );
    const fluxParCode = Object.fromEntries(
      EXEMPLE.metiers
        .flatMap((/** @type {any} */ m) => m.niveaux)
        .map((/** @type {any} */ n) => [n.code, n])
    );
    expect(Object.keys(parCode)).toEqual(Object.keys(fluxParCode));
    for (const [code, n] of Object.entries(fluxParCode)) {
      expect(parCode[code].taux, code).toBe(n.taux_minimum);
      expect(parCode[code].tauxFutur, code).toBe(n.taux_futur);
      expect(parCode[code].dateEffetFutur, code).toBe(n.date_effet_futur);
      expect(parCode[code].reprend, code).toBe(n.reprend);
      expect(parCode[code].diplomes, code).toEqual(n.diplomes);
      expect(parCode[code].taches, code).toEqual(n.taches);
    }
    expect(parCode.AV3_REFERENT.taux).toBe(12.47);
    expect(parCode.AV3_REFERENT.tauxFutur).toBe(12.77);
    expect(parCode.AV3_REFERENT.dateEffetFutur).toBe('2027-01-01');
  });

  it('ne laisse jamais un taux sous le SMIC du flux', () => {
    const flux = structuredClone(EXEMPLE);
    flux.metiers[0].niveaux[0].taux_minimum = 11.5;
    expect(grilleDepuisFlux(flux).metiers[0].niveaux[0].taux).toBe(12.31);
  });

  it("hors ligne, une grille gardée dont la date d'effet est passée prend le nouveau taux", () => {
    const parCode = (/** @type {string} */ jour) =>
      Object.fromEntries(
        grilleDepuisFlux(EXEMPLE, jour)
          .metiers.flatMap((m) => m.niveaux)
          .map((n) => [n.code, n])
      );
    const veille = parCode('2026-12-31').AV3_REFERENT;
    expect([veille.taux, veille.tauxFutur, veille.dateEffetFutur]).toEqual([
      12.47,
      12.77,
      '2027-01-01',
    ]);
    const jourJ = parCode('2027-01-01').AV3_REFERENT;
    expect([jourJ.taux, jourJ.tauxFutur, jourJ.dateEffetFutur]).toEqual([12.77, null, null]);
  });

  it('ignore une prochaine grille sans date', () => {
    const flux = structuredClone(EXEMPLE);
    flux.metiers[0].niveaux[0].taux_futur = 13;
    flux.metiers[0].niveaux[0].date_effet_futur = null;
    const n = grilleDepuisFlux(flux).metiers[0].niveaux[0];
    expect([n.tauxFutur, n.dateEffetFutur]).toEqual([null, null]);
  });

  it.each([
    ['vide', {}],
    ['sans SMIC', { ...EXEMPLE, smic_horaire: null }],
    ['sans métier', { ...EXEMPLE, metiers: [] }],
    [
      'niveau sans taux',
      { ...EXEMPLE, metiers: [{ titre: 'X', niveaux: [{ code: 'X1', intitule: 'X 1' }] }] },
    ],
    ['page HTML', '<!DOCTYPE html>'],
  ])('refuse une réponse non conforme (%s)', (_cas, flux) => {
    expect(() => grilleDepuisFlux(flux)).toThrow();
  });
});

describe('postesDuSimulateur', () => {
  it('donne un poste par niveau du flux, au taux du SIRH', () => {
    const postes = postesDuSimulateur(grilleDepuisFlux(EXEMPLE, '2026-11-19'));
    expect(postes).toContainEqual({ label: 'AM2', rate: 12.31 });
    expect(postes).toContainEqual({ label: 'AM2 Confirmé', rate: 12.31 });
    expect(postes).toContainEqual({ label: 'GE3', rate: 12.31 });
    expect(postes).toContainEqual({ label: 'AV3 Référent', rate: 12.47 });
    expect(postes).toHaveLength(14);
  });
});

describe('chargerGrille', () => {
  it('lit le flux public du SIRH', async () => {
    const fetchFn = repondre(EXEMPLE);
    const grille = await chargerGrille(GRILLE_SALARIALE, { fetchFn });
    expect(fetchFn).toHaveBeenCalledWith(FLUX_GRILLE_URL, expect.anything());
    expect(grille.source).toBe('sirh');
    expect(grille.smicHoraire).toBe(12.31);
  });

  it.each([
    [
      'réseau coupé',
      /** @type {typeof fetch} */ (
        vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')))
      ),
    ],
    ['404 du SIRH', repondre({ detail: 'Not Found' }, 404)],
    ['réponse non conforme', repondre({ jour: '2026-11-19' })],
  ])('retombe sur la grille de config.js (%s)', async (_cas, fetchFn) => {
    const avertir = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const grille = await chargerGrille(GRILLE_SALARIALE, { fetchFn });
    avertir.mockRestore();
    expect(grille).toEqual(grilleDeSecours(GRILLE_SALARIALE));
    expect(grille.source).toBe('secours');
    expect(grille.smicHoraire).toBe(GRILLE_SALARIALE.smicHoraire);
  });

  it('retombe sur config.js si le SIRH ne répond pas dans le délai', async () => {
    const avertir = vi.spyOn(console, 'warn').mockImplementation(() => {});
    /** @type {typeof fetch} */
    const fetchFn = vi.fn(
      (_url, init) =>
        new Promise((_ok, ko) =>
          init?.signal?.addEventListener('abort', () => ko(new Error('abort')))
        )
    );
    const grille = await chargerGrille(GRILLE_SALARIALE, { fetchFn, delaiMs: 10 });
    avertir.mockRestore();
    expect(grille.source).toBe('secours');
  });
});

describe('grilleDeSecours', () => {
  it('reprend les taux de config.js : SMIC et suppléments', () => {
    const g = GRILLE_SALARIALE;
    const postes = postesDuSimulateur(grilleDeSecours(g));
    expect(postes.map((p) => p.label)).toEqual([
      'AM2',
      'AM2 Confirmé',
      'AM2 Expert',
      'AM2 Référent',
      'GE2',
      'GE3',
      'GE3 Confirmé',
      'GE3 Expert',
      'AV2',
      'AV3',
      'AV3 Confirmé',
      'AV3 Expert',
      'AV3 Référent',
    ]);
    expect(postes[1].rate).toBeCloseTo(g.smicHoraire + g.bonusConfirme);
    expect(postes[12].rate).toBeCloseTo(g.tauxAV3 + g.bonusReferent);
  });

  it('range chaque niveau sous la clé de son métier', () => {
    for (const m of grilleDeSecours(GRILLE_SALARIALE).metiers) {
      for (const n of m.niveaux) expect(cleDuMetier(n.code)).toBe(m.cle);
    }
  });
});
