// Supabase Edge Function: PrizePicks Odds Proxy
// Proxies The Odds API v4 player props with caching

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const ODDS_API_KEY = Deno.env.get('ODDS_API_KEY');
const ODDS_API_BASE = 'https://api.the-odds-api.com/v4';
const CACHE_TTL_SECONDS = 60;

// In-memory cache
const cache = new Map<string, { data: any; expires: number }>();

interface OddsRequest {
  sport: string;
  eventId: string;
  market?: string;
}

serve(async (req: Request) => {
  // CORS headers
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Check if API key is configured
  if (!ODDS_API_KEY) {
    return new Response(
      JSON.stringify({ 
        error: 'Odds API not configured',
        message: 'ODDS_API_KEY environment variable is not set'
      }),
      { 
        status: 503, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }

  try {
    // Parse request
    const url = new URL(req.url);
    const sport = url.searchParams.get('sport');
    const eventId = url.searchParams.get('eventId');
    const market = url.searchParams.get('market') || 'player_pass_tds,player_rush_yds,player_receptions,player_points,player_rebounds,player_assists';

    if (!sport || !eventId) {
      return new Response(
        JSON.stringify({ 
          error: 'Missing parameters',
          message: 'sport and eventId are required'
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Check cache
    const cacheKey = `${sport}:${eventId}:${market}`;
    const cached = cache.get(cacheKey);
    const now = Date.now();

    if (cached && cached.expires > now) {
      return new Response(
        JSON.stringify({ 
          data: cached.data, 
          cached: true,
          expiresIn: Math.round((cached.expires - now) / 1000)
        }),
        { 
          status: 200, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Map sport to Odds API sport key
    const sportMap: Record<string, string> = {
      'nba': 'basketball_nba',
      'nfl': 'americanfootball_nfl',
      'nhl': 'icehockey_nhl',
      'cbb': 'basketball_ncaab',
      'cfb': 'americanfootball_ncaaf'
    };

    const oddsApiSport = sportMap[sport];
    if (!oddsApiSport) {
      return new Response(
        JSON.stringify({ 
          error: 'Unsupported sport',
          message: `Sport '${sport}' is not supported`
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Fetch from Odds API
    const oddsUrl = `${ODDS_API_BASE}/sports/${oddsApiSport}/events/${eventId}/odds`;
    const oddsParams = new URLSearchParams({
      apiKey: ODDS_API_KEY,
      regions: 'us',
      markets: market,
      oddsFormat: 'american'
    });

    const response = await fetch(`${oddsUrl}?${oddsParams}`);
    
    if (!response.ok) {
      // If event not found, return empty data
      if (response.status === 404) {
        return new Response(
          JSON.stringify({ 
            data: null,
            message: 'Event not found in odds API'
          }),
          { 
            status: 200, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
          }
        );
      }

      throw new Error(`Odds API error: ${response.statusText}`);
    }

    const data = await response.json();

    // Cache the result
    cache.set(cacheKey, {
      data,
      expires: now + (CACHE_TTL_SECONDS * 1000)
    });

    // Clean old cache entries (simple cleanup)
    if (cache.size > 100) {
      const entriesToDelete: string[] = [];
      cache.forEach((value, key) => {
        if (value.expires < now) {
          entriesToDelete.push(key);
        }
      });
      entriesToDelete.forEach(key => cache.delete(key));
    }

    return new Response(
      JSON.stringify({ 
        data, 
        cached: false,
        expiresIn: CACHE_TTL_SECONDS
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error) {
    console.error('Error fetching odds:', error);
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: error.message
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});
