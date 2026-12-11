// Parlay Live - Live PrizePicks tracker
// Configuration
const SUPABASE_URL = 'https://vunmrgqzrwjmmhuglygk.supabase.co';
// Note: Replace with actual Supabase anon/public key (JWT format starting with eyJ...)
// The reference provided was: sb_publishable_ZMlMbkZM90Oh2_T_pmHIAg_wRKWvCa9
const SUPABASE_KEY = 'YOUR_SUPABASE_ANON_KEY_HERE';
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
  'Points': { key: 'points', combos: ['points'] },
  'Rebounds': { key: 'rebounds', combos: ['rebounds', 'totReb'] },
  'Assists': { key: 'assists', combos: ['assists'] },
  'Pts+Rebs+Asts': { key: 'combo_pra', combos: ['points', 'rebounds', 'assists', 'totReb'] },
  'Pts+Asts': { key: 'combo_pa', combos: ['points', 'assists'] },
  'Pts+Rebs': { key: 'combo_pr', combos: ['points', 'rebounds', 'totReb'] },
  'Rebs+Asts': { key: 'combo_ra', combos: ['rebounds', 'assists', 'totReb'] },
  '3-PT Made': { key: 'threePointFieldGoalsMade', combos: ['threePointFieldGoalsMade'] },
  'Free Throws Attempted': { key: 'freeThrowsAttempted', combos: ['freeThrowsAttempted'] },
  'Blks+Stls': { key: 'combo_bs', combos: ['blocks', 'steals'] },
  'Turnovers': { key: 'turnovers', combos: ['turnovers'] },
  'Fantasy Score': { key: 'fantasyScore', combos: ['fantasyScore'] },
  'Receiving Yards': { key: 'receivingYards', combos: ['receivingYards'] },
  'Receptions': { key: 'receptions', combos: ['receptions'] },
  'Rush Yards': { key: 'rushingYards', combos: ['rushingYards'] },
  'Pass Yards': { key: 'passingYards', combos: ['passingYards'] },
  'Shots On Goal': { key: 'shotsOnGoal', combos: ['shotsOnGoal'] },
  'Saves': { key: 'saves', combos: ['saves'] }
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
  
  const pickTeamNormalized = pick.team.toLowerCase().replace(/[^a-z0-9]/g, '');
  
  for (const event of games.events) {
    const homeTeam = event.competitions[0].competitors.find(c => c.homeAway === 'home');
    const awayTeam = event.competitions[0].competitors.find(c => c.homeAway === 'away');
    
    const homeNormalized = homeTeam.team.displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const awayNormalized = awayTeam.team.displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
    
    if (homeNormalized.includes(pickTeamNormalized) || pickTeamNormalized.includes(homeNormalized) ||
        awayNormalized.includes(pickTeamNormalized) || pickTeamNormalized.includes(awayNormalized)) {
      
      return {
        eventId: event.id,
        event: event,
        homeTeam: homeTeam,
        awayTeam: awayTeam,
        playerTeamSide: (homeNormalized.includes(pickTeamNormalized) || pickTeamNormalized.includes(homeNormalized)) ? 'home' : 'away'
      };
    }
  }
  
  return null;
}

// Find athlete in box score
function findAthlete(boxScore, playerName, teamSide) {
  if (!boxScore || !boxScore.boxscore || !boxScore.boxscore.players) return null;
  
  const playerNameNormalized = playerName.toLowerCase().replace(/[^a-z]/g, '');
  
  for (const teamData of boxScore.boxscore.players) {
    if (teamData.team.homeAway !== teamSide) continue;
    
    for (const stat of teamData.statistics || []) {
      for (const athlete of stat.athletes || []) {
        const athleteNameNormalized = athlete.athlete.displayName.toLowerCase().replace(/[^a-z]/g, '');
        if (athleteNameNormalized === playerNameNormalized || 
            athleteNameNormalized.includes(playerNameNormalized) ||
            playerNameNormalized.includes(athleteNameNormalized)) {
          return {
            athleteId: athlete.athlete.id,
            athlete: athlete.athlete,
            stats: stat.stats
          };
        }
      }
    }
  }
  
  return null;
}

