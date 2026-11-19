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
 * Jour du calendrier à Paris (AAAA-MM-JJ) pour l'instant donné : une grille qui prend effet
 * le 01/12 s'applique dès minuit heure de Paris, quel que soit le fuseau de l'appareil.
 * @param {Date} d
 */
export function jourDeParis(d) {
  const parties = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  /** @param {string} t */
  const v = (t) => parties.find((x) => x.type === t)?.value ?? '';
  return `${v('year')}-${v('month')}-${v('day')}`;
}

/**
 * Jour demandé par `?jour=AAAA-MM-JJ` (simulation d'une date à venir), sinon null.
 * Une date impossible ou passée est ignorée : la grille ne connaît que le jour et l'avenir.
 * @param {{ search: string }} lieu
 * @param {Date} [maintenant]
 */
export function jourDemande(lieu, maintenant = new Date()) {
  const j = new URLSearchParams(lieu.search).get('jour');
  if (!j || !/^\d{4}-\d{2}-\d{2}$/.test(j)) return null;
  const d = new Date(`${j}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== j) return null;
  return j >= jourDeParis(maintenant) ? j : null;
}

/**
 * @typedef {{ texte: string, points: string[] }} BlocDeTaches
 * @typedef {{
 *   code: string, intitule: string, niveauCcn: string, sousNiveau: string | null,
 *   taux: number, tauxFutur: number | null, dateEffetFutur: string | null,
 *   diplomes: string[] | null, reprend: string | null, taches: BlocDeTaches[]
 * }} Niveau
 * @typedef {{ titre: string, cle: string, niveaux: Niveau[] }} Metier
 * @typedef {{
 *   source: 'sirh' | 'secours', jour: string | null, enVigueurAu: string, simulee: boolean,
 *   smicHoraire: number, smicFutur: number | null, dateEffetSmicFutur: string | null,
 *   metiers: Metier[]
 * }} Grille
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

/**
 * Taux d'un niveau à la date `jour`, puis sa prochaine valeur différente si une date d'effet
 * (du niveau ou du SMIC) reste à venir. Règle : jamais sous le SMIC en vigueur à cette date.
 * @param {{ taux: number, futur: number | null, dateFutur: string | null }} niveau
 * @param {{ taux: number, futur: number | null, dateFutur: string | null }} smic
 * @param {string} jour
 */
function tauxEtProchain(niveau, smic, jour) {
  /** @param {{ taux: number, futur: number | null, dateFutur: string | null }} x @param {string} d */
  const a = (x, d) =>
    x.futur !== null && x.dateFutur !== null && x.dateFutur <= d ? x.futur : x.taux;
  /** @param {string} d */
  const tauxAu = (d) => Math.max(a(niveau, d), a(smic, d));
  const taux = tauxAu(jour);
  const dates = [niveau.dateFutur, smic.dateFutur].filter((d) => d !== null && d > jour).sort();
  for (const d of /** @type {string[]} */ (dates)) {
    const t = tauxAu(d);
    if (t !== taux) return { taux, tauxFutur: t, dateEffetFutur: d };
  }
  return { taux, tauxFutur: null, dateEffetFutur: null };
}

/**
 * Valeur prévue (taux + date) lue dans le flux, ou rien.
 * @param {unknown} futur
 * @param {unknown} date
 */
const prevu = (futur, date) =>
  estTaux(futur) && estTexte(date) && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? { futur, dateFutur: date }
    : { futur: null, dateFutur: null };

/**
 * Adapte une réponse du flux du SIRH en grille de l'app. Lève une erreur si la réponse n'a pas
 * la forme du contrat (jour, SMIC, au moins un métier dont chaque niveau a un code et un taux).
 * Les taux sont ceux en vigueur le jour `aujourdhui` : une grille gardée hors ligne dont une
 * date d'effet (d'un niveau ou du SMIC) est passée prend la valeur de cette date.
 * Un flux qui n'annonce pas de SMIC à venir prend `smicConnu` (config.js) si sa date d'effet
 * suit le jour du flux : un flux gardé hors ligne avant une hausse du SMIC la suit quand même.
 * @param {unknown} flux
 * @param {string} [aujourdhui] jour AAAA-MM-JJ à Paris (par défaut, celui de l'horloge de l'appareil)
 * @param {{ smicHoraireFutur: number | null, dateEffetSmicFutur: string | null }} [smicConnu]
 * @returns {Grille}
 */
export function grilleDepuisFlux(flux, aujourdhui = jourDeParis(new Date()), smicConnu) {
  const f = /** @type {Record<string, unknown>} */ (flux ?? {});
  if (!estTexte(f.jour) || !estTaux(f.smic_horaire) || !Array.isArray(f.metiers)) {
    throw new Error('Flux des métiers et niveaux : jour, SMIC ou métiers absents');
  }
  const annonce = prevu(f.smic_horaire_futur, f.date_effet_smic_futur);
  const connu = prevu(smicConnu?.smicHoraireFutur, smicConnu?.dateEffetSmicFutur);
  const parConfig = annonce.futur === null && connu.dateFutur !== null && connu.dateFutur > f.jour;
  const smic = { taux: f.smic_horaire, ...(parConfig ? connu : annonce) };
  const smicDuJour = tauxEtProchain(smic, smic, aujourdhui);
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
      const t = tauxEtProchain(
        { taux: x.taux_minimum, ...prevu(x.taux_futur, x.date_effet_futur) },
        smic,
        aujourdhui
      );
      return {
        code: x.code,
        intitule: x.intitule,
        niveauCcn: typeof x.niveau_ccn === 'string' ? x.niveau_ccn : '',
        sousNiveau: estTexte(x.sous_niveau) ? x.sous_niveau : null,
        ...t,
        diplomes: Array.isArray(x.diplomes) ? x.diplomes.filter(estTexte) : null,
        reprend: estTexte(x.reprend) ? x.reprend : null,
        taches: Array.isArray(x.taches) ? x.taches.map(blocDeTaches) : [],
      };
    });
    return { titre: metier.titre, cle: cleDuMetier(niveaux[0].code), niveaux };
  });
  if (metiers.length === 0) throw new Error('Flux des métiers et niveaux : aucun métier');
  return {
    source: 'sirh',
    jour: f.jour,
    enVigueurAu: aujourdhui,
    simulee: false,
    smicHoraire: smicDuJour.taux,
    smicFutur: smicDuJour.tauxFutur,
    dateEffetSmicFutur: smicDuJour.dateEffetFutur,
    metiers,
  };
}

/**
 * @typedef {{ smicHoraire: number, smicHoraireFutur: number | null, dateEffetSmicFutur: string | null,
 *   minimaConventionnels: Record<'AM1' | 'AM2' | 'GE2' | 'GE3' | 'AV2' | 'AV3', number>,
 *   bonusConfirme: number, bonusExpert: number, bonusReferent: number }} GrilleDeConfig
 */

/**
 * Dernier secours : la grille écrite dans config.js, sans tâches. Même règle que le SIRH :
 * minimum conventionnel plus supplément du palier, relevé au SMIC en vigueur quand il le dépasse.
 * @param {GrilleDeConfig} g
 * @param {string} [aujourdhui] jour AAAA-MM-JJ à Paris
 * @returns {Grille}
 */
export function grilleDeSecours(g, aujourdhui = jourDeParis(new Date())) {
  const smic = { taux: g.smicHoraire, ...prevu(g.smicHoraireFutur, g.dateEffetSmicFutur) };
  const smicDuJour = tauxEtProchain(smic, smic, aujourdhui);
  /**
   * @param {string} code
   * @param {string} intitule
   * @param {string | null} sousNiveau
   * @param {number} minimum
   * @returns {Niveau}
   */
  const niveau = (code, intitule, sousNiveau, minimum) => ({
    code,
    intitule,
    niveauCcn: '',
    sousNiveau,
    ...tauxEtProchain({ taux: minimum, futur: null, dateFutur: null }, smic, aujourdhui),
    diplomes: null,
    reprend: null,
    taches: [],
  });
  /**
   * @param {'AM1' | 'AM2' | 'GE2' | 'GE3' | 'AV2' | 'AV3'} base
   * @param {string} titre
   * @param {Array<'Confirmé' | 'Expert' | 'Référent'>} paliers
   */
  const paliers = (base, titre, paliers) => {
    const minimum = g.minimaConventionnels[base];
    const bonus = { Confirmé: g.bonusConfirme, Expert: g.bonusExpert, Référent: g.bonusReferent };
    const suffixe = { Confirmé: 'CONFIRME', Expert: 'EXPERT', Référent: 'REFERENT' };
    return [
      niveau(base, `${titre} ${base.slice(-1)}`, null, minimum),
      ...paliers.map((p) =>
        niveau(
          `${base}_${suffixe[p]}`,
          `${titre} ${base.slice(-1)} - ${p}`,
          p,
          Math.round((minimum + bonus[p]) * 100) / 100
        )
      ),
    ];
  };
  return {
    source: 'secours',
    jour: null,
    enVigueurAu: aujourdhui,
    simulee: false,
    smicHoraire: smicDuJour.taux,
    smicFutur: smicDuJour.tauxFutur,
    dateEffetSmicFutur: smicDuJour.dateEffetFutur,
    metiers: [
      {
        titre: 'Assistant(e) ménager(ère)',
        cle: 'am',
        niveaux: [
          ...paliers('AM1', 'Assistant(e) ménager(ère)', []),
          ...paliers('AM2', 'Assistant(e) ménager(ère)', ['Confirmé', 'Expert', 'Référent']),
        ],
      },
      {
        titre: "Garde d'enfant(s)",
        cle: 'ge',
        niveaux: [
          ...paliers('GE2', "Garde d'enfant(s)", []),
          ...paliers('GE3', "Garde d'enfant(s)", ['Confirmé', 'Expert']),
        ],
      },
      {
        titre: 'Assistant(e) de vie',
        cle: 'av',
        niveaux: [
          ...paliers('AV2', 'Assistant(e) de vie', []),
          ...paliers('AV3', 'Assistant(e) de vie', ['Confirmé', 'Expert', 'Référent']),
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
 * `jour` force la date des taux (simulation par `?jour=`) ; sans lui, le jour de Paris.
 * @param {GrilleDeConfig} secours
 * @param {{ url?: string, fetchFn?: typeof fetch, delaiMs?: number, jour?: string | null }} [options]
 * @returns {Promise<Grille>}
 */
export async function chargerGrille(secours, options = {}) {
  const { url = FLUX_GRILLE_URL, fetchFn = fetch, delaiMs = 8000, jour = null } = options;
  const aujourdhui = jour ?? jourDeParis(new Date());
  /** @param {Grille} g */
  const marquer = (g) => ({ ...g, simulee: jour !== null });
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), delaiMs);
  try {
    const reponse = await fetchFn(url, { signal: controle.signal });
    if (!reponse.ok) throw new Error(`Flux des métiers et niveaux : HTTP ${reponse.status}`);
    return marquer(grilleDepuisFlux(await reponse.json(), aujourdhui, secours));
  } catch (err) {
    console.warn('Grille du SIRH indisponible, grille de config.js utilisée :', err);
    return marquer(grilleDeSecours(secours, aujourdhui));
  } finally {
    clearTimeout(minuteur);
  }
}
