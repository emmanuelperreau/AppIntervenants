import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { GRILLE_SALARIALE } from '../config.js';
import {
  FLUX_GRILLE_URL,
  chargerGrille,
  cleDuMetier,
  grilleDeSecours,
  grilleDepuisFlux,
  jourDemande,
  jourDeParis,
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
    expect(grilleDepuisFlux(flux, '2026-11-19').metiers[0].niveaux[0].taux).toBe(12.31);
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
  // Ces cas portent sur la lecture du flux, pas sur la date : l'horloge est fixée au 19/11/2026,
  // sinon ils changeraient de résultat le jour d'une hausse du SMIC.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-19T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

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
  it('range chaque niveau sous la clé de son métier, avec les 14 niveaux du SIRH', () => {
    const grille = grilleDeSecours(GRILLE_SALARIALE, '2026-11-30');
    expect(grille.metiers.flatMap((m) => m.niveaux.map((n) => n.code))).toEqual(
      Object.keys(GRILLE_DU_01_12)
    );
    for (const m of grille.metiers) {
      for (const n of m.niveaux) expect(cleDuMetier(n.code)).toBe(m.cle);
    }
  });
});

// Grille au 01/12/2026 (SMIC estimé à 12,51 €) : minimum conventionnel + supplément du palier,
// relevé au SMIC quand il le dépasse (règle d'Emmanuel, 19/11/2026).
const GRILLE_DU_01_12 = {
  AM1: 12.51,
  AM2: 12.51,
  AM2_CONFIRME: 12.51,
  AM2_EXPERT: 12.6,
  AM2_REFERENT: 12.7,
  GE2: 12.51,
  GE3: 12.51,
  GE3_CONFIRME: 12.57,
  GE3_EXPERT: 12.67,
  AV2: 12.51,
  AV3: 12.75,
  AV3_CONFIRME: 12.85,
  AV3_EXPERT: 12.95,
  AV3_REFERENT: 13.05,
};
// Grille du SIRH en vigueur au 19/11/2026 (SMIC 12,31 €).
const GRILLE_DU_19_11 = {
  AM1: 12.31,
  AM2: 12.4,
  AM2_CONFIRME: 12.5,
  AM2_EXPERT: 12.6,
  AM2_REFERENT: 12.7,
  GE2: 12.4,
  GE3: 12.47,
  GE3_CONFIRME: 12.57,
  GE3_EXPERT: 12.67,
  AV2: 12.47,
  AV3: 12.75,
  AV3_CONFIRME: 12.85,
  AV3_EXPERT: 12.95,
  AV3_REFERENT: 13.05,
};

/** @param {import('./grille-sirh.js').Grille} g */
const tauxParCode = (g) =>
  Object.fromEntries(g.metiers.flatMap((m) => m.niveaux).map((n) => [n.code, n.taux]));

/** Flux tel que le SIRH le sert le 30/11/2026 : grille du jour, grille du 01/12 à venir. */
function fluxDuTrenteNovembre() {
  const flux = structuredClone(EXEMPLE);
  flux.jour = '2026-11-30';
  flux.smic_horaire = 12.31;
  flux.smic_horaire_futur = 12.51;
  flux.date_effet_smic_futur = '2026-12-01';
  for (const m of flux.metiers) {
    for (const n of m.niveaux) {
      n.taux_minimum = /** @type {Record<string, number>} */ (GRILLE_DU_19_11)[n.code];
      n.taux_futur = /** @type {Record<string, number>} */ (GRILLE_DU_01_12)[n.code];
      n.date_effet_futur = '2026-12-01';
    }
  }
  return flux;
}

