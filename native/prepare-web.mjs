import { mkdir, readFile, copyFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {installProCustomization} from './pro-customization-hooks.mjs';

const nativeDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryDirectory = resolve(nativeDirectory, '..');
const webDirectory = resolve(nativeDirectory, 'www');
const documents = ['index.html', 'legal.html'];
const files = [...documents, 'app-platform.js', 'app-intro.js', 'app-feedback.js', 'pro-config.js', 'app-pro.js'];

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
// Pro files are included only in explicitly selected tester bundles.
const proFiles = ['dining-sources.js', 'dining-evidence.js', 'pantry-input.js', 'pro-curated-recipes.js', 'pro-preview.js', 'pro-membership.js', 'pro-happy-hour.webp', 'pro-cook-at-home.webp'];
await rm(resolve(webDirectory, 'pro-preview.html'), { force: true });
for (const name of proFiles) await rm(resolve(webDirectory, name), { force: true });
for (const name of ['app-pro-customize.js','app-pro-customize.css','pro-billing.js','pro-purchase-model.js']) await rm(resolve(webDirectory,name),{force:true});
if (process.env.TR_PRO_PILOT === '1') {
  for (const name of ['app-pro-customize.js','app-pro-customize.css']) await copyFile(resolve(repositoryDirectory,name),resolve(webDirectory,name));
  for (const name of proFiles) await copyFile(resolve(nativeDirectory, name), resolve(webDirectory, name));
  const target = resolve(webDirectory, 'index.html');
  const html = await readFile(target, 'utf8');
  await copyFile(resolve(repositoryDirectory,'pro-purchase-model.js'),resolve(webDirectory,'pro-purchase-model.js'));
  // Billing is never enabled by the ordinary pilot workflow. Explicitly configured
  // store keys are public SDK keys, not server or webhook secrets.
  const billingEnabled = process.env.TR_PRO_BILLING_READY === '1';
  const iosPublicKey = process.env.TR_PRO_IOS_PUBLIC_KEY || '';
  const androidPublicKey = process.env.TR_PRO_ANDROID_PUBLIC_KEY || '';
  if (billingEnabled && ((!iosPublicKey && !androidPublicKey) || (iosPublicKey && !/^appl_[A-Za-z0-9]+$/.test(iosPublicKey)) || (androidPublicKey && !/^goog_[A-Za-z0-9]+$/.test(androidPublicKey)))) throw new Error('Configure approved public store SDK keys first.');
  if (billingEnabled) {
    const {build: bundlePro}=await import('esbuild');
    await bundlePro({entryPoints:[resolve(nativeDirectory,'pro-billing.mjs')],bundle:true,format:'iife',platform:'browser',outfile:resolve(webDirectory,'pro-billing.js')});
  }
  const config={showEntry:true,purchasesEnabled:billingEnabled,billingEnabled,offering:'tablerec_pro',iosPublicKey:billingEnabled?iosPublicKey:'',androidPublicKey:billingEnabled?androidPublicKey:'',features:{customization:true},publicStylesEnabled:false};
  const entry = '<script src="dining-sources.js"></script><script src="dining-evidence.js"></script><script src="pantry-input.js"></script><script src="pro-curated-recipes.js"></script><script>window.TableRecProConfig=Object.freeze('+JSON.stringify(config)+');</script><script src="app-pro-customize.js"></script><script src="pro-purchase-model.js"></script>'+(billingEnabled?'<script src="pro-billing.js"></script>':'')+'<script src="pro-membership.js"></script><script src="pro-preview.js"></script>';
  const flagged = html.replace('<script src="pro-config.js"></script>','').replace('<script src="app-pro.js"></script>','').replace('<head>', '<head>\n<script>window.tableRecProPreviewEnabled=true;</script>');
  if (!html.includes('</body>')) throw new Error('Cannot install Pro tester entry.');
  await writeFile(target, installProCustomization(flagged).replace('</body>', () => entry + '\n</body>'));
}
console.log('TableRec web bundle prepared in native/www.');

if (process.env.TR_PRO_PILOT !== '1') {
  // Bundle the pinned native subscription SDK; it stays inactive until configured.
  const { build: bundlePro } = await import('esbuild');
  await bundlePro({entryPoints:[resolve(nativeDirectory,'pro-billing.mjs')],bundle:true,format:'iife',platform:'browser',outfile:resolve(webDirectory,'pro-billing.js')});
  const proTarget=resolve(webDirectory,'index.html');
  await writeFile(proTarget,(await readFile(proTarget,'utf8')).replace('<script src="app-pro.js"></script>','<script src="pro-billing.js"></script>\n<script src="app-pro.js"></script>'));
  
}

