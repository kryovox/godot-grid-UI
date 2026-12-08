import {mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
await mkdir(new URL('public/fonts/',import.meta.url),{recursive:true});
for(const name of ['GolosText','JetBrainsMono_Regular'])await copyFile(`${root}thirdparty/fonts/${name}.woff2`,new URL(`public/fonts/${name}.woff2`,import.meta.url));
await copyFile(`${root}editor/themes/grid/palette.json`,new URL('public/palette.json',import.meta.url));
