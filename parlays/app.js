// Parlay Live - Live PrizePicks tracker
// Configuration
const SUPABASE_URL = 'https://vunmrgqzrwjmmhuglygk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ZMlMbkZM90Oh2_T_pmHIAg_wRKWvCa9';
const TIMEZONE = 'America/Chicago';
const POLL_INTERVAL_LIVE = 25000; // 25 seconds when games are live
const POLL_INTERVAL_IDLE = 60000; // 60 seconds when no games live

// Sport configurations
const SPORTS = {
  nba: { espnKey: 'basketball/nba', name: 'NBA' },
  nfl: { espnKey: 'football/nfl', name: 'NFL' },
  nhl: { espnKey: 'hockey/nhl', name: 'NHL' },
  cbb: { espnKey: 'basketball/mens-college-basketball', name: 'CBB' },
  cfb: { espnKey: 'football/college-football', name: 'CFB' }
};

// Stat mapping for PrizePicks -> ESPN
const STAT_MAP = {
  'Points': { key: 'points', combos: ['points', 'PTS'] },
  'Rebounds': { key: 'rebounds', combos: ['rebounds', 'totReb', 'REB'] },
  'Assists': { key: 'assists', combos: ['assists', 'AST'] },
  'Pts+Rebs+Asts': { key: 'combo_pra', combos: ['points', 'rebounds', 'assists', 'totReb', 'PTS', 'REB', 'AST'] },
  'Pts+Asts': { key: 'combo_pa', combos: ['points', 'assists', 'PTS', 'AST'] },
  'Pts+Rebs': { key: 'combo_pr', combos: ['points', 'rebounds', 'totReb', 'PTS', 'REB'] },
  'Rebs+Asts': { key: 'combo_ra', combos: ['rebounds', 'assists', 'totReb', 'REB', 'AST'] },
  '3-PT Made': { key: 'threePointFieldGoalsMade', combos: ['threePointFieldGoalsMade', '3PT'], parse: 'made' },
  'Free Throws Attempted': { key: 'freeThrowsAttempted', combos: ['freeThrowsAttempted', 'FT'], parse: 'attempted' },
  'Blks+Stls': { key: 'combo_bs', combos: ['blocks', 'steals', 'BLK', 'STL'] },
  'Turnovers': { key: 'turnovers', combos: ['turnovers', 'TO'] },
  'Fantasy Score': { key: 'fantasyScore', combos: ['fantasyScore'] },
  'Receiving Yards': { key: 'receivingYards', combos: ['receivingYards', 'YDS'], group: 'receiving' },
  'Receptions': { key: 'receptions', combos: ['receptions', 'REC'], group: 'receiving' },
  'Rush Yards': { key: 'rushingYards', combos: ['rushingYards', 'YDS'], group: 'rushing' },
  'Pass Yards': { key: 'passingYards', combos: ['passingYards', 'YDS'], group: 'passing' },
  'Shots On Goal': { key: 'shotsOnGoal', combos: ['shotsOnGoal', 'S'] },
  'Saves': { key: 'saves', combos: ['saves', 'SV'] }
};

// Sport list for editing
const SPORT_OPTIONS = ['NBA', 'NFL', 'NHL', 'NCAAB', 'NCAAF', 'MMA', 'Boxing', 'Tennis', 'Table Tennis', 'Esports', 'Soccer', 'Golf', 'Other'];

// Stats by sport for editing
const STATS_BY_SPORT = {
  'NBA': ['Points', 'Rebounds', 'Assists', 'Pts+Rebs+Asts', 'Pts+Asts', 'Pts+Rebs', 'Rebs+Asts', '3-PT Made', 'Free Throws Attempted', 'Blks+Stls', 'Turnovers', 'Fantasy Score', 'Custom'],
  'NFL': ['Pass Yards', 'Rush Yards', 'Receiving Yards', 'Receptions', 'Fantasy Score', 'Custom'],
  'NHL': ['Shots On Goal', 'Saves', 'Fantasy Score', 'Custom'],
  'NCAAB': ['Points', 'Rebounds', 'Assists', 'Pts+Rebs+Asts', 'Fantasy Score', 'Custom'],
  'NCAAF': ['Pass Yards', 'Rush Yards', 'Receiving Yards', 'Receptions', 'Fantasy Score', 'Custom'],
  'Other': ['Custom']
};

// State
let state = {
  cards: [],
  picks: [],
  bestPlays: [],
  games: {},
  boxScores: {},
  activeTab: 'live',
  lastPoll: null,
  pollTimer: null,
  isHidden: false,
  owner: 'mike',
  isEditMode: false,
  pinUnlocked: false,
  editingCard: null,
  showPinPad: false,
  pinAction: null
};

// Utility: Format currency
function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
}

// Utility: Format date
function formatDate(dateStr) {
  const date = new Date(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: TIMEZONE
  }).format(date);
}

// Utility: Get today's date in America/Chicago
function getTodaySlateDate() {
  const now = new Date();
  const chicagoTime = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
  const [month, day, year] = chicagoTime.split('/');
  return `${year}-${month}-${day}`;
}

// Fetch from Supabase
async function supabaseQuery(table, query = '') {
  const url = `${SUPABASE_URL}/rest/v1/${table}?${query}`;
  const response = await fetch(url, {
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`
    }
  });
  if (!response.ok) throw new Error(`Supabase error: ${response.statusText}`);
  return response.json();
}

// Call Supabase RPC
async function supabaseRPC(funcName, params = {}) {
  const url = `${SUPABASE_URL}/rest/v1/rpc/${funcName}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ ...params, p_owner: state.owner })
  });
  if (!response.ok) {
    const errorText = await response.text();
    if (errorText.includes('Wrong PIN')) {
      throw new Error('Wrong PIN');
    }
    throw new Error(`RPC error: ${response.statusText} - ${errorText}`);
  }
  return response.json();
}

// PIN management
async function checkPinStatus() {
  return supabaseRPC('pp_pin_status');
}

async function setPin(newPin, oldPin = null) {
  return supabaseRPC('pp_set_pin', { p_new_pin: newPin, p_old_pin: oldPin });
}

async function checkPin(pin) {
  return supabaseRPC('pp_check_pin', { p_pin: pin });
}

async function saveCard(pin, cardData, picks) {
  return supabaseRPC('pp_save_card', { p_pin: pin, p_card: cardData, p_picks: picks });
}

async function deleteCard(pin, cardId) {
  return supabaseRPC('pp_delete_card', { p_pin: pin, p_card_id: cardId });
}

async function setResult(pin, pickId, result, finalValue) {
  return supabaseRPC('pp_set_result', { p_pin: pin, p_pick_id: pickId, p_result: result, p_final_value: finalValue });
}

// LocalStorage PIN management
function getStoredPin() {
  return localStorage.getItem(`parlays_pin_${state.owner}`);
}

function storePin(pin) {
  localStorage.setItem(`parlays_pin_${state.owner}`, pin);
}

function clearStoredPin() {
  localStorage.removeItem(`parlays_pin_${state.owner}`);
}

// Fetch cards for a slate date
async function fetchCards(slateDate) {
  return supabaseQuery('pp_cards', `slate_date=eq.${slateDate}&owner=eq.${state.owner}&order=placed_at.desc`);
}

// Fetch picks for cards
async function fetchPicks(cardIds) {
  if (cardIds.length === 0) return [];
  const idsQuery = cardIds.map(id => `card_id.eq.${id}`).join(',');
  return supabaseQuery('pp_picks', `or=(${idsQuery})&order=sort.asc`);
}

// Fetch best plays
async function fetchBestPlays(slateDate) {
  // Best plays don't have owner filter - they're shared recommendations
  return supabaseQuery('pp_best_plays', `slate_date=eq.${slateDate}&order=created_at.desc`);
}

// Fetch ESPN scoreboard
async function fetchScoreboard(sport) {
  const sportConfig = SPORTS[sport];
  if (!sportConfig) return null;
  
  try {
    const response = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/${sportConfig.espnKey}/scoreboard`
    );
    if (!response.ok) return null;
    return response.json();
  } catch (error) {
    console.error(`Error fetching ${sport} scoreboard:`, error);
    return null;
  }
}

// Fetch ESPN box score
async function fetchBoxScore(sport, eventId) {
  const sportConfig = SPORTS[sport];
  if (!sportConfig) return null;
  
  try {
    const response = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/${sportConfig.espnKey}/summary?event=${eventId}`
    );
    if (!response.ok) return null;
    return response.json();
  } catch (error) {
    console.error(`Error fetching box score for ${eventId}:`, error);
    return null;
  }
}

