// config.js — Configuration agences et grille salariale (module ES natif)

// GRILLE SALARIALE COMMUNE
// Les taux par niveau et le SMIC viennent du SIRH (flux FLUX_GRILLE_URL de src/grille-sirh.js,
// règle GUI-06 du SIRH). Les valeurs marquées « Secours » ne servent qu'en dernier recours, quand
// le SIRH n'a jamais répondu sur cet appareil : même règle que le SIRH, minimum conventionnel
// plus supplément du palier, relevé au SMIC en vigueur (à minuit heure de Paris le jour d'effet).
// Le reste (km, titres, chèques, parrainage, ancienneté, carburant) n'est publié que par ce fichier.
export const GRILLE_SALARIALE = {
    smicHoraire: 12.31,             // Secours : SMIC horaire brut en vigueur
    smicHoraireFutur: 12.51,        // Secours : prochain SMIC horaire brut (null si aucun connu)
    dateEffetSmicFutur: '2026-12-01', // Secours : date d'effet du prochain SMIC (AAAA-MM-JJ)
    minimaConventionnels: {         // Secours : minimum conventionnel du niveau, avant supplément
        AM1: 12.31,
        AM2: 12.40,
        GE2: 12.40,
        GE3: 12.47,
        AV2: 12.47,
        AV3: 12.75
    },
    bonusConfirme: 0.10,            // Secours : supplément Confirmé
    bonusExpert: 0.20,              // Secours : supplément Expert
    bonusReferent: 0.30,            // Secours : supplément Référent
    kmRate: 0.45,                   // Indemnité kilométrique (EUR/km)
    primeCarburantMax: 300,         // Prime carburant annuelle max (EUR)
    primeCarburantSeuilHeures: /** @type {number | null} */ (null), // Heures hebdo dès lesquelles la prime est entière (null : prorata sur 35 h)
    ticketValue: 6.00,              // Valeur faciale titre restaurant
    ticketEmployeeShare: 3.00,      // Part salariale titre restaurant
    chequesCadeaux: 50,             // Chèques cadeaux Noël (EUR/an)
    chequesCadeauxEnfant: 15,       // Supplément chèques cadeaux Noël par enfant -16 ans (EUR)
    chequesVacancesTotal: 100,      // Chèques vacances total (EUR/an)
    chequesVacancesEmployeur: 80,   // Part employeur chèques vacances
    parrainageClient: 40,           // Prime parrainage client (EUR)
    parrainageIntervenant: 200,     // Prime parrainage intervenant (EUR)
    primeAnciennete: {
        0: 0,
        1: 0.05,
        2: 0.10,
        3: 0.15,
        5: 0.20,
        10: 0.30
    }
};

// Notes de service « primes et avantages » 2027 : ce qui remplace les valeurs ci-dessus et le lien
// « Mes Avantages Salaire » de chaque agence le jour d'effet, à minuit heure de Paris
// (src/avantages.js). Jusqu'à la veille, l'app affiche les règles et les actes 2026.
// Dans primes.html, `data-avantages="actuels"` marque ce qui disparaît ce jour-là,
// `data-avantages="futurs"` ce qui apparaît.
// Une fois cette date passée, reporter ces valeurs et ces liens au-dessus et plus bas, puis retirer ce bloc,
// src/avantages.js, son test, sa ligne de sw.js et les attributs data-avantages.
export const AVANTAGES_FUTURS = {
    dateEffet: '2027-01-01',        // AAAA-MM-JJ
    grille: {
        primeCarburantMax: 250,     // Entière dès le seuil, 250 × heures / seuil en dessous
        primeCarburantSeuilHeures: 17.5,
        chequesCadeauxEnfant: 0     // Plus de supplément par enfant
    },
    /** @type {Record<string, string>} */
    liensAvantages: {
        'nord-touraine': 'https://drive.google.com/file/d/1_J4V1-SxrgihJ9YDlGZw77UhAymDsKtI/preview',
        'langeais': 'https://drive.google.com/file/d/1_J4V1-SxrgihJ9YDlGZw77UhAymDsKtI/preview',
        'loches': 'https://drive.google.com/file/d/1pdqqAj4PkZNeu6hb1KSRXqcoqrY7ZaNh/preview'
    }
};

