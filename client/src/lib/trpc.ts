import { createTRPCReact } from "@trpc/react-query";
import type { AppRouter } from "../../../server/routers";

// Função para obter a URL base da API
const getBaseUrl = () => {
  if (typeof window !== "undefined") {
    // Browser: use relative path (Vite proxy)
    return "";
  }
  // Server: use variável de ambiente ou fallback
  return import.meta.env.VITE_API_URL || "http://localhost:3001";
};

export const trpc = createTRPCReact<AppRouter>({
  overrides: {
    useMutation: {
      /**
       * This function is called whenever a `.useMutation` is called
       * @see https://trpc.io/docs/v11/client/react/useMutation
       */
      async onSuccess(opts) {
        /**
         * @note that order here matters:
         * The order here allows server state to be updated before
         * the optimistic cache is updated.
         * https://tkdodo.eu/blog/mastering-trpc-optimistic-updates#series-of-events
         */
        await opts.originalFn();
        await opts.queryClient.invalidateQueries();
      },
    },
  },
});