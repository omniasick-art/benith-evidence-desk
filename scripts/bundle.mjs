import {readFile,writeFile,mkdir} from 'node:fs/promises';
const order=['data','market','showroom','ui','og','server','worker'];
let output='// BENITH Evidence Room — new clean contest module. No legacy source or secret.\n';
for(const name of order){let code=await readFile(new URL('../src/'+name+'.mjs',import.meta.url),'utf8');
 code=code.replace(/^import .*?;$/gm,'').replace(/^export (?!default )/gm,'');
 output+='\n// '+name+'\n'+code;
}
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});
await writeFile(new URL('../dist/worker.mjs',import.meta.url),output);
console.log('dist/worker.mjs generated');
