# AppIntervenants

Application web installable (PWA) des intervenants O2 : accueil, quotidien, rémunération, documents, contacts, et un simulateur de salaire. Trois agences : Nord Touraine, Loches, Langeais.

- Pages statiques : HTML, CSS et JavaScript écrits à la main, sans serveur ni dépendance à l'exécution.
- Les taux de salaire viennent d'un flux public ; `config.js` garde le reste et une grille de secours.
- Une fois ouverte, l'application marche hors ligne.

## Lancer et contrôler

```bash
python3 -m http.server 8004   # puis http://localhost:8004/?agence=loches&flux=./src/flux-metiers-niveaux.exemple.json
bash scripts/check.sh         # lint, tests, types et assemblage du site (Node 20)
node scripts/essai.mjs        # le site assemblé dans un vrai navigateur : trois agences, clair et sombre, hors ligne
```

## Ajouter une agence

1. une entrée dans `AGENCY_CONFIGS` (`config.js`) ;
2. un manifeste `manifest-<agence>.json`, cité dans `scripts/build-site.sh` et dans le précache de `sw.js` ;
3. son domaine, son titre et son manifeste dans `agence-init.js` ;
4. le domaine sur Cloudflare Pages, admis aussi par le flux de la grille.

## Livrer

Une fusion sur `main` publie sur Cloudflare Pages et GitHub Pages. Les règles sont dans [CLAUDE.md](CLAUDE.md).
