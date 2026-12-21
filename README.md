# AlyyHash Dashboard

A private web dashboard for running the AlyyHash Instagram network: team logins, every page in one place,
a shared clip library, bulk scheduling of Reels, automatic posting through Instagram's official API, and
per-post results.

## What's inside

| Page | What it does |
|---|---|
| **Overview** | Today's numbers, what's posting next, recent failures, and pages that need attention (login expiring, errors, bio not labelled as AlyyHash). |
| **Schedule** | Pick one or more clips and any number of accounts (by group, "my pages", or all). Set the first post time, minutes between accounts and hours between clips. Each page's posts-per-day limit is enforced. |
| **Calendar** | Week view of every scheduled and published post, filterable by group or account. |
| **Posts** | Full history with status, errors, link to the live Reel, and views, likes, comments and shares. Cancel or retry posts. |
| **Clip library** | Shared uploads for the whole team, tagged with editing format and default caption. |
| **Accounts** | Connect pages, set group and daily limit, pause, see followers and login expiry. |
| **Team** (admin only) | Add managers, reset passwords, disable logins, assign pages. Every manager can post to every account; assignments only add a "My pages" shortcut. |

Behind the scenes the **worker** checks every 30 seconds for posts that are due, uploads them to Instagram,
waits for Instagram to process the video, publishes, then pulls stats. It also refreshes each page's
Instagram login before its 60-day expiry, and retries temporary errors up to 3 times.

Built with Next.js, Postgres (Prisma) and an S3-compatible bucket for clips.

## Setup

### 1. Meta / Instagram app (do this first, approval takes time)
1. Every page must be an Instagram **professional account** (Business or Creator).
2. Go to developers.facebook.com, create an app (type **Business**), connected to your Meta Business Portfolio.
3. Add the **Instagram** product and choose **API setup with Instagram login**.
4. Under *Business login settings*, add the redirect URL: `https://<your dashboard address>/api/instagram/callback`.
5. Copy the **Instagram app ID** and **Instagram app secret** into `IG_APP_ID` and `IG_APP_SECRET`.
6. While the app is in development mode, only Instagram accounts added as **Instagram testers** (App roles) can connect. Use this to test with 2 or 3 pages.
7. To connect all pages: complete **Business Verification** for your portfolio, then submit **App Review** for `instagram_business_basic` and `instagram_business_content_publish` (Advanced Access). Record a short screencast of connecting a page and scheduling a post in this dashboard for the review.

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

## Connecting a page
Instagram links whichever account is logged in on instagram.com in that browser. So: log in to the page on
instagram.com, click **Connect an Instagram account**, approve, then log out and repeat for the next page.
Each page's login lasts 60 days and is refreshed automatically.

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
