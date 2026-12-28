import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_STORES, RULES_VERSION } from '../../../packages/core/src/config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(mobileRoot, '../..');

const VENDOR_RE = /\b(supabase|postgres|postgresql|expo|eas|vercel|github)\b/i;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function extractSectionBlock(md, heading) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`### ${escaped}\\s*\\n\`\`\`text\\n([\\s\\S]*?)\\n\`\`\``, 'm');
  const match = md.match(re);
  assert.ok(match, `Missing fenced block under heading: ${heading}`);
  return match[1];
}

test('eas.json contains valid development, preview, production, and draft submit profiles', () => {
  const easPath = path.join(mobileRoot, 'eas.json');
  const eas = JSON.parse(fs.readFileSync(easPath, 'utf8'));
  assert.ok(eas.build.development);
  assert.ok(eas.build.preview);
  assert.ok(eas.build.production);
  assert.equal(eas.build.production.autoIncrement, true);
  assert.equal(eas.build.production.ios.buildConfiguration, 'Release');
  assert.equal(eas.build.production.android.buildType, 'app-bundle');
  assert.ok(eas.submit.production.ios);
  assert.equal(eas.submit.production.android.track, 'internal');
  assert.equal(eas.submit.production.android.releaseStatus, 'draft');
});

test('app.config.ts declares Launch v1.0 identity, privacy manifests, and blocks location/AD_ID', () => {
  const src = fs.readFileSync(path.join(mobileRoot, 'app.config.ts'), 'utf8');
  assert.match(src, /version:\s*'1\.0\.0'/);
  assert.match(src, /bundleIdentifier:\s*'com\.soberonly\.app'/);
  assert.match(src, /package:\s*'com\.soberonly\.app'/);
  assert.match(src, /ITSAppUsesNonExemptEncryption:\s*false/);
  assert.match(src, /NSPrivacyTracking:\s*false/);
  assert.match(src, /NSPrivacyAccessedAPICategoryUserDefaults/);
  assert.match(src, /NSPrivacyAccessedAPICategoryFileTimestamp/);
  assert.match(src, /NSPrivacyAccessedAPICategorySystemBootTime/);
  assert.match(src, /NSPrivacyAccessedAPICategoryDiskSpace/);
  assert.equal(/NSLocation\w+UsageDescription/.test(src), false);
  assert.equal(/NSUserTrackingUsageDescription/.test(src), false);
  assert.equal(/NSContactsUsageDescription/.test(src), false);
  assert.match(src, /android\.permission\.ACCESS_BACKGROUND_LOCATION/);
  assert.match(src, /android\.permission\.ACCESS_FINE_LOCATION/);
  assert.match(src, /android\.permission\.ACCESS_COARSE_LOCATION/);
  assert.match(src, /com\.google\.android\.gms\.permission\.AD_ID/);
  assert.equal(APP_STORES.live, false);
});

test('Universal Links, App Links association files, and .nojekyll are valid and ready for hosting', () => {
  const nojekyllPath = path.join(repoRoot, 'public/.nojekyll');
  assert.equal(fs.existsSync(nojekyllPath), true);

  const aasaPath = path.join(repoRoot, 'public/.well-known/apple-app-site-association');
  const aasa = JSON.parse(fs.readFileSync(aasaPath, 'utf8'));
  const detail = aasa.applinks.details[0];
  assert.deepEqual(detail.appIDs, ['REPLACE_WITH_APPLE_TEAM_ID.com.soberonly.app']);
  const paths = detail.components.map((c) => c['/']);
  assert.equal(paths.includes('/app'), true);
  assert.equal(paths.includes('/app/*'), true);
  assert.deepEqual(aasa.webcredentials.apps, ['REPLACE_WITH_APPLE_TEAM_ID.com.soberonly.app']);

  const assetlinksPath = path.join(repoRoot, 'public/.well-known/assetlinks.json');
  const assetlinks = JSON.parse(fs.readFileSync(assetlinksPath, 'utf8'));
  assert.equal(assetlinks[0].target.namespace, 'android_app');
  assert.equal(assetlinks[0].target.package_name, 'com.soberonly.app');
  assert.equal(
    assetlinks[0].relation.includes('delegate_permission/common.handle_all_urls'),
    true
  );
  assert.ok(assetlinks[0].target.sha256_cert_fingerprints.length === 1);
});

