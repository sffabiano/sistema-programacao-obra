// client/src/components/meeting/TaskCommentsButton.tsx
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { MessageSquare, BellRing } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { TaskCommentsModal } from "./TaskCommentsModal";
import { useAuth } from "@/contexts/AuthContext";

interface TaskCommentsButtonProps {
  taskId: number;
  taskName: string;
  canComment: boolean;
  currentWeekNumber: number;
}

export function TaskCommentsButton({ taskId, taskName, canComment, currentWeekNumber }: TaskCommentsButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [commentsCount, setCommentsCount] = useState(0);
  const [hasUnreadMentions, setHasUnreadMentions] = useState(false);
  const { user } = useAuth();

  const loadData = async () => {
    if (!user) return;

    try {
      const [count, hasUnread] = await Promise.all([
        trpc.taskComment.getComments.query({ taskId }).then((data) => data.length),
        trpc.taskComment.hasUnreadMentions.query({ taskId }),
      ]);
      setCommentsCount(count);
      setHasUnreadMentions(hasUnread);
    } catch (err) {
      console.error("[TaskCommentsButton] Erro ao carregar:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, [taskId, user]);

  const handleCommentAdded = () => {
    loadData();
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setModalOpen(true)}
        className="relative text-gray-500 hover:text-gray-700"
      >
        <MessageSquare className="w-4 h-4 mr-1" />
        <span className={hasUnreadMentions ? "font-bold text-yellow-600" : ""}>
          Comentários ({commentsCount})
        </span>
        {hasUnreadMentions && (
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-yellow-500"></span>
          </span>
        )}
      </Button>

      <TaskCommentsModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        taskId={taskId}
        taskName={taskName}
        canComment={canComment}
        currentWeekNumber={currentWeekNumber}
        onCommentAdded={handleCommentAdded}
      />
    </>
  );
}