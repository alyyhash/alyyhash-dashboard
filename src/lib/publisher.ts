// The posting engine. Runs from the worker (npm run worker) or the /api/cron/tick route.
import { db } from "./db";
import {
  IgError,
  containerStatus,
  createReelContainer,
  getMedia,
  getMediaInsights,
  getProfile,
  publishContainer,
  refreshToken,
} from "./instagram";

const BATCH = 20;
const MAX_ATTEMPTS = 3;
const PROCESSING_TIMEOUT_MIN = 45;
const LOCK_MIN = 5;

type Log = (msg: string) => void;

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(n, queue.length) }, async () => {
      while (queue.length) await fn(queue.shift()!);
    }),
  );
}

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

async function failOrRetry(postId: string, attempts: number, e: unknown, log: Log) {
  const transient = e instanceof IgError && e.transient;
  if (transient && attempts < MAX_ATTEMPTS) {
    const retryAt = new Date(Date.now() + attempts * 5 * 60_000);
    await db.scheduledPost.update({
      where: { id: postId },
      data: { status: "SCHEDULED", scheduledAt: retryAt, containerId: null, lockedAt: null, error: `Retrying: ${errMsg(e)}` },
    });
    log(`post ${postId}: transient error, retry at ${retryAt.toISOString()}`);
  } else {
    await db.scheduledPost.update({ where: { id: postId }, data: { status: "FAILED", lockedAt: null, error: errMsg(e) } });
    log(`post ${postId}: failed: ${errMsg(e)}`);
  }
}

// Step 1: posts whose time has come -> upload to Instagram (create a media container).
async function startDuePosts(log: Log) {
  const now = new Date();
  const staleLock = new Date(Date.now() - LOCK_MIN * 60_000);
  const due = await db.scheduledPost.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: now }, OR: [{ lockedAt: null }, { lockedAt: { lt: staleLock } }] },
    orderBy: { scheduledAt: "asc" },
    take: BATCH,
    select: { id: true },
  });
  await pool(due, 5, async ({ id }) => {
    // Claim the post so two workers never publish it twice.
    const claimed = await db.scheduledPost.updateMany({
      where: { id, status: "SCHEDULED", OR: [{ lockedAt: null }, { lockedAt: { lt: staleLock } }] },
      data: { lockedAt: new Date(), attempts: { increment: 1 } },
    });
    if (!claimed.count) return;
    const post = await db.scheduledPost.findUniqueOrThrow({ where: { id }, include: { account: true, clip: true } });
    if (!post.account.active) {
      await db.scheduledPost.update({ where: { id }, data: { status: "FAILED", lockedAt: null, error: "Account is paused" } });
      return;
    }
    if (post.account.tokenExpiresAt < new Date()) {
      await db.scheduledPost.update({
        where: { id },
        data: { status: "FAILED", lockedAt: null, error: "Instagram login expired. Reconnect this account." },
      });
      return;
    }
    try {
      const containerId = await createReelContainer(
        post.account.igUserId,
        post.account.accessToken,
        post.clip.publicUrl,
        post.caption,
        post.shareToFeed,
      );
      await db.scheduledPost.update({
        where: { id },
        data: { status: "PROCESSING", containerId, containerCreatedAt: new Date(), lockedAt: null, error: null },
      });
      log(`post ${id}: container ${containerId} created for @${post.account.username}`);
    } catch (e) {
      await failOrRetry(id, post.attempts, e, log);
    }
  });
}

