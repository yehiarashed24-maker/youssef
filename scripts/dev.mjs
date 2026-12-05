import { spawn } from 'node:child_process';

const server = spawn(process.execPath, ['server.js'], { stdio: 'inherit' });
const vite = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['vite'],
  { stdio: 'inherit' }
);

function shutdown(code = 0) {
  try { server.kill('SIGTERM'); } catch {}
  try { vite.kill('SIGTERM'); } catch {}
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
server.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});
vite.on('exit', (code) => shutdown(code || 0));
