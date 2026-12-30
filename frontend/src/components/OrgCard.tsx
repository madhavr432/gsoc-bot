import { ArrowUpRight, Layers } from 'lucide-react';
import type { OrgCardData } from '../lib/api';

interface OrgCardProps {
  org: OrgCardData;
  isSelected: boolean;
  onSelect: (org: OrgCardData) => void;
}

export function OrgCard({ org, isSelected, onSelect }: OrgCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(org)}
      className={`w-full rounded-xl border p-3 text-left transition ${
        isSelected
          ? 'border-[#181715] bg-[#FFF8F3] shadow-[3px_3px_0_#181715]'
          : 'border-[#D8D1C4] bg-[#FAF7F2] hover:border-[#181715] hover:bg-white'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="truncate font-mono text-xs font-semibold text-[#181715]">
              {org.name}
            </h4>
            {org.last_year === 2026 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F6EE] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#157347]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22A06B]" />
                2026
              </span>
            )}
          </div>
          {org.category && (
            <p className="mt-0.5 truncate text-[11px] text-[#787163]">{org.category}</p>
          )}
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#D8D1C4] bg-[#F4F0E8] px-2 py-0.5 font-mono text-[11px] font-medium text-[#181715]">
          <Layers className="h-3 w-3 text-[#F26419]" />
          {org.years_count}y · {org.total_projects}p
        </span>
      </div>

      {org.description && (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#4A463E]">
          {org.description}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {(org.technologies || []).slice(0, 4).map((tech) => (
            <span
              key={tech}
              className="rounded border border-[#E2DCCF] bg-[#F4F0E8] px-1.5 py-0.5 font-mono text-[10px] text-[#575145]"
            >
              {tech}
            </span>
          ))}
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] font-medium text-[#F26419]">
          Details <ArrowUpRight className="h-3 w-3" />
        </span>
      </div>
    </button>
  );
}
