# Handmade Art Shop

A handmade-art shop with a customer website and an admin dashboard. Customers browse, save favourites, build a cart and send an **order request** (no online payment; the artist confirms by phone/WhatsApp). They can also send **custom art requests**. The admin manages artworks, orders, requests, enquiries and site details. Everyone gets in-app notifications and email updates.

Built with React, TypeScript, Vite, Tailwind, Supabase (database, login, file storage, realtime), Brevo (email) and Vercel (hosting).

Contents
1. What you need
2. Deploy from scratch (about 40 minutes)
3. Forgot password
4. Verified email on orders
5. Run on your own computer
6. Handing the site to a client
7. Clearing test data before go-live
8. Festival effects
9. Troubleshooting

---

## 1. What you need

| Account | Used for | Cost |
|---|---|---|
| GitHub | Holds the code so Vercel can build it | Free |
| Supabase | Database, customer logins, image storage | Free plan is fine to start |
| Vercel | Hosts the website | Free plan is fine |
| Brevo | Sends the emails | Free plan, 300 emails a day |

For a client: create each of these accounts **with the client's email** (or create them yourself and transfer ownership later, see section 6).

---

## 2. Deploy from scratch

Follow the steps in this order. Keep a notepad open: you will copy a few values between services.

### Step A. Put the code on GitHub
1. Create an empty private repository on GitHub.
2. Upload this project to it (do not upload `node_modules`, and never upload a `.env` file; `.gitignore` already blocks both).

### Step B. Create the Supabase project
1. supabase.com > **New project**. Pick a name, a strong database password (save it) and the region closest to your customers.
2. Wait until the project is ready.
3. Open **SQL Editor > New query**, paste the whole of `supabase/setup_all.sql`, click **Run**. It must finish with "Success". This creates the tables, security rules, image buckets and notifications. Run it **once**.
4. Open **Project Settings > API** and copy two values:
   - **Project URL** (looks like `https://abcdxyz.supabase.co`)
   - **anon / public key** (the long `eyJ...` key; the *publishable* key also works)
   Never use the `service_role` / secret key in the website.
5. Note the **project reference**: the `abcdxyz` part of the URL.

### Step C. Deploy the website on Vercel
1. vercel.com > **Add New > Project** > import the GitHub repository.
2. Framework preset: **Vite** (detected automatically). Build command `npm run build`, output `dist`.
3. Open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | the Project URL from step B4 |
   | `VITE_SUPABASE_ANON_KEY` | the anon key from step B4 |

4. Click **Deploy**. When it finishes you get an address like `https://your-shop.vercel.app`.
5. If you change an environment variable later, go to **Deployments > the latest one > Redeploy**. Variables are baked in at build time.

`vercel.json` makes pages like `/admin` and `/gallery` work when opened directly. Leave it as it is.

### Step D. Tell Supabase the website address
Supabase > **Authentication > URL Configuration**:
- **Site URL**: `https://your-shop.vercel.app`
- **Redirect URLs**: add `https://your-shop.vercel.app/**` (and `http://localhost:5173/**` if you also run it locally).

Without this, the links in confirmation and password-reset emails point to the wrong place.

### Step E. Set up Brevo (email)
The site sends two kinds of email, and they use different Brevo credentials.

**E1. Sign-in emails** (confirm your email, reset password): sent by Supabase Auth through Brevo **SMTP**.
**E2. Order and request emails** (new order, status changed): sent by the Edge Function through the Brevo **API**.

1. Create your Brevo account and complete the profile questions.
2. **Add a sender**: Brevo > **Senders, domains & dedicated IPs > Senders > Add a sender**. Use an email address you can open, and click the verification link Brevo sends. If you own a domain, also authenticate the domain (Brevo shows the DNS records to add); this is what keeps emails out of spam. Free addresses such as gmail.com work for testing but Brevo may replace the "from" address with its own, and mail may land in spam.
3. **API key (for E2)**: Brevo > profile menu > **SMTP & API > API Keys > Generate a new API key**. Copy it once. It starts with `xkeysib-`.
4. **SMTP key (for E1)**: same page, **SMTP** tab. Note the **SMTP login** shown there and click **Generate a new SMTP key**. This is a different key from the API key; the SMTP relay only accepts SMTP keys.
5. **Connect Supabase Auth to Brevo**: Supabase > **Authentication > Emails > SMTP Settings** > turn on **Enable custom SMTP** and fill in:

   | Field | Value |
   |---|---|
   | Sender email | the verified sender from step 2 |
   | Sender name | the shop name |
   | Host | `smtp-relay.brevo.com` |
   | Port | `587` |
   | Username | your Brevo SMTP login |
   | Password | the Brevo SMTP key from step 4 |

   Save. Without custom SMTP, Supabase's own mailer is tiny and for testing only, so most customers would never receive the confirmation or reset email.
6. **Turn on email confirmation**: Supabase > **Authentication > Sign In / Providers > Email** > make sure **Confirm email** is **ON** and save. This is what makes an address "verified" (section 4).

### Step F. Deploy the order-email function
You can do this from your computer (Supabase CLI) or entirely in the dashboard.

