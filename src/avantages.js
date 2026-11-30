// avantages.js — Primes et avantages en vigueur à une date.
// Ce que config.js annonce dans AVANTAGES_FUTURS s'applique dès minuit heure de Paris le jour
// d'effet, sur l'horloge de l'appareil, même hors ligne (comme une grille ou un SMIC à venir).
import { GRILLE_SALARIALE, AGENCY_CONFIGS, AVANTAGES_FUTURS } from '../config.js';
import { jourDeParis } from './grille-sirh.js';

/**
 * @param {string} [jour] jour AAAA-MM-JJ à Paris (par défaut, celui de l'horloge de l'appareil)
 */
export function avantagesAu(jour = jourDeParis(new Date())) {
    const futurs = jour >= AVANTAGES_FUTURS.dateEffet;
    return {
        futurs,
        grille: futurs ? { ...GRILLE_SALARIALE, ...AVANTAGES_FUTURS.grille } : GRILLE_SALARIALE,
    };
}

/**
 * Lien « Mes Avantages Salaire » de l'agence à la date donnée (acte en vigueur ce jour-là).
 * @param {string} agencyId
 * @param {string} [jour] jour AAAA-MM-JJ à Paris
 */
export function lienAvantagesAu(agencyId, jour = jourDeParis(new Date())) {
    const id = AGENCY_CONFIGS[agencyId] ? agencyId : 'nord-touraine';
    const futur = avantagesAu(jour).futurs ? AVANTAGES_FUTURS.liensAvantages[id] : undefined;
    return futur ?? AGENCY_CONFIGS[id].docs.links.avantages;
}
