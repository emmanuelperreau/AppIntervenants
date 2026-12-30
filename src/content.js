// src/content.js — Données RH (obligations + documents)

/**
 * Les 18 obligations de l'intervenant au quotidien.
 * Chaque entrée génère une ligne dans l'onglet "Quotidien" ; celles qui commencent par « Ne pas » sont regroupées en tête.
 * @type {readonly {icon:string,text:string}[]}
 */
export const OBLIGATIONS = [
    {
        icon: 'shirt',
        text: 'Avoir une présentation correcte et une tenue de travail adaptée en portant les équipements fournis par O2'
    },
    {
        icon: 'clock',
        text: 'Être ponctuel (ne pas décider les horaires) et avertir en cas de retard ou d\'absence'
    },
    {
        icon: 'qr-code',
        text: 'Scanner le QR code au début et à la fin de chaque intervention'
    },
    {
        icon: 'phone',
        text: 'En cas d\'absence, prévenir directement la Ligne Salariés'
    },
    {
        icon: 'clipboard-list',
        text: 'Respecter la feuille de route (tâches à réaliser lors de la prestation)'
    },
    {
        icon: 'key',
        text: 'Être responsable des clés confiées'
    },
    {
        icon: 'message-circle',
        text: 'Vouvoyer les clients, être poli et utiliser un vocabulaire correct'
    },
    {
        icon: 'eye-off',
        text: 'Faire preuve de discrétion (ne pas diffuser les informations personnelles, ne pas se confier...)'
    },
    {
        icon: 'heart',
        text: 'Respecter les habitudes et les choix de vie (religion, culture, intimité ...)'
    },
    {
        icon: 'ear',
        text: 'Remonter à votre agence toute modification de planning convenue avec le client ou toutes évolutions possibles de ses besoins'
    },
    {
        icon: 'ban',
        text: 'Ne pas accepter d\'argent ou de cadeaux de la part des clients'
    },
    {
        icon: 'phone-call',
        text: 'Informer O2 en cas de situation préoccupante'
    },
    {
        icon: 'book-open',
        text: 'Remplir le cahier de liaison à chaque intervention'
    },
    {
        icon: 'alert-octagon',
        text: 'Informer immédiatement O2 de tout sinistre, casse ou problème'
    },
    {
        icon: 'arrow-left-right',
        text: 'Assurer les remplacements avec professionnalisme (présentez votre carte O2 auprès d\'un nouveau client)'
    },
    {
        icon: 'file-edit',
        text: 'Signaler à O2 tout changement personnel (état civil, allergies, adresse, permis de conduire, aptitude...)'
    },
    {
        icon: 'ban',
        text: 'Ne pas fumer ou consommer de boissons alcoolisées chez les clients'
    },
    {
        icon: 'lock',
        text: 'Ne pas utiliser d\'objets et matériels appartenant aux clients sans leur autorisation'
    }
];

/**
 * Liens documents affichés dans l'onglet « Documents ».
 * Les liens avec un `id` sont mis à jour dynamiquement via config.js (applyConfig).
 */
export const DOCUMENTS = [
    {
        title: 'Guide Assistant(e) Ménager(ère)',
        url: 'https://drive.google.com/file/d/1QwaUc8TZ1Ob-WEUbJF61WDoL5lIWYYZI/preview',
        icon: 'sparkles',
    },
    {
        title: 'Guide Garde d\'Enfant(s)',
        url: 'https://drive.google.com/file/d/1WQ38xAV4ZLMPdgYLpp1PbkHLa_uO4Ek_/preview',
        icon: 'baby',
    },
    {
        title: 'Guide Assistant(e) de Vie',
        url: 'https://drive.google.com/file/d/1SscPY3Q6noC3F1ddvqJ9jouXdxVm6smh/preview',
        icon: 'heart-handshake',
    },
    {
        title: 'Convention Collective (IDCC 3127)',
        url: 'https://www.legifrance.gouv.fr/conv_coll/id/KALICONT000027084096',
        icon: 'scale',
    },
    {
        title: 'Mes Avantages Salaire',
        url: '#',
        icon: 'gem',
        id: 'doc-link-avantages',
    },
    {
        title: 'Mon Intéressement',
        url: '#',
        icon: 'coins',
        id: 'doc-link-due-interessement',
    },
    {
        title: 'Accord Temps de Travail',
        url: '#',
        icon: 'timer',
        id: 'doc-link-accord-temps',
    },
    {
        title: 'Sensibilisation à la Confidentialité',
        url: 'https://drive.google.com/file/d/1FsTsWV1i1u-hXZhHQcinDwzSixnLduCx/preview',
        icon: 'shield',
    }
];