// Team abbreviation aliases (PrizePicks -> ESPN)
const TEAM_ALIASES = { WAS: 'WSH', NYK: 'NY', GSW: 'GS', NOP: 'NO', SAS: 'SA', UTA: 'UTAH', PHO: 'PHX', BKN: 'BKN', LA: 'LAR', JAC: 'JAX' };
function findEventByTeam(events, abbr) {
  if (!abbr) return null;
  const a = abbr.toUpperCase();
  const want = new Set([a, TEAM_ALIASES[a] || a]);
  return events.find(ev => ev.competitions[0].competitors.some(c => want.has((c.team.abbreviation || '').toUpperCase()))) || null;
}

// Resolve player to ESPN athlete and event
function resolvePlayer(pick, games) {
  if (!games || !games.events) return null;
  
  // If team is specified, try to match it
  if (pick.team) {
    const pickTeamNormalized = pick.team.toLowerCase().replace(/[^a-z0-9]/g, '');
    
    for (const event of games.events) {
      const homeTeam = event.competitions[0].competitors.find(c => c.homeAway === 'home');
      const awayTeam = event.competitions[0].competitors.find(c => c.homeAway === 'away');
      
      const homeNormalized = homeTeam.team.displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
      const awayNormalized = awayTeam.team.displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
      
      if (homeNormalized.includes(pickTeamNormalized) || pickTeamNormalized.includes(homeNormalized)) {
        return {
          eventId: event.id,
          event: event,
          homeTeam: homeTeam,
          awayTeam: awayTeam,
          playerTeamSide: 'home'
        };
      }
      
      if (awayNormalized.includes(pickTeamNormalized) || pickTeamNormalized.includes(awayNormalized)) {
        return {
          eventId: event.id,
          event: event,
          homeTeam: homeTeam,
          awayTeam: awayTeam,
          playerTeamSide: 'away'
        };
      }
    }
  }
  
  // If team is null or not found, return all events and let findAthlete search both teams
  if (games.events.length > 0) {
    const event = games.events[0];
    const homeTeam = event.competitions[0].competitors.find(c => c.homeAway === 'home');
    const awayTeam = event.competitions[0].competitors.find(c => c.homeAway === 'away');
    
    return {
      eventId: event.id,
      event: event,
      homeTeam: homeTeam,
      awayTeam: awayTeam,
      playerTeamSide: null // Will search both teams
    };
  }
  
  return null;
}

// Normalize name for matching (remove accents, special chars)
function normalizeName(name) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .replace(/[^a-z]/g, '');
}

// Find athlete in box score by name matching
function findAthlete(boxScore, playerName, teamSide, sport, statName) {
  if (!boxScore || !boxScore.boxscore || !boxScore.boxscore.players) return null;
  
  const playerNorm = normalizeName(playerName);
  const statConfig = STAT_MAP[statName];
  
  // Search both teams
  for (const teamData of boxScore.boxscore.players) {
    for (const statGroup of teamData.statistics || []) {
      // For NFL, check if we're in the right stat group
      if (statConfig && statConfig.group) {
        const groupName = (statGroup.type || statGroup.name || '').toLowerCase();
        if (!groupName.includes(statConfig.group)) continue;
      }
      
      for (const athleteEntry of statGroup.athletes || []) {
        const athleteNorm = normalizeName(athleteEntry.athlete.displayName);
        
        // Match if normalized names match or one contains the other
        if (athleteNorm === playerNorm || 
            athleteNorm.includes(playerNorm) ||
            playerNorm.includes(athleteNorm)) {
          
          // Build stats map from labels and values
          const labels = statGroup.labels || [];
          const names = statGroup.names || [];
          const descriptions = statGroup.descriptions || [];
          const stats = athleteEntry.stats || [];
          
          const statsMap = {};
          labels.forEach((label, i) => {
            if (stats[i] !== undefined) {
              statsMap[label] = stats[i];
            }
          });
          
          return {
            athleteId: athleteEntry.athlete.id,
            athlete: athleteEntry.athlete,
            stats: statsMap,
            teamSide: teamData.team.homeAway,
            headshot: athleteEntry.athlete.headshot?.href
          };
        }
      }
    }
  }
  
  return null;
}

// Extract stat value from box score stats map (by ESPN box-score label)
const STAT_PARTS = {
  'Points': ['PTS'], 'Rebounds': ['REB'], 'Assists': ['AST'],
  'Pts+Rebs+Asts': ['PTS','REB','AST'], 'Pts+Asts': ['PTS','AST'], 'Pts+Rebs': ['PTS','REB'], 'Rebs+Asts': ['REB','AST'],
  '3-PT Made': ['3PT:made'], 'Free Throws Attempted': ['FT:att'], 'Free Throws Made': ['FT:made'], 'FG Attempted': ['FG:att'],
  'Blks+Stls': ['BLK','STL'], 'Blocks': ['BLK'], 'Steals': ['STL'], 'Turnovers': ['TO'],
  'Receiving Yards': ['YDS'], 'Receptions': ['REC'], 'Rush Yards': ['YDS'], 'Pass Yards': ['YDS'],
  'Shots On Goal': ['S'], 'Saves': ['SV'], 'Goals': ['G'], 'Hockey Assists': ['A']
};
function extractStatValue(stats, statConfig, statName) {
  if (!stats) return null;
  const parts = STAT_PARTS[statName];
  if (!parts) return null;
  let total = 0;
  for (const p of parts) {
    const [label, mode] = p.split(':');
    const raw = stats[label];
    if (raw === undefined || raw === null || raw === '' || raw === '--') return null;
    let v;
    if (mode) { const [m, t] = String(raw).split('-').map(x => parseInt(x)); v = mode === 'made' ? m : t; }
    else v = parseFloat(raw);
    if (isNaN(v)) return null;
    total += v;
  }
  return total;
}

// Calculate pick status and live value
function calculatePickStatus(pick, game, boxScore) {
  const statConfig = STAT_MAP[pick.stat];
  if (!statConfig) return { status: 'unknown', value: null };
  
  if (!game) {
    return { status: 'not_started', value: null };
  }
  
  const competition = game.competitions[0];
  const status = competition.status.type.name;
  
  // Game not started
  if (competition.status.type.state === 'pre') {
    return { status: 'not_started', value: null, game };
  }
  
  // Game finished - determine hit or dead
  if (competition.status.type.state === 'post' || status.includes('FINAL')) {
    if (boxScore) {
      const athleteData = findAthlete(boxScore, pick.player, pick.playerTeamSide, pick.sport, pick.stat);
      
      if (!athleteData) {
        return { status: 'dnp', value: null, game };
      }
      
      const value = extractStatValue(athleteData.stats, statConfig, pick.stat);
      
      if (value === null) {
        return { status: 'dnp', value: null, game };
      }
      
      // Determine if hit or dead
      const isHit = pick.direction === 'more' ? value > pick.line : value < pick.line;
      
      return {
        status: isHit ? 'hit' : 'dead',
        value,
        game,
        athleteId: athleteData.athleteId
      };
    }
    
    // Fallback to database result if available
    if (pick.result === 'hit') return { status: 'hit', value: pick.final_value, game };
    if (pick.result === 'dead') return { status: 'dead', value: pick.final_value, game };
    return { status: 'final', value: pick.final_value, game };
  }
  
  // Game in progress
  if (boxScore) {
    const athleteData = findAthlete(boxScore, pick.player, pick.playerTeamSide, pick.sport, pick.stat);
    
    if (!athleteData) {
      return { status: 'dnp', value: null, game };
    }
    
    const value = extractStatValue(athleteData.stats, statConfig, pick.stat);
    
    if (value === null || value === 0) {
      return { status: 'live', value: 0, game, athleteId: athleteData.athleteId };
    }
    
    // Check if already hit the line
    const isOver = pick.direction === 'more' ? value > pick.line : value < pick.line;
    const liveStatus = isOver ? 'hit' : (value >= pick.line * 0.7 ? 'on_pace' : 'behind');
    
    return {
      status: liveStatus,
      value,
      game,
      athleteId: athleteData.athleteId,
      pace: calculatePace(value, competition, pick)
    };
  }
  
  return { status: 'live', value: null, game };
}

