// render-content.js — Génération dynamique des obligations et documents
import { OBLIGATIONS, DOCUMENTS } from './content.js';
import { icon } from './icons.js';

/**
 * @param {string} titre
 * @param {string} classe
 * @param {readonly {icon:string,text:string}[]} lignes
 */
function groupe(titre, classe, lignes) {
    const items = lignes.map(o => `<li>${icon(o.icon, '', '20', '20')}<span>${o.text}</span></li>`).join('');
    return `<h4>${titre}</h4><ul class="obligations ${classe}">${items}</ul>`;
}

/**
 * Génère les obligations dans #obligations-grid : ce qui est interdit, puis ce qu'il faut faire.
 */
export function renderObligations() {
    const container = document.getElementById('obligations-grid');
    if (!container) return;
    const interdit = (/** @type {{text:string}} */ o) => o.text.startsWith('Ne pas');
    container.innerHTML =
        groupe('À ne pas faire', 'obligations-interdits', OBLIGATIONS.filter(interdit)) +
        groupe('À faire', '', OBLIGATIONS.filter(o => !interdit(o)));
}

/**
 * Génère les liens de document dans #documents-grid.
 */
export function renderDocuments() {
    const container = document.getElementById('documents-grid');
    if (!container) return;

    container.innerHTML = DOCUMENTS.map(doc => {
        const idAttr = doc.id ? ` id="${doc.id}"` : '';
        return `<a href="${doc.url}"${idAttr} target="_blank" rel="noopener noreferrer" class="tool-tile">
                  <span class="ico">${icon(doc.icon, '', '20', '20')}</span>
                  <span class="tool-tile-texte"><span class="tool-tile-label">${doc.title}</span></span>
                  <svg class="chevron" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
                  <span class="sr-only">(nouvelle fenêtre)</span>
                </a>`;
    }).join('');
}
