// inject.js — Charge les partiels HTML via fetch() et les injecte dans les slots

const BASE = './src/templates/';
/** Onglet → partiels qui le composent, dans l'ordre. @type {Record<string, string[]>} */
const PARTIELS = {
    home: ['tab-home.html'],
    daily: ['tab-daily.html'],
    money: ['tab-money/grille.html', 'tab-money/carriere.html', 'tab-money/primes.html'],
    docs: ['tab-docs.html'],
    keys: ['tab-keys.html'],
};
const PERDU = '<p style="padding:2rem;text-align:center">Cette partie n\'a pas pu se charger. Vérifiez votre connexion, puis rouvrez l\'application.</p>';

/**
 * Lit un partiel ; perdu en route, il est redemandé une fois. Toujours absent, un message prend sa
 * place : les autres onglets marchent quand même.
 * @param {string} chemin
 */
async function lire(chemin) {
    for (let essai = 0; essai < 2; essai++) {
        const reponse = await fetch(BASE + chemin).catch(() => null);
        const html = reponse?.ok ? await reponse.text().catch(() => null) : null;
        if (html !== null) return html;
    }
    return PERDU;
}

/**
 * Charge et injecte tous les partiels d'onglets.
 * @returns {Promise<void>}
 */
export async function injectTemplates() {
    await Promise.all(Object.entries(PARTIELS).map(async ([onglet, chemins]) => {
        const html = (await Promise.all(chemins.map(lire))).join('');
        const slot = document.getElementById('tab-' + onglet);
        if (slot) slot.innerHTML = html;
    }));
}
