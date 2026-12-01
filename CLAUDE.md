# CLAUDE.md — WhatsApp E-Store Project Guide

This file tells Claude Code everything it needs to know about this project.
Read this fully before making any changes.

**Last verified:** 2026-12-01 (360° audit fixes + Session 12 storefront hero/contact actions + Session 13 reply-photo merge and Cloudinary tags + Session 14 full delivery policy and clearer navigation + Session 15 documentation refresh + Session 16 image deduplication, backfilled and live-tested by the owner; Telegram webhook authenticated, exposed secrets redacted, Vercel env vars confirmed; see `SECRET_ROTATION_CHECKLIST.md`)

---

## What This Project Is

A zero-cost e-commerce storefront with two ways to list products:

**Channel A — Telegram Bot (primary channel; built Session 7, multi-photo fixed Session 8):**
Owner forwards product photo(s) to the Telegram bot → Gemini + Cloudinary + Supabase pipeline
→ product listed (auto-published, `status: 'available'`) → seller gets a Telegram
confirmation in the same chat. Sending the text `SOLD` marks the most recent available
product as sold. Sending any other text (e.g. `price 165000`) is interpreted by Gemini as an
edit instruction for the most recently listed product (Session 8). Telegram requires zero
business verification, no token expiry. Sending several photos at once (a Telegram "album")
merges into ONE product with all photos attached — see Rule 13.

**Channel B — Admin Upload Interface (backup channel):**
Owner logs in to /admin → taps "Add Product" → takes/uploads a photo → Gemini AI
reads it → fields pre-filled → owner reviews and edits → Save as Draft or Publish Now.
Always works with no external dependencies, and is the only channel with Draft mode.

**Retired — Meta WhatsApp Cloud API (removed Session 9):**
The original design routed everything through a Meta WhatsApp Business webhook. Meta
rejected business verification, so it never worked in production; Telegram fully replaced it
as the listing channel (Session 7) and as the seller-notification channel for likes/saves/
buy-requests (Session 9). All Meta-related code, env vars, and the `lib/notify.ts` /
`app/api/webhook/route.ts` files have been deleted — not just disabled. Twilio was considered
as a replacement instead of Telegram but rejected: Twilio's WhatsApp messaging is still built
on the same Meta-owned WhatsApp Business Platform that rejected verification, so it wouldn't
have avoided the original problem, and Telegram already does everything WhatsApp was for, at
zero cost with zero verification.

Both channels use the same Gemini + Cloudinary + Supabase pipeline.

**Store name:** FAIT Gadgets
**Live URL:** https://fait-gadgets-estore.vercel.app
**Admin panel:** https://fait-gadgets-estore.vercel.app/admin

---

## Tech Stack

| Layer | Tool | Notes |
|---|---|---|
| Framework | Next.js 14.1.0 (App Router) | Server + client components, API routes |
| Language | TypeScript | Type safety throughout |
| Styling | Tailwind CSS | Utility-first, no separate CSS files needed |
| Database | Supabase (PostgreSQL) | Free tier, real-time, row-level security |
| Image storage | Cloudinary | Free CDN, auto-optimization; Telegram assets grouped by product name and tagged |
| AI processing | Google Gemini 2.5 Flash | Reads image + caption/text → structured product data or edit instructions |
| Telegram bot | Telegram Bot API | LIVE ✅ — listing (Session 7), multi-photo albums + free-text edits (Session 8), reply-photo merge (Session 13) |
| Seller notifications | Telegram Bot API | LIVE ✅ (Session 9) — new listing, like, save, enquiry, SOLD, edit confirmation, ALL via Telegram. Meta WhatsApp Cloud API fully removed. |
| Live chat | Tawk.to | Widget on storefront — CONFIGURED ✅ (NEXT_PUBLIC_TAWKTO_ID set) |
| Hosting | Vercel | Free, deploys automatically from Git |

---

## Project File Map

