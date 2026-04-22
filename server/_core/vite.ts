import express, { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// PROJECT_ROOT calculation:
// In development: __dirname = server/_core, so go up 2 levels
// After esbuild: __dirname = dist (bundled), so go up 1 level
// We detect by checking if dist exists at different levels
function getProjectRoot(): string {
  // Try: __dirname/../../ (development)
  const devRoot = path.resolve(__dirname, "../..");
  if (fs.existsSync(path.join(devRoot, "package.json"))) {
    return devRoot;
  }
  
  // Try: __dirname/../ (after esbuild bundling)
  const prodRoot = path.resolve(__dirname, "..");
  if (fs.existsSync(path.join(prodRoot, "package.json"))) {
    return prodRoot;
  }
  
  // Fallback: current working directory
  return process.cwd();
}

const PROJECT_ROOT = getProjectRoot();

export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  // Vite middleware MUST be first - it handles all /src/* requests
  app.use(vite.middlewares);
  
  // Catch-all route for SPA - ONLY for HTML navigation, NOT for module requests
  app.use("*", async (req, res, next) => {
    // Skip if response was already sent by Vite
    if (res.headersSent) {
      return next();
    }

    // Don't serve HTML for requests that look like assets or modules
    const url = req.originalUrl;
    if (
      url.includes(".") || // Has file extension
      url.startsWith("/api/") || // API routes
      url.startsWith("/__") // Special routes
    ) {
      return next();
    }

    try {
      const clientTemplate = path.resolve(PROJECT_ROOT, "client", "index.html");

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(PROJECT_ROOT, "dist", "public");
  
  console.log(`[serveStatic] __dirname: ${__dirname}`);
  console.log(`[serveStatic] PROJECT_ROOT: ${PROJECT_ROOT}`);
  console.log(`[serveStatic] distPath: ${distPath}`);
  console.log(`[serveStatic] distPath exists: ${fs.existsSync(distPath)}`);
  
  if (!fs.existsSync(distPath)) {
    console.error(
      `ERROR: Could not find the build directory: ${distPath}`
    );
    console.error(`Make sure to run 'npm run build' first!`);
    process.exit(1);
  }

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("*", (_req, res) => {
    const indexPath = path.resolve(distPath, "index.html");
    res.sendFile(indexPath);
  });
}
