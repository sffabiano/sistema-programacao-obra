// client/src/components/meeting/MentionInput.tsx
import { useState, useRef, useEffect, forwardRef } from "react";
import { trpc } from "@/lib/trpc";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";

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
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    
    const { data: users } = trpc.notification.getUsersForMention.useQuery(
      { search: mentionSearch },
      { enabled: showMentions }
    );
    
    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "@") {
        setShowMentions(true);
        setMentionSearch("");
      }
    };
    
    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      const cursorPos = e.target.selectionStart;
      setCursorPosition(cursorPos);
      
      // Verificar se ainda está em modo de menção
      const textBeforeCursor = newValue.substring(0, cursorPos);
      const lastAtIndex = textBeforeCursor.lastIndexOf("@");
      
      if (lastAtIndex !== -1) {
        const afterAt = textBeforeCursor.substring(lastAtIndex + 1);
        const hasSpace = afterAt.includes(" ");
        
        if (!hasSpace) {
          setShowMentions(true);
          setMentionSearch(afterAt);
        } else {
          setShowMentions(false);
        }
      } else {
        setShowMentions(false);
      }
      
      onChange(newValue);
    };
    
    const insertMention = (user: { name: string; email: string }) => {
      const textBefore = value.substring(0, cursorPosition);
      const textAfter = value.substring(cursorPosition);
      const lastAtIndex = textBefore.lastIndexOf("@");
      const textBeforeMention = textBefore.substring(0, lastAtIndex);
      const newValue = `${textBeforeMention}@${user.name} ${textAfter}`;
      
      onChange(newValue);
      setShowMentions(false);
      
      // Focar no textarea
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
      }, 50);
    };
    
    return (
      <div className="relative">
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
        />
        
        {showMentions && users && users.length > 0 && (
          <div className="absolute bottom-full left-0 mb-1 w-64 bg-white border rounded-lg shadow-lg z-50">
            <ScrollArea className="max-h-48">
              {users.map((user) => (
                <div
                  key={user.id}
                  className="p-2 cursor-pointer hover:bg-gray-100 transition-colors"
                  onClick={() => insertMention(user)}
                >
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-xs text-gray-500">{user.email}</p>
                </div>
              ))}
            </ScrollArea>
          </div>
        )}
      </div>
    );
  }
);

MentionInput.displayName = "MentionInput";