```
estore/
│
├── CLAUDE.md               ← YOU ARE HERE
├── SESSION_LOG.md          ← Session-by-session change log
├── SETUP_GUIDE.md          ← Step-by-step account setup for the owner
├── schema.sql              ← Run/re-run in Supabase SQL Editor; idempotent, includes append_product_image()
├── .env.example            ← Template for all environment variables
├── .env.local              ← Owner's actual secrets (never commit this)
│
├── package.json            ← Dependencies
├── next.config.js          ← Allows Cloudinary image domains only
├── tailwind.config.js      ← Brand green color + content paths
├── tsconfig.json           ← TypeScript config
├── postcss.config.js       ← Required for Tailwind
│
├── lib/                    ← Shared server-side utilities
│   ├── supabase.ts         ← Two clients: public (storefront) + admin (API routes + dashboard)
│   │                          Also exports Product, Interaction TypeScript types
│   ├── gemini.ts           ← Calls Gemini 2.5 Flash via REST API (NOT the SDK)
│   │                          extractProductInfo() returns: { name, description, price, currency, category }
│   │                          interpretEditCommands() returns: { edits: [...] } from free-text edits (multiple fields, reply-aware since Session 10, bare prices incl. 250k since Session 13)
│   ├── cloudinary.ts       ← Uploads image URL or base64 dataUri → returns CDN URL
│   │                          Telegram assets grouped into estore-products/<product-name>/ and tagged
│   │                          Exposes productAssetFolder(), telegramAssetName(), telegramAssetTags(), renameProductImage()
│   ├── telegram.ts         ← Telegram bot helpers + ALL seller notifications (added Session 7,
│   │                          absorbed Meta's notification role in Session 9 when lib/notify.ts
│   │                          was deleted entirely)
│   │                          sendTelegramMessage(chatId, text) — logs HTTP status + body on failure
│   │                          downloadTelegramFile(fileId) — file_id → file_path → base64 dataUri
│   │                          productListedMessage() takes an optional photoCount (Session 8)
│   │                          visitorInteractionMessage() — like/save/enquiry templates (moved from notify.ts, Session 9)
│   │                          Exports: sendTelegramMessage(), downloadTelegramFile(), productListedMessage(), visitorInteractionMessage()
│   ├── auth.ts             ← Admin auth helpers
│   │                          isAdminAuthed() — for Server Component pages
│   │                          isAdminAuthedFromRequest() — for API routes
│   ├── imageHash.ts        ← Content fingerprints (Session 16)
│   │                          computeFingerprint() → { sha256, phash } (64-bit dHash via jpeg-js)
│   │                          fetchImageDataUri() for backfill; exact bytes + near-identical images
│   └── dedup.ts            ← Image-match lookup + reconcileProduct() (Session 16)
│                              findImageMatch(), recordProductImage[IfMissing]()
│                              isMessageProcessed()/markMessageProcessed(), #new flag helpers
│

├── app/                    ← Next.js App Router pages and API routes
│   ├── globals.css         ← Tailwind base + custom component classes (.btn-primary, .badge, etc.)
│   ├── layout.tsx          ← Root layout: fonts, meta tags, TawkToWidget on every page
│   ├── page.tsx            ← Main storefront: product grid, category filter, live search
│   │                          revalidate = 600 (on-demand revalidation fires on admin actions)
│   │
│   ├── product/
│   │   └── [id]/
│   │       └── page.tsx    ← Individual product page: ImageGallery, description, EnquireButton
│   │                          Prominent branded home button, seller info, similar products, policy dialogs
│   │                          Uses supabaseAdmin — sold products show SOLD overlay ✅
│   │                          revalidate = 600 (on-demand revalidation fires on status changes)
│   │
│   ├── admin/
│   │   ├── page.tsx        ← Admin login page (redirects to dashboard if already authed)
│   │   ├── LoginForm.tsx   ← Client component: password form with error display
│   │   ├── dashboard/
│   │   │   ├── page.tsx            ← Dashboard: stats (Live/Drafts/Sold) + tabbed product list
│   │   │   ├── LogoutButton.tsx    ← Client logout button → calls /api/admin/logout
│   │   │   ├── ProductTabs.tsx     ← Client component: Live / Drafts / Sold tab switcher
│   │   │   └── ProductActions.tsx  ← Per-product row (simplified Session 6):
│   │   │                               Edit → links to /admin/products/[id]/edit
│   │   │                               Status buttons: Publish / Unpublish / Mark Sold / Re-list
│   │   │                               Copy URL / Delete
│   │   └── products/
│   │       ├── new/
│   │       │   ├── page.tsx        ← Server Component wrapper (auth guard)
│   │       │   └── UploadForm.tsx  ← Client component: three-step upload form
│   │       │                           Step 1: tap-to-photo OR pick from image library
│   │       │                           Step 2: spinner while Cloudinary + Gemini run in parallel
│   │       │                           Step 3: pre-filled editable form, multi-photo strip, Save Draft / Publish Now
│   │       └── [id]/
│   │           └── edit/
│   │               ├── page.tsx    ← Server Component: auth guard + fetch product → renders EditForm
│   │               └── EditForm.tsx ← Client component: full-page product editor
│   │                                   All fields editable: name, price, currency, category,
│   │                                   description, photos (add/remove/library pick)
│   │                                   Save as Draft / Publish buttons
│   │
│   └── api/
│       ├── telegram/
│       │   └── route.ts    ← POST only (added Session 7, LIVE in production)
│       │                      Incoming Telegram messages → list product or handle SOLD command
│       │                      Single photo → downloadTelegramFile() → uploadProductImage() → extractProductInfo()
│       │                      → Supabase insert (status: 'available') → sendTelegramMessage() confirmation
│       │                      Multi-photo album (message.media_group_id set, Session 8) →
│       │                      handleAlbumPhoto() stages each photo in telegram_media_groups,
│       │                      debounces 8s, merges into ONE product once the album finishes arriving
│       │                      Photo reply (Session 13) → handleReplyPhoto() merges the new photo +
│       │                      caption edits into the replied-to product; append_product_image() RPC
│       │                      Always returns HTTP 200, never throws back to the platform
│       │                      export const maxDuration = 60 (debounce wait + Gemini exceeds the 10s default)
│       │                      Other text → interpretEditCommands() edits the replied-to product (or latest if no reply)
│       ├── track/
│       │   └── route.ts    ← POST: logs visitor interactions (view/like/save/enquiry)
│       │                      Notifies seller via Telegram for like, save, enquiry (not views) — Session 9
│       ├── enquire/
│       │   └── route.ts    ← POST: saves buyer contact details to enquiries table
│       │                      Also logs interaction + notifies seller via Telegram with full buyer info — Session 9
│       └── admin/
│           ├── login/
│           │   └── route.ts    ← POST: verify ADMIN_PASSWORD, set httpOnly cookie (7 days)
│           ├── logout/
│           │   └── route.ts    ← POST: clear admin cookie (sets maxAge = 0)
│           ├── analyze/
│           │   └── route.ts         ← POST: file → fingerprint check → reuse or Cloudinary + Gemini → product fields
│           ├── backfill-image-hashes/
│           │   └── route.ts         ← POST: one-time, auth-gated; fingerprints existing catalog images
│           ├── images/
│           │   └── route.ts         ← GET: all distinct image URLs from DB (newest first, deduplicated)
│           ├── upload-image/
│           │   └── route.ts         ← POST: extra photos → Cloudinary only (no Gemini)
│           └── products/
│               ├── route.ts         ← POST: create new product; calls revalidatePath('/') on success
│               └── [id]/
│                   └── route.ts     ← PATCH (edit fields incl. status) + DELETE — both auth-gated
│                                       PATCH calls revalidatePath('/') + revalidatePath('/product/[id]')
│                                       DELETE calls revalidatePath('/')
│
└── components/             ← Reusable React components
    ├── ProductCard.tsx     ← Product tile: image, name, price, like/save buttons
    │                          Tracks views on mount, persists like/save in localStorage
    │                          Like/save buttons are SIBLINGS of the product <Link>, not nested
    │                          inside it (Session 9 fix — see Rule 16: nested <button> inside <a>
    │                          made taps unreliable on mobile)
    ├── HeroSlider.tsx      ← Homepage slider: 3 most recently updated products, swipe/dots/arrows
    ├── EnquireButton.tsx   ← Request to Buy + Tawk chat + phone reveal + WhatsApp link + Share buttons
    ├── BuyRequestModal.tsx ← Bottom-sheet modal: name, phone, WhatsApp/Call preference, message
    │                          Submits to /api/enquire → success confirmation shown
    ├── ShareButtons.tsx    ← Facebook / X / copy link / native share buttons
    ├── PolicyModal.tsx     ← Reusable dialog for Delivery and Logistics Policy and Return Policy
    ├── SearchBar.tsx       ← Live search client component: 300ms debounce + useTransition spinner
    │                          Wrapped in <Suspense> in page.tsx (required for useSearchParams)
    ├── ImageGallery.tsx    ← Multi-photo viewer: large main image + thumbnail strip + SOLD overlay
    ├── TawkToWidget.tsx    ← Injects Tawk.to script into every page
    └── admin/
        └── ImagePickerModal.tsx  ← 3-column grid modal to reuse existing product photos
```

