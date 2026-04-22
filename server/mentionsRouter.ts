import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { users } from "../drizzle/schema";
import { eq, and, sql } from "drizzle-orm";

console.log("[LOAD] notificationRouter.ts está sendo carregado!");

const mentionsRouter = router({
  getUsersForMention: protectedProcedure
    .input(z.object({ search: z.string().optional() }))
    .query(async ({ input, ctx }) => {
      console.log("[NOTIFICATION] getUsersForMention CHAMADO!");
      const db = await getDb();
      if (!db) return [];

      const companyId = ctx.user?.company_id;
      if (!companyId) return [];

      let query = db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(eq(users.company_id, companyId));

      if (input.search && input.search.trim() !== "") {
        query = query.where(sql`${users.name} LIKE ${`%${input.search}%`}`);
      }

      const result = await query;
      console.log(`[NOTIFICATION] Retornando ${result.length} usuários`);
      return result;
    }),

  getNotifications: protectedProcedure
    .input(z.object({ unreadOnly: z.boolean().default(false), limit: z.number().default(50), offset: z.number().default(0) }))
    .query(async () => {
      console.log("[NOTIFICATION] getNotifications CHAMADO!");
      return { notifications: [], unreadCount: 0, total: 0 };
    }),

  markAsRead: protectedProcedure
    .input(z.object({ notificationId: z.number() }))
    .mutation(async () => {
      console.log("[NOTIFICATION] markAsRead CHAMADO!");
      return { success: true };
    }),

  markAllAsRead: protectedProcedure
    .mutation(async () => {
      console.log("[NOTIFICATION] markAllAsRead CHAMADO!");
      return { success: true };
    }),
});

export { mentionsRouter };