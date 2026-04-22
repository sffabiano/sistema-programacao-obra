// client/src/components/notifications/NotificationBell.tsx
import { useState } from "react";
import { useLocation } from "wouter";
import { Bell, CheckCheck, Calendar, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { trpc } from "@/lib/trpc";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  
  const { data, refetch } = trpc.notification.getNotifications.useQuery(
    { unreadOnly: false, limit: 20 },
    { 
      enabled: !!user,
      refetchInterval: 30000,
      refetchOnWindowFocus: true,
    }
  );
  
  const markAsRead = trpc.notification.markAsRead.useMutation({
    onSuccess: () => refetch(),
  });
  
  const markAllAsRead = trpc.notification.markAllAsRead.useMutation({
    onSuccess: () => refetch(),
  });
  
  // Função para copiar texto para a área de transferência
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Código ${text} copiado!`);
      return true;
    } catch (err) {
      console.error("Erro ao copiar:", err);
      toast.error("Não foi possível copiar");
      return false;
    }
  };
  
  // Função para navegar para a atividade
  const navigateToTask = (notification: any) => {
    if (notification.task_id) {
      let weekParam = '';
      if (notification.weekNumber) {
        weekParam = `&week=${notification.weekNumber}`;
      } else if (notification.weekInfo) {
        const match = notification.weekInfo.match(/\d+/);
        if (match) {
          weekParam = `&week=${match[0]}`;
        }
      }
      const url = `/meeting?taskId=${notification.task_id}${weekParam}`;
      setLocation(url);
    }
    setOpen(false);
  };
  
  const handleNotificationClick = async (notification: any, e: React.MouseEvent) => {
    // Impedir que o clique no texto feche o popover
    e.stopPropagation();
    
    // Copiar o código da atividade se existir
    if (notification.task?.task_code) {
      await copyToClipboard(notification.task.task_code);
    }
    
    // Marcar como lida se não estiver
    if (!notification.read) {
      markAsRead.mutate({ notificationId: notification.id });
    }
  };
  
  const handleNavigateClick = (notification: any, e: React.MouseEvent) => {
    e.stopPropagation();
    navigateToTask(notification);
  };
  
  const unreadCount = data?.unreadCount || 0;
  
  if (!user) return null;
  
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative">
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-[11px] font-bold text-white flex items-center justify-center shadow-md animate-pulse">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end">
        <div className="p-3 border-b flex justify-between items-center sticky top-0 bg-white z-10">
          <h3 className="font-semibold">Notificações</h3>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => refetch()}
              title="Atualizar"
            >
              🔄
            </Button>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                onClick={() => markAllAsRead.mutate()}
                disabled={markAllAsRead.isLoading}
              >
                <CheckCheck className="w-3 h-3 mr-1" />
                Ler todas
              </Button>
            )}
          </div>
        </div>
        <ScrollArea className="h-[400px]">
          {!data ? (
            <div className="p-4 text-center text-gray-500 text-sm">
              Carregando...
            </div>
          ) : data.notifications.length === 0 ? (
            <div className="p-4 text-center text-gray-500 text-sm">
              <Bell className="w-8 h-8 mx-auto mb-2 text-gray-300" />
              Nenhuma notificação
            </div>
          ) : (
            data.notifications.map((notification: any) => (
              <div
                key={notification.id}
                className={`p-3 border-b hover:bg-gray-50 transition-colors ${
                  !notification.read ? "bg-blue-50 border-l-4 border-l-blue-500" : ""
                }`}
              >
                {/* Área clicável para copiar o código */}
                <div 
                  className="cursor-pointer"
                  onClick={(e) => handleNotificationClick(notification, e)}
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <p className="text-sm font-medium flex-1">{notification.title}</p>
                    {notification.task?.task_code && (
                      <span className="text-xs font-mono bg-gray-100 px-2 py-0.5 rounded flex items-center gap-1">
                        <Copy className="w-3 h-3 text-gray-400" />
                        {notification.task.task_code}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{notification.message}</p>
                  <div className="flex justify-between items-center mt-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {notification.weekInfo && (
                        <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {notification.weekInfo}
                        </span>
                      )}
                      <p className="text-xs text-gray-400">
                        {formatDistanceToNow(new Date(notification.created_at), {
                          addSuffix: true,
                          locale: ptBR,
                        })}
                      </p>
                    </div>
                    {notification.task && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-xs text-blue-600 hover:text-blue-700"
                        onClick={(e) => handleNavigateClick(notification, e)}
                      >
                        <ExternalLink className="w-3 h-3 mr-1" />
                        Ir
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}