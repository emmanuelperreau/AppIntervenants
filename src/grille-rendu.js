// grille-rendu.js — Onglet Rémunération : grille des métiers et niveaux telle que le SIRH la publie.
// Construit au DOM (textContent), jamais par innerHTML : le texte vient d'un flux externe.
import { libelleCourt } from './grille-sirh.js';

/** @typedef {import('./grille-sirh.js').Grille} Grille */
/** @typedef {import('./grille-sirh.js').Niveau} Niveau */

/** @param {number} v */
export const formatEuros = (v) => v.toFixed(2).replace('.', ',') + ' €';

/** « 2027-01-01 » -> « 01/01/2027 ». @param {string} iso */
export const formatDate = (iso) => iso.split('-').reverse().join('/');

/**
 * @param {string} balise
 * @param {string} [classe]
 * @param {string} [texte]
 */
function el(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function iconeVoiture() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({
    width: '16',
    height: '16',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(k, v);
  const chemin = document.createElementNS(SVG_NS, 'path');
  chemin.setAttribute('d', 'M19 17H5v-6l2-4h10l2 4v6Z');
  svg.appendChild(chemin);
  for (const cx of ['7', '17']) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', cx);
    c.setAttribute('cy', '17');
    c.setAttribute('r', '2');
    svg.appendChild(c);
  }
  return svg;
}

/** @param {Niveau} n */
function diplomesTexte(n) {
  if (n.diplomes === null) return null;
  return n.diplomes.length ? 'Diplôme exigé : ' + n.diplomes.join(', ') : 'Diplôme exigé';
}

/**
 * Tâches du poste ; un palier qui reprend son emploi n'affiche que ce qu'il ajoute.
 * @param {Niveau} n
 */
function tachesDuNiveau(n) {
  if (!n.taches.length && !n.reprend) return null;
  const details = el('details', 'salary-taches');
  details.appendChild(el('summary', undefined, 'Tâches du poste'));
  if (n.reprend) {
    details.appendChild(
      el('p', 'salary-taches-reprend', `Toutes les tâches de l'emploi ${n.reprend}, et en plus :`)
    );
  }
  for (const bloc of n.taches) {
    if (bloc.points.length) {
      const ul = el('ul');
      for (const point of bloc.points) ul.appendChild(el('li', undefined, point));
      details.appendChild(ul);
    } else if (bloc.texte) {
      details.appendChild(el('p', undefined, bloc.texte));
    }
  }
  return details;
}

/**
 * @param {Niveau} n
 * @param {string} cle
 * @param {Set<string>} voitures
 */
function ligneDuNiveau(n, cle, voitures) {
  const ligne = el('div', `salary-row salary-row-stack ${cle}`);
  ligne.dataset.niveau = n.code;

  const tete = el('div', 'salary-row-head');
  tete.appendChild(el('span', 'salary-row-label', libelleCourt(n)));
  tete.appendChild(
    el(
      'span',
      `price-badge ${n.sousNiveau ? 'price-badge-bonus' : 'price-badge-base'}`,
      formatEuros(n.taux)
    )
  );
  ligne.appendChild(tete);

  const infos = [
    n.niveauCcn ? `Niveau ${n.niveauCcn} de la convention` : null,
    diplomesTexte(n),
  ].filter(Boolean);
  if (infos.length) ligne.appendChild(el('p', 'salary-meta', infos.join(' · ')));

  if (n.tauxFutur !== null && n.dateEffetFutur) {
    ligne.appendChild(
      el('p', 'salary-futur', `${formatEuros(n.tauxFutur)} au ${formatDate(n.dateEffetFutur)}`)
    );
  }

  if (voitures.has(n.code)) {
    const voiture = el('div', 'service-car');
    const icone = el('div', 'service-car-icon');
    icone.appendChild(iconeVoiture());
    voiture.appendChild(icone);
    voiture.appendChild(el('span', 'service-car-text', 'Voiture de service'));
    ligne.appendChild(voiture);
  }

  const taches = tachesDuNiveau(n);
  if (taches) ligne.appendChild(taches);
  return ligne;
}

/**
 * Remplit l'onglet Rémunération : filtre par métier, colonnes de niveaux, source de la grille.
 * @param {Grille} grille
 * @param {string[]} voituresDeService codes d'emploi qui ont une voiture de service (config.js)
 */
export function afficherGrille(grille, voituresDeService) {
  const conteneur = document.getElementById('salary-grid');
  const filtres = document.getElementById('salary-filters');
  const source = document.getElementById('grille-source');
  if (!conteneur) return;
  const voitures = new Set(voituresDeService);

  conteneur.replaceChildren(
    ...grille.metiers.map((m) => {
      const col = el('div', `metier-col col-${m.cle}`);
      col.dataset.metier = m.cle;
      const tete = el('div', 'metier-col-header');
      tete.appendChild(el('h3', undefined, m.titre));
      col.appendChild(tete);
      for (const n of m.niveaux) col.appendChild(ligneDuNiveau(n, m.cle, voitures));
      return col;
    })
  );

  if (filtres) {
    const tous = el('button', 'salary-filter active', 'Tous');
    tous.dataset.filter = 'all';
    filtres.replaceChildren(
      tous,
      ...grille.metiers.map((m) => {
        const b = el('button', 'salary-filter', m.cle.toUpperCase());
        b.dataset.filter = m.cle;
        b.title = m.titre;
        return b;
      })
    );
  }

  if (source) {
    const lue = grille.source === 'sirh' && grille.jour;
    const base = lue
      ? grille.enVigueurAu > /** @type {string} */ (grille.jour)
        ? `Taux horaires bruts minimum en vigueur le ${formatDate(grille.enVigueurAu)}, grille du SIRH lue le ${formatDate(/** @type {string} */ (grille.jour))}.`
        : `Taux horaires bruts minimum, grille du SIRH au ${formatDate(/** @type {string} */ (grille.jour))}.`
      : `Taux horaires bruts minimum indicatifs au ${formatDate(grille.enVigueurAu)} : la grille du SIRH n'a pas pu être lue.`;
    source.textContent = grille.simulee
      ? `Simulation au ${formatDate(grille.enVigueurAu)}. ${base}`
      : base;
    source.classList.toggle('grille-source-secours', grille.source !== 'sirh');
  }
}
