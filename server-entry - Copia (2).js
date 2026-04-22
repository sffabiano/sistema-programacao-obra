import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import { existsSync } from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("🚀 Iniciando aplicação...");
console.log("📦 NODE_ENV:", process.env.NODE_ENV);
console.log("📁 Diretório atual:", __dirname);

const serverPath = path.join(__dirname, "server/_core/index.ts");

if (!existsSync(serverPath)) {
  console.error("❌ Arquivo não encontrado:", serverPath);
  process.exit(1);
}

console.log("✅ Arquivo encontrado:", serverPath);
console.log("🚀 Iniciando backend principal...");

const child = spawn("npx", ["tsx", serverPath], {
  stdio: "inherit",
  shell: true,
  cwd: __dirname,
  env: process.env,
});

child.on("close", (code) => {
  console.log(`Servidor finalizado com código: ${code}`);
  process.exit(code || 0);
});

child.on("error", (error) => {
  console.error("❌ Erro ao iniciar servidor:", error);
  process.exit(1);
});