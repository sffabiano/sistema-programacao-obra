import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer } from "http";
import * as trpcExpress from "@trpc/server/adapters/express";

import { appRouter } from "./server/routers/index.js";
import { createContext } from "./server/_core/context.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// tRPC backend real
app.use(
  "/api/trpc",
  trpcExpress.createExpressMiddleware({
    router: appRouter,
    createContext,
  })
);

// Frontend buildado
const distPath = path.join(__dirname, "dist/public");

app.use(express.static(distPath));

// Fallback React SPA
app.get("*", (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

server.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
});