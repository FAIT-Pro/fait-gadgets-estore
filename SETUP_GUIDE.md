# FAIT Gadgets E-Store · Complete Setup Guide (Telegram-powered)

Follow these steps IN ORDER. Each section tells you exactly what to do
and what to copy into your `.env.local` file.

The store no longer uses Green API, CallMeBot, or the Meta WhatsApp Cloud API.
Telegram is the listing channel AND the seller-notification channel.

---

## STEP 0 — Install the tools on your computer

You need two programs installed on your computer before you start.

### A. Install Node.js
1. Go to: https://nodejs.org
2. Download the "LTS" version (the one recommended for most users)
3. Run the installer and click through the defaults
4. To confirm it worked: open your terminal (Command Prompt on Windows)
   and type: `node --version` → you should see something like `v20.x.x`

### B. Install Git
1. Go to: https://git-scm.com/downloads
2. Download and install for your operating system
3. Confirm: type `git --version` in terminal

### C. Get the project onto your computer
1. Download the project zip I gave you and unzip it into a folder
   (or if you received a Git link, run: `git clone <link>`)
2. Open your terminal and navigate INTO the folder:
   ```
   cd path/to/estore
   ```
3. Install all the code dependencies:
   ```
   npm install
   ```
   (This downloads ~200MB of code packages — takes 1–3 minutes)

---

## STEP 1 — Supabase (Your Database) · FREE

Think of Supabase as a smart spreadsheet that lives in the cloud,
stores your products, and never goes down.

1. Go to: https://supabase.com and click **Start your project**
2. Sign up with GitHub or email
3. Click **New Project**
   - Give it a name: `estore`
   - Set a strong database password (save this somewhere!)
   - Choose the region closest to Nigeria: `eu-west-1` (Ireland) or `us-east-1`
   - Click **Create new project** (takes ~2 minutes)

4. Once created, go to **Project Settings → API**
   - Copy **Project URL** → this is your `NEXT_PUBLIC_SUPABASE_URL`
   - Copy **anon / public key** → this is your `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Copy **service_role (secret) key** → this is your `SUPABASE_SERVICE_ROLE_KEY`

5. Now create the database tables:
   - Go to **SQL Editor** in the left sidebar
   - Click **New Query**
   - Open the file `schema.sql` from your project folder
   - Copy ALL of its contents and paste into the SQL editor
    - Click the **Run** button (green triangle)
    - You should see "Success. No rows returned"
    - It is safe to re-run the full file after updates. It creates the tables, the album table
      (`telegram_media_groups`), and the RPC functions `append_telegram_media_group()` and
      `append_product_image()` used by Telegram merges.


---

## STEP 2 — Cloudinary (Image Storage) · FREE

Cloudinary stores your product photos and serves them fast worldwide.

1. Go to: https://cloudinary.com and click **Sign Up For Free**
2. Verify your email
3. On the **Dashboard**, you'll see your credentials at the top:
   - **Cloud Name** → `CLOUDINARY_CLOUD_NAME`
   - **API Key** → `CLOUDINARY_API_KEY`
   - **API Secret** → `CLOUDINARY_API_SECRET`
4. That's it! You get 25GB storage for free.
5. Telegram product photos are automatically uploaded into a folder named after the product
   (`estore-products/<product-name>/`) and tagged `telegram`, the product slug, and `store-listing`.
   Album photos are staged in `estore-products/_incoming/` while they arrive, then moved into the
   final product folder.

---

## STEP 3 — Google Gemini AI (Product Extraction) · FREE

Gemini reads your product photos and extracts the name, price, and description.

1. Go to: https://aistudio.google.com
2. Sign in with your Google account
3. Click **Get API key** in the top right
4. Click **Create API key in new project**
5. Copy the key → this is your `GEMINI_API_KEY`

Free tier: 15 requests per minute, 1 million tokens per day.
For a small store this is essentially unlimited.

---

## STEP 4 — Telegram Bot (listing + ALL seller notifications) · FREE

Telegram replaced the old Green API / CallMeBot / Meta WhatsApp setup.
There is **no second SIM**, **no QR code**, and **no business verification**.

1. Open Telegram and find **@BotFather**
2. Send `/newbot`, choose a name (e.g. `FAIT Gadgets Bot`) and a username
3. Copy the token BotFather gives you → this is `TELEGRAM_BOT_TOKEN`
4. Message **@userinfobot** from the Telegram account that will control the store.
   Copy your chat ID → this is `TELEGRAM_CHAT_ID`
5. Make a long random string (letters/numbers) → this is `TELEGRAM_WEBHOOK_SECRET`.
   Keep it private; the site uses it to reject fake webhook requests.
6. Only messages from `TELEGRAM_CHAT_ID` are accepted, so strangers who find the bot
   cannot list, edit, or mark products sold.

After deployment (Step 7), register the webhook once:

```
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://YOUR-SITE.vercel.app/api/telegram&secret_token=<TELEGRAM_WEBHOOK_SECRET>"
```

Check it with:

```
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getWebhookInfo"
```

The URL should be your `/api/telegram` endpoint and `pending_update_count` should be `0`.
If the bot token or webhook secret changes, run `setWebhook` again.

---

## STEP 5 — Storefront contact details · OPTIONAL

These are normal public values shown on product pages. Leave any blank to hide that part.

- `NEXT_PUBLIC_SELLER_PHONE` — e.g. `+2348061563148` (phone reveal + `tel:` link)
- `NEXT_PUBLIC_SELLER_WHATSAPP` — digits only, e.g. `2348061563148` (`wa.me` chat link)
- `NEXT_PUBLIC_SELLER_ADDRESS` — e.g. `Andre Adeniyi Jones Estate Market, Ikeja, Lagos State`
- `NEXT_PUBLIC_SELLER_HOURS` — e.g. `9am to 6pm, Monday to Saturday at physical store`

The WhatsApp button is just a normal `wa.me` web link — it does not use Meta's API.

---

## STEP 6 — Tawk.to (Live Chat Widget) · FREE

Tawk.to lets visitors chat with you from your website.
You reply from the Tawk.to phone app — it feels just like WhatsApp.

1. Go to: https://www.tawk.to and click **Sign Up Free**
2. Give your property a name (your store name) and website URL
3. Click **Create Property**
4. Go to **Administration → Property Settings**
5. Find the **Widget Code** — it looks like a script tag
6. Inside that script, find the URL: `https://embed.tawk.to/XXXXXXXXX/YYYYY`
7. Copy everything after `embed.tawk.to/` (the `XXXXXXXXX/YYYYY` part)
   → this is your `NEXT_PUBLIC_TAWKTO_ID`
