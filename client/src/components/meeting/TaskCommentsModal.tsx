// client/src/components/meeting/TaskCommentsModal.tsx
import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Send, User, BellRing, X } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MentionInput } from "./MentionInput";
import { useAuth } from "@/contexts/AuthContext";
import { ScrollArea } from "@/components/ui/scroll-area";

interface TaskCommentsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: number;
  taskName: string;
  canComment: boolean;
  currentWeekNumber: number;
  onCommentAdded?: () => void;
}

export function TaskCommentsModal({
  open,
  onOpenChange,
  taskId,
  taskName,
  canComment,
  currentWeekNumber,
  onCommentAdded,
}: TaskCommentsModalProps) {
  const [newComment, setNewComment] = useState("");
  const [comments, setComments] = useState<any[]>([]);
  const [commentsCount, setCommentsCount] = useState(0);
  const [hasUnreadMentions, setHasUnreadMentions] = useState(false);
  const [highlightedComments, setHighlightedComments] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();

  const addComment = trpc.taskComment.addComment.useMutation({
    onSuccess: () => {
      setNewComment("");
      loadComments();
      if (onCommentAdded) onCommentAdded();
    },
  });

  const markCommentAsRead = trpc.taskComment.markCommentAsRead.useMutation({
    onSuccess: () => {
      loadComments();
    },
  });

  const loadComments = async () => {
    if (!open) return;

    setIsLoading(true);
    try {
      const commentsData = await trpc.taskComment.getComments.query({ taskId });
      setComments(commentsData);
      setCommentsCount(commentsData.length);

      if (user) {
        const hasUnread = await trpc.taskComment.hasUnreadMentions.query({ taskId });
        setHasUnreadMentions(hasUnread);

        const mentions = new Set<number>();
        commentsData.forEach((comment: any) => {
          const isMentioningMe = comment.comment && comment.comment.toLowerCase().includes(`@${user.name.toLowerCase()}`);
          const isUnread = !comment.read_by_user;
          if (isMentioningMe && isUnread) {
            mentions.add(comment.id);
          }
        });
        setHighlightedComments(mentions);
      }
    } catch (err) {
      console.error("[TaskCommentsModal] Erro ao carregar:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadComments();
    }
  }, [open, taskId]);

  const handleSubmit = () => {
    if (!newComment.trim()) return;
    addComment.mutateAsync({
      taskId,
      comment: newComment,
      weekNumber: currentWeekNumber,
    });
  };

  const handleCommentClick = async (commentId: number) => {
    if (highlightedComments.has(commentId)) {
      await markCommentAsRead.mutateAsync({ commentId });
      setHighlightedComments((prev) => {
        const newSet = new Set(prev);
        newSet.delete(commentId);
        return newSet;
      });
      const hasUnread = await trpc.taskComment.hasUnreadMentions.query({ taskId });
      setHasUnreadMentions(hasUnread);
    }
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Comentários - {taskName}</span>
            {hasUnreadMentions && (
              <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded-full flex items-center gap-1">
                <BellRing className="w-3 h-3" />
                Menções não lidas
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-hidden flex flex-col">
          {isLoading ? (
            <div className="text-center text-gray-500 py-8">Carregando comentários...</div>
          ) : (
            <ScrollArea className="flex-1 pr-4">
              <div className="space-y-3">
                {hasUnreadMentions && (
                  <div className="bg-yellow-50 border-l-4 border-yellow-500 p-3 rounded flex items-center gap-2 text-sm">
                    <BellRing className="w-4 h-4 text-yellow-600" />
                    <span className="text-yellow-700 font-medium">
                      🔔 Você foi mencionado em um comentário! Clique no comentário para marcar como lido.
                    </span>
                  </div>
                )}

                {comments.map((comment: any) => {
                  const isHighlighted = highlightedComments.has(comment.id);
                  return (
                    <div
                      key={comment.id}
                      className={`border-b pb-2 last:border-0 p-3 rounded-lg transition-all cursor-pointer ${
                        isHighlighted
                          ? "bg-yellow-50 border-l-4 border-l-yellow-500 hover:bg-yellow-100"
                          : "hover:bg-gray-50"
                      }`}
                      onClick={() => handleCommentClick(comment.id)}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <User className="w-3 h-3 text-gray-400" />
                        <span className="text-sm font-medium">{comment.user_name}</span>
                        <span className="text-xs text-gray-400">{formatDate(comment.created_at)}</span>
                        {comment.comment_week && (
                          <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                            Semana {comment.comment_week}
                          </span>
                        )}
                        {isHighlighted && (
                          <span className="text-xs bg-yellow-200 text-yellow-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <BellRing className="w-3 h-3" />
                            Nova menção
                          </span>
                        )}
                      </div>
                      <p className="text-sm mt-1 whitespace-pre-wrap">{renderCommentWithMentions(comment.comment)}</p>
                    </div>
                  );
                })}

                {comments.length === 0 && (
                  <p className="text-sm text-gray-400 text-center py-4">Nenhum comentário ainda</p>
                )}
              </div>
            </ScrollArea>
          )}

          {canComment && (
            <div className="mt-4 pt-4 border-t">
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
            </div>
          )}
        </div>

        <DialogFooter className="mt-4 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            <X className="w-4 h-4 mr-1" />
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}