// Calculate pace projection (expected final value)
function calculatePace(currentValue, competition, pick) {
  if (currentValue === 0 || currentValue === null) return 0;
  
  const clock = competition.status.displayClock;
  const period = competition.status.period;
  
  let minutesPlayed = 0;
  let totalMinutes = 48;
  let expectedPlayerMinutes = 34; // Expected for a starter
  
  if (pick.sport === 'nfl') {
    // NFL: 60 minutes, most players play majority of snaps
    totalMinutes = 60;
    minutesPlayed = (period - 1) * 15 + (15 - parseClockMinutes(clock));
    expectedPlayerMinutes = 55; // Most starters play most of game
  } else if (pick.sport === 'nhl') {
    // NHL: 60 minutes, but players rotate shifts
    totalMinutes = 60;
    minutesPlayed = (period - 1) * 20 + (20 - parseClockMinutes(clock));
    expectedPlayerMinutes = 20; // Forwards ~18-22 min, top players ~22-25
  } else if (pick.sport === 'cbb') {
    // College basketball: 40 minutes
    totalMinutes = 40;
    minutesPlayed = (period - 1) * 20 + (20 - parseClockMinutes(clock));
    expectedPlayerMinutes = 32;
  } else {
    // NBA: 48 minutes
    totalMinutes = 48;
    minutesPlayed = (period - 1) * 12 + (12 - parseClockMinutes(clock));
    expectedPlayerMinutes = 34;
  }
  
  if (minutesPlayed <= 0.1) return currentValue;
  
  // Per-minute rate
  const perMinute = currentValue / minutesPlayed;
  
  // Remaining expected minutes
  const gameMinutesRemaining = totalMinutes - minutesPlayed;
  const playerMinutesRemaining = Math.max(0, expectedPlayerMinutes - minutesPlayed);
  
  // Conservative: assume 70% of remaining expected minutes
  const projectedAdditional = perMinute * playerMinutesRemaining * 0.7;
  
  return currentValue + projectedAdditional;
}

// Parse clock to minutes
function parseClockMinutes(clock) {
  if (!clock) return 0;
  const parts = clock.split(':');
  if (parts.length === 2) {
    return parseInt(parts[0]) + parseInt(parts[1]) / 60;
  }
  return 0;
}

// Calculate hit probability with pace model
function calculateHitProbability(pick, currentValue, pace, competition, status) {
  const target = pick.line;
  const isMore = pick.direction === 'more';
  
  // Already hit or dead
  if (status === 'hit') return 100;
  if (status === 'dead' || status === 'dnp') return 0;
  
  // Pre-game
  if (!currentValue && currentValue !== 0) {
    return pick.pregame_hit_pct || (pick.line_type === 'goblin' ? 60 : 50);
  }
  
  // Already achieved
  if ((isMore && currentValue > target) || (!isMore && currentValue < target)) {
    return 98;
  }
  
  // Use pace projection if available
  if (pace !== undefined && pace !== null && competition) {
    const projected = pace;
    const gap = isMore ? (projected - target) : (target - projected);
    
    // Simple probability model based on gap
    if (gap > 0) {
      // Projected to clear by gap
      const margin = gap / target;
      return Math.min(95, 70 + margin * 100);
    } else {
      // Projected to miss by gap
      const shortfall = Math.abs(gap) / target;
      return Math.max(5, 50 - shortfall * 100);
    }
  }
  
  // Fallback: compare current to target
  const progress = currentValue / target;
  if (isMore) {
    return Math.min(95, Math.max(10, progress * 100));
  } else {
    return Math.min(95, Math.max(10, (1 - progress) * 100));
  }
}

// Calculate card cash probability
function calculateCardCashProbability(picks) {
  const livePicks = picks.filter(p => !p.computed.status || !['hit', 'dead'].includes(p.computed.status));
  if (livePicks.length === 0) return 100;
  
  const product = livePicks.reduce((acc, pick) => acc * (pick.computed.hitProb || 50) / 100, 1);
  return Math.round(product * 100);
}

// Update all data
async function updateData() {
  try {
    const slateDate = getTodaySlateDate();
    
    // Fetch cards, picks, and best plays
    const [cards, bestPlays] = await Promise.all([
      fetchCards(slateDate),
      fetchBestPlays(slateDate)
    ]);
    
    if (cards.length === 0) {
      state.cards = [];
      state.picks = [];
      state.bestPlays = bestPlays;
      render();
      return;
    }
    
    const picks = await fetchPicks(cards.map(c => c.id));
    
    // Fetch scoreboards for all sports
    const sportsToFetch = [...new Set(picks.map(p => p.sport))];
    const scoreboards = await Promise.all(
      sportsToFetch.map(sport => fetchScoreboard(sport))
    );
    
    const gamesMap = {};
    sportsToFetch.forEach((sport, i) => {
      if (scoreboards[i]) {
        gamesMap[sport] = scoreboards[i];
      }
    });
    
    // Fetch box scores for every game that has started (live or final) in the sports we need
    const boxScoreMap = {};
    const summaryJobs = [];
    sportsToFetch.forEach(sport => {
      const sb = gamesMap[sport];
      (sb?.events || []).forEach(ev => {
        const st = ev.competitions[0].status.type.state; // pre | in | post
        if (st !== 'pre') {
          summaryJobs.push(fetchBoxScore(sport, ev.id).then(bs => { if (bs) boxScoreMap[ev.id] = bs; }));
        }
      });
    });
    await Promise.all(summaryJobs);

    // Resolve each pick to its game: by player name in started games, else by team abbreviation
    picks.forEach(pick => {
      const sb = gamesMap[pick.sport];
      const events = sb?.events || [];
      let match = null;
      for (const ev of events) {
        const bs = boxScoreMap[ev.id];
        if (bs && findAthlete(bs, pick.player, null, pick.sport, pick.stat)) { match = ev; break; }
      }
      if (!match) match = findEventByTeam(events, pick.team) || findEventByTeam(events, pick.opponent);
      if (match) {
        pick.eventId = match.id;
        pick.game = match;
        pick.playerTeamSide = null;
      }
    });
    // Calculate pick statuses
    picks.forEach(pick => {
      const boxScore = pick.eventId ? boxScoreMap[pick.eventId] : null;
      const computed = calculatePickStatus(pick, pick.game, boxScore);
      pick.computed = computed;
      
      // Calculate hit probability
      const competition = pick.game?.competitions?.[0];
      pick.computed.hitProb = calculateHitProbability(
        pick, 
        computed.value, 
        computed.pace,
        competition,
        computed.status
      );
      
      // Auto-set result when game finishes (only if unlocked and has ESPN coverage)
      if (state.pinUnlocked && (computed.status === 'hit' || computed.status === 'dead')) {
        const gameStatus = pick.game?.competitions?.[0]?.status?.type?.name;
        if (gameStatus && gameStatus.includes('FINAL')) {
          // Check if result hasn't been set yet
          if (!pick.result || pick.result === null) {
            // Auto-set the result
            const pin = getStoredPin();
            if (pin && computed.value !== null) {
              setResult(pin, pick.id, computed.status, computed.value).catch(err => {
                console.error('Error auto-setting result:', err);
              });
            }
          }
        }
      }
    });
    
    // Calculate card statuses
    cards.forEach(card => {
      const cardPicks = picks.filter(p => p.card_id === card.id);
      card.picks = cardPicks;
      
      const hit = cardPicks.filter(p => p.computed.status === 'hit').length;
      const dead = cardPicks.filter(p => p.computed.status === 'dead').length;
      const remaining = cardPicks.length - hit - dead;
      
      card.computed = {
        hit,
        dead,
        remaining,
        cashProb: calculateCardCashProbability(cardPicks)
      };
      
      const isFlex = String(card.play_type || 'power').toLowerCase() === 'flex';
      const allowedMisses = isFlex ? (cardPicks.length >= 5 ? 2 : 1) : 0;
      if (dead > allowedMisses) {
        card.computed.overallStatus = 'busted';
        card.computed.cashProb = 0;
      } else if (remaining === 0) {
        card.computed.overallStatus = 'cashed';
      } else {
        card.computed.overallStatus = 'alive';
      }
    });
    
    // Console table for debugging
    const pickTable = picks.map(p => ({
      player: p.player,
      stat: p.stat,
      line: p.line,
      dir: p.direction,
      current: p.computed.value !== null ? p.computed.value.toFixed(1) : '—',
      status: p.computed.status,
      hitProb: p.computed.hitProb ? p.computed.hitProb.toFixed(0) + '%' : '—',
      game: p.game ? `${p.game.shortName} (${p.game.competitions[0].status.type.state})` : 'No game'
    }));
    console.table(pickTable);
    
    state.cards = cards;
    state.picks = picks;
    state.bestPlays = bestPlays;
    state.games = gamesMap;
    state.boxScores = boxScoreMap;
    state.lastPoll = new Date();
    
    render();
    schedulePoll();
  } catch (error) {
    console.error('Error updating data:', error);
    renderError(error);
  }
}

// Schedule next poll
function schedulePoll() {
  if (state.pollTimer) clearTimeout(state.pollTimer);
  
  // Check if any games are live
  const hasLiveGames = state.picks.some(pick => {
    const status = pick.computed?.status;
    return status && ['live', 'on_pace', 'behind'].includes(status);
  });
  
  const interval = hasLiveGames ? POLL_INTERVAL_LIVE : POLL_INTERVAL_IDLE;
  
  if (!state.isHidden) {
    state.pollTimer = setTimeout(updateData, interval);
  }
}

