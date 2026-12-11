# Parlay Live

A premium live PrizePicks parlay tracker for personal use.

## Features

- **Live tracking** - Updates every 25 seconds during live games, with animated progress bars and stat values
- **Hit probability** - Real-time calculation of pick and card cash chances based on pace
- **Mobile-first** - Optimized for 390px phone screens with PWA support
- **Premium design** - Dark theme with smooth animations and celebratory effects
- **Best plays** - Display curated plays with verdict highlighting
- **Player matching** - Automatic resolution of players to ESPN games and athletes
- **Game awareness** - Shows live scores, clocks, and game status

## Tech Stack

- Vanilla JavaScript (ES6+)
- Supabase for data (read-only via public anon key)
- ESPN public APIs for live stats
- No build step required - runs on GitHub Pages

## Data Flow

1. Fetches cards and picks from Supabase for today's slate (America/Chicago timezone)
2. Resolves each pick's player to an ESPN game and athlete by name matching
3. Fetches scoreboards and box scores from ESPN public APIs
4. Calculates live values, pace projections, and hit probabilities
5. Updates every 25-60 seconds based on game status
6. Pauses when tab is hidden

## URLs

- **Production**: https://aftershiftworks.github.io/shiftdesk-app/parlays/
- **Supabase**: https://vunmrgqzrwjmmhuglygk.supabase.co

## Optional: Sportsbook Odds Enhancement

The app supports displaying consensus sportsbook lines via The Odds API, proxied through a Supabase Edge Function:

### Deploy the Edge Function

```bash
# Link to project
supabase link --project-ref vunmrgqzrwjmmhuglygk

# Set the API key secret
supabase secrets set ODDS_API_KEY=your_actual_key

# Deploy
supabase functions deploy pp-odds
```

The function is at `supabase/functions/pp-odds/index.ts`.

**The app works perfectly without this.** The odds UI is conditionally hidden when the function isn't available or returns errors.

## PWA Installation

On mobile:
1. Visit the site in Safari (iOS) or Chrome (Android)
2. Tap Share → Add to Home Screen
3. The app will install with a full-screen experience

## Development

The app is fully static. To test locally:

```bash
cd parlays
python3 -m http.server 8000
# Visit http://localhost:8000
```

## Icons

Currently using placeholder icons from the main Shift Desk app. For production, create custom icons:
- `assets/icon-192.png` - 192×192px
- `assets/icon-512.png` - 512×512px  
- `assets/icon-180.png` - 180×180px (Apple touch icon)

## Notes

- RLS policies on Supabase tables allow public SELECT only
- ESPN APIs are free and public (confirmed CORS-enabled)
- Poll frequency adjusts based on live game status
- Automatic player name normalization handles variations
- Stat combos (Pts+Rebs+Asts) are calculated from individual stats
