// index.js - Arquivo de entrada para a Hostinger
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🚀 Iniciando servidor...');
console.log('📦 NODE_ENV:', process.env.NODE_ENV);
console.log('🔌 PORT:', process.env.PORT);

const server = spawn('node', ['--loader', 'tsx', 'server/_core/index.ts'], {
  stdio: 'inherit',
  cwd: __dirname,
  shell: true,
  env: process.env
});

server.on('close', (code) => {
  console.log(`Servidor finalizado com código: ${code}`);
  process.exit(code);
});