---

## Database Schema (Supabase)

**Important:** Run `schema.sql` in Supabase → SQL Editor to create all tables and RPC functions.
Each session adds new tables/columns/functions — always run the full file (all statements use IF NOT EXISTS).
It includes `append_telegram_media_group()` for albums and `append_product_image()` for reply-photo merges.

### Table: `products`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key, auto-generated |
| name | text | AI-generated product name |
| description | text | AI-generated description |
| price | numeric(12,2) | Extracted from image/caption, nullable |
| currency | text | 'NGN' or 'USD', default 'NGN' |
| category | text | One of: Fashion, Electronics, Food & Drinks, Beauty, Home & Living, Other |
| image_url | text | Cloudinary CDN URL (primary image) |
| image_urls | text[] | Array of all product image URLs (first = primary) |
| status | text | 'available', 'sold', or 'draft' — no CHECK constraint, plain text |
| wa_message_id | text | Telegram message ID prefixed `tg_`, or album ID prefixed `tg_group_`, for deduplication. Column name is a holdover from the original Meta integration (removed Session 9) — not worth a migration to rename. |
| created_at | timestamptz | Auto set |
| updated_at | timestamptz | Auto-updated via trigger |

### Table: `interactions`
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| product_id | uuid | Foreign key → products.id |
| type | text | 'view', 'like', 'save', or 'enquiry' |
| visitor_id | text | Anonymous browser ID from localStorage |
| created_at | timestamptz | Auto set |

### Table: `enquiries` (added Session 6)
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| product_id | uuid | Foreign key → products.id (nullable) |
| product_name | text | Name of product at time of enquiry |
| buyer_name | text | Buyer's name (required) |
| buyer_phone | text | Buyer's WhatsApp/phone number (required) |
| message | text | Optional message to seller |
| created_at | timestamptz | Auto set |

### Table: `telegram_media_groups` (added Session 8 — server-only, no public policies)
| Column | Type | Notes |
|---|---|---|
| media_group_id | text | Primary key — Telegram's album ID |
| chat_id | text | Telegram chat ID, used to send the confirmation once finalized |
| image_urls | text[] | Cloudinary URLs collected so far for this album |
| caption | text | First caption seen across the album's photos |
| update_count | integer | Bumped atomically by `append_telegram_media_group()` on every photo |
| processed | boolean | Set true once one photo's debounce wait elapses with no further updates |
| created_at | timestamptz | Auto set |

Used only by `app/api/telegram/route.ts` to merge a multi-photo Telegram album into one
product. See Rule 13. Session 16 additions: `matched_product_id uuid` (first duplicate
matched in the album) and `image_fingerprints jsonb` (fingerprints of the photos actually
uploaded, aligned with `image_urls`).

### Table: `product_images` (added Session 16 — server-only, no public policies)
| Column | Type | Notes |
|---|---|---|
| id | uuid | Primary key |
| product_id | uuid | Foreign key → products.id, ON DELETE CASCADE |
| image_url | text | Cloudinary CDN URL of the stored asset |
| phash | bit(64) | 64-bit dHash; `match_product_image(phash, max_distance)` finds near matches |
| sha256 | text | Exact byte hash for retry/forward matches |
| telegram_file_unique_id | text | Telegram's stable per-file ID, when available |
| created_at | timestamptz | Auto set |

### Table: `processed_messages` (added Session 16 — server-only)
| Column | Type | Notes |
|---|---|---|
| message_id | text | Primary key: `tg_<id>` or `tg_group_<id>` |
| product_id | uuid | Product that was created or reconciled (nullable on delete) |
| action | text | e.g. `reconciled`, `album-reconciled`, `merged-duplicate` |
| created_at | timestamptz | Auto set |

A re-post that reuses an existing image never writes a `wa_message_id`, so this ledger is
what stops a Telegram retry from reconciling it twice.

### View: `product_stats`
Joins products with interaction counts. Use for analytics:
`select * from product_stats;`

### Row Level Security (RLS) — Important Behaviour
- Public client can only read `status = 'available'` products
- Draft and sold products are invisible to the storefront (intentional for drafts)
- `supabaseAdmin` bypasses RLS — used in admin dashboard, webhook handler, all admin API routes
- Product detail page uses `supabaseAdmin` so sold products show SOLD overlay (not 404)
- `enquiries` table: public can INSERT (anyone can submit a buy request), admin reads via supabaseAdmin

---

## Environment Variables

All required. See `.env.example` for the full list with comments.
Never commit `.env.local` — it contains secrets.

### Current `.env.local` status (as of 2026-11-25, Sessions 12–14 — Meta vars removed)

```
# ── SUPABASE ──────────────────────────────────────────
NEXT_PUBLIC_SUPABASE_URL=https://nbijqijxqjattrquzocb.supabase.co  ← SET
NEXT_PUBLIC_SUPABASE_ANON_KEY=...                                   ← SET
SUPABASE_SERVICE_ROLE_KEY=...                                       ← SET

# ── CLOUDINARY ────────────────────────────────────────
CLOUDINARY_CLOUD_NAME=fait                                          ← SET (cloud name, not API key name)
CLOUDINARY_API_KEY=[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]                                  ← SET
CLOUDINARY_API_SECRET=...                                           ← SET

# ── GOOGLE GEMINI AI ──────────────────────────────────
GEMINI_API_KEY=[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]                                        ← SET (new format, valid)

# ── STORE SETTINGS ────────────────────────────────────
NEXT_PUBLIC_STORE_NAME=FAIT Gadgets                                 ← SET
NEXT_PUBLIC_SITE_URL=https://fait-gadgets-estore.vercel.app        ← SET

# ── TAWK.TO ───────────────────────────────────────────
NEXT_PUBLIC_TAWKTO_ID=6a2a9f25f.../1jqr7rbgv                       ← SET ✅

# ── ADMIN DASHBOARD ───────────────────────────────────
ADMIN_PASSWORD="[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]"                                        ← SET ✅ (changed Session 8 — quote unquoted special chars, see Rule 14)

# ── TELEGRAM BOT (listing + ALL seller notifications) ─
TELEGRAM_BOT_TOKEN=[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]                            ← SET ✅
TELEGRAM_CHAT_ID=[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]                                         ← SET ✅
TELEGRAM_WEBHOOK_SECRET=[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]                                  ← SET locally ✅ / VERCEL ✅
```

