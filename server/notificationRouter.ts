// server/notificationRouter.ts
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { notifications, users, tasks } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, and, desc, sql, isNull } from "drizzle-orm";

function extractMentions(text: string): string[] {
  const mentionRegex = /@([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const matches = text.matchAll(mentionRegex);
  return Array.from(matches, m => m[1]);
}

function getWeekNumber(date: Date): number {
  const firstDayOfYear = new Date(date.getFullYear(), 0, 1);
  const pastDaysOfYear = (date.getTime() - firstDayOfYear.getTime()) / 86400000;
  return Math.ceil((pastDaysOfYear + firstDayOfYear.getDay() + 1) / 7);
}

function getTaskScheduledWeek(task: any): { weekInfo: string | null, weekNumber: string | null } {
  if (task?.scheduledWeek) {
    return { weekInfo: `Semana ${task.scheduledWeek}`, weekNumber: task.scheduledWeek };
  }
  
  if (task?.scheduledStartDate) {
    const weekNum = getWeekNumber(new Date(task.scheduledStartDate));
    return { weekInfo: `Semana ${weekNum}`, weekNumber: String(weekNum) };
  }
  
  if (task?.target_start_date) {
    const weekNum = getWeekNumber(new Date(task.target_start_date));
    return { weekInfo: `Semana ${weekNum} (prevista)`, weekNumber: String(weekNum) };
  }
  
  if (task?.baseline_start_date) {
    const weekNum = getWeekNumber(new Date(task.baseline_start_date));
    return { weekInfo: `Semana ${weekNum} (baseline)`, weekNumber: String(weekNum) };
  }
  
  return { weekInfo: null, weekNumber: null };
}

const notificationRouter = router({
  createNotification: protectedProcedure
    .input(
      z.object({
        userId: z.number(),
        taskId: z.number(),
        type: z.enum(["mention", "comment", "status_change"]),
        title: z.string(),
        message: z.string(),
        commentWeek: z.number().optional(), // NOVO: semana do comentário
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

      await db.insert(notifications).values({
        user_id: input.userId,
        task_id: input.taskId,
        notification_type: input.type,
        title: input.title,
        message: input.message,
        comment_week: input.commentWeek || null, // NOVO: salvar a semana do comentário
        created_at: new Date(),
        updated_at: new Date(),
      });

      return { success: true };
    }),

  getNotifications: protectedProcedure
    .input(
      z.object({
        unreadOnly: z.boolean().default(false),
        limit: z.number().default(20),
        offset: z.number().default(0),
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

      const userId = ctx.user?.id;
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não autenticado",
        });
      }

      try {
        let query = db
          .select()
          .from(notifications)
          .where(eq(notifications.user_id, userId))
          .orderBy(desc(notifications.created_at))
          .limit(input.limit)
          .offset(input.offset);

        if (input.unreadOnly) {
          query = query.where(isNull(notifications.read_at));
        }

        const result = await query;
        
        const unreadResult = await db
          .select({ count: sql<number>`count(*)` })
          .from(notifications)
          .where(
            and(
              eq(notifications.user_id, userId),
              isNull(notifications.read_at)
            )
          );

        const unreadCount = Number(unreadResult[0]?.count) || 0;

        const notificationsWithTask = await Promise.all(
          result.map(async (n) => {
            try {
              const taskResult = await db.execute(sql`
                SELECT 
                  id,
                  task_code,
                  task_name,
                  scheduledWeek,
                  scheduledStartDate,
                  scheduledEndDate,
                  target_start_date,
                  target_end_date,
                  baseline_start_date,
                  baseline_end_date
                FROM tasks 
                WHERE id = ${n.task_id}
                LIMIT 1
              `);
              
              const task = taskResult[0] || null;
              
              // PRIORIDADE: Usar a semana do comentário se existir
              let weekInfo = null;
              let weekNumber = null;
              
              if (n.comment_week) {
                weekInfo = `Semana ${n.comment_week} do contrato`;
                weekNumber = String(n.comment_week);
              } else {
                const scheduled = getTaskScheduledWeek(task);
                weekInfo = scheduled.weekInfo;
                weekNumber = scheduled.weekNumber;
              }
              
              let enhancedMessage = n.message;
              if (weekInfo && !n.message.includes(weekInfo)) {
                enhancedMessage = `${n.message} (${weekInfo})`;
              }
              
              return {
                id: n.id,
                user_id: n.user_id,
                task_id: n.task_id,
                notification_type: n.notification_type,
                title: n.title,
                message: enhancedMessage,
                read_at: n.read_at,
                created_at: n.created_at,
                updated_at: n.updated_at,
                task: task,
                weekInfo: weekInfo,
                weekNumber: weekNumber,
                comment_week: n.comment_week,
                read: n.read_at !== null,
              };
            } catch (err) {
              console.error("[NOTIFICATION] Erro ao buscar task:", err);
              return {
                id: n.id,
                user_id: n.user_id,
                task_id: n.task_id,
                notification_type: n.notification_type,
                title: n.title,
                message: n.message,
                read_at: n.read_at,
                created_at: n.created_at,
                updated_at: n.updated_at,
                task: null,
                weekInfo: null,
                weekNumber: null,
                comment_week: n.comment_week,
                read: n.read_at !== null,
              };
            }
          })
        );

        return {
          notifications: notificationsWithTask,
          unreadCount: unreadCount,
          total: result.length,
        };
      } catch (err) {
        console.error("[NOTIFICATION] Erro no getNotifications:", err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao buscar notificações",
        });
      }
    }),

  markAsRead: protectedProcedure
    .input(z.object({ notificationId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const userId = ctx.user?.id;
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não autenticado",
        });
      }

      await db
        .update(notifications)
        .set({ read_at: new Date(), updated_at: new Date() })
        .where(
          and(
            eq(notifications.id, input.notificationId),
            eq(notifications.user_id, userId)
          )
        );

      return { success: true };
    }),

  markAllAsRead: protectedProcedure
    .mutation(async ({ ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const userId = ctx.user?.id;
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não autenticado",
        });
      }

      await db
        .update(notifications)
        .set({ read_at: new Date(), updated_at: new Date() })
        .where(
          and(
            eq(notifications.user_id, userId),
            isNull(notifications.read_at)
          )
        );

      return { success: true };
    }),

  getUsersForMention: protectedProcedure
    .input(z.object({ search: z.string().optional() }))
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

      let query = db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
        })
        .from(users)
        .where(eq(users.company_id, companyId))
        .where(sql`${users.name} IS NOT NULL AND ${users.name} != ''`);

      if (input.search && input.search.trim() !== "") {
        const searchLower = input.search.toLowerCase();
        query = query.where(
          sql`${users.name} LIKE ${`%${searchLower}%`} OR ${users.email} LIKE ${`%${searchLower}%`}`
        );
      }

      const result = await query.limit(10);
      return result;
    }),
});

export { notificationRouter, extractMentions };