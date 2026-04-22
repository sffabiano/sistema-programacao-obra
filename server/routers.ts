// server/routers.ts
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { contractRouter } from "./contractRouter";
import { dashboardRouter } from "./dashboardRouter";
import { meetingRouter } from "./meetingRouter";
import { ganttRouter } from "./ganttRouter";
import { exportRouter } from "./exportRouter";
import { reindexRouter } from "./reindexRouter";
import { adminRouter } from "./adminRouter";
import { companyRouter } from "./companyRouter";
import { userRouter } from "./userRouter";
import { authRouter } from "./authRouter";
import { measurementRouter } from "./measurementRouter";
import { taskCommentRouter } from "./taskCommentRouter";
import { notificationRouter } from "./notificationRouter"; // ✅ ADICIONADO

export const appRouter = router({
  system: systemRouter,
  contract: contractRouter,
  dashboard: dashboardRouter,
  meeting: meetingRouter,
  gantt: ganttRouter,
  export: exportRouter,
  reindex: reindexRouter,
  admin: adminRouter,
  company: companyRouter,
  user: userRouter,
  auth: authRouter,
  measurement: measurementRouter,
  taskComment: taskCommentRouter,
  notification: notificationRouter, // ✅ ADICIONADO
});

export type AppRouter = typeof appRouter;