// Previous values for change detection
let prevState = { cards: [] };

// Animate number change
function animateNumber(element, start, end, duration = 600) {
  const startTime = performance.now();
  const diff = end - start;
  
  function update(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // Ease out cubic
    const current = start + (diff * eased);
    
    element.textContent = current.toFixed(1);
    
    if (progress < 1) {
      requestAnimationFrame(update);
    }
  }
  
  requestAnimationFrame(update);
}

// Create confetti
function createConfetti(x, y, count = 50) {
  for (let i = 0; i < count; i++) {
    const confetti = document.createElement('div');
    confetti.className = 'confetti';
    confetti.style.left = x + 'px';
    confetti.style.top = y + 'px';
    confetti.style.width = (Math.random() * 10 + 5) + 'px';
    confetti.style.height = confetti.style.width;
    confetti.style.background = ['#30d158', '#ff453a', '#ffd60a', '#0a84ff', '#bf5af2'][Math.floor(Math.random() * 5)];
    confetti.style.borderRadius = '50%';
    confetti.style.animation = `confetti-fall ${Math.random() * 2 + 2}s linear forwards`;
    confetti.style.transform = `translateX(${Math.random() * 200 - 100}px) rotate(0deg)`;
    
    document.body.appendChild(confetti);
    
    setTimeout(() => confetti.remove(), 4000);
  }
}

// SVG ring for cash chance
function renderRing(percentage) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  
  return `
    <svg class="ring-bg" width="36" height="36">
      <circle cx="18" cy="18" r="${radius}" fill="none" stroke="rgba(84, 84, 88, 0.3)" stroke-width="3"/>
    </svg>
    <svg class="ring-fill" width="36" height="36">
      <circle 
        cx="18" cy="18" r="${radius}" 
        fill="none" 
        stroke="#0a84ff" 
        stroke-width="3"
        stroke-dasharray="${circumference}"
        stroke-dashoffset="${offset}"
        transform="rotate(-90 18 18)"
        stroke-linecap="round"
      />
    </svg>
  `;
}

// Render PIN pad
function renderPinPad() {
  const isNewPin = state.pinAction === 'create';
  const title = isNewPin ? 'Create your PIN' : 'Enter PIN';
  const subtitle = isNewPin ? '4-8 digits' : '';
  
  return `
    <div class="pin-overlay" onclick="if(event.target === this) closePinPad()">
      <div class="pin-pad">
        <div class="pin-pad-header">
          <h3>${title}</h3>
          ${subtitle ? `<p>${subtitle}</p>` : ''}
          <button class="pin-close" onclick="closePinPad()">✕</button>
        </div>
        <div class="pin-display">
          <span id="pinDisplay"></span>
        </div>
        ${isNewPin ? '<div class="pin-confirm" id="pinConfirm" style="display:none"><p>Re-enter to confirm</p><span id="pinConfirmDisplay"></span></div>' : ''}
        <div class="pin-grid">
          ${[1,2,3,4,5,6,7,8,9,'←',0,'✓'].map(key => 
            `<button class="pin-key" onclick="handlePinKey('${key}')">${key}</button>`
          ).join('')}
        </div>
        <div class="pin-error" id="pinError"></div>
      </div>
    </div>
  `;
}

