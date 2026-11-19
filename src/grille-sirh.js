// grille-sirh.js — Grille des métiers et niveaux lue dans le flux public du SIRH
// (GET https://sirh.serviam.app/metiers-niveaux.json, règle GUI-06 du SIRH).
// Le service worker garde la dernière réponse reçue (réseau d'abord) ; si rien ne répond,
// la grille de secours se déduit de GRILLE_SALARIALE (config.js).

export const FLUX_GRILLE_URL = 'https://sirh.serviam.app/metiers-niveaux.json';

/**
 * Adresse du flux. En local seulement (localhost), `?flux=<chemin>` lit un autre fichier,
 * par exemple `?flux=./src/flux-metiers-niveaux.exemple.json`, pour vérifier l'écran.
 * @param {{ hostname: string, search: string }} lieu
 */
export function urlDuFlux(lieu) {
  const local = lieu.hostname === 'localhost' || lieu.hostname === '127.0.0.1';
  const autre = new URLSearchParams(lieu.search).get('flux');
  return local && autre ? autre : FLUX_GRILLE_URL;
}

/**
 * @typedef {{ texte: string, points: string[] }} BlocDeTaches
 * @typedef {{
 *   code: string, intitule: string, niveauCcn: string, sousNiveau: string | null,
 *   taux: number, tauxFutur: number | null, dateEffetFutur: string | null,
 *   diplomes: string[] | null, reprend: string | null, taches: BlocDeTaches[]
 * }} Niveau
 * @typedef {{ titre: string, cle: string, niveaux: Niveau[] }} Metier
 * @typedef {{ source: 'sirh' | 'secours', jour: string | null, smicHoraire: number, metiers: Metier[] }} Grille
 */

/**
 * @param {unknown} v
 * @returns {v is number}
 */
const estTaux = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * @param {unknown} v
 * @returns {v is string}
 */
const estTexte = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * Clé de métier tirée du code d'emploi : « AM2_CONFIRME » -> « am ». Sert au filtre et aux couleurs.
 * @param {string} code
 */
export function cleDuMetier(code) {
  return code.replace(/[^A-Za-z].*$/, '').toLowerCase();
}

/**
 * @param {unknown} bloc
 * @returns {BlocDeTaches}
 */
function blocDeTaches(bloc) {
  const b = /** @type {{ texte?: unknown, points?: unknown }} */ (bloc ?? {});
  const points = Array.isArray(b.points) ? b.points.filter(estTexte) : [];
  return { texte: typeof b.texte === 'string' ? b.texte : '', points };
}

