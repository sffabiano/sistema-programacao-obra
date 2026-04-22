console.log("🚀 [ROUTER] Iniciando carregamento dos routers...");

import { router } from "../_core/trpc";

import { adminRouter } from "../adminRouter";
import { authRouter } from "../authRouter";
import { contractRouter } from "../contractRouter";
import { dashboardRouter } from "../dashboardRouter";
import { ganttRouter } from "../ganttRouter";
import { measurementRouter } from "../measurementRouter";
import { meetingRouter } from "../meetingRouter";
import { reindexRouter } from "../reindexRouter";
import { taskCommentRouter } from "../taskCommentRouter";
import { mentionsRouter } from "../mentionsRouter";

console.log(
  "🚀 [ROUTER] mentionsRouter importado com sucesso!",
  !!mentionsRouter
);

export const appRouter = router({
  admin: adminRouter,
  auth: authRouter,
  contract: contractRouter,
  dashboard: dashboardRouter,
  gantt: ganttRouter,
  measurement: measurementRouter,
  meeting: meetingRouter,
  reindex: reindexRouter,
  taskComment: taskCommentRouter,
  mentions: mentionsRouter,
});

console.log(
  "🚀 [ROUTER] appRouter criado com sucesso! Rotas:",
  Object.keys(appRouter)
);