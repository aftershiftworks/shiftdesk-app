# Parlay Live Setup

## Required Configuration

Before the app will work, you need to add the Supabase anon key:

1. Open `app.js`
2. Find the line: `const SUPABASE_KEY = 'YOUR_SUPABASE_ANON_KEY_HERE';`
3. Replace `YOUR_SUPABASE_ANON_KEY_HERE` with the actual Supabase anon/public key

The key should be a JWT token (starts with `eyJ...`) from your Supabase project settings.

The publishable key reference provided was: `sb_publishable_ZMlMbkZM90Oh2_T_pmHIAg_wRKWvCa9`

You can find the anon key at:
https://supabase.com/dashboard/project/vunmrgqzrwjmmhuglygk/settings/api

## Testing Locally

```bash
cd parlays
python3 -m http.server 8000
# Open http://localhost:8000
```

## GitHub Pages

The app will be automatically served at:
https://aftershiftworks.github.io/shiftdesk-app/parlays/

No build step needed - it's pure static files.
