# AppIntervenants

PWA 100 % statique des intervenants O2 (calcul de salaire côté navigateur), servie telle quelle par GitHub Pages et Cloudflare Pages. Aucun serveur, aucun build navigateur ni dépendance runtime.

## Fini
Une tâche est finie quand `bash scripts/check.sh` passe (lint, tests, types, assemblage du site) et que sa sortie figure dans le compte rendu. La CI et `scripts/check.sh` ne s'assouplissent pas dans le diff qu'ils jugent. Un test existant change avec le comportement qu'il fixe, quand ce changement est voulu ; un test qui paraît faux sans que le comportement change ne se corrige pas pour passer : s'arrêter et le dire.

## Gestes à effet réel
- Le dépôt est public et un push sur main publie : rien de privé (nom, secret, donnée de salarié) n'entre dans un commit.
- Livrer, c'est passer la PR de brouillon à prête une fois `scripts/check.sh` vert. La CI le rejoue, puis `fusion.yml`, lancé depuis main, fait relire le diff par Claude selon `REVIEW.md` sur le forfait d'Emmanuel (décision du 17/12/2026), commente le verdict sur la PR, et sur PASSE fusionne en squash et relance la publication. Sur BLOQUE, corriger et pousser : le circuit repart.
- Une PR qui touche `.github/`, `.claude/`, `scripts/check.sh`, `scripts/build-site.sh`, `REVIEW.md`, `package.json`, son lock ou les configurations de vitest, eslint et tsc est relue mais pas fusionnée par la CI, pour qu'un changement ne valide pas sa propre règle : après le verdict PASSE, `git push origin <sha>:main`.
- Les grilles salariales se changent dans le SIRH, pas ici : taux, SMIC, diplômes et tâches viennent de son flux public (`https://sirh.serviam.app/metiers-niveaux.json`, lu par `src/grille-sirh.js`), pour qu'il n'y ait qu'une source.
- `CACHE_VERSION` (`sw.js`) se laisse à `'__BUILD_VERSION__'` : `scripts/build-site.sh` la remplace. Lire `'v11'` ou `'__BUILD_VERSION__'` sur un hôte livré signale une substitution ratée, et les PWA installées servent alors du contenu périmé.

## Faits à connaître
- `config.js` garde ce que le SIRH ne publie pas ; son secours (`GRILLE_SALARIALE`, prochain SMIC et sa date) se tient à jour à chaque hausse du SMIC.
- Les taux affichés sont ceux du jour de Paris de l'horloge de l'appareil : une grille ou un SMIC futur (`taux_futur`, `smic_horaire_futur`) s'applique dès minuit à Paris, même hors ligne. `?jour=AAAA-MM-JJ` simule une date.
- En local, `?flux=./src/flux-metiers-niveaux.exemple.json` lit un flux d'exemple (le CORS du SIRH n'ouvre pas localhost).
- Node ne sert qu'aux tests et au build de la CI, pour tester le calcul tel qu'il est livré. Sur le Mac, `npm`, `npx` et `node` ouvrent un dialogue de permission : appeler `./node_modules/.bin/…` directement quand c'est possible (`scripts/check.sh` le fait, sauf pour `npm ci` sans `node_modules` et l'étape `node` de l'assemblage).

## Livraison
- Un push sur main alimente GitHub Pages (environ 2 min) et Cloudflare Pages (environ 11 min ; le check `Cloudflare Pages` du commit fait foi, `in_progress` n'est pas un échec).
- Livré = même `CACHE_VERSION` (ligne 4 de `sw.js`) sur les cinq hôtes, lue avec `?t=<aléa>` : `appintervenants.pages.dev`, `o2loches.serviam.app`, `o2nordtouraine.serviam.app`, `o2langeais.serviam.app`, `emmanuelperreau.github.io/AppIntervenants`. Valeurs différentes : déploiement en retard, attendre et relire.