// Step 2: once Instagram has processed the video, publish it.
async function finishProcessing(log: Log) {
  const posts = await db.scheduledPost.findMany({
    where: { status: "PROCESSING" },
    include: { account: true },
    orderBy: { containerCreatedAt: "asc" },
    take: BATCH * 2,
  });
  await pool(posts, 5, async (post) => {
    const token = post.account.accessToken;
    try {
      const st = await containerStatus(post.containerId!, token);
      if (st.status_code === "FINISHED") {
        const mediaId = await publishContainer(post.account.igUserId, token, post.containerId!);
        let permalink: string | undefined;
        try {
          permalink = (await getMedia(mediaId, token)).permalink;
        } catch {}
        await db.scheduledPost.update({
          where: { id: post.id },
          data: { status: "PUBLISHED", mediaId, permalink, publishedAt: new Date(), error: null },
        });
        log(`post ${post.id}: published to @${post.account.username}`);
      } else if (st.status_code === "ERROR" || st.status_code === "EXPIRED") {
        await db.scheduledPost.update({
          where: { id: post.id },
          data: { status: "FAILED", error: `Instagram could not process the video: ${st.status || st.status_code}` },
        });
      } else if (st.status_code === "PUBLISHED") {
        await db.scheduledPost.update({ where: { id: post.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
      } else if (post.containerCreatedAt && Date.now() - post.containerCreatedAt.getTime() > PROCESSING_TIMEOUT_MIN * 60_000) {
        await db.scheduledPost.update({
          where: { id: post.id },
          data: { status: "FAILED", error: `Instagram was still processing after ${PROCESSING_TIMEOUT_MIN} minutes` },
        });
      }
    } catch (e) {
      await failOrRetry(post.id, post.attempts, e, log);
    }
  });
}

// Long-lived Instagram tokens last 60 days; refresh them well before they expire.
async function refreshTokens(log: Log) {
  const soon = new Date(Date.now() + 10 * 86400_000);
  const accounts = await db.account.findMany({
    where: { active: true, tokenExpiresAt: { lt: soon, gt: new Date() } },
    take: 10,
  });
  for (const a of accounts) {
    try {
      const r = await refreshToken(a.accessToken);
      await db.account.update({ where: { id: a.id }, data: { accessToken: r.token, tokenExpiresAt: r.expiresAt, lastError: null } });
      log(`@${a.username}: token refreshed`);
    } catch (e) {
      await db.account.update({ where: { id: a.id }, data: { lastError: `Token refresh failed: ${errMsg(e)}` } });
    }
  }
}

async function refreshStats(log: Log) {
  const sixHoursAgo = new Date(Date.now() - 6 * 3600_000);
  const monthAgo = new Date(Date.now() - 30 * 86400_000);
  const posts = await db.scheduledPost.findMany({
    where: {
      status: "PUBLISHED",
      mediaId: { not: null },
      publishedAt: { gt: monthAgo },
      OR: [{ statsUpdatedAt: null }, { statsUpdatedAt: { lt: sixHoursAgo } }],
    },
    include: { account: true },
    take: 25,
  });
  await pool(posts, 5, async (p) => {
    try {
      const m = await getMediaInsights(p.mediaId!, p.account.accessToken);
      await db.scheduledPost.update({
        where: { id: p.id },
        data: {
          views: m.views ?? null,
          reach: m.reach ?? null,
          likes: m.likes ?? null,
          comments: m.comments ?? null,
          shares: m.shares ?? null,
          saves: m.saved ?? null,
          statsUpdatedAt: new Date(),
        },
      });
    } catch (e) {
      await db.scheduledPost.update({ where: { id: p.id }, data: { statsUpdatedAt: new Date() } });
      log(`stats for post ${p.id} failed: ${errMsg(e)}`);
    }
  });

  const twelveHoursAgo = new Date(Date.now() - 12 * 3600_000);
  const accounts = await db.account.findMany({
    where: { active: true, OR: [{ statsUpdatedAt: null }, { statsUpdatedAt: { lt: twelveHoursAgo } }] },
    take: 10,
  });
  await pool(accounts, 5, async (a) => {
    try {
      const p = await getProfile(a.accessToken);
      await db.account.update({
        where: { id: a.id },
        data: {
          username: p.username,
          name: p.name,
          profilePicture: p.profile_picture_url,
          biography: p.biography,
          followers: p.followers_count ?? a.followers,
          mediaCount: p.media_count ?? a.mediaCount,
          statsUpdatedAt: new Date(),
        },
      });
    } catch (e) {
      await db.account.update({ where: { id: a.id }, data: { statsUpdatedAt: new Date(), lastError: errMsg(e) } });
    }
  });
}

export async function tick(log: Log = () => {}) {
  await startDuePosts(log);
  await finishProcessing(log);
  await refreshTokens(log);
  await refreshStats(log);
}
