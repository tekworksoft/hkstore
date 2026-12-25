# One-command setup

You never have to copy keys, web addresses or SQL files by hand again. Everything is done by one command, and your answers are remembered.

## First time (or a new Supabase project)

1. In Supabase, open your project and press **Connect** at the top. Choose **Session pooler** and copy the connection string.
2. Optional but recommended: create an access token at **supabase.com/dashboard/account/tokens**. With it, the setup also fetches your keys and sets the sign-in web addresses and email links for you.
3. On your computer run:

   ```
   cd backend
   npm install
   npm run setup
   ```

4. Answer the questions. Press Enter to keep a saved answer.

The setup:

- writes `backend/.env` and `frontend/.env.local`,
- creates every StoreKholo table in the **store** schema (it never touches other tables in the project),
- makes your email a super admin (sign up on the website first if your account does not exist yet),
- with an access token: sets **Site URL**, **Redirect URLs** and the **Confirm signup** and **Reset password** email links in Supabase.

## After pulling new code

```
cd backend
npm run db:migrate
```

Only new updates run. Each update is saved as it finishes, so if one fails you fix the problem and run the command again.

## Make someone a super admin

```
cd backend
npm run make-admin -- name@example.com
```

## Where are my tables in Supabase?

StoreKholo keeps its tables in a schema called **store**, not **public**. In the Table Editor, open the **schema** dropdown at the top left and choose **store**. If **store** is not in the list, this project has not been set up yet: run `npm run setup` and paste this project's connection string.

## Without an access token: two settings to copy by hand

In Supabase → **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:5173` (or `https://storekholo.pk` when live)
- **Redirect URLs**: `http://localhost:5173/**`, `http://*.localhost:5173/**`, `https://storekholo.pk/**`, `https://*.storekholo.pk/**`

The email link changes are described in `docs/MULTI_STORE.md` under "Email links that survive link scanners".