/** @param {Date} d */
const jourLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Adapte une réponse du flux du SIRH en grille de l'app. Lève une erreur si la réponse n'a pas
 * la forme du contrat (jour, SMIC, au moins un métier dont chaque niveau a un code et un taux).
 * Une grille gardée hors ligne dont la prochaine date d'effet est passée prend le taux de cette date.
 * @param {unknown} flux
 * @param {string} [aujourdhui] jour local AAAA-MM-JJ (par défaut, celui de l'appareil)
 * @returns {Grille}
 */
export function grilleDepuisFlux(flux, aujourdhui = jourLocal(new Date())) {
  const f = /** @type {{ jour?: unknown, smic_horaire?: unknown, metiers?: unknown }} */ (
    flux ?? {}
  );
  if (!estTexte(f.jour) || !estTaux(f.smic_horaire) || !Array.isArray(f.metiers)) {
    throw new Error('Flux des métiers et niveaux : jour, SMIC ou métiers absents');
  }
  const smicHoraire = f.smic_horaire;
  /** @type {Metier[]} */
  const metiers = f.metiers.map((m) => {
    const metier = /** @type {{ titre?: unknown, niveaux?: unknown }} */ (m ?? {});
    if (!estTexte(metier.titre) || !Array.isArray(metier.niveaux) || metier.niveaux.length === 0) {
      throw new Error('Flux des métiers et niveaux : métier sans titre ni niveaux');
    }
    /** @type {Niveau[]} */
    const niveaux = metier.niveaux.map((n) => {
      const x = /** @type {Record<string, unknown>} */ (n ?? {});
      if (!estTexte(x.code) || !estTexte(x.intitule) || !estTaux(x.taux_minimum)) {
        throw new Error('Flux des métiers et niveaux : niveau sans code, intitulé ou taux');
      }
      const aVenir = estTaux(x.taux_futur) && estTexte(x.date_effet_futur);
      const echu = aVenir && /** @type {string} */ (x.date_effet_futur) <= aujourdhui;
      const futur = aVenir && !echu;
      const courant = echu ? /** @type {number} */ (x.taux_futur) : x.taux_minimum;
      return {
        code: x.code,
        intitule: x.intitule,
        niveauCcn: typeof x.niveau_ccn === 'string' ? x.niveau_ccn : '',
        sousNiveau: estTexte(x.sous_niveau) ? x.sous_niveau : null,
        // Le SIRH ne publie jamais un minimum sous le SMIC ; on le garantit aussi ici.
        taux: Math.max(courant, smicHoraire),
        tauxFutur: futur ? /** @type {number} */ (x.taux_futur) : null,
        dateEffetFutur: futur ? /** @type {string} */ (x.date_effet_futur) : null,
        diplomes: Array.isArray(x.diplomes) ? x.diplomes.filter(estTexte) : null,
        reprend: estTexte(x.reprend) ? x.reprend : null,
        taches: Array.isArray(x.taches) ? x.taches.map(blocDeTaches) : [],
      };
    });
    return { titre: metier.titre, cle: cleDuMetier(niveaux[0].code), niveaux };
  });
  if (metiers.length === 0) throw new Error('Flux des métiers et niveaux : aucun métier');
  return { source: 'sirh', jour: f.jour, smicHoraire, metiers };
}

/**
 * Dernier secours : la grille écrite dans config.js (SMIC + suppléments), sans tâches.
 * @param {{ smicHoraire: number, tauxGE3: number, tauxAV3: number,
 *   bonusConfirme: number, bonusExpert: number, bonusReferent: number }} g
 * @returns {Grille}
 */
export function grilleDeSecours(g) {
  /**
   * @param {string} code
   * @param {string} intitule
   * @param {string | null} sousNiveau
   * @param {number} taux
   * @returns {Niveau}
   */
  const niveau = (code, intitule, sousNiveau, taux) => ({
    code,
    intitule,
    niveauCcn: '',
    sousNiveau,
    taux: Math.max(taux, g.smicHoraire),
    tauxFutur: null,
    dateEffetFutur: null,
    diplomes: null,
    reprend: null,
    taches: [],
  });
  /**
   * @param {string} base
   * @param {string} titre
   * @param {number} taux
   * @param {Array<'Confirmé' | 'Expert' | 'Référent'>} paliers
   */
  const paliers = (base, titre, taux, paliers) => {
    const bonus = { Confirmé: g.bonusConfirme, Expert: g.bonusExpert, Référent: g.bonusReferent };
    const suffixe = { Confirmé: 'CONFIRME', Expert: 'EXPERT', Référent: 'REFERENT' };
    return [
      niveau(base, `${titre} ${base.slice(-1)}`, null, taux),
      ...paliers.map((p) =>
        niveau(`${base}_${suffixe[p]}`, `${titre} ${base.slice(-1)} - ${p}`, p, taux + bonus[p])
      ),
    ];
  };
  return {
    source: 'secours',
    jour: null,
    smicHoraire: g.smicHoraire,
    metiers: [
      {
        titre: 'Assistant(e) ménager(ère)',
        cle: 'am',
        niveaux: paliers('AM2', 'Assistant(e) ménager(ère)', g.smicHoraire, [
          'Confirmé',
          'Expert',
          'Référent',
        ]),
      },
      {
        titre: "Garde d'enfant(s)",
        cle: 'ge',
        niveaux: [
          ...paliers('GE2', "Garde d'enfant(s)", g.smicHoraire, []),
          ...paliers('GE3', "Garde d'enfant(s)", g.tauxGE3, ['Confirmé', 'Expert']),
        ],
      },
      {
        titre: 'Assistant(e) de vie',
        cle: 'av',
        niveaux: [
          ...paliers('AV2', 'Assistant(e) de vie', g.smicHoraire, []),
          ...paliers('AV3', 'Assistant(e) de vie', g.tauxAV3, ['Confirmé', 'Expert', 'Référent']),
        ],
      },
    ],
  };
}

/**
 * Libellé court d'un niveau, comme l'app l'a toujours affiché : « AM2 Confirmé ».
 * @param {Niveau} n
 */
export function libelleCourt(n) {
  const base = n.code.split('_')[0];
  return n.sousNiveau ? `${base} ${n.sousNiveau}` : base;
}

/**
 * Postes du simulateur : un par niveau de la grille, avec son taux minimum du jour.
 * @param {Grille} grille
 * @returns {{ label: string, rate: number }[]}
 */
export function postesDuSimulateur(grille) {
  return grille.metiers.flatMap((m) =>
    m.niveaux.map((n) => ({ label: libelleCourt(n), rate: n.taux }))
  );
}

/**
 * Lit le flux du SIRH ; en cas d'échec (réseau, délai, réponse non conforme), la grille de secours.
 * Hors ligne, le service worker répond avec la dernière réponse reçue.
 * @param {{ smicHoraire: number, tauxGE3: number, tauxAV3: number,
 *   bonusConfirme: number, bonusExpert: number, bonusReferent: number }} secours
 * @param {{ url?: string, fetchFn?: typeof fetch, delaiMs?: number }} [options]
 * @returns {Promise<Grille>}
 */
export async function chargerGrille(secours, options = {}) {
  const { url = FLUX_GRILLE_URL, fetchFn = fetch, delaiMs = 8000 } = options;
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), delaiMs);
  try {
    const reponse = await fetchFn(url, { signal: controle.signal });
    if (!reponse.ok) throw new Error(`Flux des métiers et niveaux : HTTP ${reponse.status}`);
    return grilleDepuisFlux(await reponse.json());
  } catch (err) {
    console.warn('Grille du SIRH indisponible, grille de config.js utilisée :', err);
    return grilleDeSecours(secours);
  } finally {
    clearTimeout(minuteur);
  }
}
