// client/src/components/notifications/NotificationBell.tsx
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Bell, CheckCheck, Calendar } from "lucide-react";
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

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  
  // Só buscar notificações se o usuário estiver logado E o popover estiver aberto
  const { data, refetch } = trpc.notification.getNotifications.useQuery(
    { unreadOnly: false, limit: 20 }, // Reduzido para 20
    { 
      enabled: open && !!user, // Só buscar se estiver logado e popover aberto
      staleTime: 30000, // Cache por 30 segundos
      retry: 1,
    }
  );
  
  const markAsRead = trpc.notification.markAsRead.useMutation({
    onSuccess: () => {
      refetch();
    },
  });
  
  const markAllAsRead = trpc.notification.markAllAsRead.useMutation({
    onSuccess: () => {
      refetch();
    },
  });
  
  const handleNotificationClick = (notification: any) => {
    console.log("[NOTIFICATION] Clicou na notificação:", notification);
    
    if (!notification.read) {
      markAsRead.mutate({ notificationId: notification.id });
    }
    setOpen(false);
    
    if (notification.task_id) {
      let weekNumber = null;
      if (notification.weekInfo) {
        const match = notification.weekInfo.match(/\d+/);
        if (match) {
          weekNumber = match[0];
        }
      } else if (notification.task?.scheduledWeek) {
        weekNumber = notification.task.scheduledWeek;
      }
      
      let url = `/meeting?taskId=${notification.task_id}`;
      if (weekNumber) {
        url += `&week=${weekNumber}`;
      }
      
      console.log("[NOTIFICATION] Navegando para:", url);
      setLocation(url);
    }
  };
  
  const unreadCount = data?.unreadCount || 0;
  
  // Se não estiver logado, não mostrar nada
  if (!user) {
    return null;
  }
  
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative">
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-red-500 text-[11px] font-bold text-white flex items-center justify-center shadow-md animate-pulse">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end">
        <div className="p-3 border-b flex justify-between items-center sticky top-0 bg-white z-10">
          <h3 className="font-semibold">Notificações</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => markAllAsRead.mutate()}
              disabled={markAllAsRead.isLoading}
            >
              <CheckCheck className="w-3 h-3 mr-1" />
              Marcar todas como lidas
            </Button>
          )}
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
                className={`p-3 border-b hover:bg-gray-50 cursor-pointer transition-colors ${
                  !notification.read ? "bg-blue-50 border-l-4 border-l-blue-500" : ""
                }`}
                onClick={() => handleNotificationClick(notification)}
              >
                <p className="text-sm font-medium">{notification.title}</p>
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
                    <p className="text-xs font-mono text-blue-600">
                      {notification.task.task_code}
                    </p>
                  )}
                </div>
              </div>
            ))
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}