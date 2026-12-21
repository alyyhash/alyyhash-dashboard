// Instagram API with Unified Login (Meta's current method for new apps). Docs:
// https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
// One login shares any number of Instagram professional accounts from a Business Portfolio.
// Tokens are Business Integration System User tokens and only work on graph.facebook.com.

const VERSION = process.env.META_API_VERSION || "v27.0";
// Hosts can be overridden for local testing against a mock server.
const GRAPH_HOST = process.env.META_GRAPH_BASE || "https://graph.facebook.com";
const DIALOG_HOST = process.env.META_DIALOG_BASE || "https://www.facebook.com";
const GRAPH = `${GRAPH_HOST}/${VERSION}`;

export class IgError extends Error {
  constructor(
    message: string,
    public code?: number,
    public transient = false,
    public authExpired = false,
  ) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error || {};
    const msg = e.error_user_msg || e.message || `Meta API error (HTTP ${res.status})`;
    // Rate limits and server errors are worth retrying later.
    const transient = res.status >= 500 || [1, 2, 4, 17, 32, 613].includes(e.code) || !!e.is_transient;
    const authExpired = e.code === 190;
    throw new IgError(authExpired ? `Reconnect needed: ${msg}` : msg, e.code, transient, authExpired);
  }
  return body as T;
}

const q = (params: Record<string, string>) => new URLSearchParams(params).toString();
const post = (params: Record<string, string>) => ({ method: "POST", body: new URLSearchParams(params) });

export function redirectUri() {
  return `${process.env.APP_URL}/api/instagram/callback`;
}

export function isConfigured() {
  return !!(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_LOGIN_CONFIG_ID);
}

export function authorizeUrl(state: string) {
  return `${DIALOG_HOST}/dialog/oauth?${q({
    client_id: process.env.META_APP_ID!,
    config_id: process.env.META_LOGIN_CONFIG_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    state,
  })}`;
}

export async function exchangeCode(code: string) {
  const r = await call<{ access_token: string; expires_in?: number }>(
    `${GRAPH}/oauth/access_token?${q({
      client_id: process.env.META_APP_ID!,
      client_secret: process.env.META_APP_SECRET!,
      redirect_uri: redirectUri(),
      code,
    })}`,
  );
  return { token: r.access_token, expiresAt: r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : null };
}

// Instagram accounts the person picked during login.
export async function assignedAccounts(token: string) {
  const out: { id: string; username: string }[] = [];
  let url: string | null = `${GRAPH}/me/assigned_instagram_accounts?${q({ fields: "id,username", limit: "100", access_token: token })}`;
  for (let page = 0; url && page < 20; page++) {
    const r: { data: { id: string; username: string }[]; paging?: { next?: string } } = await call(url);
    out.push(...r.data.map((a) => ({ id: String(a.id), username: a.username })));
    const next = r.paging?.next;
    url = next && next.startsWith(GRAPH_HOST) ? next : null;
  }
  return out;
}

export type IgProfile = {
  id: string;
  username: string;
  name?: string;
  profile_picture_url?: string;
  biography?: string;
  followers_count?: number;
  media_count?: number;
};

export async function getProfile(igUserId: string, token: string) {
  const fields = "id,username,name,profile_picture_url,biography,followers_count,media_count";
  return call<IgProfile>(`${GRAPH}/${igUserId}?${q({ fields, access_token: token })}`);
}

export async function createReelContainer(igUserId: string, token: string, videoUrl: string, caption: string, shareToFeed: boolean) {
  const r = await call<{ id: string }>(
    `${GRAPH}/${igUserId}/media`,
    post({ media_type: "REELS", video_url: videoUrl, caption, share_to_feed: String(shareToFeed), access_token: token }),
  );
  return r.id;
}

export async function containerStatus(containerId: string, token: string) {
  return call<{ status_code: "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED"; status?: string }>(
    `${GRAPH}/${containerId}?${q({ fields: "status_code,status", access_token: token })}`,
  );
}

export async function publishContainer(igUserId: string, token: string, containerId: string) {
  const r = await call<{ id: string }>(`${GRAPH}/${igUserId}/media_publish`, post({ creation_id: containerId, access_token: token }));
  return r.id;
}

export async function getMedia(mediaId: string, token: string) {
  return call<{ permalink?: string; like_count?: number; comments_count?: number }>(
    `${GRAPH}/${mediaId}?${q({ fields: "permalink,like_count,comments_count", access_token: token })}`,
  );
}

export async function getMediaInsights(mediaId: string, token: string) {
  const r = await call<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(
    `${GRAPH}/${mediaId}/insights?${q({ metric: "views,reach,likes,comments,shares,saved", access_token: token })}`,
  );
  const out: Record<string, number> = {};
  for (const m of r.data) out[m.name] = m.total_value?.value ?? m.values?.[0]?.value ?? 0;
  return out;
}

export async function publishingQuota(igUserId: string, token: string) {
  const r = await call<{ data: { quota_usage: number; config?: { quota_total: number } }[] }>(
    `${GRAPH}/${igUserId}/content_publishing_limit?${q({ fields: "quota_usage,config", access_token: token })}`,
  );
  return { used: r.data[0]?.quota_usage ?? 0, total: r.data[0]?.config?.quota_total ?? null };
}