8. Download the Tawk.to app on your phone so you can reply to chats

---

## STEP 7 — Vercel (Hosting) · FREE

Vercel will host your store on the internet for free.

If this project is already connected to Vercel through GitHub, you can skip the CLI entirely:
just `git push` to `main` and Vercel auto-deploys. The CLI sometimes logs into the wrong account
on this computer, so the GitHub integration is the safer route.

1. Go to: https://vercel.com and click **Sign Up**
   (Sign up with GitHub — it's the easiest option)

2. Install the Vercel CLI on your computer:
   ```
   npm install -g vercel
   ```

3. In your terminal, inside the project folder, log in:
   ```
   vercel login
   ```

4. Deploy the project:
   ```
   vercel
   ```
   - When it asks "Set up and deploy?" → press Enter (Yes)
   - When it asks "Which scope?" → choose your account
   - When it asks "Link to existing project?" → No
   - Project name: `my-estore` (or anything you like)
   - Directory: `./` (press Enter)
   - It will give you a URL like `https://my-estore.vercel.app`
   - Copy this URL → this is your `NEXT_PUBLIC_SITE_URL`

5. Now add your environment variables to Vercel:
   Go to: https://vercel.com → your project → **Settings → Environment Variables**
   Add each variable from your `.env.local` file one by one.

6. After adding variables, redeploy:
   ```
   vercel --prod
   ```

---

## STEP 8 — Create your .env.local file

In your project folder, duplicate `.env.example` and rename it `.env.local`.
Then fill in all the values you collected in Steps 1–6.

```
NEXT_PUBLIC_SUPABASE_URL=         (from Step 1)
NEXT_PUBLIC_SUPABASE_ANON_KEY=    (from Step 1)
SUPABASE_SERVICE_ROLE_KEY=        (from Step 1)
CLOUDINARY_CLOUD_NAME=            (from Step 2)
CLOUDINARY_API_KEY=               (from Step 2)
CLOUDINARY_API_SECRET=            (from Step 2)
GEMINI_API_KEY=                   (from Step 3)
TELEGRAM_BOT_TOKEN=               (from Step 4)
TELEGRAM_CHAT_ID=                 (from Step 4)
TELEGRAM_WEBHOOK_SECRET=          (from Step 4 — must match Vercel and setWebhook)
NEXT_PUBLIC_STORE_NAME=FAIT Gadgets
NEXT_PUBLIC_SITE_URL=             (from Step 7)
NEXT_PUBLIC_TAWKTO_ID=            (from Step 6)
ADMIN_PASSWORD=                   (your /admin password; quote it if it contains #)

# Optional storefront contact details (Step 5)
NEXT_PUBLIC_SELLER_PHONE=
NEXT_PUBLIC_SELLER_WHATSAPP=
NEXT_PUBLIC_SELLER_ADDRESS=
NEXT_PUBLIC_SELLER_HOURS=
```

`GREEN_API_INSTANCE`, `GREEN_API_TOKEN`, `CALLMEBOT_API_KEY`, `SELLER_PHONE`, and the old
`WEBHOOK_SECRET` are no longer used — do not re-add them.

**To test locally** (on your computer before deploying):
```
npm run dev
```
Then open: http://localhost:3000

---

## STEP 9 — Test the full flow!

1. Open Telegram and message your bot
2. Send a product photo with a caption like: "Red leather handbag ₦8,500"
3. Wait a few seconds
4. Check your store at https://YOUR-SITE.vercel.app
   → The product should appear!
5. You should also receive a Telegram confirmation in the same chat.

Test a reply too:

1. Send a photo **without** a price
2. Reply directly to that photo with another photo whose caption says `price 250000`
   (or send a plain text reply `price 250000`)
3. The bot should update that same product, not create a second one.

---

## Day-to-day usage

**To list a product:**
1. Send a photo (or several photos at once) to your Telegram bot
2. Add the price in the caption when you can
3. Product appears on your store automatically ✅
4. You receive a Telegram confirmation ✅

**If you forgot the price:**
1. Reply directly to that original Telegram photo
2. Send either a text like `price 250000` / `250k`, or another photo with that caption
3. The reply is merged into the same product — no duplicate listing ✅

**To mark a product as SOLD:**
1. Send the text `SOLD` to your Telegram bot
2. It will mark your most recently listed available item as sold ✅

**To reply to customer enquiries:**
- Open the Tawk.to app on your phone
- Reply just like WhatsApp
- Your reply appears instantly on the website for the visitor ✅
- Buy requests also arrive as Telegram notifications with the buyer's name, phone and preference ✅

---

## Need help?

Bring any error message or question to Claude and I'll help you debug it.
