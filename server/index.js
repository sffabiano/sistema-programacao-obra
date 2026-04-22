// server/index.js - Arquivo de entrada alternativo
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🚀 Iniciando servidor via fallback...');

// Executa o servidor TypeScript com tsx
const server = spawn('npx', ['tsx', join(__dirname, '_core/index.ts')], {
  stdio: 'inherit',
  cwd: __dirname,
  shell: true
});

server.on('close', (code) => {
  console.log(`Servidor finalizado com código ${code}`);
  process.exit(code);
});

server.on('error', (err) => {
  console.error('Erro ao iniciar servidor:', err);
  process.exit(1);
});