// Extract stat value from box score stats
function extractStatValue(stats, statConfig) {
  if (!stats || !statConfig) return 0;
  
  let total = 0;
  let found = false;
  
  for (const key of statConfig.combos) {
    const value = parseFloat(stats[key] || 0);
    if (!isNaN(value)) {
      total += value;
      found = true;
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
  
  // Game finished
  if (status === 'STATUS_FINAL') {
    if (pick.result === 'hit') return { status: 'hit', value: pick.final_value, game };
    if (pick.result === 'dead') return { status: 'dead', value: pick.final_value, game };
    return { status: 'final', value: pick.final_value, game };
  }
  
  // Game in progress
  if (boxScore) {
    const athleteData = findAthlete(boxScore, pick.player, pick.playerTeamSide);
    
    if (!athleteData) {
      return { status: 'dnp', value: null, game };
    }
    
    const value = extractStatValue(athleteData.stats, statConfig);
    
    if (value === null) {
      return { status: 'live', value: 0, game, athleteId: athleteData.athleteId };
    }
    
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

// Calculate pace projection
function calculatePace(currentValue, competition, pick) {
  const clock = competition.status.displayClock;
  const period = competition.status.period;
  
  // Simple estimation: scale by time played
  let minutesPlayed = 0;
  let totalMinutes = 48; // Default NBA
  
  if (pick.sport === 'nfl') {
    totalMinutes = 60;
    minutesPlayed = (period - 1) * 15 + (15 - parseClockMinutes(clock));
  } else if (pick.sport === 'nhl') {
    totalMinutes = 60;
    minutesPlayed = (period - 1) * 20 + (20 - parseClockMinutes(clock));
  } else {
    // Basketball
    totalMinutes = pick.sport === 'cbb' ? 40 : 48;
    minutesPlayed = (period - 1) * (totalMinutes / 4) + (totalMinutes / 4 - parseClockMinutes(clock));
  }
  
  if (minutesPlayed <= 0) return currentValue;
  
  const perMinute = currentValue / minutesPlayed;
  const expectedMinutes = Math.min(totalMinutes, minutesPlayed + (totalMinutes - minutesPlayed) * 0.75);
  return perMinute * expectedMinutes;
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

// Calculate hit probability (simple model)
function calculateHitProbability(pick, currentValue, pace) {
  if (!currentValue && currentValue !== 0) {
    return pick.pregame_hit_pct || (pick.line_type === 'goblin' ? 60 : 50);
  }
  
  const target = pick.line;
  const isMore = pick.direction === 'more';
  
  if ((isMore && currentValue > target) || (!isMore && currentValue < target)) {
    return 95;
  }
  
  if (pace !== undefined) {
    const gap = isMore ? (target - pace) : (pace - target);
    const pctToTarget = pace > 0 ? (Math.abs(gap) / pace) * 100 : 50;
    
    if (gap < 0) {
      return 90 - Math.min(pctToTarget, 40);
    } else {
      return 50 - Math.min(pctToTarget, 40);
    }
  }
  
  return 50;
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
      
      if (computed.value !== null && computed.value !== undefined) {
        pick.computed.hitProb = calculateHitProbability(pick, computed.value, computed.pace);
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
      
      if (dead > 0) {
        card.computed.overallStatus = 'busted';
      } else if (remaining === 0 && hit === cardPicks.length) {
        card.computed.overallStatus = 'cashed';
      } else {
        card.computed.overallStatus = 'alive';
      }
    });
    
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
  
  app.innerHTML = `
    <div class="hero">
      <h1>Parlay Live</h1>
      <p style="color: var(--text-dim);">${formatDate(new Date())} · ${state.cards.length} cards today</p>
      <div class="hero-stats">
        <div class="hero-stat">
          <div class="hero-stat-value">${formatCurrency(totalStake)}</div>
          <div class="hero-stat-label">At Risk</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-value">${formatCurrency(totalPayout)}</div>
          <div class="hero-stat-label">To Win</div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-value">${aliveCards}</div>
          <div class="hero-stat-label">Alive</div>
        </div>
      </div>
    </div>
    
    ${renderBestPlays()}
    
    <h2>Tonight's Cards</h2>
    ${state.cards.map(renderCard).join('')}
    
    ${state.lastPoll ? `<p style="text-align: center; color: var(--text-dimmer); font-size: 12px; margin-top: 32px;">Last updated ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(state.lastPoll)}</p>` : ''}
  `;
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
  
  return `
    <div class="card">
      <div class="card-header">
        <div class="card-info">
          <div class="card-label">${card.label || `${card.play_type} ${card.multiplier}x`}</div>
          <div class="card-meta">${formatDate(card.placed_at)}</div>
        </div>
        <div class="card-status ${statusClass}">${statusLabel}</div>
      </div>
      
      <div class="card-payout">
        <div class="payout-item">
          <div class="payout-label">Stake</div>
          <div class="payout-value">${formatCurrency(card.stake)}</div>
        </div>
        <div class="payout-item">
          <div class="payout-label">Multiplier</div>
          <div class="payout-value">${card.multiplier}x</div>
        </div>
        <div class="payout-item">
          <div class="payout-label">To Win</div>
          <div class="payout-value" style="color: var(--green)">${formatCurrency(card.to_win)}</div>
        </div>
      </div>
      
      <div class="card-progress">
        <span class="progress-text">${card.computed.hit} hit · ${card.computed.dead} dead · ${card.computed.remaining} remaining</span>
        ${statusClass === 'alive' ? `
          <div class="cash-chance">
            <span>${card.computed.cashProb}%</span>
            <span class="trend-arrow">→</span>
          </div>
        ` : ''}
      </div>
      
      <div class="picks">
        ${picks.map(renderPick).join('')}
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
  
  const headshotUrl = computed.athleteId 
    ? `https://a.espncdn.com/i/headshots/nba/players/full/${computed.athleteId}.png`
    : '';
  
  const progressPct = value !== null && value !== undefined 
    ? Math.min((value / pick.line) * 100, 100)
    : 0;
  
  const progressClass = status === 'hit' ? 'hit' : status === 'dead' ? 'dead' : status === 'on_pace' ? 'on-pace' : 'behind';
  
  let gameInfo = '';
  if (game) {
    const competition = game.competitions[0];
    const homeTeam = competition.competitors.find(c => c.homeAway === 'home');
    const awayTeam = competition.competitors.find(c => c.homeAway === 'away');
    const gameStatus = competition.status.type.name;
    const clock = competition.status.displayClock;
    const period = competition.status.period;
    
    if (gameStatus === 'STATUS_SCHEDULED') {
      gameInfo = `Starts ${formatDate(game.date)}`;
    } else if (gameStatus === 'STATUS_FINAL') {
      gameInfo = `Final: ${awayTeam.team.abbreviation} ${awayTeam.score} - ${homeTeam.score} ${homeTeam.team.abbreviation}`;
    } else {
      const isLive = gameStatus === 'STATUS_IN_PROGRESS';
      gameInfo = `
        ${isLive ? '<span class="live-indicator"><span class="live-dot"></span>LIVE</span>' : ''}
        Q${period} ${clock} · 
        <span class="game-score">${awayTeam.team.abbreviation} ${awayTeam.score} - ${homeTeam.score} ${homeTeam.team.abbreviation}</span>
      `;
    }
  }
  
  const hitProb = computed.hitProb || (pick.pregame_hit_pct || 50);
  
  return `
    <div class="${pickClasses.join(' ')}">
      <div class="pick-header">
        ${headshotUrl ? `<img class="pick-headshot" src="${headshotUrl}" alt="${pick.player}" onerror="this.style.display='none'">` : ''}
        <div class="pick-player">
          <div class="pick-name">${pick.player}</div>
          <div class="pick-teams">${pick.team} vs ${pick.opponent}</div>
        </div>
        ${pick.line_type !== 'standard' ? `<span class="pick-badge ${pick.line_type}">${pick.line_type}</span>` : ''}
      </div>
      
      <div class="pick-prop">
        <span class="pick-stat">${pick.stat}</span>
        <span class="pick-direction ${pick.direction}">${pick.direction === 'more' ? 'Over' : 'Under'}</span>
        <span class="pick-line">${pick.line}</span>
      </div>
      
      ${gameInfo ? `<div class="pick-game">${gameInfo}</div>` : ''}
      
      <div class="pick-progress">
        <div class="progress-bar-container">
          <div class="progress-bar ${progressClass}" style="width: ${progressPct}%"></div>
        </div>
        <div class="progress-label">
          <span class="current-value">${value !== null && value !== undefined ? value.toFixed(1) : '—'}</span>
          <span>${pick.line}</span>
        </div>
      </div>
      
      <div class="pick-footer">
        <div class="hit-chance">
          <span>${Math.round(hitProb)}%</span>
          <span class="trend-arrow">→</span>
        </div>
        <div class="pick-flags">
          ${computed.pace && computed.pace > pick.line * 1.1 ? '<span class="flag">On 🔥</span>' : ''}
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
