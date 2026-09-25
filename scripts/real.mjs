#!/usr/bin/env node
// `npm run real`: sobe a ponte (scripts/real-bridge.mjs) e o painel sem mock
// (http://localhost:4201) apontando para ela. Ctrl+C encerra os dois.
// Somente leitura por padrão; `REAL_WRITES=1 npm run real` libera escrita (produção!).
import { spawn } from 'node:child_process';

const procs = [
  spawn(process.execPath, ['scripts/real-bridge.mjs'], { stdio: 'inherit', env: process.env }),
  spawn('npx', ['ng', 'serve', '--configuration', 'real', '--proxy-config', 'proxy.bridge.conf.json', '--port', '4201'], {
    stdio: 'inherit',
    env: process.env,
  }),
];

let exiting = false;
function stop(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const p of procs) if (p.exitCode === null) p.kill('SIGTERM');
  process.exit(code);
}
for (const p of procs) p.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
