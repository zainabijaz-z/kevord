# Supabase Backend Setup Guide

Follow these 4 quick steps to connect your Axion website to a live Supabase project:

1. **Create a Free Supabase Project**
   - Go to [supabase.com](https://supabase.com), sign in, and click **New project**.
   - Choose a project name (e.g. `axion-app`), set a strong database password, select a nearby region, and click **Create new project**.

2. **Create Tables, Security Policies & Storage**
   - Once your project is ready, open **SQL Editor** in the left sidebar and click **New query**.
   - Copy the entire contents of `supabase/migrations/001_initial_schema.sql` from this project, paste it into the SQL Editor, and click **Run**.

3. **Copy Your Project API Keys**
   - Open **Project Settings -> Data API / API Keys** in Supabase:
     - **Project URL** -> set as `VITE_SUPABASE_URL`
     - **anon / public key** -> set as `VITE_SUPABASE_ANON_KEY`
     - **service_role secret key** -> set as `SUPABASE_SERVICE_ROLE_KEY` (keep private, server-only)

4. **Disable Email Confirmation During Dev Testing (Optional)**
   - Under **Authentication -> Providers -> Email**, toggle **Confirm email** off if you want new accounts to enter immediately after scanning the Google Authenticator QR code during signup.
