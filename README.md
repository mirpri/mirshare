# Mirshare - a file sharing platform

## Description

This is a file sharing platform that allows users to upload and download files.

## Tech Stack

- TypeScript
- React + Vite (SPA — chosen over Next.js for the simplest, fastest fit on Cloudflare Pages)
- Hono (API, running as a Cloudflare Pages Function)
- Cloudflare R2 (file storage)
- Cloudflare D1 (metadata)
- Tailwind CSS v4
- mirpass (authentication service)

### dashboard
- manage all commment areas owned by this user

## file sharing

### share page: public
show file name, size, upload/update time and downloads
can "like" the file if logged in
donwload button

### manage page
show all the files uploaded by the user and a upload button.
to upload, choose file and access:
- See who accessed? require log in to download, and record users who downloaded or everyone
- Direct link(if need to see who downloaded, require access token) or share page?

### admin page
manage storage limit for each user.

### accesse control

Everyone can:
- View shared files via shared link
- see how many views and downloads of the shared file

Logged in users can:
- Upload files
  - Choose who can download: logged in users only/everyone
- see how many views and downloads of files 
- Delete files they uploaded
- Update the files they uploaded
- Download shared files

## Architecture

- **Frontend:** React + Vite SPA (`src/`), styled with Tailwind CSS v4.
- **API:** Hono running as a Cloudflare Pages Function (`functions/api/[[path]].ts`), with native D1 and R2 bindings.
- **Storage:** file bytes in **R2** (object key = share id), metadata in **D1**.
- **Auth:** the [mirpass](https://github.com/mirpri/mirpass) frontend widget handles login/token storage in the browser; the API validates every request server-side via mirpass `POST /token/verify`. See `shared/types.ts` for the API contract.

Users are created lazily on first authenticated request. Storage quota defaults to `DEFAULT_STORAGE_LIMIT` (100 MB) and is adjustable per-user on the Admin page. Admins are marked by `is_admin = 1` in D1 (bootstrap the first admin with SQL — see below).

## Configuration

| Where | Key | Purpose |
|-------|-----|---------|
| `wrangler.toml` `[vars]` | `MIRPASS_APP_ID` | Your mirpass Application ID; tokens for other apps are rejected. |
| `wrangler.toml` `[vars]` | `MIRPASS_API_URL` | mirpass API base (default `https://api.pass.mirpri.com`). |
| `wrangler.toml` `[vars]` | `DEFAULT_STORAGE_LIMIT` | Default per-user quota in bytes (default 100 MB). |
| `wrangler.toml` `[vars]` | `MAX_FILE_SIZE` | Max single-file size in bytes; `0` = unlimited*. |
| `.env` | `VITE_MIRPASS_APP_ID` | Same app id, baked into the frontend build for the widget. |

\* Uploads are still bounded by the Cloudflare request-body limit (**100 MB** on the free plan, 500 MB on paid). Supporting larger single files would require R2 multipart uploads.

In the **mirpass dashboard**, register your site's origin (e.g. `https://mirshare.pages.dev`) as a **Trusted URI** so the widget can redirect back after login.

## Test locally

### 1. Install & configure

```bash
npm install
cp .env.example .env        # set VITE_MIRPASS_APP_ID to your mirpass app id
cp wrangler.toml.example wrangler.toml      # set bindings
```

Also set the same value as `MIRPASS_APP_ID` in `wrangler.toml` (`[vars]`).

### 2. Pick how much of the stack you need

| Command | What runs | Use it for |
|---|---|---|
| `npm run dev` | Vite only, `http://localhost:5173` | UI/layout work. `/api/*` isn't served — see **UI-only mode** below to still exercise auth-gated pages. |
| `npx wrangler pages dev -- npm run dev` | Vite **+** the real Hono API **+** local D1/R2, `http://localhost:8788` | Full end-to-end testing (uploads, auth, admin). |

Run `npm run db:init:local` once before the full-stack command to create the local D1 tables (stored under `.wrangler/`, safe to delete to reset).

For login to work, add the origin you're testing on (`http://localhost:8788`, or your `*.pages.dev` preview URL) as a **Trusted URI** in the mirpass dashboard.


#### UI-only mode, without a backend

`npm run dev` alone leaves you signed out, since auth is just a token in `localStorage` that the API would normally issue. To preview the signed-in layouts (My Files, Admin) anyway, visit:

```
http://localhost:5173/?mock=1
```

This plants a fake token and fakes `/api/*` responses with fixture data (see `src/lib/devMock.ts`) — good enough to check layout, but uploads still won't round-trip since those use raw `XMLHttpRequest`. Add `?mock=0` to turn it back off. This is dev-only code, stripped from production builds.

## Deployment (Cloudflare Pages)

### 1. Create D1 Database and R2 Bucket

```bash
# Create the D1 database — copy the printed database_id into wrangler.toml
npx wrangler d1 create mirshare-db

# Create the R2 bucket
npx wrangler r2 bucket create mirshare-files
```

### 2. Initialize the schema

```bash
npm run db:init          # applies schema.sql to the remote D1 database
```

### 3. Set your mirpass app id

Put your Application ID in `wrangler.toml` (`MIRPASS_APP_ID`) and in `.env` (`VITE_MIRPASS_APP_ID`). Add your production origin (e.g. `https://mirshare.pages.dev`) as a **Trusted URI** in the mirpass dashboard.

### 4. Build and deploy

```bash
npm run deploy           # builds the SPA and deploys Pages + Functions
```

### 5. Make yourself an admin

Your user row is created the first time you sign in. Then promote it:

```bash
npx wrangler d1 execute mirshare-db --remote --command \
  "UPDATE users SET is_admin = 1 WHERE username = 'YOUR_MIRPASS_USERNAME';"
```
