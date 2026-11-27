import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const target = join(project, 'ios', 'App', 'App');
const bundled = join(target, 'public');
const html = readFileSync(join(bundled, 'index.html'), 'utf8');
const config = JSON.parse(readFileSync(join(target, 'capacitor.config.json'), 'utf8'));
const xcode = readFileSync(join(target, '../App.xcodeproj/project.pbxproj'), 'utf8');
const bridge = readFileSync(join(target, 'YuyiViewController.swift'), 'utf8');
const storyboard = readFileSync(join(target, 'Base.lproj', 'Main.storyboard'), 'utf8');
const icon = readFileSync(join(target, 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'));

assert.equal(config.webDir, 'www');
assert.equal(config.server?.url, undefined);
assert.equal(config.appName, '语隅');
assert.match(xcode, /YuyiSpeechPlugin\.swift in Sources/);
assert.match(xcode, /YuyiViewController\.swift in Sources/);
assert.equal([...xcode.matchAll(/IPHONEOS_DEPLOYMENT_TARGET = (\d+\.\d+);/g)].every(([, version]) => Number(version) >= 16), true);
assert.match(bridge, /registerPluginInstance\(YuyiSpeechPlugin\(\)\)/);
assert.match(storyboard, /customClass="YuyiViewController"/);
assert.match(html, /data-dictionary-count="[1-9]\d+"/);
assert.match(html, /YuyiSpeech/);
assert.match(html, /data-usage-dictionary="tatoeba"/);
assert.doesNotMatch(html, /initAiChat|id="open-ai-chat"|\/api\/ai\/ask/);
assert.doesNotMatch(html, /data-pronunciation-engine="bundled"|navigator\.serviceWorker\.register|rel="manifest"/);
assert.equal(readdirSync(join(bundled, 'dictionary')).filter(file => /^(en|zh)-\d+\.json$/.test(file)).length, 512);
assert.equal(readdirSync(join(bundled, 'usage')).filter(file => /^(en|zh)-\d+\.json$/.test(file)).length, 128);
const usage = JSON.parse(readFileSync(join(bundled, 'usage', 'SUMMARY.json'), 'utf8'));
assert(usage.en > 10000 && usage.zh > 5000 && usage.sentencePairs > 10000);
for (const file of ['pronunciation', 'sw.js', 'app.webmanifest']) {
  assert.equal(existsSync(join(bundled, file)), false, `Unexpected browser-only asset: ${file}`);
}
assert.equal(icon.readUInt32BE(16), 1024, 'App icon width');
assert.equal(icon.readUInt32BE(20), 1024, 'App icon height');
assert.equal(icon[25], 2, 'App icon should use RGB without an alpha channel');
console.log('Verified native project wiring, bundled dictionaries and examples, native speech selection, and the App Store icon.');
