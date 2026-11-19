import { describe, it, expect, vi, afterEach } from 'vitest';

// Relecture : le job `links` (scripts/check-links.js) lit les URL de config.js, commentaires compris.
// Tant que la route du SIRH n'est pas en ligne (404, PR sirh-o2#2257 ouverte), il ne doit pas échouer :
// une route SIRH en cours de mise en ligne est tolérée (PENDING).
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('check-links et flux du SIRH pas encore en ligne', () => {
  it('le job links ne tombe pas sur la route /metiers-niveaux.json qui répond encore 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (/** @type {string} */ url) =>
        url === 'https://sirh.serviam.app/metiers-niveaux.json'
          ? new Response('{"detail":"Not Found"}', { status: 404 })
          : new Response('', { status: 200 })
      )
    );
    /** @type {string[]} */
    const lignes = [];
    /** @type {() => void} */
    let fini = () => {};
    const termine = new Promise((r) => (fini = /** @type {() => void} */ (r)));
    vi.spyOn(console, 'log').mockImplementation((/** @type {string} */ l) => {
      lignes.push(String(l));
      if (/\d+\/\d+ OK/.test(String(l))) fini();
    });
    const sortie = vi
      .spyOn(process, 'exit')
      .mockImplementation(/** @type {any} */ (() => undefined));
    await import('../scripts/check-links.js');
    await termine;
    expect(lignes.filter((l) => l.startsWith('[FAIL]'))).toEqual([]);
    expect(sortie).not.toHaveBeenCalledWith(1);
  });
});
