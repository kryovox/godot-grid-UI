import {mkdir,copyFile,cp,readdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
await mkdir(new URL('public/fonts/',import.meta.url),{recursive:true});
for(const name of ['GolosText','JetBrainsMono_Regular'])await copyFile(`${root}thirdparty/fonts/${name}.woff2`,new URL(`public/fonts/${name}.woff2`,import.meta.url));
await copyFile(`${root}editor/themes/grid/palette.json`,new URL('public/palette.json',import.meta.url));
const notices=new URL('public/third-party/',import.meta.url);await mkdir(notices,{recursive:true});
for(const name of ['LICENSE-Golos-Text.txt','LICENSE.JetBrainsMono.txt'])await copyFile(`${root}thirdparty/fonts/${name}`,new URL(name,notices));
const modules=new URL('node_modules/',import.meta.url);
const packages=[];
for(const entry of await readdir(modules,{withFileTypes:true})){
  if(entry.name.startsWith('.'))continue;
  if(entry.name.startsWith('@')){for(const child of await readdir(new URL(entry.name+'/',modules)))packages.push(entry.name+'/'+child);}
  else packages.push(entry.name);
}
const lines=['Grid Studio third-party notices','Fonts: Golos Text and JetBrains Mono (SIL OFL 1.1).',
  'noVNC 1.7.0: https://github.com/novnc/noVNC/tree/v1.7.0',
  'Unmodified noVNC sources and licenses: ./noVNC-1.7.0/',''];
for(const name of packages){
  const dir=new URL(name+'/',modules);
  for(const file of await readdir(dir))if(/^(licen[cs]e|notice|copyright)(\.|$)/i.test(file)){
    try{lines.push(`\n--- ${name}/${file} ---\n`,await readFile(new URL(file,dir),'utf8'));}catch{}
  }
}
await writeFile(new URL('NOTICES.txt',notices),lines.join('\n'));
await cp(new URL('@novnc/novnc/',modules),new URL('noVNC-1.7.0/',notices),{recursive:true});