### Optional contact / storefront variables (Session 12)
These are not secrets and are safe to expose with `NEXT_PUBLIC_`. Leave any of them blank to hide
the corresponding UI. Add them to both `.env.local` and the Vercel dashboard, then redeploy.
```
NEXT_PUBLIC_SELLER_PHONE=+2348061563148      ← SET locally ✅ / VERCEL ✅ — tel: + phone reveal
NEXT_PUBLIC_SELLER_WHATSAPP=2348061563148    ← SET locally ✅ / VERCEL ✅ — digits only, wa.me link
NEXT_PUBLIC_SELLER_ADDRESS=Andre Adeniyi Jones Estate Market, Ikeja, Lagos State ← SET locally ✅ / VERCEL ✅
NEXT_PUBLIC_SELLER_HOURS=9am to 6pm, Monday to Saturday at physical store ← SET locally ✅ / VERCEL ✅
```
These replace the old removed `SELLER_PHONE` variable (which Meta-only code used). The WhatsApp
button is a normal `wa.me` web link — no Meta verification or WhatsApp Cloud API is involved.
The address/hours came from the owner on 24 Nov 2026; the owner confirmed all four variables were
added to Vercel the same day. A redeploy follows this push via the GitHub integration.

**Security (Session 10 audit):** the webhook is registered with this secret as Telegram's
`secret_token`, so only Telegram can drive listings/edits, and only `TELEGRAM_CHAT_ID` may
control the bot. All values previously committed to git are compromised — see
`SECRET_ROTATION_CHECKLIST.md`.

### Variables that are NO LONGER needed (do not re-add)
```
GREEN_API_INSTANCE          ← removed (Green API era)
GREEN_API_TOKEN             ← removed (Green API era)
CALLMEBOT_API_KEY           ← removed (Green API era)
META_ACCESS_TOKEN           ← removed (Session 9 — Meta retired, see "What This Project Is")
META_PHONE_NUMBER_ID        ← removed (Session 9)
META_WABA_ID                ← removed (Session 9)
META_WEBHOOK_VERIFY_TOKEN   ← removed (Session 9)
META_APP_SECRET             ← removed (Session 9)
SELLER_PHONE                ← removed (Session 9 — only Meta used this)
```
**Action still needed:** remove these same Meta/SELLER_PHONE variables from the Vercel
dashboard (Settings → Environment Variables) — removing them locally doesn't touch production.

---

## Key Rules — Follow These Always

### 1. Server vs Client components
- `app/page.tsx` and `app/product/[id]/page.tsx` are **Server Components** — fetch from Supabase directly
- `app/admin/dashboard/page.tsx` is a **Server Component** — uses `supabaseAdmin` (safe, runs server-side)
- All `components/*.tsx` files are **Client Components** — they have `'use client'` at the top
- API routes (`app/api/**/route.ts`) run on the **server only** — use `supabaseAdmin` here
- `SearchBar.tsx` uses `useSearchParams` — must be wrapped in `<Suspense>` in the parent page

### 2. supabaseAdmin usage
`supabaseAdmin` (service role key) bypasses Row Level Security.
Used in:
- All `app/api/` route files
- `app/admin/dashboard/page.tsx` (Server Component — runs server-side, safe)
- `app/product/[id]/page.tsx` (Server Component — needed so sold products show SOLD overlay)
- `app/admin/products/[id]/edit/page.tsx` (Server Component — fetches product for pre-fill)

Never use `supabaseAdmin` inside client components or lib/ files imported by components.

### 3. Tailwind only — no inline styles
All styling goes through Tailwind classes. Custom reusable classes (`.btn-primary`, `.btn-ghost`, `.badge`, `.price-tag`) are defined in `app/globals.css`. Do not add `style={{}}` props.

### 4. Image handling
All product images go through Cloudinary before being saved to the database.
Never save a temporary Telegram file URL to Supabase — always upload to Cloudinary first.

### 5. Error handling in the webhook
`app/api/telegram/route.ts` must always return HTTP 200, even on errors. If it returns 4xx or
5xx, Telegram will retry repeatedly and can create duplicate products. Log errors to console
but return `{ ok: false }` with status 200.

### 6. Notifications are fire-and-forget
`sendTelegramMessage()` (`lib/telegram.ts`) catches its own errors internally. Never `await`
it in a way that would block the main flow. It logs the HTTP status code and response body if
the Telegram API returns a non-200. (Before Session 9 this was `notifySeller()` over Meta
WhatsApp Cloud API — Meta has been fully removed; all seller notifications now go through
Telegram.)

### 7. Gemini uses REST API directly — not the SDK
`lib/gemini.ts` calls `https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent`
directly via `fetch`. Do not import from `@google/generative-ai` — it is not installed.

### 8. Admin auth is cookie-based
`lib/auth.ts` checks for `admin_token === 'verified'` cookie. The cookie is set by `/api/admin/login` for 7 days.
Always use `isAdminAuthed()` in Server Components and `isAdminAuthedFromRequest(req)` in API routes.

### 9. HTML Session Log is mandatory — update it every session
`WhatsApp-Estore - Claude Dev Session (14_05_2026).html` in the project root is the primary tutorial record.
It must be updated **verbatim** at the end of every session — every exchange, every code block, every command,
every output, every error, every fix. Nothing summarised. Updated alongside CLAUDE.md and SESSION_LOG.md.

### 10. On-demand revalidation pattern
After any admin action that changes what's visible on the storefront, call `revalidatePath()`:
- Create product → `revalidatePath('/')`
- Edit product → `revalidatePath('/')` + `revalidatePath('/product/${id}')`
- Delete product → `revalidatePath('/')`
This makes changes appear on the storefront immediately without waiting for the 600s fallback interval.

### 11. GitHub / Vercel account at session start
Both GitHub CLI and Vercel CLI must be on the **FAIT-Pro** account.
Check and fix at the start of every session if needed:
```bash
gh auth status           # check active account
gh auth switch --user FAIT-Pro   # switch if wrong
vercel whoami            # check
vercel login             # re-login if wrong account
```
**Known issue (as of Session 7):** `vercel login` keeps authenticating to the wrong account
(seen: `affionbassey-7467`, `fait-blog-3543`) and the correct FAIT-Pro login email is not yet
identified. **Workaround:** this project auto-deploys on git push to `main` via Vercel's
GitHub integration — if `vercel whoami` is wrong, skip `vercel --prod` entirely and just
`git push` (as long as `gh auth status` shows FAIT-Pro). Add/change env vars via the Vercel
**web dashboard** (Settings → Environment Variables), not the CLI, until this is fixed.

