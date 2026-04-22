import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { users, companies } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, desc, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";

const userRouter = router({
  /**
   * Listar usuários da empresa
   */
  listUsers: protectedProcedure
    .input(
      z.object({
        page: z.number().default(1),
        limit: z.number().default(50),
        search: z.string().optional(),
        role: z.enum(["superadmin", "admin", "manager", "apontador", "viewer"]).optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      // Superadmin vê todos, admin vê apenas da sua empresa
      let companyId = ctx.user?.company_id;
      if (ctx.user?.role === "superadmin") {
        companyId = undefined;
      }

      const offset = (input.page - 1) * input.limit;

      let query = db.select().from(users);

      if (companyId) {
        query = query.where(eq(users.company_id, companyId));
      }

      if (input.search) {
        query = query.where(
          sql`${users.name} LIKE ${`%${input.search}%`} OR ${users.email} LIKE ${`%${input.search}%`}`
        );
      }

      if (input.role) {
        query = query.where(eq(users.role, input.role));
      }

      const allUsers = await query.orderBy(desc(users.createdAt)).limit(input.limit).offset(offset);

      // Buscar empresa para cada usuário
      const usersWithCompany = await Promise.all(
        allUsers.map(async (user) => {
          let company = null;
          if (user.company_id) {
            const companyResult = await db
              .select()
              .from(companies)
              .where(eq(companies.id, user.company_id))
              .limit(1);
            company = companyResult.length > 0 ? companyResult[0] : null;
          }
          return {
            ...user,
            password_hash: undefined,
            company,
          };
        })
      );

      const totalResult = await db.select({ count: sql<number>`count(*)` }).from(users);
      const total = Number(totalResult[0]?.count) || 0;

      return {
        users: usersWithCompany,
        total,
        page: input.page,
        limit: input.limit,
      };
    }),

  /**
   * Criar novo usuário
   */
  createUser: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1, "Nome é obrigatório"),
        email: z.string().email("Email inválido"),
        password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
        role: z.enum(["superadmin", "admin", "manager", "apontador", "viewer"]),
        company_id: z.number().optional().nullable(),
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

      // Verificar permissão
      if (ctx.user?.role !== "superadmin" && ctx.user?.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Você não tem permissão para criar usuários",
        });
      }

      // Verificar se email já existe
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);

      if (existing.length > 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Já existe um usuário com este email",
        });
      }

      const hashedPassword = await bcrypt.hash(input.password, 10);
      
      // Se não for superadmin, força a empresa do próprio usuário
      let companyId = input.company_id;
      if (ctx.user?.role !== "superadmin") {
        companyId = ctx.user?.company_id;
      }

      const result = await db.insert(users).values({
        openId: `user_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        name: input.name,
        email: input.email,
        password_hash: hashedPassword,
        role: input.role,
        company_id: companyId || null,
        is_active: true,
        loginMethod: "local",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      });

      return {
        success: true,
        message: "Usuário criado com sucesso",
        userId: (result as any).insertId,
      };
    }),

  /**
   * Atualizar usuário (admin)
   */
  updateUser: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().optional(),
        email: z.string().email().optional(),
        password: z.string().min(6).optional(),
        role: z.enum(["superadmin", "admin", "manager", "apontador", "viewer"]).optional(),
        is_active: z.boolean().optional(),
        company_id: z.number().optional().nullable(),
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

      // Buscar usuário alvo
      const targetUser = await db
        .select()
        .from(users)
        .where(eq(users.id, input.id))
        .limit(1);

      if (targetUser.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Usuário não encontrado",
        });
      }

      // Verificar permissão
      if (ctx.user?.role !== "superadmin") {
        if (targetUser[0].company_id !== ctx.user?.company_id) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Você não tem permissão para atualizar este usuário",
          });
        }
      }

      const updateData: any = {};
      if (input.name !== undefined) updateData.name = input.name;
      if (input.email !== undefined) updateData.email = input.email;
      if (input.role !== undefined) updateData.role = input.role;
      if (input.is_active !== undefined) updateData.is_active = input.is_active;
      if (input.company_id !== undefined) updateData.company_id = input.company_id;
      if (input.password) {
        updateData.password_hash = await bcrypt.hash(input.password, 10);
      }
      updateData.updatedAt = new Date();

      await db.update(users).set(updateData).where(eq(users.id, input.id));

      return {
        success: true,
        message: "Usuário atualizado com sucesso",
      };
    }),

  /**
   * Atualizar próprio perfil (nome e senha)
   * NÃO permite alterar email
   */
  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1, "Nome é obrigatório").optional(),
        currentPassword: z.string().optional(),
        newPassword: z.string().min(6, "Nova senha deve ter no mínimo 6 caracteres").optional(),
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

      const updateData: any = {};
      updateData.updatedAt = new Date();

      // Atualizar nome se fornecido
      if (input.name) {
        updateData.name = input.name;
      }

      // Atualizar senha se fornecida
      if (input.newPassword) {
        // Verificar se a senha atual foi fornecida
        if (!input.currentPassword) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Senha atual é obrigatória para alterar a senha",
          });
        }

        // Buscar usuário para verificar senha atual
        const user = await db
          .select()
          .from(users)
          .where(eq(users.id, ctx.user!.id))
          .limit(1);

        if (user.length === 0) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Usuário não encontrado",
          });
        }

        // Verificar senha atual
        const isValid = await bcrypt.compare(input.currentPassword, user[0].password_hash || "");
        if (!isValid) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Senha atual incorreta",
          });
        }

        updateData.password_hash = await bcrypt.hash(input.newPassword, 10);
      }

      // Se não houver alterações
      if (Object.keys(updateData).length === 1 && updateData.updatedAt) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Nenhuma alteração foi feita",
        });
      }

      await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, ctx.user!.id));

      // Buscar usuário atualizado para retornar
      const updatedUser = await db
        .select()
        .from(users)
        .where(eq(users.id, ctx.user!.id))
        .limit(1);

      return {
        success: true,
        message: "Perfil atualizado com sucesso",
        user: {
          id: updatedUser[0].id,
          name: updatedUser[0].name,
          email: updatedUser[0].email,
          role: updatedUser[0].role,
          company_id: updatedUser[0].company_id,
        },
      };
    }),

  /**
   * Obter usuário atual
   */
  getCurrentUser: protectedProcedure
    .query(async ({ ctx }) => {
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
        .where(eq(users.id, ctx.user!.id))
        .limit(1);

      if (user.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Usuário não encontrado",
        });
      }

      // Buscar empresa do usuário
      let company = null;
      if (user[0].company_id) {
        const companyResult = await db
          .select()
          .from(companies)
          .where(eq(companies.id, user[0].company_id))
          .limit(1);
        company = companyResult.length > 0 ? companyResult[0] : null;
      }

      return {
        ...user[0],
        password_hash: undefined,
        company,
      };
    }),

  /**
   * Alterar própria senha (legado - manter para compatibilidade)
   */
  changePassword: protectedProcedure
    .input(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(6),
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
        .where(eq(users.id, ctx.user!.id))
        .limit(1);

      if (user.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Usuário não encontrado",
        });
      }

      // Verificar senha atual
      const isValid = await bcrypt.compare(input.currentPassword, user[0].password_hash || "");
      if (!isValid) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Senha atual incorreta",
        });
      }

      const newHashedPassword = await bcrypt.hash(input.newPassword, 10);

      await db
        .update(users)
        .set({ password_hash: newHashedPassword, updatedAt: new Date() })
        .where(eq(users.id, ctx.user!.id));

      return {
        success: true,
        message: "Senha alterada com sucesso",
      };
    }),
});

export { userRouter };