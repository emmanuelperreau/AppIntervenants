// sw-register.js — Enregistrement du Service Worker
// app.js l'appelle après l'injection des partiels : l'événement load est alors souvent passé,
// et l'attendre laisserait la page sans service worker (ni hors ligne, ni grille gardée).
export function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const enregistrer = () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' })
            .then(reg => {
                console.log('SW enregistré :', reg.scope);
                reg.update();
            })
            .catch(err => {
                console.log('Echec enregistrement SW :', err);
            });
    };
    if (document.readyState === 'complete') enregistrer();
    else window.addEventListener('load', enregistrer, { once: true });
}