### 12. Telegram file downloads — don't trust the Content-Type header
Telegram's file server (`api.telegram.org/file/bot<token>/<file_path>`) always responds with
`Content-Type: application/octet-stream`, regardless of the actual file type. Gemini rejects
that MIME type with a 400 error. `lib/telegram.ts`'s `downloadTelegramFile()` infers the MIME
type from the file extension in `file_path` instead (Telegram photos are always `.jpg`).

### 13. Telegram multi-photo albums — each photo is a SEPARATE webhook call (Session 8)
When a seller selects several photos at once in Telegram, Telegram does NOT send one webhook
call with multiple images. It sends one POST per photo, all sharing the same
`message.media_group_id`, but only one of them carries the caption. Before Session 8 this
created one product PER PHOTO, with price/description landing on only one of them.

Fix, in `app/api/telegram/route.ts`'s `handleAlbumPhoto()`:
1. Each incoming album photo is uploaded to Cloudinary immediately (no Gemini yet), then
   appended to a `telegram_media_groups` row via the atomic `append_telegram_media_group()`
   Postgres function (avoids a read-then-write race when photos arrive milliseconds apart).
2. The handler then waits `MEDIA_GROUP_WAIT_MS` (8000ms) and tries to atomically flip
   `processed = false → true` **only if** the row's `update_count` still matches the value
   it got right after appending. If a later photo bumped the count during the wait, the
   claim's `WHERE` clause matches nothing and this invocation just exits — whichever photo
   turns out to be the last one to arrive is the one whose claim succeeds.
3. Whoever successfully claims the row reads its `image_urls` (all photos collected so far,
   guaranteed up to date because the claim is a single atomic UPDATE) and `caption`, runs
   Gemini on the FIRST photo only (same "first photo → AI, rest → extra" rule as the Admin
   Upload multi-image flow), and inserts ONE product with `wa_message_id = tg_group_<id>`.
4. A photo arriving more than 2s after the rest (rare) is caught by an early `processed`
   check and attached directly to the already-created product via `attachLatePhotoToProduct()`
   instead of creating a duplicate listing.

`export const maxDuration = 60` is set on the route because the debounce wait plus a Gemini
call comfortably exceeds Vercel's 10s default function timeout.

**Setup required:** run the updated `schema.sql` in Supabase → SQL Editor — it adds the
`telegram_media_groups` table and the `append_telegram_media_group()` function. Without this,
multi-photo Telegram uploads will error (single-photo uploads are unaffected).

### 14. Quote env var values that contain `#` in `.env.local` (Session 8)
Next.js's env loader (`@next/env`, dotenv-compatible) treats an unquoted `#` as the start of
a comment — `ADMIN_PASSWORD=[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]` was silently loaded locally as just
`FaitGadg3ts`, dropping `#2026`. This caused admin login to fail locally with the password
documented as correct, while production worked fine (Vercel's dashboard stores env vars as
raw strings with no comment-stripping). Fix: wrap any value containing `#` (or other special
characters) in quotes — `ADMIN_PASSWORD="[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]"`. Verify with:
```bash
node -e "const {loadEnvConfig}=require('@next/env'); loadEnvConfig(process.cwd(), true); console.log(JSON.stringify(process.env.ADMIN_PASSWORD))"
```

### 15. Telegram free-text edit instructions (Session 8)
Editing a Telegram message does NOT re-trigger the webhook — Telegram delivers edits as
`update.edited_message`, and `app/api/telegram/route.ts` only reads `update.message`, so an
edited caption is silently dropped. Before Session 8, sending a brand-new text message that
wasn't exactly `SOLD` was *also* silently dropped — no error, no reply, nothing. This was
reported as a real bug: a seller forgot a price, edited the Telegram caption (no effect),
then sent a new message asking for the price to be added (also no effect, no feedback).

Fix: any text that isn't `SOLD` is now sent to `interpretEditCommands()` (`lib/gemini.ts`)
along with the target product's current details. Gemini returns `{ edits: [...] }` with **every**
field the seller asked to change (`price`, `name`, `description`, `category`); an empty list means
it wasn't an edit instruction (a greeting, a question, etc). The route applies all edits in one
`supabaseAdmin.update()`, calls `revalidatePath('/')` + `revalidatePath('/product/[id]')`, and
**always replies** with a confirmation listing every change, or "didn't understand" with examples.

**Targeting (Session 10):** if the text is a Telegram **reply** to a product photo, the route
resolves the exact product via the replied message's `wa_message_id` (`tg_<id>` or
`tg_group_<id>`), polling up to 20s for an album still being finalized. A plain text message
with no reply still targets the most recent product by `created_at` regardless of status (not just
`available`, unlike `SOLD`). Editing a Telegram caption is still ignored — Telegram delivers that
as `edited_message`; reply with a **new** text message instead.

### 16. Never nest a `<button>` inside a `<Link>`/`<a>` (Session 9)
`components/ProductCard.tsx`'s like/save buttons used to be DOM descendants of the product's
`<Link>` (positioned `absolute` over the image, inside the anchor). This is invalid HTML — a
`<button>` cannot be a descendant of an `<a>` — and while desktop click handling tolerated it,
it was reported as a real bug: **no working like/save on mobile**. Mobile browsers (iOS
Safari especially, with its link-press/preview gestures) handle nested interactive elements
unreliably; taps on the inner button could get swallowed by the outer link's tap handling
instead of firing the button's own `onClick`.

Fix: restructured so the like/save buttons are **siblings** of the `<Link>`, both inside a
shared `relative` wrapper `<div>` — same visual position (`absolute top-2 right-2` over the
image corner), but no longer a descendant of the anchor. `e.preventDefault()` was removed
from `handleLike`/`handleSave` since it's no longer needed once the button isn't nested
inside something that would otherwise navigate.

**Rule going forward:** any floating/overlay button rendered inside a card that is itself a
`<Link>` must be a sibling of that `<Link>`, never a child of it. Verified by tapping via a
real touch gesture (Playwright `.tap()` with `hasTouch`/`isMobile` context options, not just
`.click()`) — `.click()` alone would not have caught this bug, since mouse clicks don't
exhibit the same nested-anchor quirks as touch taps.

