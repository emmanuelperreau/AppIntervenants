import { describe, it, expect } from 'vitest';
import { GRILLE_SALARIALE, AGENCY_CONFIGS } from '../config.js';

// ---------------------------------------------------------------------------
// Tests d'intégrité des données de configuration (config.js)
// ---------------------------------------------------------------------------

describe('Config data integrity', () => {
    it('GRILLE_SALARIALE has all required fields', () => {
        expect(GRILLE_SALARIALE).toHaveProperty('smicHoraire');
        expect(GRILLE_SALARIALE).toHaveProperty('kmRate');
        expect(GRILLE_SALARIALE).toHaveProperty('ticketValue');
        expect(GRILLE_SALARIALE).toHaveProperty('primeCarburantMax');
        expect(GRILLE_SALARIALE.smicHoraire).toBeGreaterThan(0);
    });

    it('AGENCY_CONFIGS has nord-touraine and loches', () => {
        expect(AGENCY_CONFIGS).toHaveProperty('nord-touraine');
        expect(AGENCY_CONFIGS).toHaveProperty('loches');
        expect(AGENCY_CONFIGS).toHaveProperty('langeais');
    });

    it('Each agency config has all required sections', () => {
        for (const [, config] of Object.entries(AGENCY_CONFIGS)) {
            expect(config).toHaveProperty('name');
            expect(config).toHaveProperty('telephone');
            expect(config).toHaveProperty('home');
            expect(config).toHaveProperty('remuneration');
            expect(config).toHaveProperty('docs');
            expect(config).toHaveProperty('contacts');
        }
    });

    // Non-regression : le lien km doit pointer vers le SIRH, jamais revenir
    // vers l'ancien Google Form (cause du bug de cache PWA du 2026-07-29).
    it('Each agency declarationKmsUrl points to the SIRH, not a Google Form', () => {
        for (const agency of ['nord-touraine', 'langeais', 'loches']) {
            expect(AGENCY_CONFIGS[agency].home.declarationKmsUrl).toBe(
                'https://sirh.serviam.app/km'
            );
        }
    });

    it('Each agency prospectionUrl opens the terrain link of its own agency', () => {
        for (const agency of ['nord-touraine', 'langeais', 'loches']) {
            expect(AGENCY_CONFIGS[agency].home.prospectionUrl).toMatch(
                new RegExp('^https://prospection\\.serviam\\.app/prospection/terrain/' + agency + '-[a-z0-9]{8}$')
            );
        }
    });

    it('No config.js URL points to docs.google.com/forms for kms declaration', () => {
        for (const [, config] of Object.entries(AGENCY_CONFIGS)) {
            expect(config.home.declarationKmsUrl).not.toContain('docs.google.com/forms');
        }
    });
});
