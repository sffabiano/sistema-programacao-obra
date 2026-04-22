// client/src/components/meeting/TaskComments.tsx
import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MessageSquare, Send, User, BellRing } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MentionInput } from "./MentionInput";
import { useAuth } from "@/contexts/AuthContext";

interface TaskCommentsProps {
  taskId: number;
  taskName: string;
  canComment: boolean;
  currentWeekNumber: number;
}

export function TaskComments({ taskId, taskName, canComment, currentWeekNumber }: TaskCommentsProps) {
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [highlightedComments, setHighlightedComments] = useState<Set<number>>(new Set());
  const [hasUnreadMentions, setHasUnreadMentions] = useState(false);
  const [commentsCount, setCommentsCount] = useState(0);
  const { user } = useAuth();
  
  // Buscar APENAS a quantidade de comentários (sempre, sem abrir o painel)
  const { data: countData, refetch: refetchCount } = trpc.taskComment.getCommentsCount.useQuery(
    { taskId },
    { enabled: true }
  );
  
  // Buscar comentários completos apenas quando o painel for aberto
  const { data: comments, refetch: refetchComments } = trpc.taskComment.getComments.useQuery(
    { taskId },
    { enabled: showComments }
  );
  
  const addComment = trpc.taskComment.addComment.useMutation({
    onSuccess: () => {
      setNewComment("");
      refetchCount(); // Atualizar contagem
      if (showComments) {
        refetchComments(); // Recarregar comentários se estiver aberto
        checkUnreadMentions();
      }
    },
  });
  
  const checkUnreadMentions = async () => {
    if (!user) return;
    try {
      const result = await trpc.taskComment.hasUnreadMentions.query({ taskId });
      setHasUnreadMentions(result);
    } catch (err) {
      console.error("[TaskComments] Erro ao verificar menções:", err);
    }
  };
  
  // Atualizar contagem quando receber dados
  useEffect(() => {
    if (countData !== undefined) {
      setCommentsCount(countData);
    }
  }, [countData]);
  
  // Verificar menções quando o painel abrir
  useEffect(() => {
    if (showComments && user) {
      checkUnreadMentions();
    }
  }, [showComments, user]);
  
  // Verificar comentários que mencionam o usuário atual
  useEffect(() => {
    if (comments && user && showComments) {
      const mentions = new Set<number>();
      comments.forEach((comment: any) => {
        const isMentioningMe = comment.comment && comment.comment.toLowerCase().includes(`@${user.name.toLowerCase()}`);
        if (isMentioningMe) {
          mentions.add(comment.id);
        }
      });
      setHighlightedComments(mentions);
    }
  }, [comments, user, showComments]);
  
  const handleSubmit = () => {
    if (!newComment.trim()) return;
    addComment.mutateAsync({ 
      taskId, 
      comment: newComment,
      weekNumber: currentWeekNumber
    });
  };
  
  const formatDate = (date: Date | string) => {
    return format(new Date(date), "dd/MM/yyyy HH:mm", { locale: ptBR });
  };
  
  const renderCommentWithMentions = (comment: string) => {
    const parts = comment.split(/(@\w+)/g);
    return parts.map((part, index) => {
      if (part.startsWith("@")) {
        const isMentioningMe = user && part.toLowerCase() === `@${user.name.toLowerCase()}`;
        return (
          <span 
            key={index} 
            className={`font-medium ${isMentioningMe ? "text-yellow-600 bg-yellow-100 px-1 rounded" : "text-blue-600"}`}
          >
            {part}
          </span>
        );
      }
      return part;
    });
  };
  
  return (
    <div className="mt-3">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShowComments(!showComments)}
        className="text-gray-500 hover:text-gray-700 relative"
      >
        <MessageSquare className="w-4 h-4 mr-1" />
        <span className={hasUnreadMentions ? "font-bold text-yellow-600" : ""}>
          Comentários ({commentsCount})
        </span>
        {hasUnreadMentions && !showComments && (
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-yellow-500"></span>
          </span>
        )}
      </Button>
      
      {showComments && (
        <Card className="mt-2">
          <CardContent className="p-3 space-y-3">
            {hasUnreadMentions && (
              <div className="bg-yellow-50 border-l-4 border-yellow-500 p-3 rounded flex items-center gap-2 text-sm">
                <BellRing className="w-4 h-4 text-yellow-600" />
                <span className="text-yellow-700 font-medium">
                  🔔 Você foi mencionado em um comentário!
                </span>
              </div>
            )}
            
            {canComment && (
              <div className="flex gap-2">
                <MentionInput
                  value={newComment}
                  onChange={setNewComment}
                  placeholder="Adicione um comentário... Use @ para mencionar alguém"
                  className="flex-1 min-h-[80px]"
                />
                <Button
                  size="sm"
                  onClick={handleSubmit}
                  disabled={addComment.isPending || !newComment.trim()}
                  className="self-end"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            )}
            
            <div className="space-y-3 max-h-60 overflow-y-auto">
              {comments?.map((comment: any) => {
                const isHighlighted = highlightedComments.has(comment.id);
                return (
                  <div 
                    key={comment.id} 
                    className={`border-b pb-2 last:border-0 p-2 rounded-lg transition-all ${
                      isHighlighted 
                        ? "bg-yellow-50 border-l-4 border-l-yellow-500" 
                        : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <User className="w-3 h-3 text-gray-400" />
                      <span className="text-sm font-medium">
                        {comment.user_name}
                      </span>
                      <span className="text-xs text-gray-400">
                        {formatDate(comment.created_at)}
                      </span>
                      {comment.comment_week && (
                        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                          Semana {comment.comment_week}
                        </span>
                      )}
                      {isHighlighted && (
                        <span className="text-xs bg-yellow-200 text-yellow-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <BellRing className="w-3 h-3" />
                          Menção para você
                        </span>
                      )}
                    </div>
                    <p className="text-sm mt-1 whitespace-pre-wrap">
                      {renderCommentWithMentions(comment.comment)}
                    </p>
                  </div>
                );
              })}
              
              {comments?.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-2">
                  Nenhum comentário ainda
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}