**Dashboard way (no install):**
1. Supabase > **Edge Functions > Deploy a new function > Via Editor**. Name it exactly `send-notification`.
2. Delete the sample code, paste the whole of `supabase/functions/send-notification/index.ts`, and **Deploy**.
3. Open the function > **Details** and switch **Verify JWT** off (the function protects itself with a secret instead). If you cannot find the switch, use the CLI way.
4. **Edge Functions > Secrets**, add:

   | Name | Value |
   |---|---|
   | `WEBHOOK_SECRET` | a long random string you invent (30+ characters). Save it, you need it again in step G |
   | `BREVO_API_KEY` | the API key from E3 |
   | `FROM_EMAIL` | the verified sender from E2 |
   | `SITE_URL` | optional, `https://your-shop.vercel.app` (the Admin > Settings value wins if filled) |

**CLI way:**
```
npm i -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set WEBHOOK_SECRET=long-random-string BREVO_API_KEY=xkeysib-... FROM_EMAIL=sender@yourdomain.com
supabase functions deploy send-notification --no-verify-jwt
```
(If both `BREVO_API_KEY` and a Resend key are present, Brevo is used. Resend is not needed.)

### Step G. Connect the database to the function
Open `supabase/setup_email.sql`, replace the two placeholders, paste it into **SQL Editor** and Run:
- `YOUR-PROJECT-REF` with your project reference
- the secret with the **same** `WEBHOOK_SECRET` as in step F

`email_config` is locked away from the website; only the database trigger reads it. Do **not** commit this edited file to GitHub (it contains your secret): paste it into the SQL Editor and close it.

### Step H. Create the admin account
1. Open your website and **Register** with the owner's email. Confirm it from the email.
2. Open `supabase/make_admin.sql`, put that email in, and Run it in the SQL Editor. It must say 1 row updated.
3. Log in again. The admin dashboard is at **`/admin`** (for example `https://your-shop.vercel.app/admin`).
4. In **Admin > Settings** fill in the business name, artist name, About text, WhatsApp, phone, email and the **Website address** (used for the buttons in emails). Until then, About and Contact show placeholder text.

### Step I. Test the whole flow
1. Add an artwork in Admin and publish it.
2. In a private browser window register a second account (use another real email), confirm it, add the artwork to the cart and place an order.
3. The admin gets a bell notification and an email; changing the order status in Admin emails the customer.
4. If an email does not arrive: Supabase > **Edge Functions > send-notification > Logs**, and Brevo > **Transactional > Logs**.

---

## 3. Forgot password

**Customers:** on the login page click **Forgot password?**, type the email, open the email, click the link; it opens `/reset-password` on your site where a new password is set.

**Admin:** the admin is a normal account, so the same link works. If you cannot receive email, Supabase > **Authentication > Users > the user > Send password recovery**, or **Reset password**/edit the user there to set a new one directly.

It needs three things from section 2: Site URL and Redirect URLs (step D), working SMTP (step E5). If the reset link opens the home page or says "expired", it is almost always step D. Reset links can be used once and expire; request a new one.

---

## 4. Verified email on orders

When a signed-in customer places an order or a custom request, the email stored on it is **always the confirmed email of their account**. The email box on the forms is read-only, and the database ignores any other value, so nobody can order with an address that is not theirs. Someone who has not confirmed their email is told to confirm it first.

This only means something when **Confirm email** is ON (step E6) and the confirmation emails are delivered (step E5). If you ever switch Confirm email off, addresses stop being verified.

Note: the check proves the person can open that mailbox. It does not decide whether an address is "Gmail" or something else; any real mailbox that can receive the confirmation passes.

---

## 5. Run on your own computer (optional)

Needs Node 22 or newer.
```
cp .env.example .env     # then put the two Supabase values in it
npm install
npm run dev              # http://localhost:5173
```
`.env` is private and ignored by git.

---

## 6. Handing the site to a client

Best practice: the client owns every account, so billing, data and access are theirs.

**Option 1: build it in the client's accounts from the start (cleanest)**
1. The client creates GitHub, Supabase, Vercel and Brevo accounts with their own email, or you create them with the client's email and a password you then change or give to them.
2. Do all of section 2 inside those accounts. Register the client's email as the shop owner (step H).
3. If you need access to help later, ask the client to invite you: Supabase > **Organization > Team**, Vercel > **Settings > Members**, GitHub > **Settings > Collaborators**.

**Option 2: you built it first, then transfer**
1. **Supabase:** Project Settings > General > **Transfer project** to the client's organization (they create the organization first and invite you, or you move it to an org they own). Or build a fresh project in the client's account: run `supabase/setup_all.sql`, repeat steps D, E5, E6, F and G, then update the two Vercel variables.
2. **Vercel:** Project > Settings > **Transfer**, or import the GitHub repository again in the client's Vercel account and add the same two environment variables.
3. **GitHub:** Settings > Danger Zone > **Transfer ownership**.
4. **Brevo:** the client creates their own account and sender, then you replace `BREVO_API_KEY` and `FROM_EMAIL` in the function secrets, and the SMTP credentials in Supabase Auth. Brevo keys belong to the account that generated them, so create new ones in the client's account and delete yours.
5. Rotate every secret you ever saw: new `WEBHOOK_SECRET` (update the secret **and** re-run `setup_email.sql` with the new value), new Brevo keys, and change the Supabase database password.

