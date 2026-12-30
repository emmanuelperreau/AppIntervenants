import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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

// Horloge fixée au 19/11/2026 : les cas sans date ne doivent pas changer le jour d'une hausse du SMIC.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-19T12:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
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
      'GE2 (12,40 €)',
      'GE3 (12,47 €)',
    ]);
    expect(poste.options[Number(poste.value)].textContent).toBe('GE3 (12,47 €)');
    expect(page['input-rate'].value).toBe('12.47');
  });

  /** Un flux qui ne porte que GE2 et GE3, avec un SMIC à 12,50. */
  const fluxGarde = () =>
    new Response(
      JSON.stringify({
        jour: '2026-11-19',
        smic_horaire: 12.5,
        metiers: [
          {
            titre: 'Garde',
            niveaux: [
              { code: 'GE2', intitule: 'GE 2', taux_minimum: 12.6 },
              { code: 'GE3', intitule: 'GE 3', taux_minimum: 12.8 },
            ],
          },
        ],
      })
    );

  async function demarrer() {
    /** @type {(r: Response) => void} */
    let repondre = () => {};
    const page = installerPage(() => new Promise((r) => (repondre = r)));
    await import('./simulateur.js');
    return { page, repondre: (/** @type {Response} */ r) => repondre(r) };
  }

  it("un taux tapé avant l'arrivée de la grille n'est pas écrasé", async () => {
    const { page, repondre } = await demarrer();
    const taux = page['input-rate'];
    taux.value = '15.00';
    taux.declencher('input');
    repondre(fluxGarde());
    await vi.waitFor(() => expect(page['input-poste'].options.length).toBe(2));
    expect(taux.value).toBe('15.00');
  });

  it('un poste choisi puis un taux tapé : le taux tapé reste', async () => {
    const { page, repondre } = await demarrer();
    const poste = page['input-poste'];
    poste.value = poste.options.find((/** @type {any} */ o) =>
      o.textContent.startsWith('GE3 (')
    ).value;
    poste.declencher('change');
    const taux = page['input-rate'];
    taux.value = '14.20';
    taux.declencher('input');
    repondre(fluxGarde());
    await vi.waitFor(() => expect(poste.options.length).toBe(2));
    expect(taux.value).toBe('14.20');
  });

  it('sans saisie, le taux suit le SMIC du SIRH', async () => {
    const { page, repondre } = await demarrer();
    repondre(fluxGarde());
    await vi.waitFor(() => expect(page['input-rate'].value).toBe('12.50'));
  });

  it('un poste choisi absent de la grille du SIRH : le poste affiché et le taux concordent', async () => {
    const { page, repondre } = await demarrer();
    const poste = page['input-poste'];
    poste.value = poste.options.find((/** @type {any} */ o) =>
      o.textContent.startsWith('AV3 Référent')
    ).value;
    poste.declencher('change');
    repondre(fluxGarde());
    await vi.waitFor(() => expect(poste.options.length).toBe(2));
    const affiche = poste.options[Number(poste.value)];
    expect(affiche, 'une option du sélecteur est affichée').toBeDefined();
    expect(affiche.textContent).toBe(`GE2 (${String(page['input-rate'].value).replace('.', ',')} €)`);
  });

  it('le 01/12 à minuit heure de Paris, SIRH muet : le simulateur prend le SMIC de config.js du jour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-30T22:59:59Z'));
      let page = installerPage(() => new Promise(() => {}));
      await import('./simulateur.js');
      expect(page['input-rate'].value).toBe('12.31');
      vi.resetModules();
      vi.setSystemTime(new Date('2026-11-30T23:00:00Z'));
      page = installerPage(() => new Promise(() => {}));
      await import('./simulateur.js');
      expect(page['input-rate'].value).toBe('12.51');
      expect(page['input-poste'].options[0].textContent).toBe('AM1 (12,51 €)');
    } finally {
      vi.useRealTimers();
    }
  });

  it('?jour=2026-12-01 : taux et SMIC du 01/12, et la simulation est signalée', async () => {
    const page = installerPage(() => new Promise(() => {}));
    vi.stubGlobal('window', {
      location: { hostname: 'o2loches.serviam.app', search: '?agence=loches&jour=2026-12-01' },
    });
    await import('./simulateur.js');
    expect(page['input-rate'].value).toBe('12.51');
    expect(page['sim-grille-jour'].hidden).toBe(false);
    expect(page['sim-grille-jour'].textContent).toContain('01/12/2026');
  });

  it('?jour= une date passée ou impossible est ignorée', async () => {
    const { jourDemande } = await import('./grille-sirh.js');
    expect(jourDemande({ search: '?jour=2026-11-18' })).toBeNull();
    expect(jourDemande({ search: '?jour=2026-02-30' })).toBeNull();
    expect(jourDemande({ search: '?jour=2026-11-19' })).toBe('2026-11-19');
  });
});
