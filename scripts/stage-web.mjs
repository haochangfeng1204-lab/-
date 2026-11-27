import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const source = realpathSync(resolve(process.argv[2] ?? join(project, '../yuyi-site/dist')));
const web = join(project, 'www');
const native = join(project, 'ios', 'App', 'App');
const nativeWeb = join(native, 'public');
const config = JSON.parse(readFileSync(join(project, 'capacitor.config.json'), 'utf8'));
const localTrees = ['dictionary', 'icons', 'slang', 'translator', 'usage'];

if (config.webDir !== 'www' || config.server?.url) {
  throw new Error('The iPhone preview requires locally bundled assets.');
}
if ([web, nativeWeb].some(folder => source === folder || source.startsWith(folder + sep))) {
  throw new Error('Use the original site dist folder as the staging source.');
}

for (const tree of localTrees) {
  if (!lstatSync(join(source, tree)).isDirectory()) throw new Error(`Missing site assets: ${tree}`);
}

const html = readFileSync(join(source, 'index.html'), 'utf8')
  .replace(/\sdata-pronunciation-engine="bundled"/g, '')
  .replace(/<link\b[^>]*\brel="manifest"[^>]*>/gi, '')
  .replace(/<script>([\s\S]*?)<\/script>/gi, (block, script) =>
    script.includes("navigator.serviceWorker.register('./sw.js')") && script.includes("'install-app'") ? '' : block
  );
if (!html.includes('YuyiSpeech') || !html.includes('data-dictionary-count=') || !html.includes('data-usage-dictionary="tatoeba"') ||
    /navigator\.serviceWorker\.register|id="open-ai-chat"|\/api\/ai\/ask/.test(html)) {
  throw new Error('The site dist does not contain the expected native speech and offline dictionary integration.');
}

function resetOutput(folder, expectedParent, expectedName) {
  const parent = realpathSync(expectedParent);
  if (dirname(folder) !== parent || basename(folder) !== expectedName) {
    throw new Error(`Unexpected build output path: ${folder}`);
  }
  if (existsSync(folder)) {
    if (!lstatSync(folder).isDirectory() || realpathSync(folder) !== folder) {
      throw new Error(`Refusing to overwrite a redirected output folder: ${folder}`);
    }
    rmSync(folder, { recursive: true });
  }
  mkdirSync(folder);
}

resetOutput(web, project, 'www');
for (const tree of localTrees) {
  cpSync(join(source, tree), join(web, tree), { recursive: true });
}
writeFileSync(join(web, 'index.html'), html);

resetOutput(nativeWeb, native, 'public');
cpSync(web, nativeWeb, { recursive: true });
writeFileSync(join(native, 'capacitor.config.json'), `${JSON.stringify(config, null, 2)}\n`);
writeFileSync(
  join(native, 'config.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<widget version="1.0.0" xmlns="http://www.w3.org/ns/widgets" xmlns:cdv="http://cordova.apache.org/ns/1.0"/>\n'
);
console.log(`Staged the iPhone web bundle in ${nativeWeb}`);
