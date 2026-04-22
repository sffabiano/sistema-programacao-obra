import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CheckCheck, Bell, BellRing, Eye } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useLocation } from "wouter";

interface NotificationsPanelProps {
  onClose: () => void;
  onMarkAllRead: () => void;
  onRefresh: () => void;
}

export function NotificationsPanel({ onClose, onMarkAllRead, onRefresh }: NotificationsPanelProps) {
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<"all" | "unread">("unread");
  
  const { data, refetch } = trpc.notification.getNotifications.useQuery(
    { unreadOnly: activeTab === "unread", limit: 50 }
  );
  
  const markAsRead = trpc.notification.markAsRead.useMutation({
    onSuccess: () => {
      refetch();
      onRefresh();
    },
  });
  
  const handleNotificationClick = (notification: any) => {
    if (!notification.read_at) {
      markAsRead.mutateAsync({ notificationId: notification.id });
    }
    setLocation(`/meeting`);
    // Aqui você pode adicionar scroll para a atividade específica
    onClose();
  };
  
  const formatDate = (date: Date | string) => {
    return format(new Date(date), "dd/MM/yyyy HH:mm", { locale: ptBR });
  };
  
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "mention":
        return <BellRing className="h-4 w-4 text-blue-500" />;
      case "comment":
        return <Bell className="h-4 w-4 text-green-500" />;
      default:
        return <Bell className="h-4 w-4 text-gray-500" />;
    }
  };
  
  return (
    <div className="flex flex-col h-[500px]">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-gray-500" />
          <h3 className="font-semibold">Notificações</h3>
        </div>
        {data && data.unreadCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onMarkAllRead}>
            <CheckCheck className="h-4 w-4 mr-2" />
            Marcar todas
          </Button>
        )}
      </div>
      
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "all" | "unread")} className="flex-1">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="unread">
            Não lidas
            {data && data.unreadCount > 0 && (
              <span className="ml-1 text-xs bg-red-500 text-white rounded-full px-1.5">
                {data.unreadCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="all">
            Todas
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="unread" className="flex-1">
          <ScrollArea className="h-[400px]">
            {data?.notifications.filter(n => !n.read_at).length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-500 p-8">
                <BellRing className="h-12 w-12 mb-2 opacity-30" />
                <p className="text-sm">Nenhuma notificação não lida</p>
              </div>
            ) : (
              <div className="divide-y">
                {data?.notifications.filter(n => !n.read_at).map((notification: any) => (
                  <div
                    key={notification.id}
                    className="p-4 cursor-pointer transition-colors hover:bg-gray-50 bg-blue-50"
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <div className="flex items-start gap-3">
                      {getNotificationIcon(notification.notification_type)}
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {notification.title}
                        </p>
                        <p className="text-xs text-gray-600 mt-1">
                          {notification.message}
                        </p>
                        {notification.task && (
                          <p className="text-xs text-gray-400 mt-1">
                            Atividade: {notification.task.taskCode}
                          </p>
                        )}
                        <p className="text-xs text-gray-400 mt-2">
                          {formatDate(notification.created_at)}
                        </p>
                      </div>
                      <div className="w-2 h-2 bg-blue-500 rounded-full mt-2" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>
        
        <TabsContent value="all" className="flex-1">
          <ScrollArea className="h-[400px]">
            {data?.notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-500 p-8">
                <BellRing className="h-12 w-12 mb-2 opacity-30" />
                <p className="text-sm">Nenhuma notificação</p>
              </div>
            ) : (
              <div className="divide-y">
                {data?.notifications.map((notification: any) => (
                  <div
                    key={notification.id}
                    className={`p-4 cursor-pointer transition-colors hover:bg-gray-50 ${
                      !notification.read_at ? "bg-blue-50" : ""
                    }`}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <div className="flex items-start gap-3">
                      {getNotificationIcon(notification.notification_type)}
                      <div className="flex-1">
                        <p className="text-sm font-medium">
                          {notification.title}
                        </p>
                        <p className="text-xs text-gray-600 mt-1">
                          {notification.message}
                        </p>
                        {notification.task && (
                          <p className="text-xs text-gray-400 mt-1">
                            Atividade: {notification.task.taskCode}
                          </p>
                        )}
                        <p className="text-xs text-gray-400 mt-2">
                          {formatDate(notification.created_at)}
                        </p>
                      </div>
                      {!notification.read_at && (
                        <div className="w-2 h-2 bg-blue-500 rounded-full mt-2" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}