import { useAuth } from "@/contexts/AuthContext";

export type UserRole = "superadmin" | "admin" | "manager" | "viewer" | "apontador";

export function usePermissions() {
  const { user } = useAuth();
  const role = user?.role as UserRole;

  const permissions = {
    // Admin e SuperAdmin têm acesso total
    canEdit: role === "superadmin" || role === "admin",
    canDelete: role === "superadmin" || role === "admin",
    canReschedule: role === "superadmin" || role === "admin",
    canExclude: role === "superadmin" || role === "admin",
    canAddTask: role === "superadmin" || role === "admin",
    canAccessExcluded: role === "superadmin" || role === "admin",
    canManageHolidays: role === "superadmin" || role === "admin",
    canManageUsers: role === "superadmin",
    canManageCompanies: role === "superadmin",
    canAccessAdmin: role === "superadmin" || role === "admin",
    
    // Gerente: só visualiza, mas pode exportar Excel
    canView: role === "superadmin" || role === "admin" || role === "manager" || role === "viewer" || role === "apontador",
    canExportExcel: role === "superadmin" || role === "admin" || role === "manager",
    
    // Apontador: pode dar avanço nas atividades
    canRecordProgress: role === "superadmin" || role === "admin" || role === "apontador",
    
    // Visualizador: só vê, não faz nada
    canComment: role !== "viewer", // Todos exceto visualizador podem comentar
  };

  return {
    role,
    ...permissions,
  };
}