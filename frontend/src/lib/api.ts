const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

export interface ProviderConfig {
  label: string;
  default_model: string;
  models: string[];
  allow_custom_model: boolean;
}

export type ProvidersMap = Record<string, ProviderConfig>;

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface SessionState {
  candidate_org_ids: number[];
  selected_org_id: number | null;
}

export interface OrgYearCount {
  year: number;
  projects_count: number;
}

export interface OrgProject {
  year: number;
  title: string;
  short_description: string | null;
  code_url: string | null;
}

export interface OrgRepo {
  full_name: string;
  url: string;
  description: string | null;
  primary_language: string | null;
  stars: number | null;
  merged_prs_12m: number | null;
  open_good_first_issues: number | null;
  last_pushed_at: string | null;
}

export interface OrgCardData {
  id: number;
  slug: string;
  name: string;
  category: string | null;
  description: string | null;
  technologies: string[];
  topics: string[];
  years_count: number;
  total_projects: number;
  first_year: number | null;
  last_year: number | null;
  hosting_type: string | null;
  github_org: string | null;
  website_url: string | null;
  snapshot_date: string | null;
  years?: OrgYearCount[];
  recent_projects?: OrgProject[];
  repositories?: OrgRepo[];
}

export interface ChatResponse {
  reply: string;
  cards: OrgCardData[];
  session_state: SessionState;
}

export async function checkHealth(): Promise<boolean> {
  const res = await fetch(`${API_BASE}/health`);
  return res.ok;
}

export async function fetchProviders(): Promise<ProvidersMap> {
  const res = await fetch(`${API_BASE}/providers`);
  if (!res.ok) throw new Error('Failed to load providers');
  return res.json();
}

export async function fetchOrgDetails(orgId: number): Promise<OrgCardData> {
  const res = await fetch(`${API_BASE}/orgs/${orgId}`);
  if (!res.ok) throw new Error('Failed to load organization details');
  return res.json();
}

export async function sendChat(payload: {
  provider: string;
  model: string;
  api_key: string;
  messages: ChatMessage[];
  session_state: SessionState;
}): Promise<ChatResponse> {
  const res = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) detail = err.detail;
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }

  return res.json();
}
