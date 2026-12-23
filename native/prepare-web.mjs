import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { installProCustomization } from './pro-customization-hooks.mjs';
import { installShop } from './shop-hooks.mjs';
import { installBusiness } from './business-hooks.mjs';

const nativeDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryDirectory = resolve(nativeDirectory, '..');
const webDirectory = resolve(nativeDirectory, 'www');
const documents = ['index.html', 'legal.html'];
const files = [...documents, 'app-platform.js', 'app-intro.js', 'app-feedback.js', 'pro-config.js', 'app-pro.js', 'app-pro-features.js', 'app-pro-customize.js', 'app-pro-perks.js', 'app-pro-customize.css', 'app-shop.js', 'app-shop.css', 'shop-config.js', 'pro-purchase-model.js'];

// Check both source files before changing the generated bundle.
for (const file of documents) {
  const source = resolve(repositoryDirectory, file);
  const html = await readFile(source, 'utf8');
  if (!/<html\b/i.test(html) || !/<head\b/i.test(html) || !/<body\b/i.test(html) || !/<\/html>/i.test(html)) {
    throw new Error('Missing or incomplete web document: ' + file);
  }
}

await mkdir(webDirectory, { recursive: true });
for (const file of files) {
  await copyFile(resolve(repositoryDirectory, file), resolve(webDirectory, file));
  console.log('Bundled ' + file);
}
await copyFile(resolve(nativeDirectory,'pantry-input.js'),resolve(webDirectory,'pantry-input.js'));
await mkdir(resolve(webDirectory,'merch/assets'),{recursive:true});
for(const slug of ['classic-wordmark','matchbook','trust-your-detours','one-more-bite'])await copyFile(resolve(repositoryDirectory,'merch/assets',slug+'.jpg'),resolve(webDirectory,'merch/assets',slug+'.jpg'));
// Stamp the actual store identity into the bundled page, before app-intro loads.
// The signed iOS workflow already supplies TR_VERSION and TR_BUILD_NUMBER.
let build;
if (process.env.TR_VERSION && process.env.TR_BUILD_NUMBER) {
  build = {platform:'iOS', version:process.env.TR_VERSION, number:process.env.TR_BUILD_NUMBER};
} else if (process.env.TR_BUILD_PLATFORM === 'Android') {
  const gradle = await readFile(resolve(nativeDirectory, 'android/app/build.gradle'), 'utf8');
  const version = gradle.match(/versionName\s+"([^"]+)"/)?.[1];
  const number = process.env.GITHUB_RUN_NUMBER
    ? String(1000 + Number(process.env.GITHUB_RUN_NUMBER))
    : gradle.match(/versionCode\s+(\d+)/)?.[1];
  if (!version || !number) throw new Error('Android build identity is missing.');
  build = {platform:'Android', version, number};
}
if (build) {
  if (!/^[0-9.]+$/.test(build.version) || !/^[0-9.]+$/.test(build.number)) throw new Error('Invalid store version/build.');
  const target = resolve(webDirectory, 'index.html');
  const html = await readFile(target, 'utf8');
  await writeFile(target, html.replace('<head>', '<head>\n<script>window.tableRecBuild=' + JSON.stringify(build) + ';</script>'));
}
console.log('TableRec web bundle prepared in native/www.');

// Bundle the pinned native subscription SDK; it stays inactive until configured.
const { build: bundlePro } = await import('esbuild');
await bundlePro({entryPoints:[resolve(nativeDirectory,'pro-billing.mjs')],bundle:true,format:'iife',platform:'browser',outfile:resolve(webDirectory,'pro-billing.js')});
const proTarget=resolve(webDirectory,'index.html');
await writeFile(proTarget,(await readFile(proTarget,'utf8')).replace('<script src="app-pro.js"></script>','<script src="pro-purchase-model.js"></script>\n<script src="pro-billing.js"></script>\n<script src="pantry-input.js"></script>\n<script src="app-pro-features.js"></script>\n<script src="app-pro.js"></script>'));


await writeFile(proTarget,installShop(installProCustomization(await readFile(proTarget,'utf8'))));

// Business is not included in ordinary native builds. Require an explicitly prepared
// staging source (never silently replace the app backend or ship an experimental build).
if(process.env.TR_BUSINESS_STAGING==='1'){
  if(process.env.CI==='true'||process.env.GITHUB_ACTIONS==='true')throw Error('Business staging bundle must be prepared locally until the test distribution gate is implemented.');
  const html=installBusiness(await readFile(proTarget,'utf8'),{enabled:true});
  await mkdir(resolve(webDirectory,'business'),{recursive:true});
  for(const file of ['registration.js','storefront-client.js'])await copyFile(resolve(repositoryDirectory,'business',file),resolve(webDirectory,'business',file));
  for(const file of ['app-business.js','app-business.css'])await copyFile(resolve(repositoryDirectory,file),resolve(webDirectory,file));
  await writeFile(proTarget,html);
}
