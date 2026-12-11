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

// State
let state = {
  cards: [],
  picks: [],
  bestPlays: [],
  games: {},
  boxScores: {},
  activeTab: 'today',
  lastPoll: null,
  pollTimer: null,
  isHidden: false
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

// Fetch cards for a slate date
async function fetchCards(slateDate) {
  return supabaseQuery('pp_cards', `slate_date=eq.${slateDate}&order=placed_at.desc`);
}

// Fetch picks for cards
async function fetchPicks(cardIds) {
  if (cardIds.length === 0) return [];
  const idsQuery = cardIds.map(id => `card_id.eq.${id}`).join(',');
  return supabaseQuery('pp_picks', `or=(${idsQuery})&order=sort.asc`);
}

// Fetch best plays
async function fetchBestPlays(slateDate) {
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
              if (names[i]) statsMap[names[i]] = stats[i];
              if (descriptions[i]) statsMap[descriptions[i]] = stats[i];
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

// Extract stat value from box score stats map
function extractStatValue(stats, statConfig) {
  if (!stats || !statConfig) return null;
  
  let total = 0;
  let found = false;
  
  // Try each possible key
  for (const key of statConfig.combos) {
    let rawValue = stats[key];
    
    if (rawValue !== undefined && rawValue !== null && rawValue !== '') {
      // Handle made/attempted parsing (e.g., "2-5" for 3PT or FT)
      if (statConfig.parse === 'made' && typeof rawValue === 'string' && rawValue.includes('-')) {
        const parts = rawValue.split('-');
        const made = parseInt(parts[0]);
        if (!isNaN(made)) {
          total += made;
          found = true;
          break; // Found it
        }
      } else if (statConfig.parse === 'attempted' && typeof rawValue === 'string' && rawValue.includes('-')) {
        const parts = rawValue.split('-');
        const attempted = parseInt(parts[1]);
        if (!isNaN(attempted)) {
          total += attempted;
          found = true;
          break;
        }
      } else {
        const value = parseFloat(rawValue);
        if (!isNaN(value)) {
          total += value;
          found = true;
        }
      }
    }
  }
  
  return found ? total : null;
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
  if (status === 'STATUS_SCHEDULED') {
    return { status: 'not_started', value: null, game };
  }
  
  // Game finished - determine hit or dead
  if (status === 'STATUS_FINAL' || status.includes('FINAL')) {
    if (boxScore) {
      const athleteData = findAthlete(boxScore, pick.player, pick.playerTeamSide, pick.sport, pick.stat);
      
      if (!athleteData) {
        return { status: 'dnp', value: null, game };
      }
      
      const value = extractStatValue(athleteData.stats, statConfig);
      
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
    
    const value = extractStatValue(athleteData.stats, statConfig);
    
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
    
    // Resolve players to games and fetch box scores
    const boxScorePromises = [];
    picks.forEach(pick => {
      const resolved = resolvePlayer(pick, gamesMap[pick.sport]);
      if (resolved) {
        pick.eventId = resolved.eventId;
        pick.game = resolved.event;
        pick.playerTeamSide = resolved.playerTeamSide;
        
        // Fetch box score if game is live
        const status = resolved.event.competitions[0].status.type.name;
        if (status !== 'STATUS_SCHEDULED' && status !== 'STATUS_FINAL') {
          boxScorePromises.push(
            fetchBoxScore(pick.sport, resolved.eventId).then(boxScore => ({
              eventId: resolved.eventId,
              boxScore
            }))
          );
        }
      }
    });
    
    const boxScores = await Promise.all(boxScorePromises);
    const boxScoreMap = {};
    boxScores.forEach(({ eventId, boxScore }) => {
      if (boxScore) boxScoreMap[eventId] = boxScore;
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
      
      if (dead > 0 && card.play_type === 'Power') {
        card.computed.overallStatus = 'busted';
      } else if (remaining === 0 && hit === cardPicks.length) {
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

// Render app
function render() {
  const app = document.getElementById('app');
  
  if (state.cards.length === 0) {
    app.innerHTML = `
      <div class="empty">
        <h2>No cards for today</h2>
        <p>Check back when there are slates!</p>
      </div>
    `;
    return;
  }
  
  const totalStake = state.cards.reduce((sum, card) => sum + (card.stake || 0), 0);
  const totalPayout = state.cards.reduce((sum, card) => sum + (card.to_win || 0), 0);
  const aliveCards = state.cards.filter(card => card.computed.overallStatus === 'alive').length;
  
  // Sort cards: live/alive first
  const sortedCards = [...state.cards].sort((a, b) => {
    const aLive = a.computed.overallStatus === 'alive' ? 1 : 0;
    const bLive = b.computed.overallStatus === 'alive' ? 1 : 0;
    return bLive - aLive;
  });
  
  app.innerHTML = `
    <div class="hero">
      <div class="hero-title">Parlay Live</div>
      <div class="hero-subtitle">${formatDate(new Date())} · ${state.cards.length} ${state.cards.length === 1 ? 'card' : 'cards'}</div>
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
  if (state.bestPlays.length === 0) return '';
  
  return `
    <h2>Best Plays</h2>
    ${state.bestPlays.map(play => `
      <div class="best-play ${play.verdict === 'PLAY THIS NOW' ? 'play-now' : play.verdict === 'SKIP' ? 'skip' : ''}">
        <span class="best-play-verdict verdict-${play.verdict.toLowerCase().replace(/ /g, '-')}">${play.verdict}</span>
        <div class="best-play-headline">${play.headline}</div>
        <div class="best-play-summary">${play.summary}</div>
        <div class="best-play-stats">
          <span><strong>${play.multiplier}x</strong> multiplier</span>
          <span><strong>${play.combined_hit_pct}%</strong> hit rate</span>
          <span><strong>${play.break_even_pct}%</strong> break-even</span>
        </div>
      </div>
    `).join('')}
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
        <div class="card-badge ${statusClass}">${statusLabel}</div>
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

// Handle visibility change
document.addEventListener('visibilitychange', () => {
  state.isHidden = document.hidden;
  if (!document.hidden) {
    updateData();
  } else {
    if (state.pollTimer) clearTimeout(state.pollTimer);
  }
});

// Initialize
updateData();
