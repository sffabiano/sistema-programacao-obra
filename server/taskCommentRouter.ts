// server/taskCommentRouter.ts - CORRIGIDO
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { taskComments, tasks, users, contracts, notifications } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, and, desc, sql } from "drizzle-orm";

function extractMentions(text: string): string[] {
  const mentionRegex = /@([a-zA-ZÀ-ÿ]+(?:\s[a-zA-ZÀ-ÿ]+)?)/g;
  const matches = text.matchAll(mentionRegex);
  return Array.from(matches, m => m[1].trim());
}

const taskCommentRouter = router({
  addComment: protectedProcedure
    .input(
      z.object({
        taskId: z.number(),
        comment: z.string().min(1, "Comentário não pode estar vazio"),
        weekNumber: z.number().optional(),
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

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      const contractId = contract.length > 0 ? contract[0].id : 1;

      const task = await db
        .select({
          id: tasks.id,
          taskCode: tasks.taskCode,
        })
        .from(tasks)
        .where(eq(tasks.id, input.taskId))
        .limit(1);

      if (task.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Atividade não encontrada",
        });
      }

      const mentionedNames = extractMentions(input.comment);
      console.log("[MENTION] Comentário:", input.comment);
      console.log("[MENTION] Menções encontradas:", mentionedNames);
      console.log("[MENTION] Semana do comentário:", input.weekNumber);
      
      let mentionedUsers: any[] = [];
      if (mentionedNames.length > 0) {
        for (const name of mentionedNames) {
          const usersFound = await db
            .select()
            .from(users)
            .where(
              and(
                sql`${users.name} LIKE ${`%${name}%`}`,
                eq(users.company_id, companyId)
              )
            );
          mentionedUsers.push(...usersFound);
        }
        mentionedUsers = mentionedUsers.filter((user, index, self) => 
          index === self.findIndex((u) => u.id === user.id)
        );
        console.log("[MENTION] Usuários encontrados para menção:", mentionedUsers.map(u => ({ id: u.id, name: u.name })));
      }

      const now = new Date();
      await db.insert(taskComments).values({
        task_id: input.taskId,
        company_id: companyId,
        contract_id: contractId,
        user_name: ctx.user?.name || ctx.user?.email || "Usuário",
        user_email: ctx.user?.email || "",
        comment: input.comment,
        mentions: JSON.stringify(mentionedNames),
        comment_week: input.weekNumber || null,
        created_at: now,
        updated_at: now,
      });

      const weekInfo = input.weekNumber ? ` (Semana ${input.weekNumber} do contrato)` : '';
      
      for (const mentionedUser of mentionedUsers) {
        if (mentionedUser.id === ctx.user?.id) continue;

        console.log(`[MENTION] Criando notificação para usuário ${mentionedUser.id}: ${mentionedUser.name}`);
        
        const messageWithWeek = `${ctx.user?.name || ctx.user?.email} mencionou você na atividade: ${task[0].taskCode}${weekInfo}`;
        console.log("[NOTIFICATION] Mensagem:", messageWithWeek);
        
        await db.insert(notifications).values({
          user_id: mentionedUser.id,
          task_id: input.taskId,
          notification_type: "mention",
          title: "Você foi mencionado",
          message: messageWithWeek,
          comment_week: input.weekNumber || null,
          created_at: now,
          updated_at: now,
        });
      }

      return {
        success: true,
        message: "Comentário adicionado com sucesso",
      };
    }),

  getComments: protectedProcedure
    .input(z.object({ taskId: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      const comments = await db
        .select()
        .from(taskComments)
        .where(
          and(
            eq(taskComments.task_id, input.taskId),
            eq(taskComments.company_id, companyId)
          )
        )
        .orderBy(desc(taskComments.created_at));

      return comments;
    }),

  getUsersForMention: protectedProcedure
    .input(z.object({ search: z.string().optional() }))
    .query(async ({ input, ctx }) => {
      console.log("[MENTION] getUsersForMention CHAMADO!");
      console.log("[MENTION] User ID:", ctx.user?.id);
      console.log("[MENTION] Company ID:", ctx.user?.company_id);
      
      const db = await getDb();
      if (!db) return [];

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        console.log("[MENTION] Sem company_id, retornando vazio");
        return [];
      }

      let query = db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
        })
        .from(users)
        .where(eq(users.company_id, companyId))
        .where(sql`${users.name} IS NOT NULL AND ${users.name} != '' AND LENGTH(${users.name}) > 2`);

      if (input.search && input.search.trim() !== "") {
        query = query.where(
          sql`(${users.name} LIKE ${`%${input.search}%`} OR ${users.email} LIKE ${`%${input.search}%`})`
        );
      }

      const result = await query.limit(10);
      console.log(`[MENTION] Retornando ${result.length} usuários da empresa ${companyId}`);
      return result;
    }),

  /**
   * Busca contadores de comentários para múltiplas tarefas em UMA requisição
   * SOLUÇÃO PARA O ERRO 431 - VERSÃO CORRIGIDA
   */
  getBulkCommentsCount: protectedProcedure
    .input(z.object({ taskIds: z.array(z.number()) }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return {};

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        console.log("[GET_BULK] Sem company_id");
        return {};
      }

      if (input.taskIds.length === 0) {
        console.log("[GET_BULK] Nenhum taskId");
        return {};
      }

      console.log("[GET_BULK] Buscando para", input.taskIds.length, "tarefas");

      // Buscar todos os comentários da empresa e contar no código
      const allComments = await db
        .select({
          task_id: taskComments.task_id,
        })
        .from(taskComments)
        .where(eq(taskComments.company_id, companyId));

      console.log("[GET_BULK] Total de comentários encontrados:", allComments.length);

      // Contar por task_id
      const counts: Record<number, number> = {};
      for (const comment of allComments) {
        counts[comment.task_id] = (counts[comment.task_id] || 0) + 1;
      }

      console.log("[GET_BULK] counts retornado:", Object.keys(counts).length, "tarefas com comentários");
      
      return counts;
    }),
});

export { taskCommentRouter };