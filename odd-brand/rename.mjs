import {readFileSync, writeFileSync, existsSync, mkdirSync, lstatSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const source=dirname(fileURLToPath(import.meta.url));
const mode=process.argv[2];
const changes=new Map();
if (!existsSync("app/pocket.css") || !existsSync("app/layout.tsx") || !existsSync("package.json"))
 throw Error("Open PowerShell in the project folder that contains app and package.json.");
if (source===process.cwd()) throw Error("Keep the odd-brand subfolder intact.");
const files=`app/discover/page.tsx app/discover/Sleeve.tsx app/tutorial/page.tsx app/Landing.tsx app/api/cover/image.tsx app/layout.tsx app/artist/page.tsx app/shared/Pocket.tsx app/shared/useInbox.ts app/shared/Login.tsx app/shared/Reel.tsx app/shared/Editor.tsx app/admin/page.tsx app/listen/page.tsx app/audio.ts lib/auth.ts lib/completion.mjs public/credits.txt public/sounds/keys/sources.txt public/sounds/kits/sources.txt public/sounds/lead/sources.txt app/pocket.css app/phone.css`.split(' ');
for (const file of files){
 if(!existsSync(file)){console.warn("Skipping absent file",file);continue}
 if(!lstatSync(file).isFile())throw Error("Expected regular file: "+file);
 const before=readFileSync(file,'utf8');
 let after=before.replace(/Stranger ?Sounds/gi,m=>m===m.toUpperCase()?'ODDBAND':m===m.toLowerCase()?'oddband':'Oddband');
 if(file.endsWith('pocket.css')&&!after.includes('Oddband Roboto')){
  if(!/--round:\s*Nunito[^;]*;/.test(after))throw Error("Custom typography detected. No files changed.");
  const faces=[['400','Regular'],['700','Bold']].map(([weight,name])=>`@font-face {
  font-family: "Oddband Roboto";
  src: url("/pocket/Roboto_${weight}${name}.ttf") format("truetype");
  font-weight: ${weight};
  font-display: swap;
}
`).join('');
  after=faces.replaceAll('\n',before.includes('\r\n')?'\r\n':'\n')+after.replace(/--round:\s*Nunito[^;]*;/,'--round: "Oddband Roboto", Arial, sans-serif;')
    .replace('600 15px/1.45 var(--round)','400 15px/1.45 var(--round)')
    .replace('letter-spacing: -0.055em;', 'letter-spacing: -0.035em;')
    .replace('letter-spacing: -1.1px;', 'letter-spacing: -0.6px;');
 }
 if(file.endsWith('.css')) after=after.replace(/(font(?:-weight)?:\s*)(?:750|800|850|900|950|1000)(?=;|\s)/g,'$1'+'700');
 if(after!==before)changes.set(file,Buffer.from(after));
}
for(const name of ['Roboto_400Regular.ttf','Roboto_700Bold.ttf','roboto-license.txt']){
 const file='public/pocket/'+name, data=readFileSync(resolve(source,file));
 if(!existsSync(file)||!readFileSync(file).equals(data))changes.set(file,data);
}
if(!changes.size){console.log("Already up to date.");process.exit(0)}
console.log([...changes.keys()].join('\n'));
if(mode!=='--apply'){console.log('Preview only. Run again with --apply to install.');process.exit(0)}
const backup=resolve('..','Oddband-before-'+Date.now());
for (const [file] of changes) if(existsSync(file)){
 const out=resolve(backup,file);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,readFileSync(file),{flag:'wx'});
}
console.log('Original files saved in',backup);
for(const [file,data] of changes){mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data)}
console.log('Oddband branding installed. Restart the dev server.');
