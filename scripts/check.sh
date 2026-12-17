#!/usr/bin/env bash
# Contrôle unique d'AppIntervenants : la CI le joue à chaque PR et à chaque push de main, et une
# tâche est finie quand il passe. Lint, tests Vitest, types (tsc --checkJs) et assemblage du site
# (substitution de CACHE_VERSION comprise). Marche depuis un clone neuf avec Node 20.
# Les liens externes se vérifient à part (scripts/check-links.js), car ils dépendent du réseau.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || npm ci --no-audit --no-fund
bin=./node_modules/.bin

echo "== lint";  "$bin/eslint" '**/*.{js,ts}' --ignore-pattern 'dist/**' --ignore-pattern 'node_modules/**' --ignore-pattern '_site/**'
echo "== tests"; "$bin/vitest" run
echo "== types"; "$bin/tsc" --noEmit
echo "== site";  rm -rf _site && bash scripts/build-site.sh
echo "check : ok"
