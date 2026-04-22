import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocation } from "wouter";
import { BarChart3, Calendar, Settings, Zap, Download, RefreshCw, User, LogOut } from "lucide-react";
import { ProfileModal } from "@/components/ProfileModal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Home() {
  const { user, loading, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header com menu de perfil */}
      <header className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-6 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">Sistema de Programação de Obras</h1>
            <p className="text-sm text-muted-foreground">Fabiano Fernandes</p>
          </div>
          
          {/* Menu do usuário */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex items-center gap-2">
                <User className="w-4 h-4" />
                <span className="text-sm font-medium">{user?.name || user?.email}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => setProfileModalOpen(true)}>
                <User className="w-4 h-4 mr-2" />
                Meu Perfil
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout} className="text-red-600">
                <LogOut className="w-4 h-4 mr-2" />
                Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Profile Modal */}
      <ProfileModal open={profileModalOpen} onOpenChange={setProfileModalOpen} />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-12">
        {/* Welcome Section */}
        <div className="mb-12">
          <h2 className="text-3xl font-bold mb-2">Bem-vindo ao Sistema de Programação</h2>
          <p className="text-lg text-muted-foreground">
            Acompanhe o progresso do seu projeto com visualizações avançadas de cronograma, Curva S e indicadores de desempenho.
          </p>
        </div>

        {/* Módulos Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {/* Dashboard */}
          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setLocation("/dashboard")}>
            <CardHeader>
              <div className="flex items-center gap-2 mb-2">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                <CardTitle>Dashboard</CardTitle>
              </div>
              <CardDescription>
                Visualize Curva S, Rundowns e indicadores de desempenho
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Acompanhe o avanço físico e financeiro do projeto com gráficos interativos.
              </p>
              <Button variant="outline" className="w-full">Acessar Dashboard</Button>
            </CardContent>
          </Card>

          {/* Reunião */}
          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setLocation("/meeting")}>
            <CardHeader>
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-5 h-5 text-green-600" />
                <CardTitle>Programação Semanal</CardTitle>
              </div>
              <CardDescription>
                Programação semanal e avanço diário
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Lookahead 6 semanas, registro de avanço e replanejamento de atividades.
              </p>
              <Button variant="outline" className="w-full">Acessar Programação</Button>
            </CardContent>
          </Card>

          {/* Gantt */}
          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setLocation("/gantt")}>
            <CardHeader>
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-5 h-5 text-amber-600" />
                <CardTitle>Gantt</CardTitle>
              </div>
              <CardDescription>
                Linha do tempo do projeto
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Visualize todas as atividades em uma linha do tempo interativa com filtros.
              </p>
              <Button variant="outline" className="w-full">Acessar Gantt</Button>
            </CardContent>
          </Card>

          {/* Administração */}
          <Card className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => setLocation("/admin")}>
            <CardHeader>
              <div className="flex items-center gap-2 mb-2">
                <Settings className="w-5 h-5 text-purple-600" />
                <CardTitle>Administração</CardTitle>
              </div>
              <CardDescription>
                Configuração do contrato e importação de dados
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Configure parâmetros do contrato e importe arquivos XER do Primavera.
              </p>
              <Button variant="outline" className="w-full">Acessar Admin</Button>
            </CardContent>
          </Card>

          {/* Exportação */}
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-2 mb-2">
                <Download className="w-5 h-5 text-red-600" />
                <CardTitle>Exportação</CardTitle>
              </div>
              <CardDescription>
                Download de dados em PDF e CSV
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Exporte dados do Dashboard, Reunião e Gantt em formatos PDF e CSV.
              </p>
              <div className="space-y-2">
                <Button variant="outline" size="sm" className="w-full">Exportar PDF</Button>
                <Button variant="outline" size="sm" className="w-full">Exportar CSV</Button>
              </div>
            </CardContent>
          </Card>

          {/* Reindexação */}
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="flex items-center gap-2 mb-2">
                <RefreshCw className="w-5 h-5 text-cyan-600" />
                <CardTitle>Reindexação</CardTitle>
              </div>
              <CardDescription>
                Histórico de versões e comparação
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Gerencie versões do cronograma e compare mudanças entre importações.
              </p>
              <Button variant="outline" className="w-full">Ver Histórico</Button>
            </CardContent>
          </Card>
        </div>
       
      </main>

      {/* Footer */}
      <footer className="bg-white border-t mt-12">
        <div className="max-w-7xl mx-auto px-6 py-6 text-center text-sm text-muted-foreground">
          <p>Sistema de Programação de Obras - Fabiano Fernandes © 2026 - Todos os direitos reservados</p>
        </div>
      </footer>
    </div>
  );
}