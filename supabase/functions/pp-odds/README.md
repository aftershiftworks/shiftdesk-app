# PrizePicks Odds Proxy Edge Function

This Supabase Edge Function proxies The Odds API v4 player props with 60-second in-memory caching.

## Deployment

1. Install Supabase CLI if you haven't:
   ```bash
   npm install -g supabase
   ```

2. Link to your project:
   ```bash
   supabase link --project-ref vunmrgqzrwjmmhuglygk
   ```

3. Set the secret:
   ```bash
   supabase secrets set ODDS_API_KEY=your_actual_api_key_here
   ```

4. Deploy the function:
   ```bash
   supabase functions deploy pp-odds
   ```

## Usage

The function is called from the Parlay Live app:

```
GET https://vunmrgqzrwjmmhuglygk.supabase.co/functions/v1/pp-odds?sport=nba&eventId=401584893
```

### Parameters
- `sport` (required): One of `nba`, `nfl`, `nhl`, `cbb`, `cfb`
- `eventId` (required): ESPN event ID
- `market` (optional): Comma-separated markets (default: `player_pass_tds,player_rush_yds,player_receptions,player_points,player_rebounds,player_assists`)

### Response
```json
{
  "data": { /* Odds API response */ },
  "cached": false,
  "expiresIn": 60
}
```

## Notes

- The app works perfectly without this function; odds UI is simply hidden
- Responses are cached for 60 seconds to reduce API calls
- Returns 503 if `ODDS_API_KEY` is not set
- Returns 200 with `data: null` if event not found in Odds API