### 17. Telegram webhook must be authenticated (Session 10 audit)
`app/api/telegram/route.ts` previously trusted every POST that reached it. Two guards were added:

1. **Secret token** — `setWebhook` is registered with a `secret_token`; Telegram sends it back in
   the `X-Telegram-Bot-Api-Secret-Token` header. The route compares it to
   `TELEGRAM_WEBHOOK_SECRET` and rejects missing/mismatched headers *before parsing or writing
   anything*. Unauthorized requests still return HTTP 200 (Rule 5) so Telegram never retries.
2. **Seller-chat allowlist** — messages whose `message.chat.id` does not equal
   `TELEGRAM_CHAT_ID` are ignored. Finding the bot in Telegram must not let a stranger mark
   products sold or edit listings.

`TELEGRAM_WEBHOOK_SECRET` is set in **both** `.env.local` and the Vercel dashboard (owner confirmed
24 Nov 2026). Keep the two values identical with the `secret_token` used in `setWebhook`; otherwise
the deployed route rejects every Telegram delivery.

### 18. Cloudinary assets from Telegram are organised by product name (Session 10)
`lib/cloudinary.ts` exposes `productAssetFolder()` / `telegramAssetName()`:
- Single photo: Gemini runs on the downloaded bytes **before** the Cloudinary upload, so the
  image is uploaded directly into `estore-products/<slugified-product-name>/` with a public ID
  like `<slug>-<6-char-hash>-1.jpg`.
- Albums: photos are uploaded to `estore-products/_incoming/` during the debounce, then
  `renameProductImage()` moves them into the final product folder once Gemini supplies the name.
  Late photos are renamed too.
- Admin uploads are unchanged (`estore-products/`). The short hash keeps re-listings of the same
  product name from overwriting each other.

### 19. A Telegram photo reply is a continuation, not a new listing (Session 13)
A seller sent an album with no price, then replied to that photo with another photo carrying the
price. Telegram delivered the reply as a normal photo update, so the webhook listed a second
product (`tg_109`) instead of completing the first (`tg_group_…`). One listing said "call for price"
while the new one had the price.

Fix, in `app/api/telegram/route.ts`: any photo message whose `reply_to_message` contains a photo is
handled by `handleReplyPhoto()` **before** the normal new-listing or album path. It resolves the
original product from the replied message's `wa_message_id` (polling up to 20s for an album still
being finalized), uploads the new image into that product's existing Cloudinary folder, appends the
URL with the atomic `append_product_image()` RPC, applies any edits found in the caption, and
revalidates both storefront paths. If the original cannot be found, the bot says so and creates
nothing — no duplicate listing.

`lib/gemini.ts` now understands a bare price reply such as `250000`, `₦250,000` or `250k`.

Cloudinary assets from Telegram are now tagged as well as grouped: `telegram`, the product slug,
and `store-listing`; in-flight album assets also get `album-pending` and `group-<media_group_id>`.
`append_product_image()` was added to `schema.sql` — run the full file in Supabase SQL Editor for
race-safe album replies. The route has a fallback append if the RPC has not been installed yet.

### 20. Re-posted images must be recognised, not uploaded again (Session 16)
The seller posts the same product photos to social status daily, so the same item is sent to the
bot repeatedly. Every path used to upload to Cloudinary unconditionally, filling storage with
near-identical assets and creating duplicate listings.

Fingerprinting (`lib/imageHash.ts`) runs **before** any upload. Telegram `file_unique_id` and raw
SHA-256 catch exact matches; a 64-bit dHash (JPEG decoded with `jpeg-js`) catches re-compressed or
resized copies. `lib/dedup.ts` queries `product_images` and calls the `match_product_image()` RPC
with a conservative Hamming-distance limit of **8 bits**.

Decision table:
- No match → normal new listing; the new image(s) are uploaded and fingerprinted.
- Match to an existing product → **no upload at all**; reconcile into that product instead.
- Album with some matched / some new photos → upload only the new ones and append them.
- Matched product with status `sold` → re-list it (`available`) as part of reconciliation.
- Price is updated only when the new post supplies a number (never wiped by a null).
- Description is updated only when the seller actually sent a caption (AI rewording alone does not
  churn the description). Name/category change only when explicitly requested in the caption.
- `#new` anywhere in a photo caption forces a brand-new listing (escape hatch for lookalikes).
- A `processed_messages` ledger makes reconciled re-posts retry-safe.

`POST /api/admin/backfill-image-hashes?offset=0&limit=50` (admin cookie required, call repeatedly
until `done: true`) fingerprints the existing catalog so old images participate too. Existing
Cloudinary duplicates are **not** deleted automatically.

**Setup required:** re-run the full `schema.sql` in Supabase SQL Editor (adds `product_images`,
`processed_messages`, `match_product_image()`, the media-group columns and the updated
`append_telegram_media_group()` signature), then run the backfill route.

**Live verification (2026-12-01, owner):** schema and RPC confirmed present in Supabase; backfill
reported `processedProducts: 19, indexed: 50, alreadyIndexed: 0, failed: 1, done: true`, and a
second run reported `alreadyIndexed: 50` (idempotent). `product_images` holds 50 rows, all with a
`phash`. Owner live-tested re-post reconciliation, sold re-list and the `#new` escape hatch using a
different sequence than prescribed; all predicted results were observed (no duplicate listing or
upload on re-post, re-list of sold item, fresh listing with `#new`).

---

## Known Bugs

All previously known bugs have been fixed:

- ✅ **BUG 1 FIXED (Session 4):** Sold products now show SOLD overlay — product detail page uses `supabaseAdmin`
- ✅ **BUG 2 FIXED (Session 5):** Meta webhook signature verification active + live tested in production.
  Moot as of Session 9 — the Meta webhook this protected was deleted entirely.
- ✅ **BUG 3 FIXED (Session 8):** Telegram multi-photo album → was creating one product per photo
  (price/description landing on only one). Fixed via `telegram_media_groups` staging + debounce
  merge — see Rule 13.
- ✅ **BUG 4 FIXED (Session 8):** Telegram text messages other than `SOLD` (e.g. a free-text
  price correction) were silently dropped — no reply, no action. Fixed via `interpretEditCommand()`
  — see Rule 15.
- ✅ **BUG 5 FIXED (Session 9):** Like/save buttons on `ProductCard` didn't work on mobile — a
  `<button>` was nested inside the product's `<Link>`, which mobile browsers handle unreliably.
  Fixed by making the buttons siblings of the link — see Rule 16.
