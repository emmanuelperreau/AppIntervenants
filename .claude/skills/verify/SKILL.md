---
name: verify
description: "Essaie l'application dans un vrai navigateur, comme un intervenant sur son téléphone : trois agences, téléphone en clair et en sombre, cinq onglets, simulateur, hors ligne, nouvelle version. À lancer une fois le code écrit, avant de commiter et avant de dire qu'une tâche est finie, dès qu'un fichier livré change (HTML, CSS, JS, config.js, gabarits, manifestes, sw.js, images), et quand on demande si ça marche. Inutile pour une doc ou des tests seuls. Ne remplace pas scripts/check.sh."
---

# Essayer l'application

Fini quand l'essai passe et que tu as regardé l'image de l'écran que tu as changé. `scripts/check.sh` et la CI ne lancent aucun navigateur : une page blanche, un texte illisible ou une application muette hors ligne y passent. Commandes depuis la racine du dépôt.

## L'essai, 30 secondes
```bash
bash scripts/check.sh                          # assemble aussi le site dans _site
node scripts/essai.mjs --images /tmp/essai     # dernière ligne attendue : « → tout passe »
```
Il sert `_site` en local, comme Cloudflare Pages (qui redirige « x.html » vers « x ») puis comme GitHub Pages, et ne contacte rien d'autre : la grille vient de l'exemple du dépôt. Regarde ensuite, dans `/tmp/essai`, l'image de l'écran touché : `<agence>-<light|dark>-<home|daily|money|docs|keys|simulateur>.png`.

Hors du conteneur cloud, Playwright manque : `npm i --no-save playwright && npx playwright install chromium`.

## En plus, selon ce que tu as touché
| Tu as touché | Lance | Tu dois voir |
|---|---|---|
| un montant ou un texte qui change à une date | l'essai sans date, puis avec `--jour <le jour>` et un autre dossier `--images` | l'ancien, puis le nouveau (une date passée est ignorée : à faire avant le jour dit) |
| le calcul du simulateur | `python3 -m http.server 8004`, puis `http://localhost:8004/simulateur.html?agence=loches&flux=./src/flux-metiers-niveaux.exemple.json` dans une fenêtre de navigation privée neuve à chaque essai (sinon le navigateur ressert l'ancienne copie), avec un cas calculé à la main | le montant calculé à la main |
| une adresse de lien | `node scripts/check-links.js` | aucun `FAIL` ; un `WARN` veut dire « non contrôlé » : l'ouvrir |
| `sw.js`, un manifeste, un fichier ajouté ou retiré | rien de plus | les douze lignes « Cloudflare » et « GitHub Pages » en `OK` |

## Ce que l'essai ne prouve pas
- Safari sur iPhone : il tourne dans Chromium. Pour un changement d'aspect, donner l'adresse d'aperçu que Cloudflare pose dans la PR (`https://<id>.appintervenants.pages.dev/?agence=loches`) : elle s'ouvre sur un téléphone avant la fusion, avec la grille de secours.
- La redirection de Cloudflare Pages est imitée. Après un changement de `sw.js` ou d'un manifeste, ouvrir ce même aperçu deux fois de suite à `/index.html?agence=loches` : la seconde fois, la page vient de la copie gardée par le téléphone.
- La vraie grille : seule l'application livrée peut la lire. Après la livraison, l'onglet Rémunération d'un domaine d'agence dit « grille du SIRH au <date du jour> », pas « n'a pas pu être lue ».

## Après la fusion, environ 11 minutes
```bash
for h in appintervenants.pages.dev o2loches.serviam.app o2nordtouraine.serviam.app o2langeais.serviam.app emmanuelperreau.github.io/AppIntervenants; do printf '%s ' "$h"; curl -s "https://$h/sw.js?t=$RANDOM" | sed -n "s/^const CACHE_VERSION = '\(.*\)';/\1/p"; done
```
Cinq fois la valeur que `rm -rf _site && bash scripts/build-site.sh` affiche sur `main` à jour : c'est livré. Une autre valeur : attendre et relire.

## Jamais
- Le dépôt, ses PR et ses commentaires sont publics : aucune image ni sortie qui porte autre chose que l'exemple du dépôt.
- Ne pas remplir les vrais formulaires (clés, kilomètres, prospection) pour essayer un lien.

## Pour finir
Une ligne dans le message du commit et dans la PR :
`Essai : <ce que tu as lancé> → <ce que tu as vu>` ou `Essai : non essayé, parce que <raison>`.
Un vert ne se rejoue pas tant que rien n'a changé. Ce que tu remarques à côté se liste, sans y toucher.
