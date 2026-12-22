/* Generate from the approved, embedded TR artwork; no new logo, no network. */
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url)),native=resolve(here,'..');
const require=createRequire(import.meta.url);
let sharp;try{sharp=require(resolve(native,'build/branding-tools/node_modules/sharp'));}catch{sharp=require('sharp');}
const variants=[['sage','AppIconSage','#819987'],['espresso','AppIconEspresso','#986c50'],['midnight','AppIconMidnight','#697f9d']];
const platform=process.argv[2];
if(!['ios','android','preview'].includes(platform))throw Error('Use ios, android, or preview');
if(platform!=='preview'&&process.env.TR_ENABLE_PRO_DEVICE_ICONS!=='1')throw Error('Explicit tester-only icon preparation required');
const html=await readFile(process.env.TR_ICON_SOURCE||resolve(native,'../index.html'),'utf8');
function extract(name){const match=html.match(new RegExp('--tr-'+name+':url\\("data:image/webp;base64,([A-Za-z0-9+/=]+)"\\)'));if(!match)throw Error('Approved asset missing: '+name);return Buffer.from(match[1],'base64');}
const mark=await sharp(extract('mark')).resize(1024,1024).png().toBuffer();
const preview=resolve(process.env.TR_ICON_PREVIEW||resolve(native,'www/pro-icons'));
await mkdir(preview,{recursive:true});
await sharp(extract('icon')).resize(160,160).png().toFile(resolve(preview,'classic.png'));
const write=async(path,data)=>{await mkdir(dirname(path),{recursive:true});await writeFile(path,data);};
for(const [id,set,color] of variants){
 const full=await sharp({create:{width:1024,height:1024,channels:3,background:color}}).composite([{input:mark,left:0,top:0}]).removeAlpha().png().toBuffer();
 const metadata=await sharp(full).metadata();if(metadata.hasAlpha||metadata.width!==1024||metadata.height!==1024)throw Error('Invalid icon');
 await sharp(full).resize(160,160).png().toFile(resolve(preview,id+'.png'));
 if(platform==='ios'){
  const dir=resolve(native,'ios/App/App/Assets.xcassets',set+'.appiconset');
  await write(resolve(dir,'Icon.png'),full);
  await write(resolve(dir,'Contents.json'),JSON.stringify({images:[{filename:'Icon.png',idiom:'universal',platform:'ios',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));
 }
 if(platform==='android'){
  const res=resolve(native,'android/app/src/main/res');
  for(const [density,size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]])
   await write(resolve(res,'mipmap-'+density,'tr_pro_'+id+'.png'),await sharp(full).resize(size,size).png().toBuffer());
  // Independent adaptive foreground uses the same safe center as the approved icon.
  const center=await sharp(extract('mark')).resize(640,640).png().toBuffer();
  const foreground=await sharp({create:{width:1024,height:1024,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:center,left:192,top:192}]).png().toBuffer();
  await write(resolve(res,'drawable-nodpi/tr_pro_fg.png'),foreground);
  await write(resolve(res,'values/tr_pro_'+id+'.xml'),'<resources><color name="tr_pro_'+id+'_bg">'+color+'</color></resources>');
  await write(resolve(res,'mipmap-anydpi-v26/tr_pro_'+id+'.xml'),'<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/tr_pro_'+id+'_bg"/><foreground android:drawable="@drawable/tr_pro_fg"/></adaptive-icon>');
 }
}
if(platform!=='preview'){
 execFileSync(platform==='ios'?'ruby':'python3',[resolve(here,platform==='ios'?'install-ios.rb':'install-android.py')],{cwd:native,stdio:'inherit'});
 const publicDir=resolve(native,platform==='ios'?'ios/App/App/public/pro-icons':'android/app/src/main/assets/public/pro-icons');
 await mkdir(publicDir,{recursive:true});for(const id of ['classic',...variants.map(x=>x[0])])await copyFile(resolve(preview,id+'.png'),resolve(publicDir,id+'.png'));
}
console.log('TableRec icon assets prepared: '+platform+' (feature flags unchanged)');