// Niveaux (codes d'emploi du SIRH) qui ont une voiture de service : le SIRH ne le publie pas.
export const VOITURE_DE_SERVICE = ['AM2_REFERENT', 'AV3_EXPERT', 'AV3_REFERENT'];

/** @type {Record<string, {name:string,telephone:{display:string,link:string,label:string},home:{gestionClesUrl:string,declarationKmsUrl:string,prospectionUrl:string},remuneration:{mutuelleName:string,mutuellePrice:string,mutuellePortailUrl:string},docs:{medecineTravail:{address:string,phoneDisplay:string,phoneLink:string},links:{avantages:string,dueSante:string,garantieSante:string,dueInteressement:string,accordTemps:string,prevoyance:string}},contacts:{agence:{phoneDisplay:string,phoneLink:string,address:string,addressLink:string,email:string}}}>} */
export const AGENCY_CONFIGS = {
    // CONFIGURATION NORD TOURAINE (par défaut)
    'nord-touraine': {
        name: 'O2 Nord Touraine',
        telephone: {
            display: '02 43 72 43 45',
            link: 'tel:0243724345',
            label: 'Ligne Salariés'
        },
        home: {
            gestionClesUrl: 'https://remplas.serviam.app/cles/nord-touraine-n3mm9pa8',
            declarationKmsUrl: 'https://sirh.serviam.app/km',
            prospectionUrl: 'https://prospection.serviam.app/prospection/terrain/nord-touraine-qxfjyspf'
        },
        remuneration: {
            mutuelleName: 'Mutuelle Santé (Swiss Life)',
            mutuellePrice: '16,82 €',
            mutuellePortailUrl: 'https://bia.swisslife.fr/public/contrat/018619953/entreprise/424571b1-073d-4cb7-b93f-923c0bf5b37f'
        },
        docs: {
            medecineTravail: {
                address: '25 Rue de la Milletiere, 37100 Tours',
                phoneDisplay: '02 47 62 88 88',
                phoneLink: 'tel:0247628888'
            },
            links: {
                avantages: 'https://drive.google.com/file/d/1glFTwKCafdGOQgrANri7IJ5A23sKgeK5/preview',
                dueSante: 'https://drive.google.com/file/d/1emfqsZHfmRlDsQUeCtW1kSeXMoZFFY3h/preview',
                garantieSante: 'https://drive.google.com/file/d/1w2u7iFUTinjA2VZnyUGEdcvJSBflsw8z/preview',
                dueInteressement: 'https://drive.google.com/file/d/1LhM0Jh_mLvTdxdMneaWYMdITyUY1A9JT/preview',
                accordTemps: 'https://drive.google.com/file/d/1Akowb6VYpWDSeCs28psDmaRdqjhWnHYl/preview',
                prevoyance: 'https://drive.google.com/file/d/1ISFsTJGOXZD-t3t01RnjUz9mu0Q6f6Q_/preview'
            }
        },
        contacts: {
            agence: {
                phoneDisplay: '02 46 65 68 80',
                phoneLink: 'tel:0246656880',
                address: '134 Bd Charles de Gaulle, 37540 Saint-Cyr-Sur-Loire',
                addressLink: 'https://maps.google.com/?q=134+Bd+Charles+de+Gaulle+37540+Saint-Cyr-Sur-Loire',
                email: 'nordtouraine@o2.fr'
            }
        }
    },

    // CONFIGURATION LANGEAIS
    'langeais': {
        name: 'O2 Langeais',
        telephone: {
            display: '02 43 72 43 45',
            link: 'tel:0243724345',
            label: 'Ligne Salariés'
        },
        home: {
            gestionClesUrl: 'https://remplas.serviam.app/cles/langeais-9sncy57s',
            declarationKmsUrl: 'https://sirh.serviam.app/km',
            prospectionUrl: 'https://prospection.serviam.app/prospection/terrain/langeais-sgrnssdy'
        },
        remuneration: {
            mutuelleName: 'Mutuelle Santé (Swiss Life)',
            mutuellePrice: '16,82 €',
            mutuellePortailUrl: 'https://bia.swisslife.fr/public/contrat/018619953/entreprise/424571b1-073d-4cb7-b93f-923c0bf5b37f'
        },
        docs: {
            medecineTravail: {
                address: '25 Rue de la Milletiere, 37100 Tours',
                phoneDisplay: '02 47 62 88 88',
                phoneLink: 'tel:0247628888'
            },
            links: {
                avantages: 'https://drive.google.com/file/d/1glFTwKCafdGOQgrANri7IJ5A23sKgeK5/preview',
                dueSante: 'https://drive.google.com/file/d/1emfqsZHfmRlDsQUeCtW1kSeXMoZFFY3h/preview',
                garantieSante: 'https://drive.google.com/file/d/1w2u7iFUTinjA2VZnyUGEdcvJSBflsw8z/preview',
                dueInteressement: 'https://drive.google.com/file/d/1LhM0Jh_mLvTdxdMneaWYMdITyUY1A9JT/preview',
                accordTemps: 'https://drive.google.com/file/d/1Akowb6VYpWDSeCs28psDmaRdqjhWnHYl/preview',
                prevoyance: 'https://drive.google.com/file/d/1ISFsTJGOXZD-t3t01RnjUz9mu0Q6f6Q_/preview'
            }
        },
        contacts: {
            agence: {
                phoneDisplay: '07 61 03 35 02',
                phoneLink: 'tel:0761033502',
                address: '134 Bd Charles de Gaulle, 37540 Saint-Cyr-Sur-Loire',
                addressLink: 'https://maps.google.com/?q=134+Bd+Charles+de+Gaulle+37540+Saint-Cyr-Sur-Loire',
                email: 'langeais@o2.fr'
            }
        }
    },

    // CONFIGURATION LOCHES
    'loches': {
        name: 'O2 Loches',
        telephone: {
            display: '02 43 72 43 45',
            link: 'tel:0243724345',
            label: 'Ligne Salariés'
        },
        home: {
            gestionClesUrl: 'https://remplas.serviam.app/cles/loches-bn4yrqxn',
            declarationKmsUrl: 'https://sirh.serviam.app/km',
            prospectionUrl: 'https://prospection.serviam.app/prospection/terrain/loches-yb8hawpe'
        },
        remuneration: {
            mutuelleName: 'Mutuelle Santé (Swiss Life)',
            mutuellePrice: '16,82 €',
            mutuellePortailUrl: 'https://bia.swisslife.fr/public/contrat/018619949/entreprise/397c1cad-4c95-4ace-892d-b66724d2fed4'
        },
        docs: {
            medecineTravail: {
                address: '1 Pl. du Marechal Leclerc, 37600 Beaulieu-les-Loches',
                phoneDisplay: '02 47 37 66 76',
                phoneLink: 'tel:0247376676'
            },
            links: {
                avantages: 'https://drive.google.com/file/d/1lZhynwRzlqJE4qyLBuB75mzef1TPaFHI/preview',
                dueSante: 'https://drive.google.com/file/d/1PzYqLGD9OXLcxxN6doMlw3xAlJv3Ib2r/preview',
                garantieSante: 'https://drive.google.com/file/d/1w2u7iFUTinjA2VZnyUGEdcvJSBflsw8z/preview',
                dueInteressement: 'https://drive.google.com/file/d/1JfBIJ7xgqNpoOZN96PKd0homgqhrlXy6/preview',
                accordTemps: 'https://drive.google.com/file/d/1rQAralibJ0CWLL4SRWZVKP3NNW1hsr1P/preview',
                prevoyance: 'https://drive.google.com/file/d/1ISFsTJGOXZD-t3t01RnjUz9mu0Q6f6Q_/preview'
            }
        },
        contacts: {
            agence: {
                phoneDisplay: '02 42 22 00 57',
                phoneLink: 'tel:0242220057',
                address: '31 Grande Rue, 37600 Loches',
                addressLink: 'https://maps.google.com/?q=31+Grande+Rue+37600+Loches',
                email: 'loches@o2.fr'
            }
        }
    }
};
