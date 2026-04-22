// client/src/components/meeting/MentionInput.tsx
import { useState, useRef, useEffect, forwardRef } from "react";
import { trpc } from "@/lib/trpc";
import { Textarea } from "@/components/ui/textarea";
import { User, AtSign } from "lucide-react";

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export const MentionInput = forwardRef<HTMLTextAreaElement, MentionInputProps>(
  ({ value, onChange, placeholder, className, disabled }, ref) => {
    const [showMentions, setShowMentions] = useState(false);
    const [mentionSearch, setMentionSearch] = useState("");
    const [cursorPosition, setCursorPosition] = useState(0);
    const [mentionStartIndex, setMentionStartIndex] = useState(0);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    
    // CORREÇÃO: Usar taskComment.getUsersForMention
    const { data: users, isLoading } = trpc.taskComment.getUsersForMention.useQuery(
      { search: mentionSearch },
      { enabled: showMentions }
    );
    
    useEffect(() => {
      setSelectedIndex(0);
    }, [users]);
    
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "@") {
        setShowMentions(true);
        setMentionSearch("");
        setMentionStartIndex((e.target as HTMLTextAreaElement).selectionStart);
        setSelectedIndex(0);
      } else if (e.key === "Escape") {
        setShowMentions(false);
      } else if (e.key === "ArrowDown" && showMentions && users && users.length > 0) {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % users.length);
      } else if (e.key === "ArrowUp" && showMentions && users && users.length > 0) {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + users.length) % users.length);
      } else if ((e.key === "Enter" || e.key === "Tab") && showMentions && users && users.length > 0) {
        e.preventDefault();
        insertMention(users[selectedIndex]);
      } else if (e.key === " " && showMentions) {
        setShowMentions(false);
      }
    };
    
    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      const cursorPos = e.target.selectionStart;
      setCursorPosition(cursorPos);
      
      const textBeforeCursor = newValue.substring(0, cursorPos);
      const lastAtIndex = textBeforeCursor.lastIndexOf("@");
      
      if (lastAtIndex !== -1 && lastAtIndex >= mentionStartIndex - 1) {
        const afterAt = textBeforeCursor.substring(lastAtIndex + 1);
        const hasSpace = afterAt.includes(" ");
        
        if (!hasSpace) {
          setShowMentions(true);
          setMentionSearch(afterAt);
          setMentionStartIndex(lastAtIndex);
          setSelectedIndex(0);
        } else {
          setShowMentions(false);
        }
      } else {
        setShowMentions(false);
      }
      
      onChange(newValue);
    };
    
    const insertMention = (user: { name: string; email: string; id: number }) => {
      const textBefore = value.substring(0, mentionStartIndex);
      const textAfter = value.substring(cursorPosition);
      const newValue = `${textBefore}@${user.name} ${textAfter}`;
      
      onChange(newValue);
      setShowMentions(false);
      
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newCursorPos = textBefore.length + user.name.length + 2;
          textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
        }
      }, 50);
    };
    
    return (
      <div className="relative w-full">
        <Textarea
          ref={(el) => {
            textareaRef.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={className}
          disabled={disabled}
          rows={3}
        />
        
        {showMentions && !isLoading && users && users.length > 0 && (
          <div className="absolute bottom-full left-0 mb-1 w-72 bg-white border rounded-lg shadow-lg z-50 overflow-hidden">
            {/* CORREÇÃO: div com overflow-y-auto em vez de ScrollArea */}
            <div className="max-h-48 overflow-y-auto">
              <div className="py-1">
                {users.map((user, index) => (
                  <div
                    key={user.id}
                    className={`px-3 py-2 cursor-pointer transition-colors flex items-center gap-3 ${
                      index === selectedIndex ? "bg-blue-50" : "hover:bg-gray-50"
                    }`}
                    onClick={() => insertMention(user)}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{user.name}</p>
                      <p className="text-xs text-gray-500 truncate">{user.email}</p>
                    </div>
                    <AtSign className="w-3 h-3 text-gray-400 flex-shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        
        {showMentions && !isLoading && users && users.length === 0 && mentionSearch && (
          <div className="absolute bottom-full left-0 mb-1 w-72 bg-white border rounded-lg shadow-lg z-50 p-3">
            <p className="text-sm text-gray-500 text-center">
              Nenhum usuário encontrado com "{mentionSearch}"
            </p>
          </div>
        )}
      </div>
    );
  }
);

MentionInput.displayName = "MentionInput";