**Handover checklist**
- [ ] Clear test data (section 7)
- [ ] Client registers on the live site with their own email and confirms it
- [ ] `make_admin.sql` run for the client's email
- [ ] Developer admin removed (see below)
- [ ] Admin > Settings filled in with the client's business details and Website address
- [ ] Order and request test email received by the client; a status change email received by a test customer
- [ ] Forgot password tested on the client's email
- [ ] Brevo sender verified (and the domain authenticated if they have one)
- [ ] All secrets replaced as in step 5 above
- [ ] The client has logins for Supabase, Vercel, Brevo, GitHub

**Removing your own admin access**
```sql
-- take admin rights away but keep the login
update public.profiles set role = 'customer' where email = 'developer@example.com';
-- or delete the login completely
delete from auth.users where email = 'developer@example.com';
```
Run it only after the client's admin works.

---

## 7. Clearing test data before go-live

File: `supabase/reset_for_handover.sql`. Keeps **admin accounts and artworks**; deletes every other login, plus all orders, requests, enquiries, wishlists, carts and notifications, and restarts order numbers at 1001.

1. Make the client's admin first (step H) so you do not delete the accounts you need.
2. Take a backup if you are unsure: Supabase > **Database > Backups**.
3. SQL Editor > paste the file. Run only **STEP 1** first (the `select`) and check that every row you want to keep says KEEP.
4. Run the rest of the file. The check query at the end should show your admins and zero orders and requests.
5. **Uploaded images.** Delete files from the Storage screen, not with SQL: Supabase > **Storage** > `custom-art-references` > select all > Delete. Do the same in `artwork-images` only if you also removed the artworks. Deleting rows from the storage tables with SQL leaves the real files behind, still counting against your quota.
6. To also remove the test artworks, run the optional line at the bottom (`delete from public.artworks;`), then empty `artwork-images`.
7. Remove one specific customer only:
   ```sql
   delete from auth.users where email = 'customer@example.com';
   ```
   Their profile, orders, requests, wishlist and notifications go with them. Stock of items from their open orders is not returned automatically; cancel those orders in Admin first.

---

## 8. Festival effects (Christmas, New Year, Diwali)

Admin > Settings > **Festival effect**: one button each for Christmas, New Year and Diwali, plus **Turn off**. A button applies straight away on the customer website (no Save needed), and visitors can close the greeting bar.

- **Christmas:** falling snow with white and blue snowflakes, and a "Merry Christmas" bar with Santa's sleigh flying across it.
- **New Year:** falling white and blue snowflakes, gold confetti, and a bar where "Happy New Year 2027" scrolls across. The year is worked out from the visitor's date: in December it shows the coming year, from January the current year.
- **Diwali:** firework crackers bursting and a "Happy Diwali" bar.

The effect is skipped for visitors who have "reduce motion" switched on, pauses when the tab is hidden, and never blocks clicks. On an existing project run `supabase/migrations/010_festival.sql` once; new projects get it from `setup_all.sql`.

---

## 9. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| "Connect Supabase to continue" screen | The two Vercel variables are missing or wrong. Fix them, then Redeploy |
| `/admin` shows "page not found" on refresh | `vercel.json` is missing from the repository |
| Confirmation or reset email never arrives | Supabase custom SMTP is not set (E5), wrong SMTP key, or sender not verified in Brevo. Check Brevo > Transactional > Logs and the spam folder |
| Reset link opens the wrong site or says expired | Site URL / Redirect URLs (step D). Request a new link |
| "Confirm your email address first" when ordering | The customer has not clicked the confirmation link |
| Order placed but no email | Function secrets, step G secret mismatch, or sender not verified. Open Edge Functions > send-notification > Logs |
| Logs say `401 Forbidden` | `WEBHOOK_SECRET` differs from the secret saved by `setup_email.sql`. Make them identical |
| Logs say `permission denied for table` | `setup_all.sql` was not fully run (it contains the needed grants) |
| Brevo says the sender is not valid | Verify the sender in Brevo, and use the exact same address in `FROM_EMAIL` |
| Not admin after registering | Run `make_admin.sql` with that exact email, then log out and in |
| Brevo free plan limit | 300 emails a day; upgrade or reduce notifications |

## Project layout

```
src/pages        customer pages
src/admin        admin dashboard
src/components   shared UI
src/lib          Supabase client, app state, helpers
supabase/setup_all.sql           all database setup in one file (new project)
supabase/migrations/             the same setup split in order, for the CLI
supabase/setup_email.sql         links the database to the email function (edit, run once)
supabase/make_admin.sql          promote an account to admin
supabase/reset_for_handover.sql  clear test data
supabase/functions/send-notification/   the email function
vercel.json                      page rewrites for Vercel
```
