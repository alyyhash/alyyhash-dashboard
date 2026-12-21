# AlyyHash Dashboard

A private web dashboard for running the AlyyHash Instagram network: team logins, every page in one place,
a shared clip library, bulk scheduling of Reels, automatic posting through Instagram's official API, and
per-post results.

## What's inside

| Page | What it does |
|---|---|
| **Overview** | Today's numbers, what's posting next, recent failures, and pages that need attention (reconnect needed, errors, bio not labelled as AlyyHash). |
| **Schedule** | Pick one or more clips and any number of accounts (by group, "my pages", or all). Set the first post time, minutes between accounts and hours between clips. Each page's posts-per-day limit is enforced. |
| **Calendar** | Week view of every scheduled and published post, filterable by group or account. |
| **Posts** | Full history with status, errors, link to the live Reel, and views, likes, comments and shares. Cancel or retry posts. |
| **Clip library** | Shared uploads for the whole team, tagged with editing format and default caption. |
| **Accounts** | Connect pages, set group and daily limit, pause, see followers and login expiry. |
| **Team** (admin only) | Add managers, reset passwords, disable logins, assign pages. Every manager can post to every account; assignments only add a "My pages" shortcut. |

Behind the scenes the **worker** checks every 30 seconds for posts that are due, uploads them to Instagram,
waits for Instagram to process the video, publishes, then pulls stats. It retries temporary errors up to 3 times
and flags pages that need reconnecting.

Built with Next.js, Postgres (Prisma) and an S3-compatible bucket for clips.

## Setup

### 1. Meta app (do this first, approval takes time)
The dashboard connects through Meta's **Instagram API with Unified Login** (new Meta apps can no longer use the
older "Instagram Login" method). One Facebook login shares any number of Instagram professional accounts from
your Business Portfolio, so all pages can be connected in one go.

1. Every page must be an Instagram **professional account** added to your Meta Business Portfolio.
2. At developers.facebook.com create an app with the use case **Manage messaging & content on Instagram**, owned by your Business Portfolio.
3. Open **Use cases > Manage messaging & content on Instagram > Customize > API setup with Unified login** and create a **Facebook Login for Business configuration** with the permissions `instagram_basic`, `instagram_content_publish` and `instagram_manage_insights`.
4. Add the redirect URL `https://<your dashboard address>/api/instagram/callback`.
5. Set `META_APP_ID` and `META_APP_SECRET` (App settings > Basic) and `META_LOGIN_CONFIG_ID` (the configuration's ID).
6. In development mode, people with a role on the app (you, as admin) can connect and post. If Meta asks for more, complete **Business Verification** and request **Advanced Access** for the three permissions through **App Review**, then switch the app to Live.

The full non-technical walkthrough is in the project's "Meta setup guide for the AlyyHash dashboard" doc.

### 2. Clip storage
Create a Cloudflare R2 bucket (or AWS S3), enable public access through a custom domain, and create an API
token with read/write on that bucket. Fill in the `S3_*` values. Add a CORS rule allowing `PUT` from your
dashboard's address so browsers can upload directly.

### 3. Deploy
Any host that runs Node 20+ and Postgres works. On Railway or Render:
1. Create a Postgres database and copy its URL into `DATABASE_URL`.
2. Create a **web service** from this repo: build `npm install && npm run build && npm run db:deploy`, start `npm start`.
3. Create a **worker service** from the same repo with the same variables: start `npm run worker`.
4. Point your domain (e.g. `dashboard.yourdomain.com`) at the web service and set `APP_URL`.

No always-on worker? Set `CRON_SECRET` and have a cron service call `GET /api/cron/tick` every minute with
`Authorization: Bearer <CRON_SECRET>`.

### 4. First login
```
npm run create-admin -- you@yourdomain.com "Your Name" "a-strong-password"
```
Sign in, open **Team** to add managers, then **Accounts** to connect pages.

## Connecting pages
Open **Accounts**, click **Connect Instagram pages**, log in with Facebook, choose your Business Portfolio and
tick the pages to share. To add pages later, click Connect again. If a page's connection stops working, the
Overview page shows "Reconnect needed"; click Connect again and re-select it.

## Rules the tool keeps to
- Posts go out only through Instagram's official publishing API, as the connected page.
- Each page has a posts-per-day cap (default 3). Instagram also limits how many posts one account can publish through the API in 24 hours.
- The dashboard flags any page whose bio doesn't say it's an AlyyHash page.

## Local development
```
cp .env.example .env   # set DATABASE_URL and APP_URL=http://localhost:3000
npm install
npx prisma migrate dev
npm run create-admin -- admin@example.com "Admin" "password123456"
npm run dev            # dashboard on http://localhost:3000
npm run worker         # in a second terminal
```
