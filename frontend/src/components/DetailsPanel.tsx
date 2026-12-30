import {
  Calendar,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Globe,
  Loader2,
  Sparkles,
  Tag,
} from 'lucide-react';
import type { OrgCardData } from '../lib/api';

interface DetailsPanelProps {
  org: OrgCardData | null;
  candidates: OrgCardData[];
  loading: boolean;
  onSelectOrg: (org: OrgCardData) => void;
  onAskAboutOrg: (orgName: string) => void;
}

function makeGoodFirstIssueUrl(repoUrl: string): string | null {
  if (!repoUrl.includes('github.com/')) return null;
  const parts = repoUrl.replace('https://github.com/', '').split('/').filter(Boolean);
  if (parts.length < 2) return null;
  return `${repoUrl.replace(/\/$/, '')}/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22`;
}

export function DetailsPanel({
  org,
  candidates,
  loading,
  onSelectOrg,
  onAskAboutOrg,
}: DetailsPanelProps) {
  if (loading) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#F26419]" />
        <p className="mt-2 font-mono text-xs text-[#6B6559]">Loading organization details...</p>
      </div>
    );
  }

  if (!org) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-[#D8D1C4] px-4 py-3.5">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#181715]">
            Details
          </span>
          <span className="font-mono text-[11px] text-[#787163]">Inspector</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          {candidates.length > 0 ? (
            <div className="space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#787163]">
                Latest Matches ({candidates.length})
              </p>
              <p className="text-xs text-[#5D574C]">
                Click any organization below to inspect its GSoC history, past projects, and repositories.
              </p>
              <div className="space-y-2">
                {candidates.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectOrg(c)}
                    className="flex w-full items-center justify-between rounded-lg border border-[#D8D1C4] bg-[#FAF7F2] px-3 py-2 text-left hover:border-[#181715] hover:bg-white"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-[#181715]">
                        {c.name}
                      </p>
                      <p className="font-mono text-[10px] text-[#787163]">
                        {c.years_count} yrs · {c.total_projects} projects
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#F26419]">Open</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-10 rounded-xl border border-dashed border-[#CEC6B6] bg-[#FAF7F2]/60 p-4 text-center">
              <FolderGit2 className="mx-auto h-6 w-6 text-[#9D9587]" />
              <p className="mt-2 font-mono text-xs font-semibold text-[#181715]">
                No organization selected
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#6B6559]">
                Ask about ML, Python, or 2026 GSoC orgs in chat, then click any org card or ask for
                details to inspect it here.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const hostingLabel =
    org.hosting_type === 'github'
      ? 'GitHub'
      : org.hosting_type === 'gitlab'
        ? 'GitLab (External)'
        : 'Self-hosted / Other';

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[#D8D1C4] px-4 py-3.5">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#181715]">
          Details
        </span>
        {org.snapshot_date && (
          <span className="font-mono text-[10px] text-[#787163]">
            Snapshot {org.snapshot_date}
          </span>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4 custom-scrollbar">
        {/* Org Header */}
        <section className="space-y-2 border-b border-[#E3DDD0] pb-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#787163]">
                Organization
              </p>
              <h3 className="mt-0.5 font-mono text-sm font-bold text-[#181715]">{org.name}</h3>
            </div>
            {org.website_url && (
              <a
                href={org.website_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#D8D1C4] bg-white px-2 py-1 font-mono text-[11px] text-[#181715] hover:border-[#181715]"
              >
                <Globe className="h-3 w-3" />
                Site
              </a>
            )}
          </div>

          {org.description && (
            <p className="text-xs leading-relaxed text-[#423E37]">{org.description}</p>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-lg border border-[#E0D9CA] bg-[#FAF7F2] px-2.5 py-2">
              <p className="font-mono text-[10px] text-[#787163]">Status</p>
              <p className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-medium text-[#181715]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    org.last_year === 2026 ? 'bg-[#22A06B]' : 'bg-[#D97706]'
                  }`}
                />
                {org.last_year === 2026 ? 'Active in 2026' : `Last seen ${org.last_year}`}
              </p>
            </div>
            <div className="rounded-lg border border-[#E0D9CA] bg-[#FAF7F2] px-2.5 py-2">
              <p className="font-mono text-[10px] text-[#787163]">Consistency</p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-[#181715]">
                {org.years_count} yrs · {org.total_projects} proj
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAskAboutOrg(org.name)}
            className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#181715] bg-[#181715] px-3 py-1.5 font-mono text-[11px] font-medium text-white hover:bg-[#2F2D28]"
          >
            <Sparkles className="h-3 w-3 text-[#F26419]" />
            Ask AI about {org.name}
          </button>
        </section>

        {/* Year Breakdown */}
        {org.years && org.years.length > 0 && (
          <section className="space-y-2 border-b border-[#E3DDD0] pb-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#787163]">
              <Calendar className="h-3 w-3" />
              GSoC Accepted Projects / Year
            </div>
            <div className="flex flex-wrap gap-1.5">
              {org.years.map((y) => (
                <span
                  key={y.year}
                  className="rounded-md border border-[#DCD5C7] bg-[#FAF7F2] px-2 py-1 font-mono text-[11px] text-[#181715]"
                >
                  <span className="font-semibold">{y.year}</span>:{' '}
                  <span className="text-[#F26419]">{y.projects_count}</span>
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Connections / Repositories */}
        <section className="space-y-2 border-b border-[#E3DDD0] pb-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#787163]">
              <GitBranch className="h-3 w-3" />
              Repositories
            </span>
            <span className="rounded bg-[#E7E0D3] px-1.5 py-0.5 font-mono text-[10px] text-[#4A463E]">
              {hostingLabel}
            </span>
          </div>

          {org.repositories && org.repositories.length > 0 ? (
            <div className="space-y-2">
              {org.repositories.slice(0, 8).map((repo) => {
                const gfiUrl = makeGoodFirstIssueUrl(repo.url);
                return (
                  <div
                    key={repo.full_name}
                    className="rounded-lg border border-[#DCD5C7] bg-[#FAF7F2] px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={repo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-xs font-medium text-[#181715] hover:text-[#F26419]"
                      >
                        <span className="truncate">{repo.full_name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      {repo.stars !== null && (
                        <span className="shrink-0 font-mono text-[10px] text-[#6B6559]">
                          ★ {repo.stars}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#6B6559]">
                      {gfiUrl && (
                        <a
                          href={gfiUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#157347] hover:underline"
                        >
                          good first issues →
                        </a>
                      )}
                      {repo.merged_prs_12m !== null && (
                        <span>{repo.merged_prs_12m} PRs (12m)</span>
                      )}
                    </div>
                  </div>
                );
              })}
              {org.repositories.length > 8 && (
                <p className="font-mono text-[10px] text-[#787163]">
                  +{org.repositories.length - 8} more repositories in snapshot
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#6B6559]">
              {org.github_org ? (
                <a
                  href={`https://github.com/${org.github_org}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[#F26419] hover:underline"
                >
                  github.com/{org.github_org} <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                'Hosted externally — check the organization website above.'
              )}
            </p>
          )}
        </section>

        {/* Skills / Technologies */}
        <section className="space-y-2 border-b border-[#E3DDD0] pb-4">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#787163]">
            <Tag className="h-3 w-3" />
            Technologies &amp; Topics
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(org.technologies || []).map((t) => (
              <span
                key={t}
                className="rounded-md border border-[#DCD5C7] bg-white px-2 py-0.5 font-mono text-[11px] text-[#181715]"
              >
                {t}
              </span>
            ))}
            {(org.topics || []).slice(0, 6).map((topic) => (
              <span
                key={topic}
                className="rounded-md border border-[#E5DFD2] bg-[#EDE8DC] px-2 py-0.5 font-mono text-[11px] text-[#5D574C]"
              >
                #{topic}
              </span>
            ))}
          </div>
        </section>

        {/* Recent GSoC Projects */}
        {org.recent_projects && org.recent_projects.length > 0 && (
          <section className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#787163]">
              Recent Accepted Projects
            </p>
            <div className="space-y-2">
              {org.recent_projects.map((p, idx) => (
                <div
                  key={`${p.year}-${idx}`}
                  className="rounded-lg border border-[#DCD5C7] bg-[#FAF7F2] p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-mono text-xs font-semibold text-[#181715]">{p.title}</p>
                    <span className="shrink-0 rounded bg-[#E7E0D3] px-1.5 py-0.5 font-mono text-[10px] text-[#4A463E]">
                      {p.year}
                    </span>
                  </div>
                  {p.short_description && (
                    <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-[#5D574C]">
                      {p.short_description}
                    </p>
                  )}
                  {p.code_url && (
                    <a
                      href={p.code_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#F26419] hover:underline"
                    >
                      Project code <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
