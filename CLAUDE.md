# AppIntervenants

PWA 100 % statique des intervenants O2 (calcul de salaire côté navigateur), servie telle quelle par GitHub Pages et Cloudflare Pages. Aucun serveur, aucun build navigateur ni dépendance runtime.

## Fini
Une tâche est finie quand ce qui change a été vu dans un vrai navigateur (skill `verify`) et que `bash scripts/check.sh` passe (lint, tests, types, assemblage du site). Le message du commit et la PR portent `Essai : <ce qui a été lancé> → <ce qu'on a vu>` ou `Essai : non essayé, parce que <raison>`, sans rien de privé. Un contrôle vert ne se rejoue pas tant que rien n'a changé. La CI et `scripts/check.sh` ne s'assouplissent pas dans le diff qu'ils jugent. Un test existant change avec le comportement qu'il fixe, quand ce changement est voulu ; un test qui paraît faux sans que le comportement change ne se corrige pas pour passer : s'arrêter et le dire.

## Produit
- L'intervenant l'ouvre sur son téléphone, parfois sans réseau : chaque écran de l'application s'ouvre hors ligne, et chaque texte se lit.
- Une tuile nouvelle vers un outil extérieur dit l'action (« Poser mes congés »), sans nommer un prestataire ni un outil interne.
- Un seul lien pour les trois agences dès que l'outil le permet.
- Les documents réglementaires affichés en agence ne sont pas repris ici.

## Gestes à effet réel
- Le dépôt est public et un push sur main publie : rien de privé (nom, secret, donnée de salarié) n'entre dans un commit, une PR ou un commentaire.
- Les liens d'agence de `config.js` sont faits pour être publics : ils désignent l'agence, jamais une personne.
- Ce que l'intervenant saisit ici ne quitte pas son téléphone, et aucun script extérieur ne se charge (politique de contenu d'`index.html` et de `simulateur.html`).
- Livrer, c'est passer la PR de brouillon à prête une fois `scripts/check.sh` vert. La CI le rejoue, puis `fusion.yml`, lancé depuis main, fait relire le diff par Claude selon `REVIEW.md` sur le forfait d'Emmanuel (décision du 17/12/2026), commente le verdict sur la PR, et sur PASSE fusionne en squash et relance la publication. Sur BLOQUE, corriger et pousser : le circuit repart.
- Une PR qui touche `.github/`, `.claude/`, `scripts/check.sh`, `scripts/build-site.sh`, `REVIEW.md`, `package.json`, son lock ou les configurations de vitest, eslint et tsc est relue mais pas fusionnée par la CI, pour qu'un changement ne valide pas sa propre règle : après le verdict PASSE, `git push origin <sha>:main`.
- Les grilles salariales se changent dans le SIRH, pas ici : taux, SMIC, diplômes et tâches viennent de son flux public (`https://sirh.serviam.app/metiers-niveaux.json`, lu par `src/grille-sirh.js`), pour qu'il n'y ait qu'une source.
- `CACHE_VERSION` (`sw.js`) se laisse à `'__BUILD_VERSION__'` : `scripts/build-site.sh` la remplace. Lire `'__BUILD_VERSION__'` sur un hôte livré signale une substitution ratée, et les PWA installées servent alors du contenu périmé.

## Faits à connaître
- `config.js` garde ce que le SIRH ne publie pas ; son secours (`GRILLE_SALARIALE`, prochain SMIC et sa date) se tient à jour à chaque hausse du SMIC.
- Les taux affichés sont ceux du jour de Paris de l'horloge de l'appareil : une grille ou un SMIC futur (`taux_futur`, `smic_horaire_futur`) s'applique dès minuit à Paris, même hors ligne. `?jour=AAAA-MM-JJ` simule une date.
- En local, `?flux=./src/flux-metiers-niveaux.exemple.json` lit un flux d'exemple (le CORS du SIRH n'ouvre pas localhost).
- Node ne sert qu'aux tests et au build de la CI, pour tester le calcul tel qu'il est livré : `bash scripts/check.sh` les lance tous. Il n'installe les dépendances que si `node_modules` manque : `npm ci` après un changement du lock.

## Livraison
- Un push sur main alimente GitHub Pages (environ 2 min) et Cloudflare Pages (environ 11 min ; le check `Cloudflare Pages` du commit fait foi, `in_progress` n'est pas un échec).
- Livré = même `CACHE_VERSION` sur les cinq hôtes : la commande est dans la skill `verify`. Valeurs différentes : déploiement en retard, attendre et relire.
