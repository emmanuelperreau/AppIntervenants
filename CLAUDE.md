# AppIntervenants

PWA 100 % statique des intervenants O2 (calcul de salaire côté navigateur), servie telle quelle par GitHub Pages et Cloudflare Pages. Aucun serveur, aucun build navigateur ni dépendance runtime.

## Gestes à effet réel
- Dépôt public : un push sur main publie. Une relecture du diff `origin/main..<sha>` proportionnée à l'enjeu (agent `relecteur` ou `/code-review`), puis `git push origin <sha>:main` ; aucune garde ne retient ce push (décision d'Emmanuel du 24/11/2026). Rien de privé (nom, secret, donnée de salarié) ne part dans un commit.
- Une grille salariale ne se change jamais ici : taux, SMIC, diplômes et tâches viennent du flux public du SIRH (`https://sirh.serviam.app/metiers-niveaux.json`, lu par `src/grille-sirh.js`). Le changement se fait dans le SIRH.
- `CACHE_VERSION` (`sw.js`) ne se bumpe jamais à la main : `scripts/build-site.sh` remplace `'__BUILD_VERSION__'`. Voir `'v11'` ou `'__BUILD_VERSION__'` sur un hôte livré signale une substitution ratée : les PWA installées servent du contenu périmé.

## Faits à connaître
- `config.js` garde ce que le SIRH ne publie pas ; son secours (`GRILLE_SALARIALE`, prochain SMIC et sa date) se tient à jour à chaque hausse du SMIC.
- Les taux affichés sont ceux du jour de Paris de l'horloge de l'appareil : une grille ou un SMIC futur (`taux_futur`, `smic_horaire_futur`) s'applique dès minuit à Paris, même hors ligne. `?jour=AAAA-MM-JJ` simule une date.
- En local, `?flux=./src/flux-metiers-niveaux.exemple.json` lit un flux d'exemple (le CORS du SIRH n'ouvre pas localhost).
- Node n'est toléré que pour les tests (Vitest, `tsc --checkJs`) et le build de la CI : le calcul de salaires doit être testé tel qu'il est livré. `npm`, `npx` et `node` ouvrent un dialogue de permission : appeler `./node_modules/.bin/…` directement. La CI rejoue lint, tests et types.

## Livraison
- Un push sur main alimente GitHub Pages (environ 2 min) et Cloudflare Pages (environ 11 min ; le check `Cloudflare Pages` du commit fait foi, `in_progress` n'est pas un échec).
- Livré = même `CACHE_VERSION` (ligne 4 de `sw.js`) sur les cinq hôtes, lue avec `?t=<aléa>` : `appintervenants.pages.dev`, `o2loches.serviam.app`, `o2nordtouraine.serviam.app`, `o2langeais.serviam.app`, `emmanuelperreau.github.io/AppIntervenants`. Valeurs différentes : déploiement en retard, attendre et relire.
