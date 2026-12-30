import ReactMarkdown from 'react-markdown';
import { Clock } from 'lucide-react';
import type { OrgCardData } from '../lib/api';
import { OrgCard } from './OrgCard';

export interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  cards?: OrgCardData[];
  elapsedSec?: number;
}

interface MessageBubbleProps {
  message: UiMessage;
  selectedOrgId: number | null;
  onSelectOrg: (org: OrgCardData) => void;
}

export function MessageBubble({
  message,
  selectedOrgId,
  onSelectOrg,
}: MessageBubbleProps) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] rounded-2xl rounded-br-sm border border-[#181715]/15 bg-[#F26419] px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="max-w-[92%] text-sm leading-relaxed text-[#22201C]">
        <div className="prose-sm space-y-2 [&_a]:font-mono [&_a]:text-[#F26419] [&_a]:underline [&_code]:rounded [&_code]:bg-[#EDE7DA] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_h1]:font-mono [&_h1]:text-base [&_h1]:font-bold [&_h2]:font-mono [&_h2]:text-sm [&_h2]:font-bold [&_h3]:font-mono [&_h3]:text-xs [&_h3]:font-bold [&_li]:ml-4 [&_li]:list-disc [&_ol]:ml-4 [&_ol]:list-decimal [&_strong]:font-semibold [&_strong]:text-[#181715]">
          <ReactMarkdown>{message.content}</ReactMarkdown>
        </div>

        {message.elapsedSec !== undefined && (
          <div className="mt-2 inline-flex items-center gap-1.5 font-mono text-[11px] text-[#7D7669]">
            <Clock className="h-3 w-3" />
            Answered in {message.elapsedSec.toFixed(1)}s
          </div>
        )}
      </div>

      {message.cards && message.cards.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {message.cards.map((org) => (
            <OrgCard
              key={org.id}
              org={org}
              isSelected={selectedOrgId === org.id}
              onSelect={onSelectOrg}
            />
          ))}
        </div>
      )}
    </div>
  );
}
