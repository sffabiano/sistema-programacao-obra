// client/src/components/meeting/TaskComments.tsx
import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MessageSquare, Send, User, BellRing, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MentionInput } from "./MentionInput";
import { useAuth } from "@/contexts/AuthContext";

interface TaskCommentsProps {
  taskId: number;
  taskName: string;
  canComment: boolean;
}

export function TaskComments({ taskId, taskName, canComment }: TaskCommentsProps) {
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [highlightedComments, setHighlightedComments] = useState<Set<number>>(new Set());
  const [hasUnreadMention, setHasUnreadMention] = useState(false);
  const { user } = useAuth();
  
  const { data: comments, refetch } = trpc.taskComment.getComments.useQuery(
    { taskId },
    { enabled: true }
  );
  
  const addComment = trpc.taskComment.addComment.useMutation({
    onSuccess: () => {
      setNewComment("");
      refetch();
    },
  });
  
  // Verificar comentários que mencionam o usuário atual
  useEffect(() => {
    if (comments && user) {
      const mentions = new Set<number>();
      let hasUnread = false;
      
      comments.forEach((comment: any) => {
        // Verificar se o comentário menciona o nome do usuário atual
        const userName = user.name?.toLowerCase() || "";
        const commentText = comment.comment?.toLowerCase() || "";
        
        if (commentText.includes(`@${userName}`)) {
          mentions.add(comment.id);
          // Se o comentário não foi lido pelo usuário (marcar como não lido)
          if (!comment.read_by_user) {
            hasUnread = true;
          }
        }
      });
      
      setHighlightedComments(mentions);
      setHasUnreadMention(hasUnread);
    }
  }, [comments, user]);
  
  const handleSubmit = () => {
    if (!newComment.trim()) return;
    addComment.mutateAsync({ taskId, comment: newComment });
  };
  
  const formatDate = (date: Date | string) => {
    return format(new Date(date), "dd/MM/yyyy HH:mm", { locale: ptBR });
  };
  
  // Função para destacar menções no texto
  const renderCommentWithMentions = (comment: string) => {
    const parts = comment.split(/(@\w+)/g);
    return parts.map((part, index) => {
      if (part.startsWith("@")) {
        const isMentioningMe = user && part.toLowerCase() === `@${user.name?.toLowerCase()}`;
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
        Comentários ({comments?.length || 0})
        {/* Alerta visual no botão de comentários */}
        {hasUnreadMention && !showComments && (
          <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-yellow-500 animate-pulse" />
        )}
        {hasUnreadMention && !showComments && (
          <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-yellow-500 animate-pulse flex items-center justify-center text-[10px] text-white font-bold">
            !
          </span>
        )}
      </Button>
      
      {showComments && (
        <Card className="mt-2 border-2 transition-all" style={{
          borderColor: hasUnreadMention ? "#eab308" : undefined
        }}>
          <CardContent className="p-3 space-y-3">
            {/* Alerta de menção não lida */}
            {hasUnreadMention && (
              <div className="bg-yellow-50 border-l-4 border-yellow-500 p-2 rounded flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 text-yellow-600" />
                <span className="text-yellow-700">
                  Você foi mencionado em um comentário! 🔔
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
                        ? "bg-yellow-50 border-l-4 border-l-yellow-500 shadow-sm" 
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
                      {isHighlighted && (
                        <span className="text-xs bg-yellow-200 text-yellow-800 px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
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