import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { avantagesAu, lienAvantagesAu } from './avantages.js';
import { jourDeParis } from './grille-sirh.js';
import { calculatePrimeCarburant } from './calculator.js';

// Bascule des notes de service « primes et avantages » 2027 : rien ne change avant le
// 01/01/2027 à minuit heure de Paris, tout change à cet instant.

const VEILLE = jourDeParis(new Date('2026-12-31T22:59:59Z')); // 23 h 59 min 59 s à Paris
const JOUR_J = jourDeParis(new Date('2026-12-31T23:00:00Z')); // minuit à Paris

const DUE_2026_TS = 'https://drive.google.com/file/d/1glFTwKCafdGOQgrANri7IJ5A23sKgeK5/preview';
const DUE_2026_LS = 'https://drive.google.com/file/d/1lZhynwRzlqJE4qyLBuB75mzef1TPaFHI/preview';
const NOTE_2027_TS = 'https://drive.google.com/file/d/1_J4V1-SxrgihJ9YDlGZw77UhAymDsKtI/preview';
const NOTE_2027_LS = 'https://drive.google.com/file/d/1pdqqAj4PkZNeu6hb1KSRXqcoqrY7ZaNh/preview';

describe('Primes et avantages : bascule du 01/01/2027', () => {
    it('la veille à 23 h 59 heure de Paris, les règles et les actes 2026', () => {
        expect(VEILLE).toBe('2026-12-31');
        const { futurs, grille } = avantagesAu(VEILLE);
        expect(futurs).toBe(false);
        expect(grille.primeCarburantMax).toBe(300);
        expect(grille.chequesCadeauxEnfant).toBe(15);
        // Prorata sur 35 h : 24 h donnent 205,71 €
        expect(calculatePrimeCarburant(24, grille.primeCarburantMax, grille.primeCarburantSeuilHeures)).toBeCloseTo(205.71, 2);
        expect(lienAvantagesAu('nord-touraine', VEILLE)).toBe(DUE_2026_TS);
        expect(lienAvantagesAu('langeais', VEILLE)).toBe(DUE_2026_TS);
        expect(lienAvantagesAu('loches', VEILLE)).toBe(DUE_2026_LS);
    });

    it('à minuit heure de Paris le 01/01/2027, les règles et les notes de service 2027', () => {
        expect(JOUR_J).toBe('2027-01-01');
        const { futurs, grille } = avantagesAu(JOUR_J);
        expect(futurs).toBe(true);
        expect(grille.primeCarburantMax).toBe(250);
        expect(grille.chequesCadeauxEnfant).toBe(0);
        // Entière dès 17,5 h : 24 h donnent 250 €, 10 h donnent 142,86 €
        expect(calculatePrimeCarburant(24, grille.primeCarburantMax, grille.primeCarburantSeuilHeures)).toBe(250);
        expect(calculatePrimeCarburant(10, grille.primeCarburantMax, grille.primeCarburantSeuilHeures)).toBeCloseTo(142.86, 2);
        expect(lienAvantagesAu('nord-touraine', JOUR_J)).toBe(NOTE_2027_TS);
        expect(lienAvantagesAu('langeais', JOUR_J)).toBe(NOTE_2027_TS);
        expect(lienAvantagesAu('loches', JOUR_J)).toBe(NOTE_2027_LS);
    });

    it('ce qui ne change pas reste identique après la date', () => {
        const avant = avantagesAu(VEILLE).grille;
        const apres = avantagesAu(JOUR_J).grille;
        for (const cle of /** @type {const} */ (['kmRate', 'ticketValue', 'ticketEmployeeShare', 'chequesCadeaux', 'chequesVacancesTotal', 'chequesVacancesEmployeur', 'primeAnciennete'])) {
            expect(apres[cle]).toEqual(avant[cle]);
        }
    });

    it('dans primes.html, toute mention à venir est masquée tant que la date n\'est pas passée', () => {
        const html = readFileSync(new URL('./templates/tab-money/primes.html', import.meta.url), 'utf-8');
        const balises = html.match(/<[^>]*data-avantages="[^"]*"[^>]*>/g) ?? [];
        const futures = balises.filter((b) => b.includes('data-avantages="futurs"'));
        const actuelles = balises.filter((b) => b.includes('data-avantages="actuels"'));
        expect(futures.length + actuelles.length).toBe(balises.length);
        expect(futures.length).toBeGreaterThan(0);
        for (const b of futures) expect(b).toMatch(/\shidden>$/);
        for (const b of actuelles) expect(b).not.toMatch(/\shidden/);
    });
});
