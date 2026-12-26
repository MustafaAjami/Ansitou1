import { chmod, readdir } from 'node:fs/promises';
import path from 'node:path';

const paths = [
  'www',
  'android/app/build',
  'android/build',
  'node_modules',
  'android/app/src/main/assets/public',
  'android/capacitor-cordova-android-plugins'
];

async function unlock(target) {
  let entries;
  try { entries = await readdir(target, { withFileTypes: true }); }
  catch { return; }
  await chmod(target, 0o777);
  for (const entry of entries) {
    const child = path.join(target, entry.name);
    if (entry.isDirectory()) await unlock(child);
    else await chmod(child, 0o666);
  }
}

for (const target of paths) await unlock(target);
