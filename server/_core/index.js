import "dotenv/config";
import * as dotenv from "dotenv";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Carregar .env
dotenv.config({ path: resolve(process.cwd(), '.env.local') });

import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import path from "path";
import fs from "fs";

// Configuração para servir arquivos estáticos do frontend (produção)
function serveStatic(app: express.Application) {
  const distPath = path.resolve(__dirname, "../../dist/public");
  
  // Verificar se a pasta dist existe
  if (fs.existsSync(distPath)) {
    console.log(`📁 Servindo arquivos estáticos de: ${distPath}`);
    app.use(express.static(distPath));
    
    // Para rotas não encontradas na API, servir o index.html
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api/trpc') && !req.path.startsWith('/api/oauth')) {
        const indexPath = path.join(distPath, 'index.html');
        if (fs.existsSync(indexPath)) {
          res.sendFile(indexPath);
        } else {
          res.status(404).send('Arquivo não encontrado');
        }
      }
    });
  } else {
    console.error(`❌ Pasta dist não encontrada em: ${distPath}`);
  }
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  
  // Servir arquivos estáticos do frontend (produção)
  serveStatic(app);

  const PORT = parseInt(process.env.PORT || "3000");
  
  server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}/`);
    console.log(`📁 NODE_ENV: ${process.env.NODE_ENV}`);
  });
}

startServer().catch(console.error);