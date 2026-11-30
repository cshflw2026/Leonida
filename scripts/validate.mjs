// Build & Quality Validation Script (zero dependencies)
// Checks:
// 1. manifest.webmanifest JSON parses and all referenced icon files exist
// 2. index.html local href/src files exist
// 3. sw.js PRECACHE_URLS files all exist
// 4. css/tokens.css exists
// 5. No CSS file animates width, height, top, or left (in @keyframes or transitions)
// 6. Total shipped static size is under 1.5 MB

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function fail(msg) {
  console.error(`VALIDATION FAILED: ${msg}`);
  process.exit(1);
}

function assertExists(relPath, context) {
  const clean = relPath.replace(/^\.\//, '');
  if (!clean) return;
  const full = path.join(ROOT, clean);
  if (!fs.existsSync(full)) {
    fail(`Missing file referenced in ${context}: ${relPath}`);
  }
}

// 1. Validate manifest.webmanifest
const manifestPath = path.join(ROOT, 'manifest.webmanifest');
if (!fs.existsSync(manifestPath)) fail('manifest.webmanifest missing');
let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
} catch (err) {
  fail(`manifest.webmanifest invalid JSON: ${err.message}`);
}
if (!manifest.name || !manifest.short_name || manifest.display !== 'standalone') {
  fail('manifest.webmanifest missing required fields');
}
for (const icon of manifest.icons || []) {
  assertExists(icon.src, 'manifest.webmanifest');
}

// 2. Validate index.html references
const htmlPath = path.join(ROOT, 'index.html');
if (!fs.existsSync(htmlPath)) fail('index.html missing');
const html = fs.readFileSync(htmlPath, 'utf8');
const refRegex = /(?:href|src)="(\.\/[^"]+)"/g;
let m;
while ((m = refRegex.exec(html)) !== null) {
  assertExists(m[1], 'index.html');
}

// 3. Validate sw.js precache list
const swPath = path.join(ROOT, 'sw.js');
if (!fs.existsSync(swPath)) fail('sw.js missing');
const sw = fs.readFileSync(swPath, 'utf8');
const precacheMatch = sw.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/);
if (!precacheMatch) fail('Could not parse PRECACHE_URLS in sw.js');
const urlMatches = [...precacheMatch[1].matchAll(/'(\.[^']*)'/g)].map((x) => x[1]);
if (urlMatches.length < 10) fail('PRECACHE_URLS unexpectedly small');
for (const u of urlMatches) {
  if (u === './') continue;
  assertExists(u, 'sw.js PRECACHE_URLS');
}

// 4. css/tokens.css exists
const tokensPath = path.join(ROOT, 'css', 'tokens.css');
if (!fs.existsSync(tokensPath)) fail('css/tokens.css missing');

// 5. Grep-based check: no CSS file animates width, height, top, or left
const cssDir = path.join(ROOT, 'css');
const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css'));
const forbiddenPropRe = /\b(width|height|top|left)\b\s*:/;
const forbiddenTransitionRe = /transition[^;]*\b(width|height|top|left|box-shadow)\b/;

for (const file of cssFiles) {
  const content = fs.readFileSync(path.join(cssDir, file), 'utf8');
  if (forbiddenTransitionRe.test(content)) {
    fail(`css/${file} transitions forbidden layout/blur property (width/height/top/left/box-shadow)`);
  }
  const keyframeBlocks = content.match(/@keyframes\s+[\w-]+\s*\{[\s\S]*?\}\s*\}/g) || [];
  for (const block of keyframeBlocks) {
    if (forbiddenPropRe.test(block)) {
      fail(`css/${file} animates forbidden property inside @keyframes: ${block.slice(0, 80)}`);
    }
  }
}

// 6. Check total shipped size < 1.5 MB
const shippedFiles = new Set(['index.html', 'manifest.webmanifest', 'sw.js']);
for (const u of urlMatches) {
  if (u !== './') shippedFiles.add(u.replace(/^\.\//, ''));
}
let totalBytes = 0;
for (const rel of shippedFiles) {
  const p = path.join(ROOT, rel);
  if (fs.existsSync(p)) totalBytes += fs.statSync(p).size;
}
const maxBytes = 1.5 * 1024 * 1024;
if (totalBytes >= maxBytes) {
  fail(`Total shipped size ${totalBytes} bytes exceeds 1.5 MB budget`);
}

// 7. Check bilingual I18N coverage for 3D Heist keys (hr & en)
const { I18N } = await import('../js/data/i18n.js');
const requiredHeistKeys = [
  'apps.heists',
  'settings.aimAssist',
  'settings.aimAssistDesc',
  'bazaar.heistLocked',
  'profile.statHeistScore',
  'profile.statGhostRuns',
  'heists.title',
  'heists.stages.INFILTRATION',
  'heists.stages.VAULT',
  'heists.stages.SHOOTOUT',
  'heists.stages.ESCAPE',
  'heists.stages.PAYOUT',
  'achievements.heist3d_first.name',
  'achievements.heist3d_ghost.name',
  'achievements.heist3d_combo_8.name',
  'achievements.heist3d_apc.name',
  'achievements.heist3d_daily.name',
  'achievements.heist3d_crew_full.name',
  'achievements.heist3d_apex.name',
  'achievements.heist3d_ragdoll_50.name',
  'items.gear-neon-rig.name',
  'items.veh-enforcer-suv.name',
  'items.outfit-neon-phantom.name',
  'items.legacy-neon-vault-gold.name',
];
for (const lang of ['hr', 'en']) {
  for (const keyPath of requiredHeistKeys) {
    let cur = I18N[lang];
    for (const part of keyPath.split('.')) {
      cur = cur && typeof cur === 'object' ? cur[part] : undefined;
    }
    if (typeof cur !== 'string' || cur.length === 0) {
      fail(`Missing I18N.${lang}.${keyPath}`);
    }
  }
}

console.log(`VALIDATION OK: ${shippedFiles.size} assets verified, total size ${(totalBytes / 1024).toFixed(1)} KB (< 1536 KB).`);
