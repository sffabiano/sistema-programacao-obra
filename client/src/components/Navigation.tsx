// client/src/components/Navigation.tsx
import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { BarChart3, Calendar, Zap, Settings, Home, Building2, Users, LogOut, ClipboardList, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { ProfileModal } from "@/components/ProfileModal";
import { NotificationBell } from "@/components/notifications/NotificationBell";

export default function Navigation() {
  const [location, setLocation] = useLocation();
  const { user, logout } = useAuth();
  const { canAccessAdmin, canManageUsers, canManageCompanies } = usePermissions();
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const isActive = (path: string) => location === path;

  const navItems = [
    { path: "/", label: "Home", icon: Home, show: true },
    { path: "/dashboard", label: "Dashboard", icon: BarChart3, show: true },
    { path: "/meeting", label: "PROGRAMAÇÃO - 6WLA", icon: Calendar, show: true },
    { path: "/measurement", label: "Medição", icon: ClipboardList, show: true },
    { path: "/gantt", label: "Gantt", icon: Zap, show: true },
    { path: "/admin", label: "Admin", icon: Settings, show: canAccessAdmin },
    { path: "/companies", label: "Empresas", icon: Building2, show: canManageCompanies },
    { path: "/users", label: "Usuários", icon: Users, show: canManageUsers },
  ];

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  return (
    <>
      <nav className="bg-white border-b sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-3 flex justify-between items-center">
          <div className="flex items-center gap-8">
            <h1 className="text-lg font-bold">SPO</h1>
            <div className="flex gap-2">
              {navItems.filter(item => item.show).map((item) => {
                const Icon = item.icon;
                return (
                  <Button
                    key={item.path}
                    variant={isActive(item.path) ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setLocation(item.path)}
                    className="flex items-center gap-2"
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <NotificationBell />

            <div className="text-right">
              <span className="text-sm font-medium text-gray-900">{user?.name || "Usuário"}</span>
              <p className="text-xs text-gray-500">
                {user?.role === "superadmin" ? "Super Admin" : 
                 user?.role === "admin" ? "Admin" : 
                 user?.role === "manager" ? "Gerente" :
                 user?.role === "apontador" ? "Apontador" : "Visualizador"}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setProfileModalOpen(true)}
                className="text-gray-600 hover:text-gray-900"
              >
                <User className="w-4 h-4 mr-1" />
                Meu Perfil
              </Button>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={handleLogout} 
                className="text-red-600 hover:text-red-700"
              >
                <LogOut className="w-4 h-4 mr-1" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      </nav>

      <ProfileModal open={profileModalOpen} onOpenChange={setProfileModalOpen} />
    </>
  );
}