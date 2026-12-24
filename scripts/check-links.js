#!/usr/bin/env node
// Verifie que les liens Google Drive / externes sont accessibles (HTTP 200 ou redirect)
// Usage: node scripts/check-links.js

import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// Les liens vivent dans config.js, src/content.js et les gabarits des onglets.
const FICHIERS = [
    'config.js',
    'src/content.js',
    ...readdirSync(resolve(ROOT, 'src/templates'), { recursive: true })
        .filter(f => String(f).endsWith('.html'))
        .map(f => `src/templates/${f}`),
];

// Certains sites (Legifrance, Drive) renvoient 403 sans User-Agent navigateur.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// Codes "le serveur repond mais refuse le bot/methode" : lien vivant, WARN non bloquant.
// Un vrai lien mort renvoie 404/410, une erreur reseau ou un timeout (FAIL).
const ACCESS_DENIED = new Set([401, 403, 405, 429]);

// Google repond 200 a ce User-Agent quand le document s'ouvre pour tous : un 401 ou un 403 veut dire
// qu'un intervenant ne peut plus l'ouvrir. C'est un echec, pas un refus de bot.
const ferme = (url, code) => /^https:\/\/(drive|docs)\.google\.com\//.test(url) && (code === 401 || code === 403);

async function checkLinks() {
    const allContent = FICHIERS.map(f => readFileSync(resolve(ROOT, f), 'utf-8')).join('\n');
    const urlRegex = /https?:\/\/[^\s"'`,)<>]+/g;
    const urls = [...new Set(allContent.match(urlRegex) || [])]
        .filter(url => !url.startsWith('http://www.w3.org/')); // espace de noms des SVG

    console.log(`Checking ${urls.length} URLs...\n`);

    let failed = 0;
    let nonVerifies = 0;
    for (const url of urls) {
        try {
            const headRes = await fetch(url, {
                method: 'HEAD',
                redirect: 'follow',
                headers: { 'User-Agent': UA },
                signal: AbortSignal.timeout(10000),
            });
            if (headRes.ok) {
                console.log(`[OK] ${headRes.status} ${url}`);
                continue;
            }
            // HEAD a echoue (405/403 faux positif possible) : retenter en GET
            const getRes = await fetch(url, {
                method: 'GET',
                redirect: 'follow',
                headers: { 'User-Agent': UA },
                signal: AbortSignal.timeout(10000),
            });
            if (getRes.ok) {
                console.log(`[OK] ${getRes.status} ${url} (via GET)`);
            } else if (ACCESS_DENIED.has(getRes.status) && !ferme(url, getRes.status)) {
                nonVerifies++;
                // Le serveur repond mais refuse le bot/datacenter (Legifrance, anti-bot)
                // ou la methode : le path existe, lien vivant. WARN non bloquant.
                console.log(`[WARN] ${getRes.status} ${url} (acces refuse au bot, lien probablement vivant)`);
            } else {
                failed++;
                console.log(`[FAIL] ${getRes.status} ${url}`);
            }
        } catch (err) {
            failed++;
            console.log(`[FAIL] ${url} (${err.message})`);
        }
    }

    console.log(`\n${urls.length} liens : ${failed} en echec, ${nonVerifies} non verifiables d'ici (acces refuse).`);
    if (failed > 0) process.exit(1);
}

checkLinks();
