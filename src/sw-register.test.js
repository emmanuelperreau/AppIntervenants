import { describe, it, expect, vi, afterEach } from 'vitest';
import { registerServiceWorker } from './sw-register.js';

// app.js n'appelle registerServiceWorker() qu'après l'injection des partiels (fetch) : en prod,
// l'événement load est souvent déjà passé (mesuré le 19/11/2026 sur o2loches : load à 130 ms,
// partiels finis à 315 ms). Le service worker doit s'enregistrer quand même.

/** @param {DocumentReadyState} readyState */
function installer(readyState) {
  /** @type {Record<string, Function[]>} */
  const ecouteurs = {};
  const register = vi.fn(async () => ({ scope: './', update: () => {} }));
  vi.stubGlobal('navigator', { serviceWorker: { register } });
  vi.stubGlobal('document', { readyState });
  vi.stubGlobal('window', {
    /** @param {string} t @param {Function} f */
    addEventListener: (t, f) => (ecouteurs[t] ??= []).push(f),
  });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  return { register, charger: () => (ecouteurs.load ?? []).forEach((f) => f()) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('enregistrement du service worker', () => {
  it("s'enregistre même si la page a fini de charger avant l'appel", () => {
    const page = installer('complete');
    registerServiceWorker();
    expect(page.register).toHaveBeenCalledWith('./sw.js', { scope: './' });
  });

  it("attend la fin du chargement si elle n'est pas encore là, puis s'enregistre une fois", () => {
    const page = installer('interactive');
    registerServiceWorker();
    expect(page.register).not.toHaveBeenCalled();
    page.charger();
    expect(page.register).toHaveBeenCalledTimes(1);
  });
});