// Render card form
function renderCardForm(card = null) {
  const isNew = !card;
  const title = isNew ? 'Add Card' : 'Edit Card';
  
  const cardData = card || {
    label: '',
    play_type: 'Power',
    stake: '',
    multiplier: '',
    to_win: '',
    picks: []
  };
  
  return `
    <div class="form-overlay" onclick="if(event.target === this) closeCardForm()">
      <div class="card-form">
        <div class="form-header">
          <h3>${title}</h3>
          <button class="form-close" onclick="closeCardForm()">✕</button>
        </div>
        <div class="form-body">
          <div class="form-group">
            <label>Label</label>
            <input type="text" id="cardLabel" value="${cardData.label || ''}" placeholder="e.g., Friday Night Slate">
          </div>
          
          <div class="form-group">
            <label>Type</label>
            <div class="type-toggle">
              <button class="type-btn ${cardData.play_type === 'Power' ? 'active' : ''}" onclick="setPlayType('Power')">Power</button>
              <button class="type-btn ${cardData.play_type === 'Flex' ? 'active' : ''}" onclick="setPlayType('Flex')">Flex</button>
            </div>
          </div>
          
          <div class="form-row">
            <div class="form-group">
              <label>Stake</label>
              <input type="number" id="cardStake" value="${cardData.stake || ''}" placeholder="10" min="0" step="1" oninput="updateToWin()">
            </div>
            <div class="form-group">
              <label>Multiplier</label>
              <input type="number" id="cardMultiplier" value="${cardData.multiplier || ''}" placeholder="10" min="1" step="0.1" oninput="updateToWin()">
            </div>
            <div class="form-group">
              <label>To Win</label>
              <input type="number" id="cardToWin" value="${cardData.to_win || ''}" readonly>
            </div>
          </div>
          
          <div class="form-section">
            <div class="form-section-header">
              <label>Picks</label>
              <button class="btn-add-pick" onclick="addPickRow()">+ Add Pick</button>
            </div>
            <div id="picksContainer">
              ${cardData.picks && cardData.picks.length > 0 
                ? cardData.picks.map((pick, i) => renderPickRow(pick, i)).join('')
                : renderPickRow(null, 0)
              }
            </div>
          </div>
          
          <div class="form-actions">
            <button class="btn btn-secondary" onclick="closeCardForm()">Cancel</button>
            <button class="btn btn-primary" onclick="submitCard()">Save Card</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Render pick row in form
function renderPickRow(pick = null, index = 0) {
  const pickData = pick || {
    sport: 'NBA',
    player: '',
    stat: 'Points',
    line: '',
    direction: 'more',
    line_type: 'standard',
    game_start: ''
  };
  
  // Map sport from database format to form format
  let sportDisplay = pickData.sport.toUpperCase();
  if (pickData.sport === 'cbb') sportDisplay = 'NCAAB';
  if (pickData.sport === 'cfb') sportDisplay = 'NCAAF';
  
  const stats = STATS_BY_SPORT[sportDisplay] || STATS_BY_SPORT['Other'];
  
  return `
    <div class="pick-row" data-index="${index}">
      <button class="btn-remove-pick" onclick="removePickRow(${index})" title="Remove pick">✕</button>
      
      <div class="pick-row-grid">
        <div class="form-group">
          <label>Sport</label>
          <select class="pick-sport" data-index="${index}" onchange="updateStatOptions(${index})">
            ${SPORT_OPTIONS.map(sport => 
              `<option value="${sport}" ${sportDisplay === sport ? 'selected' : ''}>${sport}</option>`
            ).join('')}
          </select>
        </div>
        
        <div class="form-group">
          <label>Player</label>
          <input type="text" class="pick-player" data-index="${index}" value="${pickData.player || ''}" placeholder="Player name">
        </div>
        
        <div class="form-group">
          <label>Stat</label>
          <select class="pick-stat" data-index="${index}">
            ${stats.map(stat => 
              `<option value="${stat}" ${pickData.stat === stat ? 'selected' : ''}>${stat}</option>`
            ).join('')}
          </select>
        </div>
        
        <div class="form-group">
          <label>Line</label>
          <input type="number" class="pick-line" data-index="${index}" value="${pickData.line || ''}" placeholder="0.5" step="0.5">
        </div>
        
        <div class="form-group">
          <label>Direction</label>
          <div class="direction-toggle">
            <button class="dir-btn ${pickData.direction === 'more' ? 'active' : ''}" onclick="setDirection(${index}, 'more')">More</button>
            <button class="dir-btn ${pickData.direction === 'less' ? 'active' : ''}" onclick="setDirection(${index}, 'less')">Less</button>
          </div>
        </div>
        
        <div class="form-group">
          <label>Line Type</label>
          <select class="pick-line-type" data-index="${index}">
            <option value="standard" ${pickData.line_type === 'standard' ? 'selected' : ''}>Standard</option>
            <option value="goblin" ${pickData.line_type === 'goblin' ? 'selected' : ''}>Goblin</option>
            <option value="demon" ${pickData.line_type === 'demon' ? 'selected' : ''}>Demon</option>
          </select>
        </div>
        
        <div class="form-group">
          <label>Game Start (optional)</label>
          <input type="datetime-local" class="pick-game-start" data-index="${index}" value="${pickData.game_start || ''}">
        </div>
      </div>
    </div>
  `;
}

// Render app
function render() {
  const app = document.getElementById('app');
  
  // Show PIN pad overlay
  if (state.showPinPad) {
    app.innerHTML = renderPinPad();
    return;
  }
  
  // Show card form overlay
  if (state.editingCard) {
    app.innerHTML = renderCardForm(state.editingCard);
    return;
  }
  
  if (state.cards.length === 0) {
    app.innerHTML = `
      ${state.isEditMode ? '<button class="btn-add-card-floating" onclick="openCardForm()">+ Add Card</button>' : ''}
      <div class="empty">
        <h2>No cards for today</h2>
        <p>Check back when there are slates!</p>
        ${!state.isEditMode ? '<button class="btn btn-secondary" onclick="openEditMode()" style="margin-top: 20px">Edit</button>' : ''}
      </div>
    `;
    return;
  }
  
  // Render based on active tab
  if (state.activeTab === 'history') {
    renderHistoryView();
    return;
  }
  
  // Live view (today's cards)
  const totalStake = state.cards.reduce((sum, card) => sum + (card.stake || 0), 0);
  const totalPayout = state.cards.reduce((sum, card) => sum + (card.to_win || 0), 0);
  const aliveCards = state.cards.filter(card => card.computed.overallStatus === 'alive').length;
  
  // Sort cards: live/alive first
  const sortedCards = [...state.cards].sort((a, b) => {
    const aLive = a.computed.overallStatus === 'alive' ? 1 : 0;
    const bLive = b.computed.overallStatus === 'alive' ? 1 : 0;
    return bLive - aLive;
  });
  
  // Last updated indicator
  let lastUpdatedText = '';
  if (state.lastPoll) {
    const secondsAgo = Math.floor((new Date() - state.lastPoll) / 1000);
    if (secondsAgo < 60) {
      lastUpdatedText = `${secondsAgo}s ago`;
    } else {
      lastUpdatedText = `${Math.floor(secondsAgo / 60)}m ago`;
    }
  }
  
  app.innerHTML = `
    ${state.isEditMode ? '<button class="btn-add-card-floating" onclick="openCardForm()">+ Add Card</button>' : ''}
    
    <div class="hero">
      <div class="hero-header">
        <div>
          <div class="hero-title">Parlay Live</div>
          <div class="hero-subtitle">${formatDate(new Date())} · ${state.cards.length} ${state.cards.length === 1 ? 'card' : 'cards'}</div>
        </div>
        <div class="hero-actions">
          ${state.isEditMode 
            ? '<button class="btn btn-secondary" onclick="lockEditMode()">🔒 Lock</button>'
            : '<button class="btn btn-secondary" onclick="openEditMode()">Edit</button>'
          }
          <button class="btn btn-secondary" onclick="openSettings()">⚙️</button>
        </div>
      </div>
      
      <div class="tabs">
        <button class="tab ${state.activeTab === 'live' ? 'active' : ''}" onclick="switchTab('live')">Live</button>
        <button class="tab ${state.activeTab === 'history' ? 'active' : ''}" onclick="switchTab('history')">History</button>
      </div>
      
      ${lastUpdatedText ? `<div class="last-updated">Last updated ${lastUpdatedText}</div>` : ''}
      
      <div class="hero-stats">
        <div class="hero-stat">
          <div class="hero-stat-label">At Risk</div>
          <div class="hero-stat-value">${formatCurrency(totalStake)}</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-label">To Win</div>
          <div class="hero-stat-value">${formatCurrency(totalPayout)}</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-label">Alive</div>
          <div class="hero-stat-value">${aliveCards}</div>
        </div>
      </div>
    </div>
    
    ${renderBestPlays()}
    
    <div class="section-title">Tonight's Cards</div>
    ${sortedCards.map(renderCard).join('')}
  `;
  
  // Check for changes and trigger animations
  setTimeout(() => {
    checkForChanges();
    prevState = JSON.parse(JSON.stringify(state));
  }, 100);
}

// Check for pick value changes
function checkForChanges() {
  if (!prevState.cards) return;
  
  state.cards.forEach(card => {
    const prevCard = prevState.cards.find(c => c.id === card.id);
    if (!prevCard) return;
    
    card.picks.forEach(pick => {
      const prevPick = prevCard.picks?.find(p => p.id === pick.id);
      if (!prevPick) return;
      
      const prevValue = prevPick.computed?.value;
      const newValue = pick.computed?.value;
      
      if (prevValue !== undefined && newValue !== undefined && prevValue !== newValue) {
        // Find pick element and animate
        const pickEl = document.querySelector(`[data-pick-id="${pick.id}"]`);
        if (pickEl) {
          pickEl.classList.add('flash');
          setTimeout(() => pickEl.classList.remove('flash'), 600);
          
          const valueEl = pickEl.querySelector('.current-value');
          if (valueEl && prevValue !== null) {
            animateNumber(valueEl, prevValue, newValue);
          }
        }
        
        // Check if just hit
        if (prevPick.computed.status !== 'hit' && pick.computed.status === 'hit') {
          const rect = pickEl?.getBoundingClientRect();
          if (rect) {
            createConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2, 30);
          }
        }
      }
    });
    
    // Check if card just cashed
    if (prevCard.computed?.overallStatus !== 'cashed' && card.computed.overallStatus === 'cashed') {
      const cardEl = document.querySelector(`[data-card-id="${card.id}"]`);
      if (cardEl) {
        const rect = cardEl.getBoundingClientRect();
        createConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2, 100);
      }
    }
  });
}

// Render best plays
function renderBestPlays() {
  // Check for demo mode
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.has('demo') && urlParams.get('demo') === 'bestplays') {
    return renderBestPlaysDemo();
  }
  
  if (state.bestPlays.length === 0) {
    return renderBestPlaysEmpty();
  }
  
  return `
    <div class="best-plays-section">
      <div class="section-header">
        <h2 class="section-title">Next Best Picks</h2>
      </div>
      ${state.bestPlays.map((play, i) => renderBestPlay(play, i)).join('')}
    </div>
  `;
}

function renderBestPlaysEmpty() {
  const now = new Date();
  const chicagoTime = new Date(now.toLocaleString('en-US', { timeZone: 'America/Chicago' }));
  const hour = chicagoTime.getHours();
  
  // Next scan times: 6, 8, 10 AM, 12, 2, 4, 5 PM CT
  const scanTimes = [6, 8, 10, 12, 14, 16, 17];
  let nextScan = scanTimes.find(h => h > hour);
  if (!nextScan) nextScan = scanTimes[0]; // Tomorrow
  
  const period = nextScan < 12 ? 'AM' : 'PM';
  const displayHour = nextScan > 12 ? nextScan - 12 : nextScan;
  
  return `
    <div class="best-plays-section">
      <div class="section-header">
        <h2 class="section-title">Next Best Picks</h2>
      </div>
      <div class="best-plays-empty">
        <p>Next scan at ${displayHour}:00 ${period} CT${nextScan === scanTimes[0] && hour >= 17 ? ' tomorrow' : ''}</p>
      </div>
    </div>
  `;
}

function renderBestPlay(play, index) {
  const verdictClasses = {
    'PLAY THIS NOW': 'play-now',
    'PLAY': 'play',
    'LEAN': 'lean',
    'SKIP': 'skip'
  };
  
  const verdictClass = verdictClasses[play.verdict] || 'lean';
  const hasEdge = play.combined_hit_pct > play.break_even_pct;
  const edgeText = hasEdge ? 'You have the edge' : 'Bad bet';
  
  const picks = play.picks || [];
  
  return `
    <div class="best-play ${verdictClass}">
      <div class="best-play-header">
        <span class="verdict-badge verdict-${verdictClass}">${play.verdict}</span>
        ${state.isEditMode ? `<button class="btn-copy-play" onclick="copyBestPlay(${index})">Copy to my cards</button>` : ''}
      </div>
      
      <h3 class="best-play-headline">${play.headline}</h3>
      <p class="best-play-summary">${play.summary}</p>
      
      <div class="best-play-meta">
        <span class="meta-item"><strong>${play.multiplier}x</strong> multiplier</span>
        <span class="meta-divider">·</span>
        <span class="meta-item edge-${hasEdge ? 'positive' : 'negative'}">${edgeText}</span>
      </div>
      
      <div class="edge-bar">
        <div class="edge-bar-fill" style="width: ${Math.min(play.combined_hit_pct, 100)}%">
          <span class="edge-label">Hit ${play.combined_hit_pct}%</span>
        </div>
        <div class="edge-marker" style="left: ${play.break_even_pct}%">
          <span class="edge-marker-label">Break-even ${play.break_even_pct}%</span>
        </div>
      </div>
      
      <div class="best-play-picks">
        ${picks.map(pick => `
          <div class="best-play-pick">
            <div class="pick-player-line">
              <span class="pick-player-name">${pick.player}</span>
              <span class="pick-matchup">${pick.team} vs ${pick.opponent}</span>
            </div>
            <div class="pick-prop-line">
              <span class="pick-stat">${pick.stat}</span>
              <span class="pick-direction ${pick.direction}">${pick.direction === 'more' ? 'O' : 'U'} ${pick.line}</span>
              ${pick.line_type && pick.line_type !== 'standard' ? `<span class="pick-badge ${pick.line_type}">${pick.line_type}</span>` : ''}
            </div>
            ${pick.note ? `<div class="pick-note">${pick.note}</div>` : ''}
            ${pick.hit_pct ? `<div class="pick-hit-pct">${pick.hit_pct}% hit chance</div>` : ''}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderBestPlaysDemo() {
  // Demo fixture for screenshot
  const demoPlays = [
    {
      verdict: 'PLAY THIS NOW',
      headline: '5-Leg NBA Power Play',
      summary: 'Elite shooters with favorable matchups against weak perimeter defenses. All five have hit this line in 70%+ of recent games.',
      multiplier: 12.5,
      combined_hit_pct: 68,
      break_even_pct: 55,
      picks: [
        { sport: 'nba', player: 'Stephen Curry', team: 'GSW', opponent: 'POR', stat: 'Points', line: 27.5, direction: 'more', line_type: 'standard', hit_pct: 72 },
        { sport: 'nba', player: 'Luka Dončić', team: 'DAL', opponent: 'HOU', stat: 'Pts+Rebs+Asts', line: 45.5, direction: 'more', line_type: 'standard', hit_pct: 68 }
      ]
    }
  ];
  
  return `
    <div class="best-plays-section">
      <div class="section-header">
        <h2 class="section-title">Next Best Picks</h2>
      </div>
      ${demoPlays.map((play, i) => renderBestPlay(play, i)).join('')}
    </div>
  `;
}

// Render card
function renderCard(card) {
  const picks = card.picks || [];
  const statusClass = card.computed.overallStatus;
  const statusLabel = statusClass === 'cashed' ? '✓ Cashed' : statusClass === 'busted' ? '✗ Busted' : 'Live';
  
  // Sort picks: live/on-pace first, then hit, then dead
  const sortedPicks = [...picks].sort((a, b) => {
    const statusOrder = { live: 0, on_pace: 0, behind: 1, hit: 2, dead: 3, dnp: 4 };
    const aOrder = statusOrder[a.computed?.status] ?? 5;
    const bOrder = statusOrder[b.computed?.status] ?? 5;
    return aOrder - bOrder;
  });
  
  // Build payout items (hide null values)
  const payoutItems = [];
  if (card.stake !== null && card.stake !== undefined) {
    payoutItems.push(`
      <div class="payout-item">
        <div class="payout-label">Stake</div>
        <div class="payout-value">${formatCurrency(card.stake)}</div>
      </div>
    `);
  }
  if (card.multiplier !== null && card.multiplier !== undefined) {
    payoutItems.push(`
      <div class="payout-item">
        <div class="payout-label">Multiplier</div>
        <div class="payout-value">${card.multiplier}x</div>
      </div>
    `);
  }
  if (card.to_win !== null && card.to_win !== undefined) {
    payoutItems.push(`
      <div class="payout-item">
        <div class="payout-label">To Win</div>
        <div class="payout-value" style="color: var(--green)">${formatCurrency(card.to_win)}</div>
      </div>
    `);
  }
  
  return `
    <div class="card ${statusClass}" data-card-id="${card.id}">
      <div class="card-header">
        <div>
          <div class="card-title">${card.label || `${card.play_type || 'Card'} ${card.multiplier ? card.multiplier + 'x' : ''}`}</div>
          <div class="card-time">${formatDate(card.placed_at)}</div>
        </div>
        <div class="card-header-actions">
          ${state.isEditMode ? `
            <button class="btn-icon" onclick="openCardForm('${card.id}')" title="Edit">✏️</button>
            <button class="btn-icon" onclick="confirmDeleteCard('${card.id}')" title="Delete">🗑️</button>
          ` : ''}
          <div class="card-badge ${statusClass}">${statusLabel}</div>
        </div>
      </div>
      
      ${payoutItems.length > 0 ? `
        <div class="card-payout">
          ${payoutItems.join('')}
        </div>
      ` : ''}
      
      <div class="card-progress">
        <span class="progress-text">${card.computed.hit} hit · ${card.computed.dead} dead · ${card.computed.remaining} left</span>
        ${statusClass === 'alive' ? `
          <div class="cash-chance">
            <div class="ring-container">
              ${renderRing(card.computed.cashProb)}
            </div>
            <span>${card.computed.cashProb}%</span>
          </div>
        ` : ''}
      </div>
      
      <div class="picks">
        ${sortedPicks.map(renderPick).join('')}
      </div>
    </div>
  `;
}

// Render pick
function renderPick(pick) {
  const computed = pick.computed || {};
  const status = computed.status || 'not_started';
  const value = computed.value;
  const game = computed.game;
  
  const pickClasses = ['pick'];
  if (['live', 'on_pace', 'behind'].includes(status)) pickClasses.push('live');
  if (status === 'hit') pickClasses.push('hit');
  if (status === 'dead' || status === 'dnp') pickClasses.push('dead');
  
  // Headshot URL - use from box score or fallback
  const sportKey = { nba: 'nba', nfl: 'nfl', nhl: 'nhl', cbb: 'mens-college-basketball', cfb: 'college-football' };
  let headshotUrl = computed.headshot || '';
  if (!headshotUrl && computed.athleteId) {
    headshotUrl = `https://a.espncdn.com/i/headshots/${sportKey[pick.sport] || 'nba'}/players/full/${computed.athleteId}.png`;
  }
  
  // Get initials for fallback
  const initials = pick.player.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  
  // Progress calculation
  const progressPct = value !== null && value !== undefined 
    ? Math.min((value / pick.line) * 100, 100)
    : 0;
  
  const markerPct = 100; // Line is at 100%
  
  const progressClass = status === 'hit' ? 'hit' : status === 'dead' ? 'dead' : status === 'on_pace' ? 'on-pace' : 'behind';
  
  // Game strip with team logos
  let gameStrip = '';
  if (game) {
    const competition = game.competitions[0];
    const homeTeam = competition.competitors.find(c => c.homeAway === 'home');
    const awayTeam = competition.competitors.find(c => c.homeAway === 'away');
    const gameStatus = competition.status.type.name;
    const clock = competition.status.displayClock;
    const period = competition.status.period;
    
    const homeLogoUrl = homeTeam.team.logo;
    const awayLogoUrl = awayTeam.team.logo;
    
    if (gameStatus === 'STATUS_SCHEDULED') {
      gameStrip = `<div class="game-strip">Starts ${formatDate(game.date)}</div>`;
    } else if (gameStatus === 'STATUS_FINAL' || gameStatus.includes('FINAL')) {
      gameStrip = `
        <div class="game-strip">
          <span>Final</span>
          <span class="game-score">${awayTeam.team.abbreviation} ${awayTeam.score} - ${homeTeam.score} ${homeTeam.team.abbreviation}</span>
        </div>
      `;
    } else {
      gameStrip = `
        <div class="game-strip">
          <div class="live-dot"></div>
          <span>LIVE</span>
          <span>Q${period} ${clock}</span>
          <span class="game-score">${awayTeam.team.abbreviation} ${awayTeam.score} - ${homeTeam.score} ${homeTeam.team.abbreviation}</span>
        </div>
      `;
    }
  }
  
  const hitProb = computed.hitProb || (pick.pregame_hit_pct || 50);
  
  // Team display with logos
  let teamDisplay = '';
  if (game) {
    const competition = game.competitions[0];
    const homeTeam = competition.competitors.find(c => c.homeAway === 'home');
    const awayTeam = competition.competitors.find(c => c.homeAway === 'away');
    
    // Figure out which team is the player's
    let playerTeamLogo = '';
    if (computed.teamSide === 'home') {
      playerTeamLogo = homeTeam.team.logo;
      teamDisplay = `<img class="team-logo" src="${playerTeamLogo}" alt="${homeTeam.team.abbreviation}"> ${homeTeam.team.abbreviation} vs ${awayTeam.team.abbreviation}`;
    } else if (computed.teamSide === 'away') {
      playerTeamLogo = awayTeam.team.logo;
      teamDisplay = `<img class="team-logo" src="${playerTeamLogo}" alt="${awayTeam.team.abbreviation}"> ${awayTeam.team.abbreviation} vs ${homeTeam.team.abbreviation}`;
    } else {
      teamDisplay = `${pick.team || awayTeam.team.abbreviation} vs ${pick.opponent || homeTeam.team.abbreviation}`;
    }
  } else {
    teamDisplay = pick.team ? `${pick.team} vs ${pick.opponent || ''}` : (pick.opponent || 'TBD');
  }
  
  return `
    <div class="${pickClasses.join(' ')}" data-pick-id="${pick.id}">
      <div class="pick-header">
        <div class="player-avatar">
          ${headshotUrl ? `<img src="${headshotUrl}" alt="${pick.player}" onerror="this.onerror=null; this.style.display='none'; this.parentElement.innerHTML='${initials}'">` : `<span style="font-size:20px;font-weight:600">${initials}</span>`}
        </div>
        <div class="player-info">
          <div class="player-name">${pick.player}</div>
          <div class="player-team">${teamDisplay}</div>
        </div>
        <div class="pick-badges">
          ${pick.line_type && pick.line_type !== 'standard' ? `<span class="pick-badge ${pick.line_type}">${pick.line_type}</span>` : ''}
        </div>
      </div>
      
      <div class="pick-prop">
        <span class="pick-stat">${pick.stat}</span>
        <span class="pick-direction ${pick.direction}">${pick.direction === 'more' ? 'O' : 'U'}</span>
        <span class="pick-line">${pick.line}</span>
      </div>
      
      ${gameStrip}
      
      <div class="progress-container">
        <div class="progress-labels">
          <span class="current-value">${value !== null && value !== undefined ? value.toFixed(1) : '—'}</span>
          <span class="target-value">${pick.line}</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill ${progressClass}" style="width: ${progressPct}%"></div>
          <div class="progress-marker" style="left: ${markerPct}%"></div>
        </div>
      </div>
      
      <div class="pick-footer">
        <div class="hit-probability">
          <span>${Math.round(hitProb)}%</span>
          <span class="trend-arrow">${computed.hitProbTrend || '→'}</span>
        </div>
        <div class="flags">
          ${computed.pace && computed.pace > pick.line * 1.15 ? '<span class="flag">🔥 On Fire</span>' : ''}
        </div>
        ${state.isEditMode && !pick.espn_event_id && status !== 'hit' && status !== 'dead' ? `
          <div class="manual-result-buttons">
            <button class="btn-result btn-hit" onclick="setPickResult('${pick.id}', 'hit')">Hit</button>
            <button class="btn-result btn-miss" onclick="setPickResult('${pick.id}', 'dead')">Miss</button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

// Render error
function renderError(error) {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="error">
      <strong>Error loading data</strong>
      <p>${error.message}</p>
    </div>
  `;
}

// PIN pad state
let pinInput = '';
let pinConfirmInput = '';

// PIN pad handlers
window.handlePinKey = function(key) {
  const isCreating = state.pinAction === 'create';
  const isConfirming = isCreating && pinInput.length >= 4;
  
  if (key === '←') {
    if (isConfirming) {
      pinConfirmInput = pinConfirmInput.slice(0, -1);
      document.getElementById('pinConfirmDisplay').textContent = '•'.repeat(pinConfirmInput.length);
    } else {
      pinInput = pinInput.slice(0, -1);
      document.getElementById('pinDisplay').textContent = '•'.repeat(pinInput.length);
    }
  } else if (key === '✓') {
    handlePinSubmit();
  } else {
    if (isConfirming) {
      if (pinConfirmInput.length < 8) {
        pinConfirmInput += key;
        document.getElementById('pinConfirmDisplay').textContent = '•'.repeat(pinConfirmInput.length);
      }
    } else {
      if (pinInput.length < 8) {
        pinInput += key;
        document.getElementById('pinDisplay').textContent = '•'.repeat(pinInput.length);
        
        if (isCreating && pinInput.length >= 4) {
          const confirmEl = document.getElementById('pinConfirm');
          if (confirmEl) {
            confirmEl.style.display = 'block';
          }
        }
      }
    }
  }
  
  document.getElementById('pinError').textContent = '';
};

window.handlePinSubmit = async function() {
  const errorEl = document.getElementById('pinError');
  
  if (state.pinAction === 'create') {
    if (pinInput.length < 4) {
      errorEl.textContent = 'PIN must be at least 4 digits';
      return;
    }
    if (pinInput !== pinConfirmInput) {
      errorEl.textContent = 'PINs do not match';
      return;
    }
    
    try {
      await setPin(pinInput, null);
      storePin(pinInput);
      state.pinUnlocked = true;
      state.isEditMode = true;
      closePinPad();
      render();
    } catch (error) {
      errorEl.textContent = error.message;
    }
  } else if (state.pinAction === 'unlock') {
    try {
      const isValid = await checkPin(pinInput);
      if (isValid) {
        storePin(pinInput);
        state.pinUnlocked = true;
        state.isEditMode = true;
        closePinPad();
        render();
      } else {
        errorEl.textContent = 'Wrong PIN';
      }
    } catch (error) {
      errorEl.textContent = error.message;
    }
  }
};

window.closePinPad = function() {
  state.showPinPad = false;
  pinInput = '';
  pinConfirmInput = '';
  render();
};

window.openEditMode = async function() {
  try {
    const hasPin = await checkPinStatus();
    const storedPin = getStoredPin();
    
    if (!hasPin) {
      state.pinAction = 'create';
      state.showPinPad = true;
    } else if (storedPin) {
      try {
        const isValid = await checkPin(storedPin);
        if (isValid) {
          state.pinUnlocked = true;
          state.isEditMode = true;
        } else {
          clearStoredPin();
          state.pinAction = 'unlock';
          state.showPinPad = true;
        }
      } catch (err) {
        console.error('Error validating stored PIN:', err);
        state.pinAction = 'unlock';
        state.showPinPad = true;
      }
    } else {
      state.pinAction = 'unlock';
      state.showPinPad = true;
    }
  } catch (err) {
    console.error('Error in openEditMode:', err);
    state.pinAction = 'unlock';
    state.showPinPad = true;
  }
  
  render();
};

window.lockEditMode = function() {
  state.isEditMode = false;
  state.pinUnlocked = false;
  render();
};

// Card form handlers
window.openCardForm = function(cardId = null) {
  if (cardId) {
    const card = state.cards.find(c => c.id === cardId);
    if (card) {
      state.editingCard = { ...card, picks: [...card.picks] };
    }
  } else {
    state.editingCard = {
      label: '',
      play_type: 'Power',
      stake: '',
      multiplier: '',
      to_win: '',
      picks: [{
        sport: 'NBA',
        player: '',
        stat: 'Points',
        line: '',
        direction: 'more',
        line_type: 'standard',
        game_start: ''
      }]
    };
  }
  render();
};

window.closeCardForm = function() {
  state.editingCard = null;
  render();
};

window.setPlayType = function(type) {
  if (state.editingCard) {
    state.editingCard.play_type = type;
    render();
  }
};

window.updateToWin = function() {
  const stake = parseFloat(document.getElementById('cardStake').value) || 0;
  const multiplier = parseFloat(document.getElementById('cardMultiplier').value) || 0;
  const toWin = stake * multiplier;
  document.getElementById('cardToWin').value = toWin > 0 ? toWin.toFixed(2) : '';
};

window.addPickRow = function() {
  if (!state.editingCard) return;
  
  const newIndex = state.editingCard.picks.length;
  state.editingCard.picks.push({
    sport: 'NBA',
    player: '',
    stat: 'Points',
    line: '',
    direction: 'more',
    line_type: 'standard',
    game_start: ''
  });
  
  // Add the new pick row to the DOM
  const container = document.getElementById('picksContainer');
  if (container) {
    const newPick = state.editingCard.picks[newIndex];
    container.insertAdjacentHTML('beforeend', renderPickRow(newPick, newIndex));
  }
};

window.removePickRow = function(index) {
  if (!state.editingCard) return;
  
  // Before removing, collect current form data to preserve it
  const currentPicks = [];
  document.querySelectorAll('.pick-row').forEach((row, i) => {
    if (i !== index) {
      const sport = row.querySelector('.pick-sport').value;
      const player = row.querySelector('.pick-player').value;
      const stat = row.querySelector('.pick-stat').value;
      const line = row.querySelector('.pick-line').value;
      const directionBtns = row.querySelectorAll('.dir-btn');
      let direction = 'more';
      directionBtns.forEach(btn => {
        if (btn.classList.contains('active')) {
          direction = btn.textContent.toLowerCase();
        }
      });
      const lineType = row.querySelector('.pick-line-type').value;
      const gameStart = row.querySelector('.pick-game-start').value;
      
      currentPicks.push({
        sport,
        player,
        stat,
        line,
        direction,
        line_type: lineType,
        game_start: gameStart
      });
    }
  });
  
  state.editingCard.picks = currentPicks;
  render(); // Need full re-render to update indices
};

window.updateStatOptions = function(index) {
  const sportSelect = document.querySelector(`.pick-sport[data-index="${index}"]`);
  const statSelect = document.querySelector(`.pick-stat[data-index="${index}"]`);
  
  if (!sportSelect || !statSelect) return;
  
  const sport = sportSelect.value;
  const stats = STATS_BY_SPORT[sport] || STATS_BY_SPORT['Other'];
  
  statSelect.innerHTML = stats.map(stat => 
    `<option value="${stat}">${stat}</option>`
  ).join('');
};

window.setDirection = function(index, direction) {
  // This is handled by toggling active class in render
  const buttons = document.querySelectorAll(`[onclick="setDirection(${index}, 'more')"], [onclick="setDirection(${index}, 'less')"]`);
  buttons.forEach(btn => {
    if (btn.textContent === (direction === 'more' ? 'More' : 'Less')) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
};

// Collect form data
function collectCardData() {
  const label = document.getElementById('cardLabel').value;
  const stake = parseFloat(document.getElementById('cardStake').value) || null;
  const multiplier = parseFloat(document.getElementById('cardMultiplier').value) || null;
  const toWin = parseFloat(document.getElementById('cardToWin').value) || null;
  
  const picks = [];
  document.querySelectorAll('.pick-row').forEach((row, i) => {
    const sport = row.querySelector('.pick-sport').value;
    const player = row.querySelector('.pick-player').value;
    const stat = row.querySelector('.pick-stat').value;
    const line = parseFloat(row.querySelector('.pick-line').value);
    const directionBtns = row.querySelectorAll('.dir-btn');
    let direction = 'more';
    directionBtns.forEach(btn => {
      if (btn.classList.contains('active')) {
        direction = btn.textContent.toLowerCase();
      }
    });
    const lineType = row.querySelector('.pick-line-type').value;
    const gameStart = row.querySelector('.pick-game-start').value || null;
    
    if (player && !isNaN(line)) {
      // Map sport to lowercase database format
      let sportCode = sport.toLowerCase();
      if (sport === 'NCAAB') sportCode = 'cbb';
      if (sport === 'NCAAF') sportCode = 'cfb';
      
      picks.push({
        sport: sportCode,
        player,
        stat,
        line,
        direction,
        line_type: lineType,
        game_start: gameStart,
        sort: i
      });
    }
  });
  
  return { label, stake, multiplier, toWin, picks };
}

window.submitCard = async function() {
  const data = collectCardData();
  
  if (data.picks.length === 0) {
    alert('Please add at least one pick');
    return;
  }
  
  const pin = getStoredPin();
  if (!pin) {
    alert('PIN not found');
    return;
  }
  
  try {
    const cardData = {
      label: data.label,
      play_type: state.editingCard.play_type,
      stake: data.stake,
      multiplier: data.multiplier,
      to_win: data.toWin,
      status: 'placed',
      slate_date: getTodaySlateDate(),
      notes: null
    };
    
    if (state.editingCard.id) {
      cardData.id = state.editingCard.id;
    }
    
    await saveCard(pin, cardData, data.picks);
    closeCardForm();
    await updateData();
  } catch (error) {
    alert('Error saving card: ' + error.message);
  }
};

window.confirmDeleteCard = async function(cardId) {
  if (!confirm('Delete this card? This cannot be undone.')) {
    return;
  }
  
  const pin = getStoredPin();
  if (!pin) {
    alert('PIN not found');
    return;
  }
  
  try {
    await deleteCard(pin, cardId);
    await updateData();
  } catch (error) {
    alert('Error deleting card: ' + error.message);
  }
};

window.setPickResult = async function(pickId, result) {
  const pin = getStoredPin();
  if (!pin) {
    alert('PIN not found');
    return;
  }
  
  const pick = state.picks.find(p => p.id === pickId);
  if (!pick) return;
  
  try {
    await setResult(pin, pickId, result, null);
    await updateData();
  } catch (error) {
    alert('Error setting result: ' + error.message);
  }
};

window.copyBestPlay = function(index) {
  const play = state.bestPlays[index];
  if (!play) return;
  
  // Pre-fill the card form with best play data
  state.editingCard = {
    label: play.headline,
    play_type: 'Power',
    stake: '',
    multiplier: play.multiplier,
    to_win: '',
    picks: play.picks.map(p => ({
      sport: p.sport || 'nba',
      player: p.player,
      stat: p.stat,
      line: p.line,
      direction: p.direction,
      line_type: p.line_type || 'standard',
      game_start: p.game_start || null
    }))
  };
  
  render();
};

window.switchTab = function(tab) {
  state.activeTab = tab;
  if (tab === 'history') {
    loadHistoryData();
  } else {
    render();
  }
};

async function loadHistoryData() {
  try {
    // For now, just render with current state
    // In a full implementation, would fetch past slate dates
    render();
  } catch (error) {
    console.error('Error loading history:', error);
    render();
  }
}

function renderHistoryView() {
  const app = document.getElementById('app');
  
  // Calculate profit for today's cards
  const cashedCards = state.cards.filter(c => c.computed?.overallStatus === 'cashed');
  const bustedCards = state.cards.filter(c => c.computed?.overallStatus === 'busted');
  
  const totalWon = cashedCards.reduce((sum, c) => sum + (c.to_win || 0), 0);
  const totalLost = bustedCards.reduce((sum, c) => sum + (c.stake || 0), 0);
  const profit = totalWon - totalLost;
  
  app.innerHTML = `
    <div class="hero">
      <div class="hero-header">
        <div>
          <div class="hero-title">Parlay Live</div>
          <div class="hero-subtitle">History</div>
        </div>
        <div class="hero-actions">
          ${state.isEditMode 
            ? '<button class="btn btn-secondary" onclick="lockEditMode()">🔒 Lock</button>'
            : '<button class="btn btn-secondary" onclick="openEditMode()">Edit</button>'
          }
          <button class="btn btn-secondary" onclick="openSettings()">⚙️</button>
        </div>
      </div>
      
      <div class="tabs">
        <button class="tab" onclick="switchTab('live')">Live</button>
        <button class="tab active" onclick="switchTab('history')">History</button>
      </div>
      
      <div class="profit-summary ${profit >= 0 ? 'profit-positive' : 'profit-negative'}">
        <span class="profit-label">Running Profit</span>
        <span class="profit-value">${formatCurrency(profit)}</span>
      </div>
    </div>
    
    <div class="history-section">
      <h3 class="section-title">${getTodaySlateDate()}</h3>
      
      ${state.cards.length === 0 ? '<div class="empty"><p>No cards for today</p></div>' : ''}
      
      ${state.cards.map(card => {
        const status = card.computed?.overallStatus || 'alive';
        const statusLabel = status === 'cashed' ? 'Cashed' : status === 'busted' ? 'Busted' : 'Pending';
        const profitChange = status === 'cashed' ? (card.to_win || 0) : status === 'busted' ? -(card.stake || 0) : 0;
        
        return `
          <div class="history-card">
            <div class="history-card-header">
              <div>
                <div class="history-card-title">${card.label || `${card.play_type} ${card.multiplier}x`}</div>
                <div class="history-card-time">${formatDate(card.placed_at)}</div>
              </div>
              <div class="history-card-result">
                <span class="result-badge ${status}">${statusLabel}</span>
                ${profitChange !== 0 ? `<span class="profit-change ${profitChange > 0 ? 'positive' : 'negative'}">${profitChange > 0 ? '+' : ''}${formatCurrency(profitChange)}</span>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

window.openSettings = function() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="pin-overlay" onclick="if(event.target === this) closeSettings()">
      <div class="settings-sheet">
        <div class="form-header">
          <h3>Settings</h3>
          <button class="form-close" onclick="closeSettings()">✕</button>
        </div>
        <div class="form-body">
          <div class="form-group">
            <label>Profile</label>
            <div class="profile-toggle">
              <button class="profile-btn ${state.owner === 'mike' ? 'active' : ''}" onclick="switchProfile('mike')">Mike</button>
              <button class="profile-btn ${state.owner === 'brother' ? 'active' : ''}" onclick="switchProfile('brother')">Brother</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
};

window.closeSettings = function() {
  render();
};

window.switchProfile = async function(profile) {
  state.owner = profile;
  state.isEditMode = false;
  state.pinUnlocked = false;
  closeSettings();
  await updateData();
};

// Handle visibility change
document.addEventListener('visibilitychange', () => {
  state.isHidden = document.hidden;
  if (!document.hidden) {
    updateData();
  } else {
    if (state.pollTimer) clearTimeout(state.pollTimer);
  }
});

// Check for owner override in URL
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.has('owner')) {
  state.owner = urlParams.get('owner');
  console.log('Owner set to:', state.owner);
}

// Initialize
updateData();