test('public/privacy.html includes required anchors, rules version, and passes house copy checks', () => {
  const html = fs.readFileSync(path.join(repoRoot, 'public/privacy.html'), 'utf8');
  assert.match(html, /id="privacy"/);
  assert.match(html, /id="guidelines"/);
  assert.match(html, /id="account-deletion"/);
  assert.ok(html.includes(RULES_VERSION));
  assert.equal(/[—–]/.test(html), false);
  assert.equal(/ - /.test(html), false);
  assert.equal(EMOJI_RE.test(html), false);
  assert.equal(VENDOR_RE.test(html), false);
});

test('STORE_LISTING_COPY.md obeys house copy rules and exact store character limits', () => {
  const md = fs.readFileSync(path.join(mobileRoot, 'docs/STORE_LISTING_COPY.md'), 'utf8');
  assert.equal(/[—–]/.test(md), false);
  assert.equal(/ - /.test(md), false);
  assert.equal(EMOJI_RE.test(md), false);
  assert.equal(VENDOR_RE.test(md), false);

  const iosName = extractSectionBlock(md, 'iOS App Name (max 30 chars)');
  const iosSubtitle = extractSectionBlock(md, 'iOS Subtitle (max 30 chars)');
  const iosPromo = extractSectionBlock(md, 'iOS Promotional Text (max 170 chars)');
  const iosKeywords = extractSectionBlock(md, 'iOS Keywords (max 100 chars, no spaces after commas)');
  const iosDesc = extractSectionBlock(md, 'iOS Full Description (max 4000 chars)');
  const androidTitle = extractSectionBlock(md, 'Android App Title (max 30 chars)');
  const androidShort = extractSectionBlock(md, 'Android Short Description (max 80 chars)');
  const androidDesc = extractSectionBlock(md, 'Android Full Description (max 4000 chars)');
  const androidNotes = extractSectionBlock(md, 'Android Release Notes (max 500 chars)');

  assert.ok(iosName.length > 0 && iosName.length <= 30, `iOS Name length ${iosName.length}`);
  assert.ok(iosSubtitle.length > 0 && iosSubtitle.length <= 30, `iOS Subtitle length ${iosSubtitle.length}`);
  assert.ok(iosPromo.length > 0 && iosPromo.length <= 170, `iOS Promo length ${iosPromo.length}`);
  assert.ok(iosKeywords.length > 0 && iosKeywords.length <= 100, `iOS Keywords length ${iosKeywords.length}`);
  assert.equal(/,\s/.test(iosKeywords), false, 'iOS Keywords must not have spaces after commas');
  assert.ok(iosDesc.length > 0 && iosDesc.length <= 4000, `iOS Desc length ${iosDesc.length}`);
  assert.ok(androidTitle.length > 0 && androidTitle.length <= 30, `Android Title length ${androidTitle.length}`);
  assert.ok(androidShort.length > 0 && androidShort.length <= 80, `Android Short length ${androidShort.length}`);
  assert.ok(androidDesc.length > 0 && androidDesc.length <= 4000, `Android Desc length ${androidDesc.length}`);
  assert.ok(androidNotes.length > 0 && androidNotes.length <= 500, `Android Notes length ${androidNotes.length}`);
});

test('mobile-eas.yml workflow configures CI checks and one-tap EAS cloud builds', () => {
  const wfPath = path.join(repoRoot, '.github/workflows/mobile-eas.yml');
  assert.equal(fs.existsSync(wfPath), true);
  const wf = fs.readFileSync(wfPath, 'utf8');
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /testflight-and-android-preview/);
  assert.match(wf, /ios-testflight/);
  assert.match(wf, /android-preview/);
  assert.match(wf, /EXPO_TOKEN/);
  assert.match(wf, /EAS_PROJECT_ID/);
  assert.match(wf, /expo\/expo-github-action@v8/);
  assert.match(wf, /npx tsc --noEmit/);
  assert.match(wf, /npm test/);
  assert.match(wf, /npm run test:guardrails/);
  assert.match(wf, /npm run build/);
});
