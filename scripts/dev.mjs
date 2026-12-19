import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const children = [];
let shuttingDown = false;

function startService(name, args) {
  const command = isWin ? 'cmd.exe' : 'npm';
  const commandArgs = isWin ? ['/d', '/c', 'npm', ...args] : args;

  const child = spawn(command, commandArgs, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });

  const prefix = `[${name}] `;
  child.stdout?.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (i === lines.length - 1 && lines[i] === '') continue;
      process.stdout.write(`${prefix}${lines[i]}\n`);
    }
  });

  child.stderr?.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (i === lines.length - 1 && lines[i] === '') continue;
      process.stderr.write(`${prefix}${lines[i]}\n`);
    }
  });

  child.on('exit', (code, signal) => {
    if (!shuttingDown) {
      shuttingDown = true;
      console.error(
        `[AGFMS] ${name} exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'none'}). Stopping remaining services.`
      );
      stopAll(code ?? 1);
    }
  });

  children.push(child);
  return child;
}

function stopAll(exitCode = 0) {
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed && child.exitCode === null) {
      if (isWin && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          stdio: 'ignore',
        });
      } else {
        child.kill('SIGTERM');
      }
    }
  }
  setTimeout(() => process.exit(exitCode), 350);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

console.log(
  '[AGFMS] Starting Backend (http://localhost:4000) and Frontend (http://localhost:5173)...'
);
startService('BACKEND', ['--workspace=backend', 'run', 'dev']);
startService('FRONTEND', ['--workspace=frontend', 'run', 'dev']);
