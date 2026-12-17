// .github/workflows/fusion.yml (relecture par Claude, puis fusion), défauts trouvés à sa relecture du 17/12/2026.
// Le script de l'étape « Fusion et deploy » est joué tel quel par bash, avec un faux `gh` en tête
// de PATH qui répond comme l'API GitHub (une page par défaut, toutes avec --paginate).
import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const FUSION = new URL('../.github/workflows/fusion.yml', import.meta.url);
const SHA = '0123456789abcdef0123456789abcdef01234567';

const FAUX_GH = `#!/bin/bash
log="$FAUX/appels"
if [ "$1" = workflow ]; then echo "WORKFLOW $*" >> "$log"; exit 0; fi
shift
methode=GET; expr=; pagine=0; point=
while [ $# -gt 0 ]; do
  case "$1" in
    -X) methode=$2; shift 2;;
    --jq) expr=$2; shift 2;;
    --paginate) pagine=1; shift;;
    -f|-F) shift 2;;
    --repo) shift 2;;
    *) point=$1; shift;;
  esac
done
case "$point" in
  */merge) echo "FUSION $methode" >> "$log"; json='{"merged":true}';;
  */comments) echo "COMMENTAIRE" >> "$log"; json='{}';;
  */files*)
    par_page=$(printf '%s' "$point" | sed -n 's/.*per_page=\\([0-9]*\\).*/\\1/p'); par_page=\${par_page:-30}
    if [ "$pagine" = 1 ]; then cat "$FAUX/fichiers" > "$FAUX/page"; else head -n "$par_page" "$FAUX/fichiers" > "$FAUX/page"; fi
    json=$(jq -R . < "$FAUX/page" | jq -s 'map({filename: .})');;
  */pulls/*) json=$(jq -n --arg sha "$FAUX_SHA" '{state:"open",draft:false,head:{sha:$sha}}');;
  *) echo "point inconnu $point" >&2; exit 1;;
esac
if [ -n "$expr" ]; then printf '%s' "$json" | jq -r "$expr"; else printf '%s\\n' "$json"; fi
`;

const lignes = () => readFileSync(FUSION, 'utf8').split('\n');
const retrait = (l) => l.length - l.trimStart().length;

function bloc(depuis, motif) {
    const ls = lignes();
    const i = ls.findIndex((l, k) => k >= depuis && motif.test(l));
    const base = retrait(ls[i]);
    const corps = [];
    for (const l of ls.slice(i + 1)) {
        if (l.trim() !== '' && retrait(l) <= base) break;
        corps.push(l);
    }
    return { i, corps };
}

function scriptFusion() {
    const etape = lignes().findIndex((l) => /- name: Fusion et deploy$/.test(l));
    const { corps } = bloc(etape, /^\s*run: \|$/);
    const r = Math.min(...corps.filter((l) => l.trim()).map(retrait));
    return corps.map((l) => l.slice(r)).join('\n');
}

function fusionner(fichiers) {
    const dossier = mkdtempSync(join(tmpdir(), 'relecture-fusion-'));
    const faux = join(dossier, 'faux');
    mkdirSync(join(faux, 'bin'), { recursive: true });
    mkdirSync(join(dossier, 'temp'));
    writeFileSync(join(faux, 'bin', 'gh'), FAUX_GH);
    chmodSync(join(faux, 'bin', 'gh'), 0o755);
    writeFileSync(join(faux, 'fichiers'), fichiers.map((f) => f + '\n').join(''));
    writeFileSync(join(faux, 'appels'), '');
    writeFileSync(join(dossier, 'etape.sh'), scriptFusion());
    const fini = spawnSync('/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', join(dossier, 'etape.sh')], {
        cwd: dossier,
        encoding: 'utf8',
        env: {
            PATH: `${join(faux, 'bin')}:/usr/bin:/bin`,
            FAUX: faux,
            FAUX_SHA: SHA,
            GH_TOKEN: 'jeton-invente',
            PR: '42',
            SHA,
            GITHUB_REPOSITORY: 'exemple/depot',
            RUNNER_TEMP: join(dossier, 'temp'),
        },
    });
    expect(fini.status, fini.stderr).toBe(0);
    return readFileSync(join(faux, 'appels'), 'utf8');
}

function argsRelecture() {
    const { corps } = bloc(0, /^\s*claude_args: >-$/);
    return corps.map((l) => l.trim()).join(' ');
}

describe('fusion.yml', () => {
    it('témoin : une PR ordinaire est fusionnée puis publiée', () => {
        const appels = fusionner(['src/calcul.js']);
        expect(appels).toContain('FUSION PUT');
        expect(appels).toContain('WORKFLOW workflow run ci.yml');
    });

    it('un fichier qui juge au-delà du centième bloque la fusion', () => {
        const fichiers = [...Array.from({ length: 100 }, (_, i) => `scripts/aide_${String(i).padStart(3, '0')}.js`), 'scripts/check.sh'].sort();
        expect(fichiers.at(-1)).toBe('scripts/check.sh');
        expect(fusionner(fichiers)).not.toContain('FUSION');
    });

    // vitest.config.js choisit les tests que check.sh joue ; .claude/settings.json règle la relecture.
    it.each(['vitest.config.js', '.claude/settings.json'])('une PR qui change %s n’est pas fusionnée', (fichier) => {
        expect(fusionner([fichier])).not.toContain('FUSION');
    });

    // Sans --permission-mode, claude-code-action v1 tourne en mode auto : --allowedTools n'est pas strict.
    it('allowedTools est une liste stricte', () => {
        expect(argsRelecture()).toMatch(/--permission-mode (default|dontAsk)\b/);
    });

    // Sur workflow_run, l'action charge .claude/ et CLAUDE.md de la tête extraite à la racine.
    it('la relecture ne charge pas la config Claude de la PR', () => {
        const texte = readFileSync(FUSION, 'utf8');
        const teteALaRacine = /ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/.test(texte) && !/^\s*path:/m.test(texte);
        const sansProjet = /--setting-sources (user|local|user,local)\b/.test(argsRelecture());
        expect(!teteALaRacine || sansProjet).toBe(true);
    });
});
