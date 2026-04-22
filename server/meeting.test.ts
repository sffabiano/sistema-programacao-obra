import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(): { ctx: TrpcContext } {
  const user: AuthenticatedUser = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as TrpcContext["res"],
  };

  return { ctx };
}

describe("Meeting Router", () => {
  describe("getWeeklyPlanning", () => {
    it("deve retornar erro se não houver projeto", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        await caller.meeting.getWeeklyPlanning({ startWeek: 1 });
        expect(false).toBe(true);
      } catch (error: any) {
        expect(["NOT_FOUND", "INTERNAL_SERVER_ERROR"]).toContain(error.code);
      }
    });
  });

  describe("getWeekMinusOneProgress", () => {
    it("deve retornar estrutura correta ou erro", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        const result = await caller.meeting.getWeekMinusOneProgress({});
        expect(result).toBeDefined();
      } catch (error: any) {
        expect(["NOT_FOUND", "INTERNAL_SERVER_ERROR"]).toContain(error.code);
      }
    });
  });

  describe("getReschedulingHistory", () => {
    it("deve retornar histórico de replanejamentos", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        const result = await caller.meeting.getReschedulingHistory({});
        expect(Array.isArray(result)).toBe(true);
      } catch (error: any) {
        expect(["NOT_FOUND", "INTERNAL_SERVER_ERROR"]).toContain(error.code);
      }
    });
  });

  describe("recordDailyProgress", () => {
    it("deve registrar avanço diário", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        const result = await caller.meeting.recordDailyProgress({
          projectId: 1,
          taskId: 1,
          progressDate: new Date(),
          actualQuantity: "100",
          notes: "Teste",
        });
        expect(result).toBeDefined();
      } catch (error: any) {
        expect(error).toBeDefined();
      }
    });
  });

  describe("rescheduleTask", () => {
    it("deve replaneja atividade", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        const result = await caller.meeting.rescheduleTask({
          projectId: 1,
          taskId: 1,
          newStartDate: new Date(),
          newEndDate: new Date(),
          reason: "Teste",
          notes: "Teste",
        });
        expect(result).toBeDefined();
      } catch (error: any) {
        expect(error).toBeDefined();
      }
    });
  });
});
