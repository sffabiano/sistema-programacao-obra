import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";

// Carregar variáveis de .env.local
dotenv.config({ path: ".env.local" });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run drizzle commands. Verifique se .env.local existe e contém DATABASE_URL");
}

export default defineConfig({
  schema: "./drizzle/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: connectionString,
  },
});
