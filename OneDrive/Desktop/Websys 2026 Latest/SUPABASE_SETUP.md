# Supabase Environment Setup

## The Error You're Seeing

The error "Failed to send a request to the Edge Function" occurs because your Supabase environment variables are not configured.

## How to Fix It

### Step 1: Get Your Supabase Credentials

1. Go to your Supabase Dashboard: https://supabase.com/dashboard
2. Select your project (Project ID: `ezhywfzkijktmvcxebtq`)
3. Navigate to **Settings** → **API**
4. You'll find:
   - **Project URL** (should be: `https://ezhywfzkijktmvcxebtq.supabase.co`)
   - **anon/public key** (this is your `VITE_SUPABASE_PUBLISHABLE_KEY`)

### Step 2: Create a `.env` File

Create a file named `.env` in the root directory of your project with the following content:

```env
VITE_SUPABASE_URL=https://ezhywfzkijktmvcxebtq.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_actual_anon_key_here
```

**Important:** Replace `your_actual_anon_key_here` with the actual anon/public key from your Supabase dashboard.

### Step 3: Restart the Development Server

After creating the `.env` file:

1. Stop the current dev server (Ctrl+C in the terminal)
2. Restart it with: `npm run dev`

The environment variables will be loaded and the Edge Functions should work.

## Alternative: Check Browser Console

If you want to verify what's happening, open your browser's Developer Tools (F12) and check the Console tab. You might see more detailed error messages about the Supabase connection.

## Note About Edge Functions

The Edge Functions (like `send-template-message`) need to be deployed to your Supabase project. If they're not deployed yet, you'll need to:

1. Install Supabase CLI: `npm install -g supabase`
2. Login: `supabase login`
3. Link your project: `supabase link --project-ref ezhywfzkijktmvcxebtq`
4. Deploy functions: `supabase functions deploy`

Or deploy them through the Supabase Dashboard.
