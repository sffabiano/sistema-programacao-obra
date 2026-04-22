import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import jwt from "jsonwebtoken";
import { getDb } from "../db";
import { eq } from "drizzle-orm";
import { users } from "../../drizzle/schema";

const JWT_SECRET = process.env.JWT_SECRET || "seu-secret-jwt-super-secreto-aqui";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  console.log("[Context] Iniciando criação do contexto");
  console.log("[Context] Headers authorization:", opts.req.headers.authorization ? "PRESENTE" : "AUSENTE");
  
  const authHeader = opts.req.headers.authorization;
  let user: User | null = null;

  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    console.log("[Context] Token encontrado, primeiros 20 chars:", token.substring(0, 20) + "...");
    
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      console.log("[Context] Token decodificado - ID:", decoded.id, "Email:", decoded.email);
      
      const db = await getDb();
      if (db) {
        const userResult = await db
          .select()
          .from(users)
          .where(eq(users.id, decoded.id))
          .limit(1);
        
        if (userResult.length > 0 && userResult[0].is_active) {
          user = userResult[0];
          console.log("[Context] Usuário encontrado:", user.email, "Role:", user.role);
        } else {
          console.log("[Context] Usuário não encontrado ou inativo");
        }
      } else {
        console.log("[Context] Banco de dados não disponível");
      }
    } catch (error) {
      console.error("[Context] Erro ao verificar token:", error);
    }
  } else {
    console.log("[Context] Nenhum token Bearer encontrado no header");
  }

  console.log("[Context] Retornando user:", user ? user.email : "null");
  
  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}