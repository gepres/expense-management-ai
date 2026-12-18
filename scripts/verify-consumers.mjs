import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const {name,version}=json(resolve(root,'package.json'));
const archive = 'vendor/gastos-expense-ai-'+version+'.tgz';
let previous;
for (const repo of ['gastos-backend','gastos-firebase-functions']) {
  const file = name => resolve(root,'..',repo,name);
  const dep=json(file('package.json')).dependencies[name];
  const lock=json(file('package-lock.json')).packages['node_modules/'+name];
  const bytes=readFileSync(file(archive));
  const hash=createHash('sha256').update(bytes).digest('hex');
  const integrity='sha512-'+createHash('sha512').update(bytes).digest('base64');
  if(dep!=='file:'+archive || lock.version!==version || lock.integrity!==integrity || (previous && previous!==hash)) {
    throw new Error('Revisa paquete, versión y lockfile de '+repo);
  }
  previous=hash;
  console.log(repo,version,hash);
}