- ✅ **BUG 6 FIXED (Session 10 audit):** Telegram webhook had become unregistered in production
  (9 queued updates, no deliveries). Re-registered with `secret_token`; queued seller album was
  replayed into one product before clearing the queue — see Rule 17.
- ✅ **BUG 7 FIXED (Session 10 audit):** Webhook accepted unauthenticated requests from any chat.
  Secret-token check + seller-chat allowlist added — see Rule 17.
- ✅ **BUG 8 FIXED (Session 13):** Replying to an incomplete Telegram photo with another photo +
  price created a second listing. Reply photos now merge into the original product — see Rule 19.

### Open issues from the Session 10 audit (not yet fixed)
- Live secrets are still present in **git history** of this public repo. Redacted from current
  docs, but rotation is mandatory — see `SECRET_ROTATION_CHECKLIST.md`.
- `TELEGRAM_WEBHOOK_SECRET` was added to Vercel by the owner on 24 Nov 2026 before this push.

### Session 16 leftovers (optional, no action needed for the feature)
- The single backfill failure is one legacy product image hosted on the old `dfg0a7tzq` Cloudinary
  cloud; its URL returns 404, so it has no fingerprint. It does not affect the other 50 images.
- Pre-existing Cloudinary duplicates from before Session 16 were deliberately left in place (owner
  chose not to delete them). New re-posts no longer create more.

---

## Dead Code / Stale Items

None. All previous stale items were resolved in Sessions 4–5.

---

## How to Run Locally

```bash
# Install dependencies (first time only)
npm install

# Start local dev server
npm run dev
# → Opens at http://localhost:3000

# Build for production (checks for type errors)
npm run build
```

Requires `.env.local` to be filled in before `npm run dev` works properly.

---

## How to Deploy

```bash
# Ensure correct account
gh auth switch --user FAIT-Pro
vercel whoami   # should show FAIT-Pro

# Deploy to production
vercel --prod
```

Environment variables must also be set in Vercel dashboard:
Project → Settings → Environment Variables

**If `vercel --prod` fails due to wrong account** (see Rule 11): just `git push` to `main` —
Vercel's GitHub integration auto-deploys, no CLI auth needed.

Telegram webhook is registered with (Session 10 audit):
`https://api.telegram.org/bot{TOKEN}/setWebhook?url=https://fait-gadgets-estore.vercel.app/api/telegram&secret_token={TELEGRAM_WEBHOOK_SECRET}`
Re-run this if the bot token changes or the webhook needs resetting. Check registration with
`getWebhookInfo` — as of 23 Nov 2026 the URL is set and `pending_update_count` is 0.
**Never deploy the webhook-auth code without first adding `TELEGRAM_WEBHOOK_SECRET` to Vercel.**

---

## Seller Commands (current — via Admin Upload Interface)

| Action | What to do |
|---|---|
| List a product | Go to /admin → Add Product → take photo → AI fills details → Publish |
| Mark product sold | Dashboard → Mark Sold button on the product row |
| Edit a product | Dashboard → Edit button → full edit page → Save |

## Seller Commands (live — via Telegram bot, Session 7; free-text edits Session 8; reply-photo merge Session 13)

| Message sent to Telegram bot | What happens |
|---|---|
| Any image (with or without caption) | Product listed on store immediately (auto-published, `status: 'available'`), Telegram confirmation sent back |
| Several images at once (an album) | Merged into ONE product with all photos attached (Session 8 fix — see Rule 13) |
| Text: `SOLD` | Most recently listed available product marked as sold |
| Any other text, e.g. `price 165000`, `250k`, `change the name to...` | Interpreted by Gemini as an edit instruction for the MOST RECENTLY LISTED product (any status). Replies with a confirmation, or "didn't understand" if it's not an edit instruction — never silent. See Rule 15. |
| Reply to an earlier photo with another photo (optionally with a price caption) | Merged into THAT original product instead of creating a new listing: new photo appended to the same Cloudinary folder and caption edits applied. If the original can't be found, the bot says so and creates nothing. See Rule 19. |
| Re-post the same photo(s) later, e.g. with a new price | Recognised by fingerprint. **No new Cloudinary upload** — the stored image is reused and the existing listing is updated (price from the new post, description only when a caption was sent). A sold item is re-listed. See Rule 20. |
| Photo caption containing `#new` | Forces a brand-new listing even if the photo looks like an existing one. |

**Important:** editing a Telegram message (e.g. editing the caption after sending) does **not** trigger this webhook at all — Telegram delivers that as `update.edited_message`, which is explicitly ignored. Send a **new** text message or a **photo reply** to correct/complete a listing after the fact.

---

## What Has Been Built ✅

- [x] Storefront: product grid, category filter, **live search** (300ms debounce, no reload)
- [x] Individual product page with SOLD overlay logic (uses supabaseAdmin)
- [x] **Request to Buy modal** — buyer enters name + phone → stored in `enquiries` table → seller notified
- [x] **Dedicated product edit page** at `/admin/products/[id]/edit` — full page, mobile-friendly
- [x] ~~WhatsApp webhook — Meta Cloud API~~ — REMOVED Session 9, see "What This Project Is"
- [x] Gemini 2.5 Flash AI pipeline (image + caption → product name/description/price/category)
- [x] Cloudinary upload pipeline (image → base64 → Cloudinary CDN URL); Telegram assets are grouped into product-named folders and tagged `telegram`, product slug and `store-listing`
- [x] ~~Seller notifications via Meta Cloud API~~ — REMOVED Session 9, replaced by Telegram (all of new listing, like, save, enquiry, SOLD, edit confirmation)
- [x] **On-demand revalidation** — storefront updates immediately on every admin publish/edit/delete
- [x] Visitor interaction tracking (view/like/save/enquiry stored in Supabase)
- [x] Deduplication via `wa_message_id` (same WhatsApp message cannot create two products)
- [x] Admin login page with password form
- [x] Admin session cookie (httpOnly, 7 days, cleared on logout)
- [x] Admin dashboard: stats (Live / Drafts / Sold), three-tab product list
- [x] Per-product actions in dashboard:
  - Edit → links to dedicated edit page
  - Draft: Publish / Delete
  - Live: Unpublish / Mark Sold / Copy URL / Delete
  - Sold: Re-list / Delete