describe('bascule de la grille le 01/12/2026', () => {
  it("le jour change à minuit heure de Paris, quel que soit le fuseau de l'appareil", () => {
    expect(jourDeParis(new Date('2026-11-30T22:59:59Z'))).toBe('2026-11-30');
    expect(jourDeParis(new Date('2026-11-30T23:00:00Z'))).toBe('2026-12-01');
  });

  it('flux gardé : la veille, la grille actuelle et la hausse annoncée ; le jour même, la nouvelle', () => {
    const veille = grilleDepuisFlux(fluxDuTrenteNovembre(), '2026-11-30');
    expect(tauxParCode(veille)).toEqual(GRILLE_DU_19_11);
    expect(veille.smicHoraire).toBe(12.31);
    expect([veille.smicFutur, veille.dateEffetSmicFutur]).toEqual([12.51, '2026-12-01']);
    const am2 = veille.metiers[0].niveaux[1];
    expect([am2.tauxFutur, am2.dateEffetFutur]).toEqual([12.51, '2026-12-01']);

    const jourJ = grilleDepuisFlux(fluxDuTrenteNovembre(), '2026-12-01');
    expect(tauxParCode(jourJ)).toEqual(GRILLE_DU_01_12);
    expect(jourJ.smicHoraire).toBe(12.51);
    expect(jourJ.smicFutur).toBeNull();
    expect(jourJ.metiers.flatMap((m) => m.niveaux).every((n) => n.tauxFutur === null)).toBe(true);
  });

  it('flux gardé qui ne porte que le SMIC à venir : le jour même, chaque niveau est relevé au SMIC', () => {
    const flux = fluxDuTrenteNovembre();
    for (const m of flux.metiers) for (const n of m.niveaux) delete n.taux_futur;
    expect(tauxParCode(grilleDepuisFlux(flux, '2026-12-01'))).toEqual(GRILLE_DU_01_12);
  });

  it("flux gardé d'avant l'annonce, sans grille à venir : le jour même, le SMIC de config.js relève les niveaux", () => {
    const flux = structuredClone(EXEMPLE);
    flux.jour = '2026-11-19';
    for (const m of flux.metiers) {
      for (const n of m.niveaux) {
        n.taux_minimum = /** @type {Record<string, number>} */ (GRILLE_DU_19_11)[n.code];
        delete n.taux_futur;
        delete n.date_effet_futur;
      }
    }
    expect(tauxParCode(grilleDepuisFlux(flux, '2026-11-30', GRILLE_SALARIALE))).toEqual(
      GRILLE_DU_19_11
    );
    const jourJ = grilleDepuisFlux(flux, '2026-12-01', GRILLE_SALARIALE);
    expect(tauxParCode(jourJ)).toEqual(GRILLE_DU_01_12);
    expect(jourJ.smicHoraire).toBe(12.51);
    // Un flux servi après la hausse porte déjà le SMIC du jour : config.js ne s'en mêle pas.
    const servi = { ...structuredClone(flux), jour: '2026-12-01', smic_horaire: 12.51 };
    expect(grilleDepuisFlux(servi, '2026-12-02', GRILLE_SALARIALE).smicHoraire).toBe(12.51);
  });

  it('secours de config.js : la veille, la grille actuelle ; le jour même, celle du 01/12', () => {
    const veille = grilleDeSecours(GRILLE_SALARIALE, '2026-11-30');
    expect(tauxParCode(veille)).toEqual(GRILLE_DU_19_11);
    expect(veille.smicHoraire).toBe(12.31);
    expect([veille.smicFutur, veille.dateEffetSmicFutur]).toEqual([12.51, '2026-12-01']);
    const jourJ = grilleDeSecours(GRILLE_SALARIALE, '2026-12-01');
    expect(tauxParCode(jourJ)).toEqual(GRILLE_DU_01_12);
    expect(jourJ.smicHoraire).toBe(12.51);
  });

  it("sans date demandée, chargerGrille prend le jour de Paris de l'horloge de l'appareil", async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.setSystemTime(new Date('2026-11-30T22:59:59Z'));
      const veille = await chargerGrille(GRILLE_SALARIALE, {
        fetchFn: repondre(fluxDuTrenteNovembre()),
      });
      expect(veille.smicHoraire).toBe(12.31);
      vi.setSystemTime(new Date('2026-11-30T23:00:00Z'));
      const jourJ = await chargerGrille(GRILLE_SALARIALE, {
        fetchFn: repondre(fluxDuTrenteNovembre()),
      });
      expect(tauxParCode(jourJ)).toEqual(GRILLE_DU_01_12);
      expect(jourJ.simulee).toBe(false);
      const horsLigne = await chargerGrille(GRILLE_SALARIALE, { fetchFn: repondre({}, 503) });
      expect(tauxParCode(horsLigne)).toEqual(GRILLE_DU_01_12);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('une date demandée par ?jour= simule la grille de ce jour et le signale', async () => {
    const le19 = new Date('2026-11-19T12:00:00Z');
    expect(jourDemande({ search: '?jour=2026-12-01' }, le19)).toBe('2026-12-01');
    expect(jourDemande({ search: '?jour=demain' }, le19)).toBeNull();
    expect(jourDemande({ search: '' }, le19)).toBeNull();
    const g = await chargerGrille(GRILLE_SALARIALE, {
      fetchFn: repondre(fluxDuTrenteNovembre()),
      jour: '2026-12-01',
    });
    expect(g.simulee).toBe(true);
    expect(g.enVigueurAu).toBe('2026-12-01');
    expect(tauxParCode(g)).toEqual(GRILLE_DU_01_12);
  });
});
