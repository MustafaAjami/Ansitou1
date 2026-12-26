import { cp, mkdir } from 'node:fs/promises';

const out = new URL('../www/', import.meta.url);
await mkdir(out, { recursive: true });
await cp(new URL('../index.html', import.meta.url), new URL('index.html', out));
await cp(new URL('../src/', import.meta.url), new URL('src/', out), { recursive: true });
console.log('Web assets copied to www/');
