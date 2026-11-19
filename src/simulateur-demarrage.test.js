import { describe, it, expect, vi, afterEach } from 'vitest';

// Charge le vrai simulateur.js sur un faux DOM minimal, avec un SIRH qui ne répond pas
// (première visite, service worker pas encore actif, réseau qui pend).

/** @param {string} tagName */
function element(tagName = 'DIV') {
  /** @type {Record<string, Function[]>} */
  const ecouteurs = {};
  /** @type {any[]} */
  const enfants = [];
  return {
    tagName,
    type: '',
    value: '',
    textContent: '',
    checked: false,
    disabled: false,
    href: '',
    options: enfants,
    children: enfants,
    classList: { add() {}, remove() {}, toggle() {} },
    /** @param {any} e */
    appendChild(e) {
      enfants.push(e);
      return e;
    },
    /** @param {...any} e */
    replaceChildren(...e) {
      enfants.splice(0, enfants.length, ...e);
    },
    /** @param {string} t @param {Function} f */
    addEventListener(t, f) {
      (ecouteurs[t] ??= []).push(f);
    },
    /** @param {string} t */
    declencher(t) {
      for (const f of ecouteurs[t] ?? []) f({ target: this });
    },
  };
}

/** @param {(url: string) => Promise<Response>} reseau */
function installerPage(reseau) {
  /** @type {Record<string, ReturnType<typeof element>>} */
  const elements = {};
  const selects = new Set(['input-poste', 'input-anciennete']);
  vi.stubGlobal('window', {
    location: { hostname: 'o2loches.serviam.app', search: '?agence=loches' },
  });
  vi.stubGlobal('document', {
    /** @param {string} id */
    getElementById: (id) => (elements[id] ??= element(selects.has(id) ? 'SELECT' : 'INPUT')),
    /** @param {string} t */
    createElement: (t) => element(t.toUpperCase()),
  });
  vi.stubGlobal('fetch', vi.fn(reseau));
  return elements;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

/** @param {Promise<unknown>} p @param {number} ms */
const avant = (p, ms) =>
  Promise.race([p.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);

describe('démarrage du simulateur', () => {
  it('se remplit et calcule tout de suite, sans attendre le SIRH qui ne répond pas', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = installerPage(() => new Promise(() => {}));
    expect(await avant(import('./simulateur.js'), 500), 'module chargé en moins de 500 ms').toBe(
      true
    );
    expect(page['input-poste'].options.length).toBeGreaterThan(0);
    expect(page['input-rate'].value).not.toBe('');
    expect(page['res-total-moyen'].textContent).not.toBe('');
  });

  it('prend ensuite les taux du SIRH dès que le flux répond, en gardant le poste choisi', async () => {
    /** @type {(r: Response) => void} */
    let repondre = () => {};
    const page = installerPage(() => new Promise((r) => (repondre = r)));
    await import('./simulateur.js');
    const poste = page['input-poste'];
    const ge3 = poste.options.find((/** @type {any} */ o) => o.textContent.startsWith('GE3 ('));
    poste.value = ge3.value;
    poste.declencher('change');

    repondre(
      new Response(
        JSON.stringify({
          jour: '2026-11-19',
          smic_horaire: 12.31,
          metiers: [
            {
              titre: 'Garde',
              niveaux: [
                { code: 'GE2', intitule: 'GE 2', taux_minimum: 12.4 },
                { code: 'GE3', intitule: 'GE 3', taux_minimum: 12.47 },
              ],
            },
          ],
        })
      )
    );
    await vi.waitFor(() => expect(poste.options.length).toBe(2));
    expect(poste.options.map((/** @type {any} */ o) => o.textContent)).toEqual([
      'GE2 (12.40 €)',
      'GE3 (12.47 €)',
    ]);
    expect(poste.options[Number(poste.value)].textContent).toBe('GE3 (12.47 €)');
    expect(page['input-rate'].value).toBe('12.47');
  });
});
