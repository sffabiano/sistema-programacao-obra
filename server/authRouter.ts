import { z } from "zod";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { users } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "seu-secret-jwt-super-secreto-aqui";

const authRouter = router({
  /**
   * Login com email e senha
   */
  login: publicProcedure
    .input(
      z.object({
        email: z.string().email("Email inválido"),
        password: z.string().min(1, "Senha é obrigatória"),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const user = await db
        .select()
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);

      if (user.length === 0) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Email ou senha inválidos",
        });
      }

      const foundUser = user[0];

      if (!foundUser.is_active) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Usuário desativado. Contate o administrador.",
        });
      }

      const isValid = await bcrypt.compare(input.password, foundUser.password_hash || "");
      if (!isValid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Email ou senha inválidos",
        });
      }

      await db
        .update(users)
        .set({ lastSignedIn: new Date() })
        .where(eq(users.id, foundUser.id));

      const token = jwt.sign(
        {
          id: foundUser.id,
          email: foundUser.email,
          role: foundUser.role,
          company_id: foundUser.company_id,
        },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      let company = null;
      if (foundUser.company_id) {
        const companies = await import("../drizzle/schema").then(m => m.companies);
        const companyResult = await db
          .select()
          .from(companies)
          .where(eq(companies.id, foundUser.company_id))
          .limit(1);
        company = companyResult.length > 0 ? companyResult[0] : null;
      }

      return {
        success: true,
        token,
        user: {
          id: foundUser.id,
          name: foundUser.name,
          email: foundUser.email,
          role: foundUser.role,
          company_id: foundUser.company_id,
          company,
        },
      };
    }),

  /**
   * Obter usuário atual
   */
  me: protectedProcedure
    .query(async ({ ctx }) => {
      if (!ctx.user) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Usuário não autenticado",
        });
      }

      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      let company = null;
      if (ctx.user.company_id) {
        const companies = await import("../drizzle/schema").then(m => m.companies);
        const companyResult = await db
          .select()
          .from(companies)
          .where(eq(companies.id, ctx.user.company_id))
          .limit(1);
        company = companyResult.length > 0 ? companyResult[0] : null;
      }

      return {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
        role: ctx.user.role,
        company_id: ctx.user.company_id,
        company,
      };
    }),

  /**
   * Verificar token e obter usuário
   */
  verifyToken: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      try {
        const decoded = jwt.verify(input.token, JWT_SECRET) as any;
        const db = await getDb();
        if (!db) {
          throw new Error("Banco de dados não disponível");
        }

        const user = await db
          .select()
          .from(users)
          .where(eq(users.id, decoded.id))
          .limit(1);

        if (user.length === 0 || !user[0].is_active) {
          return { valid: false };
        }

        return {
          valid: true,
          user: {
            id: user[0].id,
            name: user[0].name,
            email: user[0].email,
            role: user[0].role,
            company_id: user[0].company_id,
          },
        };
      } catch (error) {
        return { valid: false };
      }
    }),
});

export { authRouter };