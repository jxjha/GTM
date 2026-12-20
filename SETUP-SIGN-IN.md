# Switching on "Continue with Google" and "Continue with Facebook"

You do this **once, as the site owner**. After that, every visitor only clicks a button and signs in with their own account. You never see their data or their sign-in: the browser talks to Google or Meta directly, and the token is dropped as soon as the numbers are read.

You need two **public** ids. Neither one is a secret.

| Variable | What it is | Unlocks |
| --- | --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client id (`…apps.googleusercontent.com`) | YouTube channel, Google Analytics 4 |
| `VITE_META_APP_ID` | Meta app id (digits) | Instagram, Facebook pages, Meta Ads |

Put both in **Vercel → project `gtm` → Settings → Environment Variables** (Production and Preview), then redeploy. For local work, copy `.env.example` to `.env.local`.

Your site address below means your production URL, for example `https://gtm-xyz.vercel.app`. A visitor can also paste their own ids under *Data & import → Use your own app ids*.

---

## 1. Google (about 10 minutes)

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project, for example "GTM Copilot".
2. Under **APIs & Services → Library**, enable these four APIs:
   - YouTube Data API v3
   - YouTube Analytics API
   - Google Analytics Admin API
   - Google Analytics Data API
3. Set up the consent screen under **APIs & Services → OAuth consent screen** (also called *Google Auth Platform → Branding / Audience*):
   - User type: **External**. Fill in the app name, your email and the logo.
   - Scopes: `youtube.readonly`, `yt-analytics.readonly`, `analytics.readonly`.
   - While the app is in **Testing**, add each friend's Gmail under *Test users* (up to 100).
4. Under **Credentials → Create credentials → OAuth client ID**:
   - Type: **Web application**.
   - Authorised JavaScript origins: your site address, plus `http://localhost:5173` and `http://localhost:4173`.
   - No redirect URI is needed.
   - Copy the **Client ID** into `VITE_GOOGLE_CLIENT_ID`.
5. To open it to everyone later, click **Publish app** and submit for verification. These scopes are "sensitive", so Google reviews the app (usually a few days). Until then, unlisted users see an "unverified app" warning or can't sign in.

## 2. Meta / Facebook (about 15 minutes)

1. Go to [developers.facebook.com/apps](https://developers.facebook.com/apps) → **Create app**.
   - Use case: *Other*. Type: **Business**.
2. Add the **Facebook Login for Business** product. Under its settings:
   - Turn on **Login with the JavaScript SDK**.
   - Add your site address to *Allowed domains for the JavaScript SDK*.
   - Add the same domain under **Settings → Basic → App domains**.
3. Copy the **App ID** into `VITE_META_APP_ID`.
4. The app asks for these permissions, all read-only:
   - `pages_show_list`, `pages_read_engagement`, `read_insights`
   - `instagram_basic`, `instagram_manage_insights`
   - `ads_read`
5. In **Development mode**, only people with a role on the app can sign in. Add friends under **App roles → Roles → Testers**; they accept the invite at developers.facebook.com.
6. To open it to everyone:
   - Complete **Business verification**.
   - Submit **App Review** for the permissions above, with a short screen recording of the sign-in and the dashboard.
   - Then switch the app to **Live**.

Instagram must be a **Professional** (Business or Creator) account linked to a Facebook page. That is how Meta exposes Instagram insights.

## 3. Not available as a browser sign-in

| Platform | Why | What users do |
| --- | --- | --- |
| LinkedIn | Its sign-in needs a server-held secret, and the analytics API needs LinkedIn partner approval | Upload the page `.xls` or the personal `.xlsx` export |
| TikTok | Its sign-in needs a server-held secret | Upload the TikTok Studio CSVs |
| X | The API is paid | Upload the analytics export |
