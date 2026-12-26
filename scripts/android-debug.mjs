import { access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve('android');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk');
process.env.ANDROID_HOME = sdk;
process.env.ANDROID_SDK_ROOT = sdk;
const candidates = [
  process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin', 'java.exe'),
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Android', 'Android Studio', 'jbr', 'bin', 'java.exe'),
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Android', 'Android Studio1', 'jbr', 'bin', 'java.exe')
].filter(Boolean);

let java = 'java';
for (const candidate of candidates) {
  try { await access(candidate); java = candidate; break; } catch {}
}

let gradleRoot = root;
let drive = null;
if (process.platform === 'win32') {
  drive = 'Z:';
  const mapped = spawnSync('subst', [drive, path.resolve('.')], { encoding: 'utf8' });
  if (mapped.status !== 0) {
    console.error('Could not create temporary short drive Z: for Gradle.');
    process.exit(mapped.status ?? 1);
  }
  gradleRoot = path.join(drive + path.sep, 'android');
}

const result = spawnSync(java, [
  '-classpath', path.join('gradle', 'wrapper', 'gradle-wrapper.jar'),
  'org.gradle.wrapper.GradleWrapperMain',
  'assembleDebug'
], { cwd: gradleRoot, stdio: 'inherit', shell: false });

if (drive) spawnSync('subst', [drive, '/D'], { stdio: 'ignore' });

if (result.error) throw result.error;
process.exit(result.status ?? 1);
