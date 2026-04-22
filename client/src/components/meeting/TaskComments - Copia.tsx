import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquare, Trash2, Send } from "lucide-react";
import { toast } from "sonner";

interface TaskCommentsProps {
  taskId: number;
  taskName: string;
}

export function TaskComments({ taskId, taskName }: TaskCommentsProps) {
  const [newComment, setNewComment] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const utils = trpc.useUtils();

  const { data: comments, refetch: refetchComments } = trpc.taskComment.getComments.useQuery(
    { taskId },
    { enabled: isOpen }
  );

  const addCommentMutation = trpc.taskComment.addComment.useMutation({
    onSuccess: () => {
      toast.success("Comentário adicionado");
      setNewComment("");
      refetchComments();
    },
    onError: (error) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const deleteCommentMutation = trpc.taskComment.deleteComment.useMutation({
    onSuccess: () => {
      toast.success("Comentário removido");
      refetchComments();
    },
    onError: (error) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  const handleAddComment = () => {
    if (!newComment.trim()) {
      toast.error("Digite um comentário");
      return;
    }
    addCommentMutation.mutate({ taskId, comment: newComment });
  };

  const handleDeleteComment = (commentId: number) => {
    if (confirm("Tem certeza que deseja excluir este comentário?")) {
      deleteCommentMutation.mutate({ commentId });
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2);
  };

  return (
    <div className="mt-3 border-t pt-3">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
      >
        <MessageSquare className="w-4 h-4" />
        {isOpen ? "Ocultar comentários" : "Mostrar comentários"}
        {comments && comments.length > 0 && (
          <span className="bg-gray-200 text-gray-700 rounded-full px-2 py-0.5 text-xs">
            {comments.length}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="mt-3 space-y-3">
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {comments && comments.length > 0 ? (
              comments.map((comment: any) => (
                <div key={comment.id} className="bg-gray-50 rounded-lg p-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <Avatar className="w-6 h-6">
                        <AvatarFallback className="text-xs bg-blue-100 text-blue-800">
                          {getInitials(comment.user_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <span className="text-sm font-medium">{comment.user_name}</span>
                        <span className="text-xs text-gray-400 ml-2">
                          {format(new Date(comment.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteComment(comment.id)}
                      className="h-6 w-6 p-0 text-gray-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                  <p className="text-sm text-gray-700 mt-1 ml-8">{comment.comment}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-gray-400 text-center py-2">
                Nenhum comentário ainda.
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <Textarea
              placeholder="Digite seu comentário..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="flex-1 text-sm resize-none"
              rows={2}
            />
            <Button
              size="sm"
              onClick={handleAddComment}
              disabled={addCommentMutation.isPending}
              className="self-end"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}