- [x] Admin product upload page (`/admin/products/new`):
  - Tap-to-photo / gallery picker (opens camera on mobile)
  - Parallel Cloudinary upload + Gemini AI analysis
  - Fields pre-filled by AI, all editable
  - Save as Draft or Publish Now
- [x] Multi-image support (up to 6 photos per product)
- [x] Image library picker (reuse existing photos, available on upload and edit pages)
- [x] PWA manifest + SVG icon + mobile viewport meta tags
- [x] BUG 1 fixed: sold products show SOLD overlay
- [x] BUG 2 fixed: webhook rejects forged requests (HMAC-SHA256, live tested)
- [x] ADMIN_PASSWORD strengthened to `[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]` (Session 5), changed to `[REDACTED — rotate; see SECRET_ROTATION_CHECKLIST.md]` (Session 8)
- [x] Tawk.to live chat widget active on storefront
- [x] All code committed, snapshot branch `snapshot-v5-session5-complete` created
- [x] GitHub auth fix: `gh auth switch --user FAIT-Pro` (must be repeated each terminal session)
- [x] `schema.sql` fully up to date with all tables and migrations
- [x] **Telegram bot** (Session 7) — `app/api/telegram/route.ts` + `lib/telegram.ts`, live in production
  - Photo → product listing via existing Gemini + Cloudinary + Supabase pipeline (unchanged)
  - `SOLD` text command, ported from the Meta webhook
  - Live-tested locally via ngrok, then re-tested against production after deploy
  - Found and fixed a bug during testing: Telegram's file server's `application/octet-stream`
    Content-Type broke Gemini — fixed by inferring MIME type from file extension instead
- [x] **Telegram multi-photo album merging** (Session 8) — `handleAlbumPhoto()` in
  `app/api/telegram/route.ts` + `telegram_media_groups` table + `append_telegram_media_group()`
  Postgres function. Sending several photos at once now creates ONE product with all photos
  attached, instead of one product per photo (BUG 3, see Known Bugs)
- [x] **Telegram free-text edit instructions** (Session 8) — `interpretEditCommand()` in
  `lib/gemini.ts`. Any text that isn't `SOLD` is interpreted as an edit to the most recently
  listed product's price/name/description/category, with the bot always replying (BUG 4)
- [x] **Meta WhatsApp Cloud API fully retired** (Session 9) — `lib/notify.ts` and
  `app/api/webhook/route.ts` deleted entirely (not just disabled). All seller notifications
  (new listing, like, save, enquiry, SOLD, edit confirmation) now go through Telegram via
  `lib/telegram.ts`. Considered Twilio as an alternative and rejected it — Twilio's WhatsApp
  messaging still runs on the same Meta-owned platform that rejected verification, so it
  wouldn't have solved anything Telegram doesn't already solve for free
- [x] **Dark mode toggle** (Session 8) — light/dark theme across the storefront and admin
  panel, persisted in `localStorage`, applied before first paint to avoid a flash
- [x] **BUG 5 fixed** (Session 9): like/save buttons on `ProductCard` are now siblings of the
  product `<Link>` instead of nested inside it, fixing unreliable taps on mobile
- [x] **Reply-aware Telegram edits + product-name Cloudinary folders** (Session 11) — see Rules 15/18
- [x] **Homepage hero slider** (Session 12) — 3 most recently updated available products, with
  swipe/dots/arrows and a compact grid of the remaining products underneath
- [x] **Product contact actions** (Session 12/14) — reveal phone number, `wa.me` chat link, Request
  to Buy, Tawk chat, and share buttons. Request callback was removed in Session 14 as a duplicate.
- [x] **Similar products + policy dialogs** (Session 12/14) — category-based recommendations and
  Delivery and Logistics Policy / Return Policy modal links on every product page
- [x] **Request to Buy contact preference** (Session 12) — WhatsApp or Call radio buttons; the
  choice is stored with the enquiry and shown in the seller's Telegram notification
- [x] **BUG 8 fixed + Cloudinary tags** (Session 13) — photo replies merge into the original
  Telegram product; Telegram assets are tagged `telegram`, product slug and `store-listing`
- [x] **Full delivery policy + clearer storefront navigation** (Session 14) — replaced the draft
  delivery copy with the owner's Delivery and Logistics Policy, removed the duplicate Request
  callback button, and made the product-page store name a prominent brand-colored home button
- [x] **Image deduplication** (Session 16) — SHA-256 + 64-bit dHash fingerprints are checked before
  any Cloudinary upload; re-posts reuse the stored asset and reconcile price/description; albums
  upload only new photos; sold items are re-listed; `#new` forces a fresh listing; admin upload
  routes reuse matching images too; one-time backfill route fingerprints the existing catalog

---

## What Has NOT Been Built Yet ❌

### Next priority — Session 10
- [ ] **Resolve Vercel CLI account mismatch** — `vercel whoami` keeps returning the wrong
  account; identify the correct FAIT-Pro login email so `vercel --prod` works again
- [ ] **Remove leftover Meta env vars from the Vercel dashboard** — removed locally and from
  code in Session 9, but the Vercel project's Environment Variables still need the same
  `META_*` / `SELLER_PHONE` entries deleted manually

### Other features
- [ ] Analytics page — use existing `product_stats` Supabase view
- [ ] "Mark specific product as SOLD" by product ID via Telegram command
- [ ] Email notifications via Resend (alternative/fallback to Telegram)
- [ ] Order / reservation system with payment

---

## Git Branch Strategy

- `main` — production, always deployable
- `snapshot-v5-session5-complete` — stable snapshot before Session 6 changes
- `snapshot-v6-before-telegram` — stable snapshot before Session 7 (Telegram bot) changes

**Rule:** Create a snapshot branch before major changes:
```bash
git checkout -b snapshot-vN-description
git push origin snapshot-vN-description
git checkout main
```

---

## Owner Context

- Store name: FAIT Gadgets
- Seller is based in Nigeria — default currency is NGN (₦)
- Seller's internal notification channel is Telegram only (Session 9) — the old `SELLER_PHONE` /
  Meta WhatsApp env vars were removed, no longer applicable
- A normal `wa.me` click-to-chat link is available on product pages when
  `NEXT_PUBLIC_SELLER_WHATSAPP` is set. This is just a web link, not the Meta WhatsApp API.
- Business was originally WhatsApp-first (seller posts to WhatsApp Status daily), but the
  storefront's listing and notification pipeline no longer touches the WhatsApp Business API
- The seller is a beginner with coding — keep changes simple and well-commented
- Every file in this project has inline comments explaining what each section does
