import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, Send } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

interface TaskCommentsProps {
  taskId: number;
  taskName: string;
  canComment?: boolean;
}

export function TaskComments({ taskId, taskName, canComment = true }: TaskCommentsProps) {
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState("");
  
  const { data: comments, refetch } = trpc.taskComment.getComments.useQuery({ taskId });
  
  const addComment = trpc.taskComment.addComment.useMutation({
    onSuccess: () => {
      toast.success("Comentário adicionado");
      setNewComment("");
      refetch();
    },
    onError: (error: any) => {
      toast.error(error.message);
    },
  });
  
  const handleAddComment = () => {
    if (!newComment.trim()) return;
    addComment.mutate({ taskId, comment: newComment });
  };
  
  return (
    <div className="mt-3">
      <button
        onClick={() => setShowComments(!showComments)}
        className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
      >
        <MessageSquare className="w-3 h-3" />
        {comments?.length || 0} comentários
      </button>
      
      {showComments && (
        <div className="mt-2 space-y-2">
          {comments?.map((comment: any) => (
            <div key={comment.id} className="bg-gray-50 rounded p-2 text-xs">
              <div className="flex justify-between">
                <span className="font-medium">{comment.user_name}</span>
                <span className="text-gray-400">
                  {format(new Date(comment.created_at), "dd/MM/yyyy HH:mm")}
                </span>
              </div>
              <p className="text-gray-700 mt-1">{comment.comment}</p>
            </div>
          ))}
          
          {canComment && (
            <div className="flex gap-2 mt-2">
              <Textarea
                placeholder="Adicionar comentário..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                className="text-xs min-h-[60px]"
              />
              <Button
                size="sm"
                onClick={handleAddComment}
                disabled={addComment.isPending || !newComment.trim()}
                className="self-end"
              >
                <Send className="w-3 h-3" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}