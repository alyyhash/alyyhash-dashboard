
// Instagram API with Instagram Login (official). Docs:
// https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
const VERSION = process.env.IG_API_VERSION || "v23.0";
// Hosts can be overridden for local testing against a mock server.
const GRAPH_HOST = process.env.IG_GRAPH_BASE || "https://graph.instagram.com";
const OAUTH_HOST = process.env.IG_OAUTH_BASE || "https://api.instagram.com";
const GRAPH = `${GRAPH_HOST}/${VERSION}`;

export const IG_SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];

export class IgError extends Error {
  constructor(message: string, public code?: number, public transient = false) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error || {};
    const msg = e.error_user_msg || e.message || `Instagram API error (HTTP ${res.status})`;
    // Rate limits and server errors are worth retrying later.
    const transient = res.status >= 500 || [1, 2, 4, 17, 32, 613].includes(e.code) || e.is_transient;
    throw new IgError(msg, e.code, !!transient);
  }
  return body as T;
}

function form(params: Record<string, string>) {
  return { method: "POST", body: new URLSearchParams(params) };
}

export function authorizeUrl(state: string) {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", process.env.IG_APP_ID!);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", IG_SCOPES.join(","));
  u.searchParams.set("state", state);
  return u.toString();
}

export function redirectUri() {
  return `${process.env.APP_URL}/api/instagram/callback`;
}

export async function exchangeCode(code: string) {
  const short = await call<{ access_token?: string; user_id?: number; data?: { access_token: string; user_id: number }[] }>(
    `${OAUTH_HOST}/oauth/access_token`,
    form({
      client_id: process.env.IG_APP_ID!,
      client_secret: process.env.IG_APP_SECRET!,
      grant_type: "authorization_code",
      redirect_uri: redirectUri(),
      code,
    }),
  );
  const shortToken = short.access_token ?? short.data?.[0]?.access_token;
  if (!shortToken) throw new IgError("Instagram did not return an access token");
  const u = new URL(`${GRAPH_HOST}/access_token`);
  u.searchParams.set("grant_type", "ig_exchange_token");
  u.searchParams.set("client_secret", process.env.IG_APP_SECRET!);
  u.searchParams.set("access_token", shortToken);
  const long = await call<{ access_token: string; expires_in: number }>(u.toString());
  return { token: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000) };
}

export async function refreshToken(token: string) {
  const u = new URL(`${GRAPH_HOST}/refresh_access_token`);
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", token);
  const r = await call<{ access_token: string; expires_in: number }>(u.toString());
  return { token: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

export type IgProfile = {
  user_id: string;
  username: string;
  name?: string;
  profile_picture_url?: string;
  biography?: string;
  followers_count?: number;
  media_count?: number;
};

export async function getProfile(token: string) {
  const fields = "user_id,username,name,profile_picture_url,biography,followers_count,media_count";
  return call<IgProfile>(`${GRAPH}/me?fields=${fields}&access_token=${encodeURIComponent(token)}`);
}

export async function createReelContainer(igUserId: string, token: string, videoUrl: string, caption: string, shareToFeed: boolean) {
  const r = await call<{ id: string }>(
    `${GRAPH}/${igUserId}/media`,
    form({
      media_type: "REELS",
      video_url: videoUrl,
      caption,
      share_to_feed: String(shareToFeed),
      access_token: token,
    }),
  );
  return r.id;
}

export async function containerStatus(containerId: string, token: string) {
  return call<{ status_code: "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED"; status?: string }>(
    `${GRAPH}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`,
  );
}

export async function publishContainer(igUserId: string, token: string, containerId: string) {
  const r = await call<{ id: string }>(`${GRAPH}/${igUserId}/media_publish`, form({ creation_id: containerId, access_token: token }));
  return r.id;
}

export async function getMedia(mediaId: string, token: string) {
  return call<{ permalink?: string; like_count?: number; comments_count?: number }>(
    `${GRAPH}/${mediaId}?fields=permalink,like_count,comments_count&access_token=${encodeURIComponent(token)}`,
  );
}

export async function getMediaInsights(mediaId: string, token: string) {
  const r = await call<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(
    `${GRAPH}/${mediaId}/insights?metric=views,reach,likes,comments,shares,saved&access_token=${encodeURIComponent(token)}`,
  );
  const out: Record<string, number> = {};
  for (const m of r.data) out[m.name] = m.total_value?.value ?? m.values?.[0]?.value ?? 0;
  return out;
}

export async function publishingQuota(igUserId: string, token: string) {
  const r = await call<{ data: { quota_usage: number; config?: { quota_total: number } }[] }>(
    `${GRAPH}/${igUserId}/content_publishing_limit?fields=quota_usage,config&access_token=${encodeURIComponent(token)}`,
  );
  return { used: r.data[0]?.quota_usage ?? 0, total: r.data[0]?.config?.quota_total ?? null };
}
