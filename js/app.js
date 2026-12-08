/* Shift Desk. Vanilla JS, no libraries, works offline from file:// or the optional local server. */
(function () {
  'use strict';
  var KEY = 'asw-ops-data-v1';
  var UI_KEY = 'asw-ops-ui-v1';
  var UNKNOWN = 'Unknown, needs Mike';
  var D = null;
  var serverMode = false;
  // Shift Desk online: Supabase. Only the public key lives in js/config.js; row level security keeps data to signed in members.
  var CLOUD = window.SHIFT_DESK_CLOUD && window.SHIFT_DESK_CLOUD.url && window.SHIFT_DESK_CLOUD.key ? window.SHIFT_DESK_CLOUD : null;
  var cloudMode = false, SESS_KEY = 'shiftdesk-session-v1';
  var saveTimer = null, pollTimer = null, stats = { saves: 0, pushes: 0, last: null, merges: 0 };
  var ui = loadUI();

  var PAGES = [
    { id: 'today', name: 'Today' }, { id: 'videos', name: 'Video ideas' }, { id: 'lamps', name: 'Lamps' }, { id: 'money', name: 'Money' },
    { id: 'parts', name: 'Parts & Filament' }, { id: 'restock', name: 'Restock' }, { id: 'orders', name: 'Orders' },
    { id: 'content', name: 'Content Today' }, { id: 'ideas', name: 'Ideas' }, { id: 'chat', name: 'Chat with Grok' },
    { id: 'links', name: 'My Accounts' }, { id: 'settings', name: 'Settings' },
    { id: 'pulse', name: 'The Pulse' }, { id: 'waiting', name: 'Waiting on' }, { id: 'recaps', name: 'Recaps' }, { id: 'vault', name: 'Logins' }, { id: 'creators', name: 'Creators' },
    { id: 'profit', name: 'Profit per product' }, { id: 'time', name: 'Time check' }, { id: 'printers', name: 'Print queue' }, { id: 'howto', name: 'How we run it' }
  ];
  // Six sections in the menu. Every feature lives as a tab inside one of them.
  var SECTIONS = [
    { id: 's-today', name: 'Today', icon: 'today', tabs: [['today', 'Today'], ['videos', 'Video ideas'], ['waiting', 'Waiting on'], ['recaps', 'Recaps'], ['chat', 'Chat with Grok']] },
    { id: 's-om', name: 'Orders and Money', icon: 'money', tabs: [['pulse', 'The Pulse'], ['orders', 'Orders'], ['money', 'Money'], ['profit', 'Profit per product'], ['time', 'Time check']] },
    { id: 's-products', name: 'Products', icon: 'parts', tabs: [['lamps', 'Lamps'], ['printers', 'Print queue'], ['parts', 'Parts & Filament'], ['restock', 'Restock'], ['ideas', 'Ideas']] },
    { id: 's-content', name: 'Content', icon: 'content', tabs: [['content', 'Content'], ['creators', 'Creators']] },
    { id: 's-accounts', name: 'Accounts', icon: 'links', tabs: [['links', 'My Accounts'], ['vault', 'Logins']] },
    { id: 's-settings', name: 'Settings', icon: 'settings', tabs: [['settings', 'Settings'], ['howto', 'How we run it']] }
  ];
  function sectionOf(page) { for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].tabs.some(function (t) { return t[0] === page; })) return SECTIONS[i]; return SECTIONS[0]; }
  function secHref(sc) { var last = ui.lastTab && ui.lastTab[sc.id]; return '#' + (last && sc.tabs.some(function (t) { return t[0] === last; }) ? last : sc.tabs[0][0]); }
  function secBadge(sc) { return sc.tabs.reduce(function (a, t) { return a + badgeFor(t[0]); }, 0); }
  function tabsHTML(page) {
    var sc = sectionOf(page); if (sc.tabs.length < 2) return '';
    return '<nav class="tabs" id="tabs" aria-label="' + esc(sc.name) + '">' + sc.tabs.map(function (t) { var n = badgeFor(t[0]); return '<a href="#' + t[0] + '" class="tab' + (t[0] === page ? ' active' : '') + '">' + esc(t[1]) + (n ? '<span class="tab-n">' + n + '</span>' : '') + '</a>'; }).join('') + '</nav>';
  }
  var AD_PLATFORMS = ['Etsy Ads', 'Meta (Facebook and Instagram)', 'TikTok', 'Pinterest', 'Google', 'Other'];
  var TIMELINE = [['printed', 'Printed'], ['assembled', 'Assembled'], ['photographed', 'Photographed'], ['listed', 'Listed'], ['sold', 'Sold']];
  // Owner pages (the ones you manage from), not the public shop pages. Each one is editable on the My Accounts page.
  var DEFAULT_LINKS = [
    { id: 'etsy', name: 'Etsy Shop Manager', url: 'https://www.etsy.com/your/shops/me/dashboard', note: 'Listings, orders, stats' },
    { id: 'shopify', name: 'Shopify admin', url: 'https://admin.shopify.com/store/dmy48x-qt', note: 'aftershiftworks.com store' },
    { id: 'tiktok', name: 'TikTok Studio', url: 'https://www.tiktok.com/tiktokstudio', note: 'Posts, drafts, analytics' },
    { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/', note: 'Signed in, tap your profile. Insights live in Meta Business Suite.' },
    { id: 'youtube', name: 'YouTube Studio', url: 'https://studio.youtube.com/', note: 'Shorts, comments, analytics' },
    { id: 'pinterest', name: 'Pinterest business hub', url: 'https://www.pinterest.com/business/hub/', note: 'Pins and analytics' },
    { id: 'meta', name: 'Meta Business Suite', url: 'https://business.facebook.com/latest/home', note: 'Facebook Page and Instagram inbox' },
    { id: 'pirateship', name: 'Pirate Ship', url: 'https://ship.pirateship.com/', note: 'Labels and rates' },
    { id: 'supabase', name: 'Supabase dashboard', url: 'https://supabase.com/dashboard/project/vunmrgqzrwjmmhuglygk', note: 'Shift Desk data and logins' }
  ];
  var ORDER_COLS = [
    { id: 'printing', name: 'Needs printing or building', short: 'Printing' }, { id: 'reserved', name: 'Unit reserved, ready to pack', short: 'Reserved' },
    { id: 'packed', name: 'Packed and weighed, needs label', short: 'Packed' }, { id: 'labeled', name: 'Label made, not shipped yet', short: 'Label made' },
    { id: 'shipped', name: 'Handed to carrier', short: 'Handed over' }
  ];
  var CARRIERS = ['UPS Ground', 'UPS Ground Saver', 'USPS Ground Advantage', 'USPS Priority', 'Local handoff', 'Other'];
  function colIndex(st) { for (var i = 0; i < ORDER_COLS.length; i++) if (ORDER_COLS[i].id === st) return i; return 0; }
  var PACKED_AT = 2;
  var GROUPS = [
    { id: 'filament', name: 'Filament' }, { id: 'lamp', name: 'Lamp parts' },
    { id: 'hardware', name: 'Hardware' }, { id: 'shipping', name: 'Shipping and packing' }
  ];

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v) { if (v === '' || v === null || v === undefined) return null; var n = parseFloat(String(v).replace(/[$,]/g, '')); return isFinite(n) ? n : null; }
  function money(v) { if (!isNum(v)) return '<span class="unknown">' + UNKNOWN + '</span>'; var s = Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (v < 0 ? '-$' : '$') + s; }
  function fmtQty(v) { if (!isNum(v)) return null; return (Math.round(v * 100) / 100).toString(); }
  function unk(v) { return (v === null || v === undefined || v === '') ? '<span class="unknown">' + UNKNOWN + '</span>' : esc(v); }
  function estTag(e) { return e ? '<span class="tag est" title="Estimate. Not confirmed by a real print, weigh in or receipt.">EST</span>' : ''; }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowStamp() { return new Date().toISOString(); }
  function niceTime(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return esc(iso);
    return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function niceDate(s) { if (!s) return ''; var p = s.split('-'); if (p.length !== 3) return esc(s); var d = new Date(+p[0], +p[1] - 1, +p[2]); return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }); }
  function niceDT(iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return esc(iso); try { return d.toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' CT'; } catch (e) { return d.toLocaleString(); } }
  function untilText(iso) {
    var ms = new Date(iso) - new Date(); if (isNaN(ms)) return '';
    var past = ms < 0; ms = Math.abs(ms);
    var h = Math.floor(ms / 3600000), d = Math.floor(h / 24), m = Math.floor((ms % 3600000) / 60000);
    var t = d >= 1 ? d + (d > 1 ? ' days ' : ' day ') + (h % 24) + ' h' : h + ' h ' + m + ' min';
    return past ? t + ' ago' : 'in ' + t;
  }
  function unitPassed(u) { return !!(u && u.checks && u.checks.length >= 5 && u.checks.slice(0, 5).every(function (c) { return c && c.by === 'Mike'; })); }
  function unitById(id) { for (var i = 0; i < D.units.length; i++) if (D.units[i].id.toUpperCase() === String(id || '').toUpperCase()) return D.units[i]; return null; }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function loadUI() { try { return JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch (e) { return {}; } }
  function saveUI() { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) {} }
  function isOpen(k) { return !!(ui.open && ui.open[k]); }
  function setOpen(k, v) { ui.open = ui.open || {}; if (v) ui.open[k] = 1; else delete ui.open[k]; saveUI(); }
  function item(id) { for (var i = 0; i < D.inventory.length; i++) if (D.inventory[i].id === id) return D.inventory[i]; return null; }
  function lampById(id) { for (var i = 0; i < D.lamps.length; i++) if (D.lamps[i].id === id) return D.lamps[i]; return null; }
  function who() { return ui.user || 'Mike'; }
  // Whose list is on screen. Sections carry an owner (Mike, Emma or Both). A section with no owner is Mike's.
  function secOwner(sid) { var s = ((D && D.today && D.today.sections) || []).filter(function (x) { return x.id === sid; })[0]; return (s && s.owner) || 'Mike'; }
  function viewFor() { var v = ui.todayFor || who(); return (v === 'Mike' || v === 'Emma') ? v : 'all'; }
  function inView(t) { var v = viewFor(); if (v === 'all') return true; var o = secOwner(t.sectionId); return o === 'Both' || o === v; }
  function viewTasks() { return D.today.tasks.filter(inView); }
  function copyText(text) {
    function fallback() { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(fallback); else fallback();
    toast('Copied');
  }

  /* ---------- storage ---------- */
  function seed() { return clone(window.ASW_SEED || { schema: 1 }); }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function normalize(d) {
    var s = seed();
    d = d || {};
    ['meta', 'settings', 'today', 'money', 'restock', 'content', 'chat', 'batch', 'packing'].forEach(function (k) { if (!isObj(d[k])) d[k] = s[k] || {}; });
    ['lamps', 'inventory', 'builds', 'orders', 'ideas', 'sources', 'packUsage', 'units'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = s[k] || []; });
    d.today.tasks = d.today.tasks || []; d.today.sections = d.today.sections || []; d.today.top3 = d.today.top3 || [];
    d.money.entries = d.money.entries || []; d.money.categories = d.money.categories || (s.money && s.money.categories) || [];
    d.money.calc = d.money.calc || (s.money && s.money.calc) || {};
    d.restock.deals = d.restock.deals || [];
    if (!d.restock.resupply && s.restock) d.restock.resupply = s.restock.resupply;
    d.content.steps = d.content.steps || []; d.content.sections = d.content.sections || [];
    d.chat.messages = d.chat.messages || []; d.chat.toGrok = d.chat.toGrok || []; d.chat.fromGrok = d.chat.fromGrok || [];
    d.meta.rev = d.meta.rev || 0;
    if (d.settings.twoBoxLive === undefined) d.settings.twoBoxLive = false;
    if (!Array.isArray(d.links)) d.links = (s.links && s.links.length ? s.links : DEFAULT_LINKS).map(function (x) { return Object.assign({}, x); });
    if (!isObj(d.dayLog)) d.dayLog = {};
    if (!Array.isArray(d.waiting)) d.waiting = [];
    if (!Array.isArray(d.problems)) d.problems = [];
    if (!Array.isArray(d.timeLog)) d.timeLog = [];
    if (!Array.isArray(d.printers) || !d.printers.length) d.printers = [{ id: 'cc2', name: 'Centauri Carbon 2' }, { id: 'u1', name: 'Snapmaker U1' }];
    if (!Array.isArray(d.printQueue)) d.printQueue = [];
    if (!Array.isArray(d.howto) || !d.howto.length) d.howto = DEFAULT_HOWTO.map(function (x) { return { id: x.id, job: x.job, when: x.when, steps: x.steps.slice() }; });
    if (d.content && !Array.isArray(d.content.captions)) d.content.captions = [];
    if (!d.settings.followDays) d.settings.followDays = 3;
    if (!Array.isArray(d.recaps)) d.recaps = [];
    if (!Array.isArray(d.reminders)) d.reminders = [];
    if (!Array.isArray(d.creators)) d.creators = [];
    if (d.videoIdeas !== undefined && !isObj(d.videoIdeas)) d.videoIdeas = null;
    if (d.vault !== undefined && !isObj(d.vault)) d.vault = null;
    if (d.money.goalBy === undefined) d.money.goalBy = null;
    d.lamps.forEach(function (L) { if (!L.type) L.type = 'Lamp'; });
    d.units.forEach(function (u) { if (!u.productId) u.productId = u.lampId; if (!isObj(u.timeline)) u.timeline = {}; });
    if (!Array.isArray(d.content.doneLog)) d.content.doneLog = [];
    if (d.money.goal === undefined) d.money.goal = null;
    if (!d.settings.dispatchDays) d.settings.dispatchDays = 3;
    d.orders.forEach(function (o) {
      if (o.status === 'packing') o.status = 'reserved';
      else if (o.status === 'shipping') o.status = 'packed';
      if (o.tracking && !o.tracking1) { o.tracking1 = o.tracking; delete o.tracking; }
    });
    d.schema = 1;
    absorbGrokReplies(d);
    return d;
  }
  function strHash(s) { var h = 0; for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return (h >>> 0).toString(36); }
  function absorbGrokReplies(d) {
    if (!d.chat.fromGrok.length) return false;
    d.chat.fromGrok.forEach(function (r) {
      // Same id on every device, so two devices absorbing the same reply never make a copy.
      var rid = r.id || ('g-' + strHash((r.replyTo || '') + '|' + (r.time || '') + '|' + (r.text || '')));
      if (!d.chat.messages.some(function (m) { return m.id === rid; })) d.chat.messages.push({ id: rid, author: 'grok', time: r.time || nowStamp(), text: r.text || '', replyTo: r.replyTo || null });
      if (r.replyTo) d.chat.toGrok = d.chat.toGrok.filter(function (x) { return x !== r.replyTo; });
      if (r.clearInbox) d.chat.toGrok = [];
    });
    d.chat.fromGrok = [];
    return true;
  }
  function loadLocal() { try { var raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) {} return null; }
  function storeLocal() { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('Could not save in this browser. Export a backup now.'); } }
  function save() {
    stats.saves++;
    D.meta.rev = (D.meta.rev || 0) + 1;
    D.meta.ver = uid('v');            // unique id for every write, even if two devices reach the same rev number
    D.meta.updatedAt = nowStamp();
    D.meta.updatedBy = who();
    storeLocal();
    if (serverMode) schedulePush();
    renderSideFoot();
  }

  /* ---------- three way merge (base = last copy both sides agreed on) ---------- */
  function allIds(a) { return Array.isArray(a) && a.every(function (x) { return isObj(x) && typeof x.id === 'string'; }); }
  function byId(a) { var m = {}; a.forEach(function (x) { m[x.id] = x; }); return m; }
  function merge3(b, m, t) {
    if (same(m, t)) return clone(m);
    if (same(b, m)) return clone(t);
    if (same(b, t)) return clone(m);
    if (isObj(m) && isObj(t)) {
      var bo = isObj(b) ? b : {}, out = {}, keys = {};
      Object.keys(m).concat(Object.keys(t)).forEach(function (k) { keys[k] = 1; });
      Object.keys(keys).forEach(function (k) {
        var inM = m.hasOwnProperty(k), inT = t.hasOwnProperty(k), inB = bo.hasOwnProperty(k);
        if (inM && inT) out[k] = merge3(bo[k], m[k], t[k]);
        else if (inM) { if (!inB || !same(bo[k], m[k])) out[k] = clone(m[k]); }
        else if (!inB || !same(bo[k], t[k])) out[k] = clone(t[k]);
      });
      return out;
    }
    if (Array.isArray(m) && Array.isArray(t) && (m.length || t.length) && allIds(m) && allIds(t)) {
      var ba = allIds(b) ? b : [], bm = byId(ba), mm = byId(m), tm = byId(t), res = [];
      t.forEach(function (te) {
        if (mm[te.id]) res.push(merge3(bm[te.id], mm[te.id], te));
        else if (!(bm[te.id] && same(bm[te.id], te))) res.push(clone(te)); // keep unless I deleted it and they never touched it
      });
      m.forEach(function (me, i) {
        if (tm[me.id]) return;
        if (bm[me.id] && same(bm[me.id], me)) return;                      // they deleted it and I never touched it
        var pos = -1;
        if (i > 0) for (var j = 0; j < res.length; j++) if (res[j].id === m[i - 1].id) pos = j;
        if (pos >= 0) res.splice(pos + 1, 0, clone(me)); else if (i === 0) res.unshift(clone(me)); else res.push(clone(me));
      });
      return res;
    }
    // Steps inside a task have no id. Line them up by position when both sides still have the same steps, so two people ticking different steps both keep their tick.
    if (Array.isArray(m) && Array.isArray(t) && m.length && m.length === t.length && m.every(isObj) && t.every(isObj) &&
        m.every(function (x, i) { return typeof x.text === 'string' && x.text === t[i].text; })) {
      var bs = Array.isArray(b) && b.length === m.length ? b : [];
      return m.map(function (me, i) { return merge3(bs[i], me, t[i]); });
    }
    return clone(m);   // both changed the same plain value: the newest action on this device wins
  }
  function fixChatAfterMerge(b, m, t, out) {
    // toGrok is a plain list, so rebuild it: anything either side is waiting on, minus what has a Grok reply.
    var bq = (b && b.chat && b.chat.toGrok) || [], mq = (m.chat && m.chat.toGrok) || [], tq = (t.chat && t.chat.toGrok) || [];
    var removed = {}; bq.forEach(function (id) { if (mq.indexOf(id) < 0 || tq.indexOf(id) < 0) removed[id] = 1; });
    var answered = {}; out.chat.messages.forEach(function (x) { if (x.author === 'grok' && x.replyTo) answered[x.replyTo] = 1; });
    var exists = {}; out.chat.messages.forEach(function (x) { exists[x.id] = 1; });
    var q = [];
    mq.concat(tq).forEach(function (id) { if (q.indexOf(id) < 0 && exists[id] && !answered[id] && !removed[id]) q.push(id); });
    out.chat.toGrok = q;
    out.chat.messages.sort(function (x, y) { return String(x.time).localeCompare(String(y.time)); });
  }

  /* ---------- disk sync (Start Shift Desk.bat) ---------- */
  var base = null, baseTag = null, pushing = false, pushAgain = false, booted = false, pendingRender = false, formDirty = false, syncState = '';
  function markBase(data, tag) {
    base = data ? clone(data) : null; baseTag = tag;
    try { localStorage.setItem(KEY + '-base', JSON.stringify({ tag: tag, data: base })); } catch (e) {}
  }
  function loadBase() { try { var b = JSON.parse(localStorage.getItem(KEY + '-base')); return b && b.tag ? b : null; } catch (e) { return null; } }
  function readTag(x) { var t = x.getResponseHeader('ETag') || ''; return t.replace(/"/g, '') || null; }
  function schedulePush() { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveTimer = null; pushServer(); }, 300); }
  function setSync(s) { syncState = s; var el = $('#modeStrip'); if (el) el.outerHTML = modeStripHTML(); }
  function pushServer() {
    if (pushing) { pushAgain = true; return; }
    pushing = true;
    var body = JSON.stringify(D, null, 1), sent = JSON.parse(body);
    stats.pushes++;
    sendPut(body, function (status, tag, theirs, text) {
      pushing = false; stats.last = status;
      if (status === 200) { markBase(sent, tag); if (syncState !== 'ok') setSync('ok'); }
      else if (status === 409) mergeIn(theirs, tag || 'none');
      else if (status === 0) { if (syncState !== 'lost') { setSync('lost'); toast(cloudMode ? 'No connection. Saved on this device, it syncs when you are back online.' : 'Lost the local server. Data is still saved in this browser.'); } }
      else if (status === 401) { needLogin(); }
      else { setSync('error'); toast('Save failed (' + status + '). ' + String(text || '').slice(0, 140) + ' Your data is still on this device.'); }
      if (pushAgain && status !== 401) { pushAgain = false; pushServer(); }
    });
  }
  function sendPut(body, done) {
    if (cloudMode) return cloudPut(body, done);
    var x = new XMLHttpRequest();
    x.open('PUT', '/api/data'); x.setRequestHeader('Content-Type', 'application/json'); x.setRequestHeader('If-Match', '"' + (baseTag || 'none') + '"');
    x.onload = function () {
      var theirs = null; if (x.status === 409) { try { theirs = x.responseText ? JSON.parse(x.responseText) : null; } catch (e) {} }
      done(x.status, readTag(x), theirs, x.responseText);
    };
    x.onerror = function () { done(0, null, null, ''); };
    x.send(body);
  }

  /* ---------- Shift Desk online (Supabase Auth + one row with a version number) ---------- */
  function loadSess() { try { return JSON.parse(localStorage.getItem(SESS_KEY)); } catch (e) { return null; } }
  function saveSess(x) { try { if (x) localStorage.setItem(SESS_KEY, JSON.stringify(x)); else localStorage.removeItem(SESS_KEY); } catch (e) {} }
  function sessFrom(j) { return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: j.user && j.user.email }; }
  function cloudXHR(method, path, body, token, cb) {
    var x = new XMLHttpRequest();
    x.open(method, CLOUD.url + path);
    x.setRequestHeader('apikey', CLOUD.key);
    if (token) x.setRequestHeader('Authorization', 'Bearer ' + token);
    if (body !== null && body !== undefined) x.setRequestHeader('Content-Type', 'application/json');
    x.timeout = 20000;
    x.onload = function () { var j = null; try { j = x.responseText ? JSON.parse(x.responseText) : null; } catch (e) {} cb(x.status, j, x.responseText); };
    x.onerror = x.ontimeout = function () { cb(0, null, ''); };
    x.send(body === null || body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body)));
  }
  function withToken(cb) {
    var se = loadSess(); if (!se || !se.refresh_token) return cb(null);
    if (se.access_token && se.expires_at * 1000 - Date.now() > 60000) return cb(se.access_token);
    cloudXHR('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: se.refresh_token }, null, function (st, j) {
      if (st === 200 && j && j.access_token) { var n = sessFrom(j); n.email = n.email || se.email; saveSess(n); cb(n.access_token); }
      else if (st === 0) cb(se.access_token || null, true);
      else { saveSess(null); cb(null); }
    });
  }
  function cloudFetch(cb) {
    withToken(function (tok, offline) {
      if (!tok) return cb(null, 401, null);
      if (offline) return cb(null, 0, null);
      cloudXHR('GET', '/rest/v1/app_doc?id=eq.main&select=doc,version', null, tok, function (st, j) {
        if (st === 200 && Array.isArray(j)) { if (!j.length) return cb(null, 403, null); return cb(j[0].doc, 200, String(j[0].version)); }
        cb(null, st === 401 ? 401 : st, null);
      });
    });
  }
  function cloudPut(body, done) {
    withToken(function (tok, offline) {
      if (!tok) return done(401, null, null, '');
      if (offline) return done(0, null, null, '');
      var payload = '{"p_if_version":' + (parseInt(baseTag, 10) || 0) + ',"p_doc":' + body + '}';
      cloudXHR('POST', '/rest/v1/rpc/save_doc', payload, tok, function (st, j, text) {
        if (st === 200 && j && j.ok === true) return done(200, String(j.version), null, '');
        if (st === 200 && j && j.ok === false) return done(409, String(j.version), j.doc, '');
        done(st, null, null, (j && j.message) || text);
      });
    });
  }
  function needLogin(msg) {
    cloudMode = true; serverMode = false; clearInterval(pollTimer);
    document.body.classList.add('login-mode');
    var se = loadSess();
    $('#page').innerHTML = '<div class="login-wrap"><img class="login-logo" src="assets/logo-tagline-600.png" alt="AfterShift Works"><h1>Shift Desk</h1><p class="sub">Private. Mike and Emma only. Sign in to open it.</p>' +
      (msg ? '<div class="banner" id="loginMsg">' + esc(msg) + '</div>' : '') +
      '<form data-form="login" id="loginForm" class="card" autocomplete="on"><label class="f"><span>Email</span><input class="in" type="email" name="email" autocomplete="username" required value="' + esc((se && se.email) || ui.lastEmail || '') + '"></label>' +
      '<label class="f"><span>Password</span><input class="in" type="password" name="password" autocomplete="current-password" required></label>' +
      '<div class="btn-row"><button class="btn primary" type="submit">Sign in</button></div><p class="small muted">No sign up here. Accounts are made by Mike. Forgot the password? Ask Mike to reset it in Supabase.</p></form></div>';
    $('#topTitle').textContent = 'Shift Desk'; document.title = 'Sign in | Shift Desk';
  }
  function doLogin(email, password) {
    var btn = $('#loginForm button[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }
    cloudXHR('POST', '/auth/v1/token?grant_type=password', { email: email, password: password }, null, function (st, j) {
      if (st === 200 && j && j.access_token) { saveSess(sessFrom(j)); ui.lastEmail = email; saveUI(); location.reload(); return; }
      needLogin(st === 0 ? 'No connection. Try again when you are online.' : 'That email and password did not work.');
    });
  }
  function signOut() {
    var se = loadSess();
    if (se && se.access_token) cloudXHR('POST', '/auth/v1/logout', {}, se.access_token, function () {});
    saveSess(null);
    try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '-base'); localStorage.removeItem(KEY + '-preimport'); } catch (e) {}
    setTimeout(function () { location.reload(); }, 300);
  }
  function fetchServer(cb) {
    if (cloudMode) return cloudFetch(cb);
    var x = new XMLHttpRequest();
    x.open('GET', '/api/data?t=' + Date.now());
    x.onload = function () {
      var tag = readTag(x);
      if (x.status === 200) { try { cb(JSON.parse(x.responseText), 200, tag); return; } catch (e) {} }
      cb(null, x.status, tag);
    };
    x.onerror = function () { cb(null, 0, null); };
    x.send();
  }
  // Someone else (the other device, or Grok) wrote the file. Merge their copy with ours item by item.
  function mergeIn(theirs, tag) {
    if (!theirs || !theirs.meta) { markBase(null, 'none'); schedulePush(); return; }
    var replies = theirs.chat && theirs.chat.fromGrok && theirs.chat.fromGrok.length;
    var b = base || {};
    stats.merges++;
    var merged = merge3(b, D, theirs);
    if (merged.chat && merged.chat.messages) fixChatAfterMerge(base, D, theirs, merged);
    var mineAdded = !same(merged, theirs);
    markBase(theirs, tag);
    D = normalize(merged);
    if (mineAdded || replies) save(); else storeLocal();
    if (booted) refreshView(replies ? 'New reply from Grok' : (mineAdded ? 'Merged with changes from another device or Grok' : ''));
  }
  function pollOnce() {
    if (!serverMode || pushing || saveTimer) return;
    fetchServer(function (disk, status, tag) {
      if (pushing || saveTimer) return;
      if (status === 0) { if (syncState !== 'lost') setSync('lost'); return; }
      if (status === 401) { needLogin('Signed out. Sign in again.'); return; }
      if (status === 403 || (status !== 200 && status !== 204)) return;
      if (syncState === 'lost') { setSync('ok'); if (!same(D, base)) schedulePush(); }
      if (status === 204) { if (baseTag !== 'none') { markBase(null, 'none'); schedulePush(); } return; }
      if (!disk || tag === baseTag) return;
      mergeIn(disk, tag);
    });
  }
  function startPolling() {
    clearInterval(pollTimer);
    pollTimer = setInterval(function () { if (!document.hidden) pollOnce(); }, 8000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) pollOnce(); });
    window.addEventListener('focus', pollOnce);
  }
  // Never wipe a half typed form: if you are typing, hold the new data until you finish.
  function editingNow() {
    var a = document.activeElement;
    return formDirty || !!(a && a.closest && a.closest('#page') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function refreshView(msg) {
    if (editingNow()) { pendingRender = true; showNewerBar(true); if (msg) toast(msg + '. Shows when you finish typing.'); return; }
    render(true); if (msg) toast(msg);
  }
  function showNewerBar(on) { var b = $('#newerBar'); if (b) b.hidden = !on; }
  document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('form') && e.target.closest('#page')) formDirty = true; });
  document.addEventListener('focusout', function () { setTimeout(function () { if (pendingRender && !editingNow()) render(true); }, 50); });

  function wantCloud() { return !!CLOUD && (location.protocol === 'https:' || ui.cloud === true); }
  function bootCloud() {
    cloudMode = true; KEY = 'shiftdesk-cloud-data-v1';
    if (!loadSess()) { needLogin(); return; }
    fetchServer(function (disk, status, tag) {
      if (status === 401) { needLogin(); return; }
      if (status === 403) { needLogin('This account is signed in but is not on the Shift Desk list. Ask Mike to add it.'); saveSess(null); return; }
      var local = loadLocal(), lb = loadBase();
      if (status === 200 && disk && disk.meta) {
        serverMode = true;
        var replies = disk.chat && disk.chat.fromGrok && disk.chat.fromGrok.length;
        if (local && lb && lb.data && !same(local, lb.data)) { base = lb.data; baseTag = lb.tag; D = normalize(local); if (lb.tag === tag) schedulePush(); else mergeIn(disk, tag); }
        else { markBase(disk, tag); D = normalize(disk); if (replies) save(); else storeLocal(); }
        setSync('ok');
      } else if (local) {
        // Offline: open the copy saved on this device. Changes sync when the connection is back.
        serverMode = true; if (lb) { base = lb.data; baseTag = lb.tag; } D = normalize(local); syncState = 'lost';
      } else {
        $('#page').innerHTML = '<div class="login-wrap"><h1>Shift Desk</h1><div class="banner">No connection, and nothing is saved on this device yet. Open it once while online.</div><button class="btn" onclick="location.reload()">Try again</button></div>';
        return;
      }
      startPolling();
      finishBoot();
    });
  }
  function boot() {
    if (wantCloud()) { bootCloud(); return; }
    var isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    if (isHttp) {
      fetchServer(function (disk, status, tag) {
        if (status === 200 && disk && disk.meta) {
          serverMode = true;
          var local = loadLocal(), lb = loadBase();
          var replies = disk.chat && disk.chat.fromGrok && disk.chat.fromGrok.length;
          if (local && lb && lb.data && !same(local, lb.data)) {
            // This browser has changes the disk never got (server closed, or offline). Merge, do not overwrite.
            base = lb.data; baseTag = lb.tag; D = normalize(local);
            if (lb.tag === tag) { schedulePush(); } else mergeIn(disk, tag);
          } else {
            markBase(disk, tag); D = normalize(disk);
            if (replies) save(); else storeLocal();
          }
          startPolling();
        } else if (status === 204) {
          serverMode = true; markBase(null, 'none'); D = normalize(loadLocal() || seed()); save(); startPolling();
        } else {
          D = normalize(loadLocal() || seed());
        }
        finishBoot();
      });
    } else {
      var local = loadLocal();
      D = normalize(local || seed());
      if (!local) save();
      finishBoot();
    }
  }
  function finishBoot() {
    if (!ui.textSize && D.settings.textSize) ui.textSize = D.settings.textSize;
    if (!ui.theme && D.settings.theme) ui.theme = D.settings.theme;
    if (!ui.user) ui.user = 'Mike';
    saveUI();
    if (cloudMode) withToken(function (tok) {
      if (!tok) return;
      cloudXHR('GET', '/rest/v1/app_members?select=user_id,display_name', null, tok, function (st, j) {
        var row = st === 200 && Array.isArray(j) && j.length === 1 ? j[0] : null;
        var nm = row && row.display_name;
        if (nm !== 'Mike' && nm !== 'Emma') return;
        // A different login on this device starts fresh: it gets its own name and its own list, even if someone picked a name here before.
        var switched = !!(row.user_id && ui.accountId && ui.accountId !== row.user_id);
        // Devices set up before this change have no saved login id. Emma has her own login now, so her first open shows her list.
        if (row.user_id && !ui.accountId && nm === 'Emma') switched = true;
        if (row.user_id) ui.accountId = row.user_id;
        if (switched) { ui.userChosen = false; ui.todayFor = ''; }
        if (!ui.userChosen && ui.user !== nm) ui.user = nm;
        saveUI(); if (booted) rerender();
      });
    });
    applyLook();
    if (!location.hash) location.hash = '#today';
    render();
    booted = true;
    bootPushSW();
    window.addEventListener('hashchange', function () { document.body.classList.remove('menu-open'); render(); window.scrollTo(0, 0); });
    if (!serverMode && !cloudMode) probeLocalServer();
  }
  // In the double click copy, see if the shared copy is running on this PC so the banner can point to it.
  function probeLocalServer() {
    var img = new Image();
    img.onload = function () { ui.serverUp = true; var el = $('#modeStrip'); if (el) el.outerHTML = modeStripHTML(); };
    img.onerror = function () { ui.serverUp = false; };
    img.src = 'http://localhost:8765/assets/apple-touch-icon.png?t=' + Date.now();
  }

  /* ---------- look and nav ---------- */
  function applyLook() {
    document.body.classList.toggle('text-large', ui.textSize === 'large');
    document.body.classList.toggle('theme-dim', ui.theme === 'dim');
  }
  function route() { var h = (location.hash || '#today').slice(1).split('/'); return { page: h[0] || 'today', arg: h[1] }; }
  function badgeFor(id) {
    var n = 0;
    if (id === 'today') n = viewTasks().filter(function (t) { return !t.done; }).length;
    if (id === 'restock') n = lowItems().length;
    if (id === 'orders') n = D.orders.filter(function (o) { return o.status !== 'shipped'; }).length;
    if (id === 'chat') n = D.chat.toGrok.length;
    return n;
  }
  /* ---------- small line icons (inline SVG, stroke follows text colour) ---------- */
  var ICONS = {
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    lamps: '<path d="M8 3h8l3 8H5l3-8z"/><path d="M12 11v7M8 21h8"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9.5v5M17 9.5v5"/>',
    parts: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',
    restock: '<path d="M3 4h2l2.4 11h11L21 8H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
    orders: '<path d="M2 7h11v9H2zM13 10h4l3 3v3h-7"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
    content: '<rect x="3" y="7" width="13" height="11" rx="2"/><path d="M16 11l5-3v9l-5-3"/>',
    ideas: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4V5z"/>',
    links: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4V7z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    out: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.9 2.5-5 .3 1.6 1 2.6 2 3 0-3 0-5.5.5-8z"/>'
  };
  function ic(n, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[n] || '') + '</svg>'; }
  // Next up: the single next thing (first open step of the first open task, top 3 first). Shown on every page.
  function nextUpHTML() {
    if (!D) return '';
    var n = nextStep();
    if (!n) return '<span class="nu-btn nu-none">' + ic('check') + '<span class="nu-label">Next up</span><span class="nu-text">Nothing left today</span></span>';
    return '<button type="button" class="nu-btn" data-act="goNext" data-id="' + esc(n.task.id) + '">' + ic('arrow') + '<span class="nu-label">Next up</span><span class="nu-text">' + esc(n.step ? n.step.text : n.task.title) + '</span></button>';
  }
  function filamentAlertHTML() {
    var low = lowItems().filter(function (it) { return it.group === 'filament'; });
    if (!low.length) return '';
    return '<a class="nu-alert" href="#restock" id="filAlert">Filament low: ' + esc(low.map(function (it) { return it.name; }).slice(0, 2).join(', ')) + (low.length > 2 ? ' and ' + (low.length - 2) + ' more' : '') + '</a>';
  }
  function renderNextUp() {
    var el = $('#nextUp');
    if (!el) { el = document.createElement('div'); el.id = 'nextUp'; el.className = 'next-up'; document.body.appendChild(el); }
    var html = nextUpHTML() + filamentAlertHTML();
    el.innerHTML = html;
    var side = $('#sideNext'); if (side) side.innerHTML = html;
    document.body.classList.add('has-next');
  }
  function renderNav() {
    var r = route();
    var cur0 = sectionOf(r.page); ui.lastTab = ui.lastTab || {}; ui.lastTab[cur0.id] = r.page;
    $('#nav').innerHTML = SECTIONS.map(function (sc) {
      var n = secBadge(sc);
      return '<li><a href="' + secHref(sc) + '" data-sec="' + sc.id + '" class="' + (sc === cur0 ? 'active' : '') + '">' + ic(sc.icon) + '<span class="nl">' + esc(sc.name) + '</span>' + (n ? '<span class="badge">' + n + '</span>' : '') + '</a></li>';
    }).join('');
    var bn = $('#bottomNav');
    var quick = SECTIONS.slice(0, 4);
    if (bn) bn.innerHTML = quick.map(function (sc) {
      var n = secBadge(sc), short = sc.id === 's-om' ? 'Orders' : sc.name;
      return '<a href="' + secHref(sc) + '" data-sec="' + sc.id + '" class="' + (sc === cur0 ? 'active' : '') + '">' + ic(sc.icon) + '<span class="bl">' + esc(short) + '</span>' + (n ? '<span class="dot">' + n + '</span>' : '') + '</a>';
    }).join('') + '<button type="button" data-act="menu" class="' + (quick.indexOf(cur0) < 0 ? 'active' : '') + '">' + ic('more') + '<span class="bl">More</span></button>';
    renderSideFoot();
    var cur = PAGES.filter(function (p) { return p.id === r.page; })[0];
    $('#topTitle').textContent = cur ? cur.name : 'Shift Desk';
    document.title = (cur ? cur.name + ' | ' : '') + 'Shift Desk';
  }
  function renderSideFoot() {
    var f = $('#sideFoot'); if (!f || !D) return;
    f.innerHTML = 'Using as: <b>' + esc(who()) + '</b><br>' + (cloudMode ? 'Shift Desk online' : (serverMode ? 'Saving to disk (data/data.json)' : 'Saving in this browser')) +
      (D.meta.updatedAt ? '<br>Saved ' + niceTime(D.meta.updatedAt) : '') + (D.meta.lastExport ? '<br>Last backup ' + niceTime(D.meta.lastExport) : '<br>No backup yet');
  }
  function modeStripHTML() {
    if (cloudMode) {
      var off = syncState === 'lost', er = syncState === 'error', se = loadSess() || {};
      return '<div class="mode-strip ' + (off || er ? 'warnm' : 'shared') + '" id="modeStrip" role="status"><b>' + (off ? 'Offline.' : (er ? 'Shift Desk online, last save failed.' : 'Shift Desk online.')) + '</b> ' +
        (off ? 'Changes are saved on this device and sync when the connection is back.' : (er ? 'Your changes are still on this device. It tries again on the next change.' : 'Signed in as ' + esc(se.email || '') + '. Mike, Emma and Grok see the same data.')) + '</div>';
    }
    if (serverMode) {
      var bad = syncState === 'lost' || syncState === 'error';
      return '<div class="mode-strip ' + (bad ? 'warnm' : 'shared') + '" id="modeStrip" role="status"><b>' + (bad ? 'Shared copy, not saving to disk right now.' : 'Shared copy on BigLlama.') + '</b> ' +
        (bad ? 'Is the Start Shift Desk window still open? Changes stay in this browser and go to disk when it is back.' : 'Saved in data/data.json. Grok, the PC and phones on this address all see the same data.') + '</div>';
    }
    return '<div class="mode-strip local" id="modeStrip" role="status"><b>Browser only copy.</b> Only this browser sees this data. Grok and your phone cannot. ' + (CLOUD ? '<a href="#settings">Switch to Shift Desk online</a> in Settings. ' : '') +
      (ui.serverUp ? 'The shared copy is running on this PC: <a href="http://localhost:8765/#' + esc(route().page) + '">open the shared copy</a>.' : 'For the shared copy, run Start Shift Desk.bat.') + '</div>';
  }
  // Unsent typing lives only in the text boxes. Keep it across any redraw (sync, Refresh, new reply).
  // Only the two places people type to Grok. Other forms (like quick add filling the order form) redraw on purpose and must not get old values back.
  function typingBoxes() { return [].slice.call(document.querySelectorAll('form[data-form=chatSend] textarea[name=text], #askText, form[data-form=viAsk] textarea[name=text]')); }
  function boxKey(e, i) { var f = e.closest('form'); return (e.id ? '#' + e.id : '') + '|' + (e.getAttribute('name') || '') + '|' + (f ? (f.getAttribute('data-form') || '') + ':' + (f.getAttribute('data-id') || '') : '') + '|' + i; }
  function captureTyping() {
    var out = [], act = document.activeElement;
    typingBoxes().forEach(function (e, i) {
      out.push({ key: boxKey(e, i), value: e.value, focus: e === act, start: e.selectionStart, end: e.selectionEnd });
    });
    return out;
  }
  function restoreTyping(saved) {
    if (!saved || !saved.length) return;
    var boxes = typingBoxes();
    boxes.forEach(function (e, i) {
      var k = boxKey(e, i), hit = saved.filter(function (x) { return x.key === k; })[0];
      if (!hit) return;
      if (e.value !== hit.value) e.value = hit.value;
      if (hit.focus && document.activeElement !== e) { try { e.focus({ preventScroll: true }); if (hit.start !== null && hit.start !== undefined) e.setSelectionRange(hit.start, hit.end); } catch (x) {} }
    });
  }
  function render(keepScroll) {
    var y = window.scrollY, typed = captureTyping(), dirty = formDirty;
    pendingRender = false; showNewerBar(false);
    renderNav();
    var r = route();
    var fn = { today: pageToday, videos: pageVideos, lamps: pageLamps, money: pageMoney, parts: pageParts, restock: pageRestock, orders: pageOrders, content: pageContent, ideas: pageIdeas, chat: pageChat, links: pageLinks, settings: pageSettings, pulse: pagePulse, waiting: pageWaiting, recaps: pageRecaps, vault: pageVault, creators: pageCreators, profit: pageProfit, time: pageTime, printers: pagePrinters, howto: pageHowto }[r.page] || pageToday;
    $('#page').innerHTML = modeStripHTML() + tabsHTML(fn === pageToday ? 'today' : r.page) + fn(r.arg);
    if (r.page === 'money') wireCalc();
    renderNextUp(); renderAsk();
    restoreTyping(typed);
    formDirty = dirty;
    if (r.page === 'chat' && !keepScroll) setTimeout(function () { window.scrollTo(0, document.body.scrollHeight); }, 0);
    if (keepScroll) window.scrollTo(0, y);
  }
  function rerender() { render(true); }
  function head(title, sub, right) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div>' + (right ? '<div>' + right + '</div>' : '') + '</div>';
  }
  function toggleHTML(act, on, label) { return '<button type="button" class="toggle ' + (on ? 'on' : '') + '" data-act="' + act + '" aria-pressed="' + (on ? 'true' : 'false') + '"><span class="knob"></span>' + esc(label) + '</button>'; }

  /* ---------- checklist (Today and Content share this) ---------- */
  function listFor(scope) { return scope === 'today' ? D.today.tasks : D.content.steps; }
  function findTask(scope, id) { var l = listFor(scope); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function taskHTML(scope, t) {
    var key = scope + ':' + t.id, editing = ui.editing === key, open = isOpen(key) || editing;
    var steps = t.steps || [];
    var doneSteps = steps.filter(function (s) { return s.done; }).length;
    var meta = [];
    if (steps.length) meta.push(doneSteps + ' of ' + steps.length + ' steps');
    if (t.done && t.doneAt) meta.push('done ' + niceTime(t.doneAt) + (t.doneBy ? ' by ' + esc(t.doneBy) : ''));
    var detail = '';
    if (editing) detail = taskForm(scope, t);
    else {
      if (t.why && !(scope === 'today' && t.whyLine && t.why.trim() === t.whyLine.trim())) detail += '<p class="muted"><b>Why:</b> ' + esc(t.why) + '</p>';
      if (steps.length) detail += '<ul class="steps">' + steps.map(function (s, i) {
        return '<li class="' + (s.done ? 'sdone' : '') + '"><input type="checkbox" class="cb small" data-act="' + scope + 'Step" data-id="' + esc(t.id) + '" data-i="' + i + '" ' + (s.done ? 'checked' : '') + ' aria-label="Step done"><span>' + linkify(s.text) + (s.pick ? pickHTML(t, i, s.pick) : '') + (s.noteBox ? noteBoxHTML(t, i, s.noteBox) : '') + (scope === 'today' ? linkStatusHTML(s.links) : '') + '</span></li>';
      }).join('') + '</ul>';
      if (t.notes) detail += '<div class="detail-notes">' + linkify(t.notes) + '</div>';
      if (scope === 'today') detail += extraListsHTML(t);
      if (t.copy) detail += '<div class="copybox">' + esc(t.copy) + '</div><button class="btn sm" data-act="copy" data-text="' + esc(t.copy) + '">Copy this text</button>';
      if (t.source) detail += '<div class="source">Source: ' + esc(t.source) + '</div>';
      detail += '<div class="btn-row">' + (scope === 'today' ? '<button class="btn sm" data-act="star" data-id="' + esc(t.id) + '">' + (D.today.top3.indexOf(t.id) >= 0 ? 'Take out of top 3' : 'Put in top 3') + '</button>' : '') +
        '<button class="btn sm" data-act="' + scope + 'Edit" data-id="' + esc(t.id) + '">Edit</button><button class="btn sm danger" data-act="' + scope + 'Delete" data-id="' + esc(t.id) + '">Delete</button></div>';
    }
    return '<li class="task ' + (t.done ? 'done ' : '') + (open ? 'open' : '') + '" id="task-' + esc(t.id) + '"' + ctxAttrs(scope === 'today' ? 'task' : 'content step', t.id, t.title) + '>' +
      '<div class="t-row"><input type="checkbox" class="cb" data-act="' + scope + 'Done" data-id="' + esc(t.id) + '" ' + (t.done ? 'checked' : '') + ' aria-label="Mark done">' +
      '<button class="t-title" data-act="toggle" data-key="' + esc(key) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' + esc(t.title) + '<span class="chev">&#9656;</span>' + (meta.length ? '<span class="t-meta">' + meta.join(' · ') + '</span>' : '') + '</button></div>' +
      (scope === 'today' ? taskWhyHTML(t) + linkStatusHTML(t.links) : '') +
      '<div class="t-detail">' + detail + '</div></li>';
  }
  // Short plain Why line, always visible under the task title (task.whyLine).
  function taskWhyHTML(t) {
    return t.whyLine ? '<div class="t-why"><b>Why:</b> ' + esc(t.whyLine) + '</div>' : '';
  }
  // Make https links in step and notes text tappable (text is escaped first).
  function linkify(text) {
    return esc(text).replace(/https?:\/\/[^\s<]+/g, function (u) {
      var tail = '';
      while (/[.,;:!?)]$/.test(u)) { tail = u.slice(-1) + tail; u = u.slice(0, -1); }
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>' + tail;
    });
  }
  // Free note line on a step (step.noteBox = { text, placeholder }). Saves on blur, shared with everyone.
  function noteBoxHTML(t, i, nb) {
    return '<textarea class="in step-note" data-change="stepNote" data-id="' + esc(t.id) + '" data-i="' + i + '" placeholder="' + esc(nb.placeholder || 'Type here') + '" aria-label="Note">' + esc(nb.text || '') + '</textarea>' +
      (nb.by && nb.text ? '<div class="small muted">Written by ' + esc(nb.by) + (nb.at ? ' · ' + esc(niceTime(nb.at)) : '') + '</div>' : '');
  }
  // Extra collapsed checklists on a task (task.extraLists = [{ id, title, steps: [{ text, done }] }]).
  // Open state is kept per device in ui.fold, and it stays open across redraws.
  function extraListsHTML(t) {
    var lists = t.extraLists; if (!Array.isArray(lists) || !lists.length) return '';
    return lists.map(function (L, li) {
      var key = t.id + ':' + (L.id || li), open = !!(ui.fold && ui.fold[key]);
      var steps = L.steps || [], nd = steps.filter(function (s) { return s.done; }).length;
      return '<details class="mini extra-list" data-fold="' + esc(key) + '"' + (open ? ' open' : '') + '><summary>' + esc(L.title || 'Checklist') + ' <span class="small muted">' + nd + ' of ' + steps.length + '</span></summary>' +
        '<ul class="steps">' + steps.map(function (s, i) {
          return '<li class="' + (s.done ? 'sdone' : '') + '"><input type="checkbox" class="cb small" data-act="extraStep" data-id="' + esc(t.id) + '" data-l="' + li + '" data-i="' + i + '" ' + (s.done ? 'checked' : '') + ' aria-label="Step done"><span>' + linkify(s.text) + '</span></li>';
        }).join('') + '</ul></details>';
    }).join('');
  }
  // Linked status: task.links / step.links = [{ task: id of the other person's task, waiting: 'Waiting on Mike: ...', ready: 'Ready: Mike finished ...' }]
  // It reads the other task's tick, so it flips by itself when that person checks it (8 second poll or Refresh).
  function linkReady(l) {
    var o = findTask('today', l.task); if (!o) return false;
    if (o.done) return true;
    var st = o.steps || [];
    return !!l.allSteps && st.length > 0 && st.every(function (q) { return q.done; });
  }
  function linkStatusHTML(links) {
    if (!Array.isArray(links) || !links.length) return '';
    return '<div class="t-links">' + links.map(function (l) {
      var r = linkReady(l);
      return '<span class="t-link ' + (r ? 'ready' : 'waiting') + '">' + esc(r ? l.ready : l.waiting) + '</span>';
    }).join('') + '</div>';
  }
  function taskForm(scope, t) {
    var secs = scope === 'today' ? D.today.sections : D.content.sections;
    t = t || {};
    return '<form class="task-form" data-form="' + scope + 'Save" data-id="' + esc(t.id || '') + '">' +
      '<label class="f"><span>What needs doing (one short sentence)</span><input class="in" name="title" required value="' + esc(t.title || '') + '"></label>' +
      '<label class="f"><span>Section</span><select class="in" name="sectionId">' + secs.map(function (s) { return '<option value="' + esc(s.id) + '"' + (t.sectionId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f"><span>Steps, one per line</span><textarea class="in" name="steps">' + esc((t.steps || []).map(function (s) { return s.text; }).join('\n')) + '</textarea></label>' +
      '<label class="f"><span>Notes and details</span><textarea class="in" name="notes">' + esc(t.notes || '') + '</textarea></label>' +
      (scope === 'content' ? '<label class="f"><span>Text to copy (script or caption)</span><textarea class="in" name="copy">' + esc(t.copy || '') + '</textarea></label>' : '') +
      '<div class="btn-row"><button class="btn primary" type="submit">Save</button>' + (t.id ? '<button class="btn" type="button" data-act="cancelEdit">Cancel</button>' : '') + '</div></form>';
  }

  /* ---------- 1 Today ---------- */
  function orderedTasks() {
    var order = D.today.top3.map(function (id) { return findTask('today', id); }).filter(function (t) { return t && inView(t); });
    D.today.sections.forEach(function (s) { D.today.tasks.forEach(function (t) { if (t.sectionId === s.id && inView(t) && order.indexOf(t) < 0) order.push(t); }); });
    D.today.tasks.forEach(function (t) { if (inView(t) && order.indexOf(t) < 0) order.push(t); });
    return order;
  }
  function nextStep() {
    var order = orderedTasks();
    for (var i = 0; i < order.length; i++) {
      var t = order[i]; if (t.done) continue;
      var steps = t.steps || [];
      for (var j = 0; j < steps.length; j++) if (!steps[j].done) return { task: t, step: steps[j], i: j };
      return { task: t, step: null };
    }
    return null;
  }
  function batchCard() {
    var b = D.batch; if (!b || !b.drop) return '';
    var ok = D.units.filter(unitPassed);
    var cnt = new Date(b.countDue) > new Date();
    return '<div class="card batch" id="batchCard"><div class="batch-head"><div class="card-k">' + esc(b.name || 'Batch') + '</div><img class="tagline-logo" src="assets/logo-tagline-600.png" alt="AfterShift Works"></div><div class="batch-stats">' +
      '<div class="stat"><div class="k">Checked count</div><div class="v" id="batchCount">' + ok.length + '</div><div class="small muted">' + (ok.map(function (u) { return esc(u.id); }).join(', ') || 'none yet') + '</div></div>' +
      '<div class="stat"><div class="k">Final count due</div><div class="v sm">' + niceDT(b.countDue) + '</div><div class="small ' + (cnt ? 'muted' : 'warn-t') + '">' + untilText(b.countDue) + '</div></div>' +
      '<div class="stat"><div class="k">Drop</div><div class="v sm">' + niceDT(b.drop) + '</div><div class="small muted">' + untilText(b.drop) + '</div></div></div>' +
      '<p class="small muted" style="margin:12px 0 0">' + esc(b.rule || '') + ' Pass checks on each unit on its product page.</p>' + (b.note ? '<p class="small warn-t" id="batchNote" style="margin:6px 0 0">' + esc(b.note) + '</p>' : '') +
      (b.queue && b.queue.length ? '<details class="mini"><summary>Rest of the queue</summary><ul>' + b.queue.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' + (b.source ? '<div class="source">' + esc(b.source) + '</div>' : '') + '</details>' : '') + '</div>';
  }
  // Progress counts steps (a task with no steps counts as one). Milestone lines are in Mike's voice.
  var MILESTONES = [
    { at: 0, text: 'Clock is running. Knock out the first one.' },
    { at: 25, text: 'Good start. A quarter of today is already done.' },
    { at: 50, text: 'Halfway there. Keep it rolling.' },
    { at: 75, text: 'Three quarters done. Almost off the clock.' },
    { at: 100, text: 'All done. Shift is over, nice work.' }
  ];
  function dayProgress() {
    var tot = 0, dn = 0;
    viewTasks().forEach(function (x) { var st = x.steps || []; if (st.length) { tot += st.length; dn += x.done ? st.length : st.filter(function (q) { return q.done; }).length; } else { tot += 1; dn += x.done ? 1 : 0; } });
    var pct = tot ? Math.round(100 * dn / tot) : 0;
    var m = MILESTONES[0]; MILESTONES.forEach(function (x) { if (pct >= x.at) m = x; });
    return { tot: tot, dn: dn, pct: pct, m: m };
  }
  function dayKey(ts) { var d = new Date(ts); return isNaN(d) ? null : d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function logDay() { D.dayLog = D.dayLog || {}; var k = todayISO(); D.dayLog[k] = (D.dayLog[k] || 0) + 1; }
  // Streak: days in a row with at least one step or task ticked, from real ticks only (day log plus done times).
  function streakInfo() {
    var days = {};
    Object.keys(D.dayLog || {}).forEach(function (k) { if (D.dayLog[k] > 0) days[k] = 1; });
    D.today.tasks.forEach(function (x) { if (x.done && x.doneAt) days[dayKey(x.doneAt)] = 1; (x.steps || []).forEach(function (q) { if (q.done && q.doneAt) days[dayKey(q.doneAt)] = 1; }); });
    var d = new Date(), n = 0, today = !!days[todayISO()];
    if (!today) d.setDate(d.getDate() - 1);
    while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return { n: n, today: today, any: Object.keys(days).length > 0 };
  }
  function waitingRows() {
    var rows = [];
    D.orders.forEach(function (o) { if (o.status !== 'shipped') rows.push({ kind: 'Order to ship', what: (o.orderId || 'Order') + (o.items ? ': ' + o.items : ''), since: o.paidAt || (o.created || '').slice(0, 10), auto: true, href: '#orders' }); });
    ((D.restock.resupply || {}).rows || []).forEach(function (x) { if (x.status === 'Ordered') rows.push({ kind: 'Supply ordered', what: x.item || x.name || x.id, since: (x.statusAt || '').slice(0, 10), auto: true, href: '#restock', url: x.url, from: x.where }); });
    (D.waiting || []).forEach(function (w) { rows.push({ id: w.id, kind: w.kind || 'Other', what: w.what, from: w.from, since: w.since, expected: w.expected, done: w.done, doneAt: w.doneAt }); });
    rows.forEach(function (r) { var d = r.since ? parseISO(r.since) : null; r.days = d && !isNaN(d) ? Math.max(0, Math.floor((new Date() - d) / 86400000)) : null; });
    return rows;
  }

  /* ---------- Extras: post ideas, profit per product, time check, print queue, problems, follow ups, how we run it ---------- */
  var DEFAULT_HOWTO = [
    { id: 'h1', job: 'Start the day', when: 'Every day', steps: ['Open Shift Desk, Today tab.', 'Do the Do this now card first. Tap Done, next when it is finished.', 'Check Next up and the low filament alert.'] },
    { id: 'h2', job: 'New order', when: 'When an order comes in', steps: ['Orders and Money, Orders. Paste the order into Quick add, check it, save.', 'Pick the unit it uses so stock stays right.', 'Log the money in on Money with the product picked.'] },
    { id: 'h3', job: 'Pack and ship', when: 'Within 3 business days of payment', steps: ['Orders tab, Next order to pack shows the box, weight and Pirate Ship price.', 'Pack it, weigh it, buy the label in Pirate Ship.', 'Move the order to Label made, then Handed to carrier with the carrier and date.', 'Log the label cost on Money.'] },
    { id: 'h4', job: 'Build and check a unit', when: 'When a print finishes', steps: ['Products, Print queue: tap Done on the print.', 'Assemble it, then run all 5 checks on its product page.', 'Only a unit with all 5 checks counts as ready to sell.'] },
    { id: 'h5', job: 'Restock', when: 'When something shows low', steps: ['Products, Restock. Low items are already on the list with the last price paid.', 'Check the link and price. Nothing buys on its own.', 'When it arrives, update the count on Parts & Filament.'] },
    { id: 'h6', job: 'Post content', when: 'Most days', steps: ['Content tab: film and post the top unfinished step.', 'Today, Post idea from today: copy the caption or save it for Social Media Manager.', 'Every link goes to Shopify.'] },
    { id: 'h7', job: 'Problem with an order', when: 'Broken, late, wrong or a return', steps: ['Orders tab, Returns and problems: log what happened and the order.', 'Write the fix when it is done, then mark it fixed.'] },
    { id: 'h8', job: 'Follow up after delivery', when: 'A few days after it lands', steps: ['Waiting on shows Follow ups to send.', 'Send the buyer a short thank you yourself, asking for a review or a photo if they like it.', 'Tap I sent it.'] },
    { id: 'h9', job: 'End of day', when: 'Every day', steps: ['Log hours on Orders and Money, Time check.', 'Log any money in or out.', 'Leave Grok a note in Chat if something is stuck.'] }
  ];
  function captionDraft() {
    var wins = winsList(), td = todayISO();
    var built = D.units.filter(function (u) { var tl = u.timeline || {}; return ['assembled', 'printed'].some(function (k) { return tl[k] && tl[k].at && dayKey(tl[k].at) === td; }); });
    var names = {}; built.forEach(function (u) { var L = lampById(u.lampId || u.productId); var n = L ? (L.short || L.name) : u.id; names[n] = (names[n] || 0) + 1; });
    var parts = Object.keys(names).map(function (n) { return names[n] + ' ' + n; });
    var big = wins.filter(function (w) { return w.big; });
    var line1 = parts.length ? 'Finished ' + parts.join(' and ') + ' today.' : big.length ? big[big.length - 1].text + ' today.' : wins.length ? 'Knocked out ' + wins.length + ' things in the shop today.' : '';
    if (!line1) return '';
    return line1 + ' I build each one layer by layer on my printers, then assemble and test it in the Dallas area. Link in bio.';
  }
  function postIdeaHTML() {
    var c = captionDraft(), saved = (D.content.captions || []).slice(-5).reverse();
    var h = '<div class="card" id="postIdea"><div class="card-k">' + ic('out') + 'Post idea from today</div>';
    h += c ? '<form data-form="captionSave"><label class="f"><span>Caption draft (change anything)</span><textarea class="in" name="text" rows="3">' + esc(c) + '</textarea></label><div class="btn-row"><button class="btn primary" type="submit">Save for Social Media Manager</button><button class="btn" type="button" data-act="captionCopy">Copy</button></div></form>'
      : '<div class="small muted">Finish a build or a few steps and a caption draft shows up here.</div>';
    if (saved.length) h += '<details class="mini"><summary>Saved captions (' + D.content.captions.length + ')</summary><ul class="small">' + saved.map(function (x) { return '<li>' + esc(x.text) + ' <span class="muted">' + esc(x.date) + ', ' + esc(x.status) + '</span></li>'; }).join('') + '</ul></details>';
    return h + '</div>';
  }
  function chanFee(ch, total) { return ch ? total * (num(ch.pct) || 0) + (num(ch.fixed) || 0) : 0; }
  function pageProfit() {
    var c = D.money.calc, h = head('Profit per product', 'What one sale leaves after parts and filament, box, Pirate Ship, fees and ad spend. EST unless it comes from your log.');
    var dest = (c.destinations || []).filter(function (x) { return x.id === c.defaultDest; })[0] || (c.destinations || [])[0];
    var car = c.defaultCarrier || 'old', carObj = (c.carriers || []).filter(function (x) { return x.id === car; })[0];
    var sup = (c.supplyOptions || []).filter(function (x) { return x.boxes === (carObj ? carObj.boxes : 'old'); })[0] || (c.supplyOptions || [])[0];
    var post = dest && dest.cost ? num(dest.cost[car]) : null, supC = sup ? num(sup.cost) : null;
    var ads = D.money.entries.filter(function (e) { return e.type === 'out' && e.adPlatform; }).reduce(function (a, e) { return a + num(e.amount); }, 0);
    var sales = D.money.entries.filter(function (e) { return e.type === 'in' && /sale/i.test(e.category || ''); }).length;
    var adPer = sales ? ads / sales : 0;
    h += '<div class="banner info">Postage uses ' + esc(dest ? dest.name : 'Unknown') + ' with ' + esc(carObj ? carObj.name : car) + '. Box and supplies: ' + esc(sup ? sup.name : 'Unknown') + '. Ad spend per sale: ' + (sales ? money(adPer) + ' (' + money(ads) + ' over ' + sales + ' sales)' : 'no sales yet, ' + money(ads) + ' spent so far') + '. Change these on Money, Profit per unit.</div>';
    var rows = [];
    (c.lamps || []).forEach(function (L) {
      ['etsy', 'shopify'].forEach(function (chId) {
        var price = L.prices ? L.prices[chId] : null; if (!isNum(price)) return;
        var ch = (c.channels || []).filter(function (x) { return x.id === chId; })[0];
        var sc = c.shipCharged ? c.shipCharged[chId] : null, scEst = false;
        if (!isNum(sc)) { sc = c.shipCharged && isNum(c.shipCharged.etsy) ? c.shipCharged.etsy : 0; scEst = true; }
        var total = price + sc, fee = chanFee(ch, total), parts = num(L.parts) || 0;
        var left = total - parts - (post || 0) - (supC || 0) - fee - adPer;
        rows.push({ L: L, ch: ch ? ch.name : chId, price: price, sc: sc, scEst: scEst, parts: parts, partsEst: L.partsEst, post: post, sup: supC, fee: fee, ad: adPer, left: left });
      });
    });
    rows.sort(function (a, b) { return b.left - a.left; });
    h += rows.length ? '<div class="table-wrap"><table id="profitTable"><thead><tr><th>Product</th><th>Where</th><th class="num">Price + shipping</th><th class="num">Parts and filament</th><th class="num">Pirate Ship</th><th class="num">Box and supplies</th><th class="num">Fees</th><th class="num">Ads per sale</th><th class="num">Left per sale</th></tr></thead><tbody>' + rows.map(function (r) {
      return '<tr><td><b>' + esc(r.L.name) + '</b></td><td>' + esc(r.ch) + '</td><td class="num">' + money(r.price) + ' + ' + money(r.sc) + (r.scEst ? ' <span class="tag est">EST</span>' : '') + '</td><td class="num">' + money(r.parts) + (r.partsEst ? ' <span class="tag est">EST</span>' : '') + '</td><td class="num">' + (isNum(r.post) ? money(r.post) : UNKNOWN) + '</td><td class="num">' + (isNum(r.sup) ? money(r.sup) : UNKNOWN) + '</td><td class="num">' + money(r.fee) + '</td><td class="num">' + money(r.ad) + '</td><td class="num"><b class="' + (r.left >= 0 ? 'pos' : 'neg') + '">' + money(r.left) + '</b></td></tr>'; }).join('') + '</tbody></table></div><p class="small muted">Shipping marked EST is not confirmed for that store, so it uses the Etsy charge. Etsy Offsite Ads would take another 15% of the order. Sorted by what is left, so the top row is the best one to print next.</p>'
      : '<div class="empty">No products with prices yet. Add them on Money, Profit per unit.</div>';
    h += realProfitHTML();
    return h;
  }
  function weekKey(d) { var w = weekStart(d); return w.getFullYear() + '-' + pad(w.getMonth() + 1) + '-' + pad(w.getDate()); }
  function pageTime() {
    var h = head('Time check', 'Hours you put in against money made, week by week.');
    h += '<form data-form="timeSave" class="form-grid card" id="timeForm"><label class="f"><span>Day</span><input class="in" type="date" name="date" value="' + todayISO() + '"></label><label class="f"><span>Hours</span><input class="in" name="hours" inputmode="decimal" required placeholder="1.5"></label><label class="f"><span>On what</span><select class="in" name="what"><option>Printing and building</option><option>Packing and shipping</option><option>Content</option><option>Listings and store</option><option>Other</option></select></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Log hours</button></label></form>';
    var wk = {};
    D.timeLog.forEach(function (t) { var k = weekKey(parseISO(t.date)); wk[k] = wk[k] || { hours: 0, inn: 0, out: 0, by: {} }; wk[k].hours += num(t.hours) || 0; wk[k].by[t.what] = (wk[k].by[t.what] || 0) + (num(t.hours) || 0); });
    D.money.entries.forEach(function (e) { var k = weekKey(parseISO(e.date)); if (!wk[k]) return; var a = num(e.amount) || 0; if (e.type === 'in') wk[k].inn += a; else wk[k].out += a; });
    var keys = Object.keys(wk).sort().reverse();
    h += keys.length ? '<div class="table-wrap"><table id="timeTable"><thead><tr><th>Week of</th><th class="num">Hours</th><th class="num">Money in</th><th class="num">In minus out</th><th class="num">Per hour</th><th>Where the time went</th></tr></thead><tbody>' + keys.map(function (k) { var w = wk[k], net = w.inn - w.out;
      return '<tr><td class="nowrap">' + esc(niceDay(k)) + '</td><td class="num">' + w.hours.toFixed(1) + '</td><td class="num">' + money(w.inn) + '</td><td class="num">' + money(net) + '</td><td class="num"><b>' + (w.hours ? money(net / w.hours) : '') + '</b></td><td class="small">' + Object.keys(w.by).map(function (b) { return esc(b) + ' ' + w.by[b].toFixed(1) + 'h'; }).join(', ') + '</td></tr>'; }).join('') + '</tbody></table></div>'
      : '<div class="empty">No hours logged yet. Log them at the end of the day and this shows what your time is paying.</div>';
    return h;
  }
  function pqLeft(q) { if (!q.startedAt || !isNum(num(q.hours))) return null; return new Date(q.startedAt).getTime() + num(q.hours) * 3600000 - Date.now(); }
  function hrsTxt(ms) { if (ms <= 0) return 'should be done'; var m = Math.round(ms / 60000); return (m >= 60 ? Math.floor(m / 60) + 'h ' : '') + (m % 60) + 'm left'; }
  function pagePrinters() {
    var h = head('Print queue', 'What is on each printer, what is next, and when it is free.');
    h += '<div class="grid2" id="printerCards">' + D.printers.map(function (pr) {
      var on = D.printQueue.filter(function (q) { return q.printerId === pr.id && q.status === 'on'; })[0];
      var next = D.printQueue.filter(function (q) { return q.printerId === pr.id && q.status === 'next'; });
      var left = on ? pqLeft(on) : null, queued = next.reduce(function (a, q) { return a + (num(q.hours) || 0); }, 0);
      var x = '<div class="card printer" id="pr-' + esc(pr.id) + '"><div class="card-k">' + ic('parts') + esc(pr.name) + '</div>';
      x += on ? '<div class="pr-on"><b>' + esc(on.what) + '</b><div class="small muted">' + (left === null ? 'Time unknown' : hrsTxt(left)) + '</div><div class="btn-row"><button class="btn primary" data-act="pqDone" data-id="' + esc(on.id) + '">' + ic('check') + 'Done</button></div></div>' : '<div class="pr-on muted">Free now</div>';
      x += '<div class="small muted" style="margin-top:8px">Free in: ' + (on ? (left === null ? UNKNOWN : hrsTxt(Math.max(0, left))) : 'now') + (queued ? ', then ' + queued.toFixed(1) + 'h queued' : '') + '</div>';
      x += next.length ? '<ol class="pq-next">' + next.map(function (q, i) { return '<li>' + esc(q.what) + ' <span class="small muted">' + (isNum(num(q.hours)) ? num(q.hours) + 'h' : '') + '</span> ' + (i === 0 && !on ? '<button class="btn sm" data-act="pqStart" data-id="' + esc(q.id) + '">Start</button>' : '') + ' <button class="btn sm ghost" data-act="pqDel" data-id="' + esc(q.id) + '">Remove</button></li>'; }).join('') + '</ol>' : '<div class="small muted">Nothing queued.</div>';
      return x + '</div>'; }).join('') + '</div>';
    h += '<form data-form="pqSave" class="form-grid card" id="pqForm"><label class="f"><span>What to print</span><input class="in" name="what" required placeholder="Cactus body, 2 keychain plates"></label><label class="f"><span>Printer</span><select class="in" name="printerId">' + D.printers.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('') + '</select></label><label class="f"><span>Hours (slicer)</span><input class="in" name="hours" inputmode="decimal" placeholder="6.5"></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Add to queue</button></label></form>';
    var done = D.printQueue.filter(function (q) { return q.status === 'done'; }).slice(-10).reverse();
    if (done.length) h += '<details class="mini"><summary>Finished prints</summary><ul class="small">' + done.map(function (q) { var pr = D.printers.filter(function (p) { return p.id === q.printerId; })[0]; return '<li>' + esc(q.what) + ' <span class="muted">' + esc(pr ? pr.name : '') + ', ' + esc((q.doneAt || '').slice(0, 10)) + '</span></li>'; }).join('') + '</ul></details>';
    return h;
  }
  var PROBLEM_KINDS = ['Broken in shipping', 'Late', 'Wrong item', 'Return', 'Did not work', 'Other'];
  function problemsHTML() {
    var open = D.problems.filter(function (x) { return !x.fixed; }), all = D.problems;
    var h = '<section class="section" id="problems"><div class="section-title"><h2>Returns and problems</h2><span class="muted small">' + open.length + ' open</span></div>';
    var counts = {}; all.forEach(function (x) { counts[x.kind] = (counts[x.kind] || 0) + 1; });
    if (all.length) h += '<div class="chips small">' + Object.keys(counts).map(function (k) { return '<span class="tag">' + esc(k) + ': ' + counts[k] + '</span>'; }).join(' ') + '</div>';
    h += all.length ? '<div class="prob-list">' + all.slice().reverse().map(function (x) {
      return '<div class="card prob' + (x.fixed ? ' fixed' : '') + '" id="pb-' + esc(x.id) + '"><div><b>' + esc(x.kind) + '</b> · ' + esc(x.orderRef || 'No order') + ' <span class="small muted">' + esc(x.date) + '</span></div><div>' + esc(x.what) + '</div>' +
        '<form data-form="probFix" data-id="' + esc(x.id) + '" class="form-grid"><label class="f"><span>The fix</span><input class="in" name="fix" value="' + esc(x.fix || '') + '" placeholder="Sent a new shade, refunded shipping"></label><label class="f"><span>&nbsp;</span><button class="btn" type="submit">' + (x.fixed ? 'Update' : 'Save fix and close') + '</button></label></form></div>'; }).join('') + '</div>' : '<div class="empty">No problems logged. When an order arrives broken, late or comes back, log it here with the fix so patterns show up.</div>';
    h += '<details class="adder" id="addProblem"><summary>+ Log a problem</summary><div class="inner"><form data-form="probSave" class="form-grid"><label class="f"><span>Order</span><select class="in" name="orderRef"><option value="">No order</option>' + D.orders.map(function (o) { return '<option>' + esc(o.orderId || o.id) + '</option>'; }).join('') + '</select></label><label class="f"><span>Kind</span><select class="in" name="kind">' + PROBLEM_KINDS.map(function (k) { return '<option>' + k + '</option>'; }).join('') + '</select></label><label class="f"><span>What happened</span><input class="in" name="what" required></label><label class="f"><span>Day</span><input class="in" type="date" name="date" value="' + todayISO() + '"></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Log it</button></label></form></div></details>';
    return h + '</section>';
  }
  function followUps() {
    var n = num(D.settings.followDays) || 3, now = Date.now();
    return D.orders.filter(function (o) { return o.status === 'shipped' && !o.followUpDone && (o.deliveredAt || o.shippedAt); }).map(function (o) {
      var base = o.deliveredAt ? new Date(o.deliveredAt) : new Date(new Date(o.shippedAt).getTime() + 5 * 86400000);
      var due = new Date(base.getTime() + n * 86400000); return { o: o, due: due, ready: due.getTime() <= now, est: !o.deliveredAt };
    }).sort(function (a, b) { return a.due - b.due; });
  }
  function followUpsHTML() {
    var f = followUps(), h = '<section class="section" id="followUps"><div class="section-title"><h2>Follow ups to send</h2><span class="muted small">' + f.filter(function (x) { return x.ready; }).length + ' ready</span></div>';
    if (!f.length) return h + '<div class="empty">Nothing yet. ' + (num(D.settings.followDays) || 3) + ' days after an order is delivered, a reminder shows here to send the buyer a thank you and ask for a review or photo. You send it yourself.</div></section>';
    return h + f.map(function (x) { return '<div class="card wait-row"><div><b>' + esc(x.o.orderId || 'Order') + '</b> ' + esc(x.o.items || '') + '<div class="small muted">' + (x.ready ? 'Ready to send' : 'Send on ' + x.due.toLocaleDateString([], { month: 'short', day: 'numeric' })) + (x.est ? ' (delivery date not logged, guessed 5 days after it shipped)' : '') + '</div><div class="small">Idea: "Hope the ' + esc(x.o.items || 'order') + ' landed in one piece. If you like it, a review or a photo of it in your space would mean a lot."</div></div><button class="btn sm" data-act="followDone" data-id="' + esc(x.o.id) + '">I sent it</button></div>'; }).join('') + '</section>';
  }
  function pageHowto() {
    var h = head('How we run it', 'Every daily job, step by step. Anyone can pick one up without asking.');
    h += '<div class="howto" id="howtoList">' + D.howto.map(function (j) {
      return '<details class="card howto-job" id="ht-' + esc(j.id) + '"><summary><b>' + esc(j.job) + '</b> <span class="small muted">' + esc(j.when || '') + '</span></summary><ol>' + j.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
        '<form data-form="howtoEdit" data-id="' + esc(j.id) + '"><label class="f"><span>Change the steps (one per line)</span><textarea class="in" name="steps" rows="4">' + esc(j.steps.join('\n')) + '</textarea></label><div class="btn-row"><button class="btn sm" type="submit">Save</button></div></form></details>'; }).join('') + '</div>';
    h += '<details class="adder"><summary>+ Add a job</summary><div class="inner"><form data-form="howtoAdd" class="form-grid"><label class="f"><span>Job</span><input class="in" name="job" required></label><label class="f"><span>When</span><input class="in" name="when" placeholder="Every day"></label><label class="f" style="grid-column:1/-1"><span>Steps (one per line)</span><textarea class="in" name="steps" rows="4" required></textarea></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Add</button></label></form></div></details>';
    return h;
  }
  function pageWaiting() {
    var rows = waitingRows(), open = rows.filter(function (r) { return !r.done; }), closed = rows.filter(function (r) { return r.done; });
    var h = head('Waiting on', 'Orders to ship, supplies on the way, anything you are expecting. Days waiting count from the date you put in.');
    h += open.length ? '<div class="wait-list" id="waitList">' + open.sort(function (a, b) { return (b.days || 0) - (a.days || 0); }).map(waitRow).join('') + '</div>' : '<div class="empty">Nothing you are waiting on. Add one below when you order something.</div>';
    h += followUpsHTML();
    h += '<details class="adder" id="addWait"><summary>+ Add something you are waiting on</summary><div class="inner"><form data-form="waitSave" class="form-grid">' +
      '<label class="f"><span>What</span><input class="in" name="what" required placeholder="Keyring blanks, 200 pack"></label>' +
      '<label class="f"><span>Kind</span><select class="in" name="kind"><option>Supply</option><option>Order</option><option>Payout</option><option>Other</option></select></label>' +
      '<label class="f"><span>From</span><input class="in" name="from" placeholder="Amazon, Etsy, a buyer"></label>' +
      '<label class="f"><span>Since</span><input class="in" type="date" name="since" value="' + todayISO() + '"></label>' +
      '<label class="f"><span>Expected (optional)</span><input class="in" type="date" name="expected"></label>' +
      '<label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Add</button></label></form></div></details>';
    if (closed.length) h += '<details class="mini"><summary>Arrived (' + closed.length + ')</summary>' + closed.map(waitRow).join('') + '</details>';
    return h + notifyCardHTML();
  }
  /* ---------- Phone notifications (Web Push) and deadlines ---------- */
  function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && (location.protocol === 'https:' || location.hostname === 'localhost'); }
  function isStandaloneApp() { return !!(window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)); }
  function isAppleMobile() { return /iPhone|iPad|iPod/.test(navigator.userAgent); }
  function bootPushSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  function notifyStatusText() {
    if (!pushSupported()) return 'Status: not supported here. Open the signed-in https Shift Desk link.';
    if (isAppleMobile() && !isStandaloneApp()) return 'Status: on iPhone, open Shift Desk from the Home Screen icon, then tap Turn on notifications.';
    var p2 = Notification.permission;
    if (p2 === 'granted') return 'Status: allowed on this device.';
    if (p2 === 'denied') return 'Status: blocked. In iPhone Settings, open Shift Desk and turn Notifications on, then come back.';
    return 'Status: off. Tap Turn on notifications, then tap Allow.';
  }
  function notifyCardHTML(compact) {
    var h = '<div class="card" id="notifyCard"><div class="card-k">' + ic('clock') + 'Phone notifications</div>';
    var canAsk = pushSupported();
    if (canAsk) {
      h += '<p>Get a ping for deadlines, low filament, new orders and recaps. iPhone only asks after you tap the button.</p>';
      h += '<div class="btn-row"><button class="btn primary" data-act="pushOn">' + (Notification.permission === 'granted' ? 'Turn on for this device again' : 'Turn on notifications') + '</button>';
      if (Notification.permission === 'granted') h += '<button class="btn" data-act="pushTest">Send a test</button>';
      h += '</div>';
    }
    h += '<p class="small" id="pushStatus">' + esc(notifyStatusText()) + '</p>';
    if (!compact) {
      h += '<h3 style="margin-top:14px">Deadlines</h3>' + (D.reminders.length ? '<ul class="plain">' + D.reminders.slice().sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }).map(function (r) { return '<li class="wait-row"><div class="wait-main"><div class="wait-what">' + esc(r.text) + '</div><div class="small muted">' + esc(niceDT(r.at)) + '</div></div><button class="btn sm ghost" data-act="remDel" data-id="' + esc(r.id) + '">Remove</button></li>'; }).join('') + '</ul>' : '<p class="muted small">No deadlines set.</p>') +
        '<form data-form="remSave" class="form-grid"><label class="f"><span>What</span><input class="in" name="text" required placeholder="Batch count due"></label><label class="f"><span>When</span><input class="in" type="datetime-local" name="at" required></label><label class="f"><span>&nbsp;</span><button class="btn" type="submit">Add deadline</button></label></form>';
    }
    return h + '</div>';
  }
  function b64url(s2) { var pad2 = '='.repeat((4 - s2.length % 4) % 4), b = atob((s2 + pad2).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function pushStatus(t) { var e = $('#pushStatus'); if (e) e.textContent = t; else toast(t); }
  function pushOn() {
    if (!pushSupported()) return pushStatus('This browser cannot get notifications.');
    if (isAppleMobile() && !isStandaloneApp()) pushStatus('On iPhone, open Shift Desk from the Home Screen icon, then tap Turn on notifications.');
    else pushStatus('Asking… tap Allow on the prompt.');
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') return pushStatus('Not allowed. Tap Allow when it asks.');
      return navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
        return fetch(CLOUD.url + '/functions/v1/push', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CLOUD.key }, body: JSON.stringify({ action: 'pubkey' }) }).then(function (r) { return r.json(); }).then(function (k) {
          return reg.pushManager.getSubscription().then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64url(k.publicKey) }); });
        });
      }).then(function (sub) {
        withToken(function (tok) {
          if (!tok) return pushStatus('Sign in again first.');
          cloudXHR('POST', '/rest/v1/push_subs?on_conflict=endpoint', { endpoint: sub.endpoint, sub: sub.toJSON(), device: who() + ' ' + (/iPhone|Android/.exec(navigator.userAgent) || ['PC'])[0] }, tok, function (st) {
            pushStatus(st >= 200 && st < 300 || st === 409 ? 'On for this device.' : 'Could not save this device (' + st + ').'); if (st >= 200 && st < 300 || st === 409) rerender();
          });
        });
      });
    }).catch(function (e) { pushStatus('Did not work: ' + (e && e.message || e)); });
  }
  function pushTest() {
    withToken(function (tok) {
      fetch(CLOUD.url + '/functions/v1/push', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CLOUD.key, Authorization: 'Bearer ' + tok }, body: JSON.stringify({ action: 'test' }) }).then(function (r) { return r.json(); }).then(function (j) { pushStatus(j.ok ? 'Test sent to ' + j.sent + ' device(s).' : 'Test did not send.'); });
    });
  }
  function waitRow(r) {
    var late = r.expected && parseISO(r.expected) < new Date() && !r.done;
    return '<div class="wait-row' + (r.done ? ' is-done' : '') + '"><div class="wait-days"><b>' + (r.days === null ? '?' : r.days) + '</b><span>' + (r.days === 1 ? 'day' : 'days') + '</span></div><div class="wait-main"><div class="wait-what">' + esc(r.what || '') + '</div><div class="small muted">' + esc(r.kind) + (r.from ? ' · ' + esc(r.from) : '') + (r.since ? ' · since ' + esc(r.since) : ' · start date Unknown') + (r.expected ? ' · expected ' + esc(r.expected) : '') + (late ? ' <span class="tag low">LATE</span>' : '') + '</div></div>' +
      (r.url ? '<a class="btn sm" href="' + esc(r.url) + '" target="_blank" rel="noopener">Open link</a>' : '') + (r.auto ? '<a class="btn sm" href="' + r.href + '">Open</a>' : '<button class="btn sm" data-act="waitDone" data-id="' + esc(r.id) + '">' + (r.done ? 'Not yet' : 'Arrived') + '</button><button class="btn sm ghost" data-act="waitDel" data-id="' + esc(r.id) + '">Remove</button>') + '</div>';
  }
  function heroHTML() {
    var n = nextStep(), pr = dayProgress(), sk = streakInfo();
    var h = '<div class="hero card" id="hero"><div class="hero-top"><div class="hero-main"><div class="card-k">' + ic('arrow') + 'Do this now</div>';
    if (!n) h += '<div class="hero-step">Everything on today\'s list is done.</div><p class="hero-sub">That counts. Rest, or add something below.</p>';
    else {
      h += '<div class="hero-step">' + esc(n.step ? n.step.text : n.task.title) + '</div>' +
        '<p class="hero-sub">' + (n.step ? 'Step ' + (n.i + 1) + ' of ' + n.task.steps.length + ' · ' : '') + esc(n.task.title) + '</p>' +
        '<div class="btn-row">' + (n.step ? '<button class="btn primary lg" data-act="todayStep" data-id="' + esc(n.task.id) + '" data-i="' + n.i + '" data-force="1">' + ic('check') + 'Done, next</button>' : '<button class="btn primary lg" data-act="todayDone" data-id="' + esc(n.task.id) + '" data-force="1">' + ic('check') + 'Done, next</button>') +
        '<button class="btn ghost" data-act="jump" data-id="' + esc(n.task.id) + '">Open the task</button></div>';
    }
    h += '</div><div class="streak" id="streak">' + ic('flame') + '<div class="streak-n">' + sk.n + '</div><div class="streak-k">' + (sk.n === 1 ? 'day' : 'days') + ' in a row</div><div class="streak-s">' + (sk.any ? (sk.today ? 'Today counts.' : 'Tick one step to keep it going.') : 'Starts with your first tick.') + '</div></div></div>';
    h += '<div class="prog" id="dayProgress"><div class="prog-track"><i class="prog-fill" style="width:' + pr.pct + '%"></i>' +
      [25, 50, 75, 100].map(function (a) { return '<span class="prog-mark' + (pr.pct >= a ? ' hit' : '') + '" style="left:' + a + '%"></span>'; }).join('') + '</div>' +
      '<div class="prog-row"><span class="prog-msg" id="milestone">' + esc(pr.m.text) + '</span><span class="prog-n">' + pr.dn + ' of ' + pr.tot + ' steps · ' + pr.pct + '%</span></div></div>' + chanceHTML(true) + moneyMilesHTML(true);
    return h + '</div>';
  }
  function winsList() {
    var wins = [], td = todayISO();
    D.today.tasks.forEach(function (x) {
      (x.steps || []).forEach(function (st) { if (st.done && st.doneAt && dayKey(st.doneAt) === td) wins.push({ t: st.doneAt, text: st.text }); });
      if (x.done && x.doneAt && dayKey(x.doneAt) === td) wins.push({ t: x.doneAt, text: x.title, big: true });
    });
    D.builds.forEach(function (b) { if (b.time && dayKey(b.time) === td) { var L = lampById(b.lampId); wins.push({ t: b.time, text: 'Built ' + (L ? (L.short || L.name) : b.lampId), big: true }); } });
    D.units.forEach(function (u) { if (!unitPassed(u)) return; var last = u.checks.slice(0, 5).map(function (c) { return c.at || ''; }).sort().pop(); if (last && dayKey(last) === td) wins.push({ t: last, text: u.id + ' passed all 5 checks', big: true }); });
    wins.sort(function (a, b) { return String(a.t).localeCompare(String(b.t)); });
    return wins;
  }
  function winsHTML() {
    var wins = winsList();
    var h = '<div class="wins" id="wins"><div class="wins-k">' + ic('check') + 'Wins today' + (wins.length ? ' <span class="wins-n">' + wins.length + '</span>' : '') + '</div><div class="wins-row">';
    if (!wins.length) return h + '<span class="wins-empty">Nothing ticked yet today. Each step you finish shows up here with the time.</span></div></div>';
    return h + wins.slice().reverse().map(function (w) { var tm = new Date(w.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return '<span class="win' + (w.big ? ' big' : '') + '"><b>' + esc(tm) + '</b>' + esc(w.text) + '</span>'; }).join('') + '</div></div>';
  }
  function todayForHTML() {
    var v = viewFor();
    return '<div class="chips" id="todayFor" role="group" aria-label="Whose list">' + [['Mike', "Mike's list"], ['Emma', "Emma's list"], ['all', 'Everything']].map(function (k) {
      return '<button type="button" class="chip' + (k[0] === v ? ' on' : '') + '" data-act="todayFor" data-id="' + k[0] + '" aria-pressed="' + (k[0] === v) + '">' + esc(k[1]) + '</button>';
    }).join('') + '</div>';
  }
  // A step can carry a dropdown (step.pick = { options: [...], value, own }). The last choice is "My own idea".
  function pickHTML(t, i, p) {
    var own = p.value === '__own', opts = p.options || [];
    return '<div class="pick"><select class="in" data-change="stepPick" data-id="' + esc(t.id) + '" data-i="' + i + '" aria-label="Pick a setup"><option value="">Choose one</option>' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (p.value === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
      '<option value="__own"' + (own ? ' selected' : '') + '>My own idea</option></select>' +
      (p.value && !own ? '<div class="small pick-chosen"><b>Chosen:</b> ' + esc(p.value) + '</div>' : '') +
      (own ? '<textarea class="in" data-change="stepPickOwn" data-id="' + esc(t.id) + '" data-i="' + i + '" placeholder="Write your idea: the spot, the props, what happens">' + esc(p.own || '') + '</textarea>' : '') +
      (p.by && p.value ? '<div class="small muted">Picked by ' + esc(p.by) + (p.at ? ' · ' + esc(niceTime(p.at)) : '') + '</div>' : '') + '</div>';
  }
  function pageToday() {
    var t = D.today, vt = viewTasks(), total = vt.length, done = vt.filter(function (x) { return x.done; }).length;
    var h = head('Today', niceDate(todayISO()) + ' · ' + (viewFor() === 'all' ? '' : viewFor() + "'s list · ") + done + ' of ' + total + ' done', '<div class="btn-row" style="margin:0">' + toggleHTML('top3Only', ui.top3Only, 'Just the top 3') + toggleHTML('lowEnergy', ui.lowEnergy, 'Low energy') + '</div>');
    h += todayForHTML();
    h += notifyCardHTML(true);
    h += viTodayCardHTML();
    if (t.date && t.date !== todayISO()) h += '<div class="banner">This list was made for ' + niceDate(t.date) + '. Tick what still matters, delete the rest, or ask Grok for a fresh list.</div>';
    if (ui.lowEnergy) {
      var n = nextStep();
      if (!n) return h + '<div class="card low-energy-card">Nothing left on the list. That counts. Rest.</div>';
      return h + '<div class="card top3 low-energy-card"><div class="muted small">Just this one thing:</div><div class="step" id="leStep">' + esc(n.step ? n.step.text : n.task.title) + '</div>' +
        '<div class="muted small">Part of: ' + esc(n.task.title) + '</div><div class="btn-row">' +
        (n.step ? '<button class="btn primary" data-act="todayStep" data-id="' + esc(n.task.id) + '" data-i="' + n.i + '" data-force="1">Done, next</button>' : '<button class="btn primary" data-act="todayDone" data-id="' + esc(n.task.id) + '" data-force="1">Done, next</button>') +
        '<button class="btn" data-act="lowEnergy">Show the full list</button></div></div>';
    }
    h += heroHTML() + winsHTML() + postIdeaHTML();
    var top = t.top3.map(function (id) { return findTask('today', id); }).filter(function (x) { return x && inView(x); });
    h += '<div class="today-grid"><div class="card top3" id="top3"><div class="card-k">The 3 that matter most</div><ol class="top3-list">' + (top.length ? top.map(function (x, i) {
      return '<li class="' + (x.done ? 'is-done' : '') + '"><span class="num-badge">' + (x.done ? ic('check') : (i + 1)) + '</span><a href="#today" data-act="jump" data-id="' + esc(x.id) + '">' + esc(x.title) + '</a>' + (x.done ? ' <span class="tag ok">DONE</span>' : '') + '</li>';
    }).join('') : '<li class="muted">Open a task and tap "Put in top 3".</li>') + '</ol></div>' + batchCard() + '</div>';
    if (ui.top3Only) {
      h += '<section class="section" id="top3Plan"><div class="section-title"><h2>Low energy plan: just these 3</h2><button class="btn sm ghost" data-act="top3Only">Show the full list</button></div><ul class="tasks">' + top.map(function (x) { return taskHTML('today', x); }).join('') + '</ul><p class="muted small">Everything else waits. Finish these and the day still counts.</p></section>';
      return h;
    }
    var firstOpen = null;
    t.sections.forEach(function (s) { if (!firstOpen && t.tasks.some(function (x) { return x.sectionId === s.id && inView(x) && !x.done; })) firstOpen = s.id; });
    t.sections.forEach(function (s) {
      var list = t.tasks.filter(function (x) { return x.sectionId === s.id && inView(x); });
      if (!list.length) return;
      var nd = list.filter(function (x) { return x.done; }).length;
      var forced = list.some(function (x) { return isOpen('today:' + x.id) || ui.editing === 'today:' + x.id; });
      var open = forced || (ui.sec && ui.sec[s.id] !== undefined ? ui.sec[s.id] : s.id === firstOpen);
      h += '<section class="section sec ' + (open ? 'is-open' : 'is-closed') + (nd === list.length ? ' all-done' : '') + '" id="sec-' + esc(s.id) + '"><button type="button" class="sec-head" data-act="secToggle" data-id="' + esc(s.id) + '" aria-expanded="' + open + '">' + ic('chev', 'sec-chev') + '<span class="sec-name">' + esc(s.name) + '</span><span class="sec-bar" aria-hidden="true"><i style="width:' + Math.round(100 * nd / list.length) + '%"></i></span><span class="sec-count">' + nd + ' of ' + list.length + '</span></button><ul class="tasks">' +
        list.map(function (x) { return taskHTML('today', x); }).join('') + '</ul></section>';
    });
    var orphans = t.tasks.filter(function (x) { return inView(x) && !t.sections.some(function (s) { return s.id === x.sectionId; }); });
    if (orphans.length) h += '<section class="section"><div class="section-title"><h2>Other</h2></div><ul class="tasks">' + orphans.map(function (x) { return taskHTML('today', x); }).join('') + '</ul></section>';
    h += '<details class="adder" id="addTask"><summary>+ Add a task</summary><div class="inner">' + taskForm('today', null) + '</div></details>';
    h += '<div class="btn-row"><button class="btn ghost" data-act="newDay">Start a new day (untick everything)</button></div>';
    return h;
  }

  /* ---------- Creators (Hunter's research; every plan is a draft until Mike says go) ---------- */
  var CREATOR_STATES = ['found', 'qualified', 'contacted', 'replied', 'deal', 'dropped'];
  function creatorFrom(x) {
    var st = String(x.status || '').toLowerCase(), status = 'found';
    if (/^(dropped|parked|deprior)/.test(st)) status = 'dropped'; else CREATOR_STATES.forEach(function (k) { if (st.indexOf(k) === 0) status = k; });
    var links = Array.isArray(x.profile_links) ? x.profile_links : String(x.profile_urls || x.links || '').split(/\s*\|\s*|\s*;\s*/);
    var sg = isObj(x.strategy) ? x.strategy : { angle: x.content_concept || x.strategy || '', offer: x.proposed_format || '', what_to_say: '', timing: '', next_action: x.next_action || '' };
    return { id: String(x.id || uid('cr')), name: x.name || x.creator_name || x.id, platform: x.platform || x.platforms || '', handles: x.handles || '', links: links.map(function (u) { return String(u).trim(); }).filter(function (u) { return /^https:\/\//.test(u); }),
      status: status, trackerStatus: x.status || '', followers: x.followers || x['followers_as_shown (per platform; never summed)'] || '', category: x.category || '', fit: x.fit_rating || '', fitNotes: x.fit_notes || '', bestFit: x.best_lamp_and_why || '',
      contact: x.public_business_contact_route || '', fee: x.known_fee || '', strategy: { angle: sg.angle || '', offer: sg.offer || '', what_to_say: sg.what_to_say || '', timing: sg.timing || '', next_action: sg.next_action || '' },
      plan: x.giveaway_auction_or_gift_plan || '', auctions: Array.isArray(x.auctions) ? x.auctions : [], checked: x.date_checked || '', confidence: x.evidence_confidence || '', limits: x.data_limits || '' };
  }
  function parseCSV(t) {
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < t.length; i++) { var ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    var hd = rows.shift() || []; return rows.filter(function (r) { return r.length > 1; }).map(function (r) { var o = {}; hd.forEach(function (h, j) { o[h] = r[j]; }); return o; });
  }
  function importCreators(list) {
    var added = 0, updated = 0;
    list.forEach(function (x) {
      var c = creatorFrom(x), ex = D.creators.filter(function (y) { return y.id === c.id; })[0];
      if (!ex) { D.creators.push(c); added++; return; }
      var keepStatus = ex.statusBy ? ex.status : c.status, keepNotes = ex.myNotes;
      Object.keys(c).forEach(function (k) { ex[k] = c[k]; }); ex.status = keepStatus; if (keepNotes) ex.myNotes = keepNotes; updated++;
    });
    save(); rerender(); toast(added + ' new creators, ' + updated + ' updated');
  }
  function pageCreators(arg) {
    var f = ui.creatorFilter || 'active', q = (ui.creatorQ || '').toLowerCase();
    var all = D.creators || [], list = all.filter(function (c) { return f === 'all' ? true : (f === 'active' ? c.status !== 'dropped' : c.status === f); });
    if (q) list = list.filter(function (c) { return (c.name + ' ' + c.platform + ' ' + c.category + ' ' + c.handles).toLowerCase().indexOf(q) >= 0; });
    var h = head('Creators', 'Who could feature our products, where to find them, and the plan for each. Every plan here is a draft. Nobody gets contacted without your yes.', '<button class="btn sm" data-act="creatorImport">Import from Hunter (JSON or CSV)</button>');
    h += '<input type="file" id="creatorFile" accept=".json,.csv,application/json,text/csv" hidden>';
    if (!all.length) return h + '<div class="empty">No creators yet. Tap Import from Hunter and pick the export file.</div>';
    var counts = {}; all.forEach(function (c) { counts[c.status] = (counts[c.status] || 0) + 1; });
    h += '<div class="chips" id="creatorChips">' + [['active', 'Active']].concat(CREATOR_STATES.map(function (k) { return [k, k.charAt(0).toUpperCase() + k.slice(1)]; })).concat([['all', 'All']]).map(function (k) { var n = k[0] === 'all' ? all.length : (k[0] === 'active' ? all.length - (counts.dropped || 0) : counts[k[0]] || 0); return '<button class="chip' + (k[0] === f ? ' on' : '') + '" data-act="creatorFilter" data-id="' + k[0] + '">' + esc(k[1]) + ' ' + n + '</button>'; }).join('') + '</div>';
    h += '<label class="f"><span>Search</span><input class="in" data-change="creatorQ" value="' + esc(ui.creatorQ || '') + '" placeholder="Name, platform, niche"></label>';
    h += '<ul class="tasks" id="creatorList">' + list.map(function (c) {
      var key = 'cr:' + c.id, sg = c.strategy || {};
      return '<li class="task ' + (isOpen(key) ? 'open' : '') + '" id="cr-' + esc(c.id) + '"><div class="t-row"><span class="tag ' + (c.status === 'dropped' ? 'unk' : 'acc') + '" style="margin:6px 0 0">' + esc(c.status.toUpperCase()) + '</span><button class="t-title" data-act="toggle" data-key="' + esc(key) + '">' + esc(c.name) + '<span class="chev">&#9656;</span><span class="t-meta">' + esc(c.platform) + (c.followers ? ' · ' + esc(c.followers.split('[')[0]) : '') + (c.fit ? ' · fit ' + esc(c.fit) : '') + '</span></button></div><div class="t-detail">' +
        (c.links.length ? '<div class="btn-row">' + c.links.map(function (u) { return '<a class="btn sm" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(u.replace(/^https:\/\/(www\.)?/, '').split('/')[0]) + '</a>'; }).join('') + '</div>' : '<p class="muted small">No links on file.</p>') +
        '<div class="card plan"><div class="card-k">Plan <span class="tag est">DRAFT</span></div><dl class="facts">' +
        [['Angle', sg.angle], ['Offer', sg.offer], ['What to say', sg.what_to_say], ['Timing', sg.timing], ['Next step', sg.next_action], ['Gift, giveaway or auction', c.plan]].map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + unk(r[1]) + '</dd>'; }).join('') + '</dl></div>' +
        (c.auctions && c.auctions.length ? '<h3>Auctions</h3><ul>' + c.auctions.map(function (a) { return '<li>' + esc(typeof a === 'string' ? a : JSON.stringify(a)) + '</li>'; }).join('') + '</ul>' : '') +
        '<dl class="facts"><dt>Niche</dt><dd>' + unk(c.category) + '</dd><dt>Best product and why</dt><dd>' + unk(c.bestFit) + '</dd><dt>Business contact</dt><dd>' + unk(c.contact) + '</dd><dt>Known fee</dt><dd>' + unk(c.fee) + '</dd><dt>Checked</dt><dd>' + unk(c.checked) + '</dd></dl>' +
        (c.fitNotes ? '<details class="mini"><summary>Hunter notes</summary><p class="small muted">' + esc(c.fitNotes) + '</p>' + (c.limits ? '<p class="small muted">Limits: ' + esc(c.limits) + '</p>' : '') + '</details>' : '') +
        '<div class="form-grid"><label class="f"><span>Status</span><select class="in" data-change="creatorStatus" data-id="' + esc(c.id) + '">' + CREATOR_STATES.map(function (k) { return '<option' + (c.status === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
        '<label class="f"><span>Your notes</span><textarea class="in short" data-change="creatorNotes" data-id="' + esc(c.id) + '">' + esc(c.myNotes || '') + '</textarea></label></div></div></li>';
    }).join('') + '</ul>';
    return h;
  }

  /* ---------- Recaps (Grok writes them; the app only shows them) ---------- */
  var RECAP_KINDS = [['eod', 'End of day'], ['overnight', 'Overnight'], ['weekly', 'Sunday weekly'], ['midweek', 'Midweek']];
  function pageRecaps(arg) {
    var kind = arg || 'all', list = (D.recaps || []).slice().sort(function (a, b) { return String(b.when || '').localeCompare(String(a.when || '')); });
    if (kind !== 'all') list = list.filter(function (r) { return r.kind === kind; });
    var h = head('Recaps', 'End of day, overnight (about 7:30 AM), Sunday weekly and midweek. Grok writes these in.');
    h += '<div class="chips">' + [['all', 'All']].concat(RECAP_KINDS).map(function (k) { return '<a class="chip' + (k[0] === kind ? ' on' : '') + '" href="#recaps' + (k[0] === 'all' ? '' : '/' + k[0]) + '">' + esc(k[1]) + '</a>'; }).join('') + '</div>';
    if (!list.length) return h + '<div class="empty">No recaps yet. They show up here once the recap routine runs.</div>';
    return h + list.slice(0, 40).map(function (r) { var k = RECAP_KINDS.filter(function (x) { return x[0] === r.kind; })[0]; return '<article class="card recap" id="recap-' + esc(r.id) + '"><div class="card-k">' + esc(k ? k[1] : (r.kind || 'Recap')) + ' · ' + esc(niceTime(r.when)) + '</div><h3>' + esc(r.title || '') + '</h3><div class="detail-notes">' + esc(r.body || '') + '</div></article>'; }).join('');
  }

  /* ---------- Logins: encrypted on this device with your passphrase ---------- */
  // AES-GCM 256, key from PBKDF2 SHA-256 (310,000 rounds). Only the locked blob is saved in the shared data.
  var vaultMem = { key: null, entries: null, timer: null, show: {} };
  var VAULT_LOCK_MS = 5 * 60 * 1000;
  function b64(buf) { var b = new Uint8Array(buf), s2 = ''; for (var i = 0; i < b.length; i++) s2 += String.fromCharCode(b[i]); return btoa(s2); }
  function unb64(t) { var s2 = atob(t), b = new Uint8Array(s2.length); for (var i = 0; i < s2.length; i++) b[i] = s2.charCodeAt(i); return b; }
  function vaultKey(pass, salt) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function vaultSeal() {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, vaultMem.key, new TextEncoder().encode(JSON.stringify(vaultMem.entries))).then(function (ct) {
      D.vault = { v: 1, kdf: 'PBKDF2-SHA256-310000', salt: D.vault.salt, iv: b64(iv), ct: b64(ct), updatedAt: nowStamp() }; save();
    });
  }
  function vaultLock() { vaultMem.key = null; vaultMem.entries = null; vaultMem.show = {}; clearTimeout(vaultMem.timer); if (route().page === 'vault') rerender(); }
  function vaultTouch() { clearTimeout(vaultMem.timer); vaultMem.timer = setTimeout(vaultLock, VAULT_LOCK_MS); }
  window.__vaultLock = vaultLock;
  function pageVault() {
    var h = head('Logins', 'Usernames and passwords for every account. Locked with your passphrase on this device. Grok, the database and anyone else only see scrambled text.', vaultMem.key ? '<button class="btn sm" data-act="vaultLock">Lock now</button>' : '');
    if (!window.crypto || !crypto.subtle) return h + '<div class="banner">This browser cannot lock logins safely here. Open Shift Desk from its https link.</div>';
    if (!D.vault) return h + '<div class="card" id="vaultSetup"><h2>Make your passphrase</h2><p class="muted">Pick a long phrase you will not forget, like four random words. It never leaves this device and is never saved. <b>If you forget it, the logins in here are gone for good.</b> Nobody can reset it, not Grok, not Supabase.</p><form data-form="vaultCreate" class="form-grid"><label class="f"><span>Passphrase</span><input class="in" type="password" name="p1" required minlength="10" autocomplete="new-password"></label><label class="f"><span>Type it again</span><input class="in" type="password" name="p2" required minlength="10" autocomplete="new-password"></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Lock it with this</button></label></form></div>';
    if (!vaultMem.key) return h + '<div class="card" id="vaultUnlock"><h2>Locked</h2><form data-form="vaultUnlock" class="form-grid"><label class="f"><span>Passphrase</span><input class="in" type="password" name="p" required autocomplete="current-password"></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Unlock</button></label></form><p class="small muted">Locks again after 5 minutes. Forgot it? The entries cannot be opened.</p><button class="btn sm ghost" data-act="vaultExport">Download the locked backup</button></div>';
    vaultTouch();
    var list = vaultMem.entries || [];
    h += '<div class="vault-list" id="vaultList">' + (list.length ? list.map(function (e) {
      var shown = vaultMem.show[e.id];
      return '<div class="card vault-item"><div class="vault-top"><b>' + esc(e.site || 'Account') + '</b>' + (e.url ? ' <a class="small" href="' + esc(e.url) + '" target="_blank" rel="noopener noreferrer">open</a>' : '') + '</div>' +
        '<div class="vault-row"><span class="muted small">Username</span><span class="vault-v">' + esc(e.user || '') + '</span><button class="btn sm" data-act="vaultCopy" data-id="' + esc(e.id) + '" data-f="user">Copy</button></div>' +
        '<div class="vault-row"><span class="muted small">Password</span><span class="vault-v mono">' + (shown ? esc(e.pass || '') : '&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;') + '</span><button class="btn sm" data-act="vaultShow" data-id="' + esc(e.id) + '">' + (shown ? 'Hide' : 'Show') + '</button><button class="btn sm" data-act="vaultCopy" data-id="' + esc(e.id) + '" data-f="pass">Copy</button></div>' +
        (e.notes ? '<div class="small muted">' + esc(e.notes) + '</div>' : '') + '<div class="btn-row"><button class="btn sm ghost" data-act="vaultDel" data-id="' + esc(e.id) + '">Delete</button></div></div>';
    }).join('') : '<div class="empty">Nothing saved yet. Add your first account below.</div>') + '</div>';
    h += '<details class="adder" id="vaultAdd"><summary>+ Add an account</summary><div class="inner"><form data-form="vaultEntry" class="form-grid"><label class="f"><span>Site or app</span><input class="in" name="site" required placeholder="Etsy, TikTok, a new account"></label><label class="f"><span>Link (optional)</span><input class="in" name="url" inputmode="url" placeholder="https://"></label><label class="f"><span>Username or email</span><input class="in" name="user" autocomplete="off"></label><label class="f"><span>Password</span><input class="in" type="password" name="pass" autocomplete="new-password"></label><label class="f"><span>Notes</span><input class="in" name="notes" placeholder="2 step code goes to Mike phone"></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Save locked</button></label></form></div></details>';
    h += '<div class="btn-row"><button class="btn sm ghost" data-act="vaultExport">Download the locked backup</button></div>';
    return h;
  }
  function vaultSubmit(form, fd) {
    if (form === 'vaultCreate') {
      if (fd.p1 !== fd.p2) { toast('The two do not match'); return; }
      var salt = crypto.getRandomValues(new Uint8Array(16));
      vaultKey(fd.p1, salt).then(function (k) { vaultMem.key = k; vaultMem.entries = []; D.vault = { v: 1, salt: b64(salt) }; return vaultSeal(); }).then(function () { rerender(); toast('Logins locked with your passphrase'); });
    } else if (form === 'vaultUnlock') {
      var v = D.vault;
      vaultKey(fd.p, unb64(v.salt)).then(function (k) {
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, k, unb64(v.ct)).then(function (pt) { vaultMem.key = k; vaultMem.entries = JSON.parse(new TextDecoder().decode(pt)); rerender(); });
      }).catch(function () { toast('That passphrase did not open it'); });
    } else if (form === 'vaultEntry') {
      if (!vaultMem.key) return;
      vaultMem.entries.push({ id: uid('v'), site: fd.site, url: /^https:\/\//i.test(fd.url || '') ? fd.url : '', user: fd.user, pass: fd.pass, notes: fd.notes, added: nowStamp() });
      vaultSeal().then(function () { rerender(); toast('Saved, locked'); });
    }
  }

  /* ---------- Ask Grok: floating on every page ---------- */
  // Tell Grok a message is waiting. The Edge Function forwards it to the Grok webhook once that is set. The message is already saved in the shared chat either way.
  var pingState = '';
  function pingGrok(msg, page) {
    if (!cloudMode) return;
    withToken(function (tok) {
      if (!tok) return;
      cloudXHR('POST', '/functions/v1/ask-grok', { action: 'ask', page: page || 'chat', text: msg.text, msg_id: msg.id, by: msg.by || who(), context: msg.context || null }, tok, function (st, j) {
        pingState = (j && j.ok) ? 'on' : (j && j.inert) ? 'off' : 'err';
        if (route().page === 'chat') rerender();
      });
    });
  }
  function askContext() {
    var r = route(), cur = PAGES.filter(function (x) { return x.id === r.page; })[0], h1 = $('#page h1');
    return { page: r.page + (r.arg ? '/' + r.arg : ''), title: (h1 && h1.textContent) || (cur ? cur.name : '') };
  }
  function renderAsk() {
    if (!D) return;
    var b = $('#askBtn');
    if (!b) {
      b = document.createElement('button'); b.id = 'askBtn'; b.type = 'button'; b.className = 'ask-btn'; b.setAttribute('data-act', 'askOpen'); b.setAttribute('aria-label', 'Ask Grok'); b.innerHTML = ic('chat') + '<span>Ask Grok</span>'; document.body.appendChild(b);
      var pnl = document.createElement('div'); pnl.id = 'askPanel'; pnl.className = 'ask-panel'; pnl.hidden = true; document.body.appendChild(pnl);
    }
    var pn = $('#askPanel'); if (pn.hidden) return;
    var ctx = askContext();
    var thread = D.chat.messages.slice(-6);
    var canTalk = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    var keep = $('#askText') ? $('#askText').value : '';
    pn.innerHTML = '<div class="ask-head"><b>Ask Grok</b><span class="small muted">about ' + esc(ctx.title) + '</span><button class="btn sm" type="button" data-act="refreshNow">' + refreshLabel() + '</button><button class="btn sm ghost" data-act="askClose" aria-label="Close">Close</button></div>' +
      '<div class="small muted ask-refresh-note" id="askRefreshNote" role="status">' + esc(refreshNote) + '</div>' +
      '<div class="ask-thread" id="askThread">' + (thread.length ? thread.map(function (m) { return '<div class="ask-msg ' + (m.author === 'grok' ? 'g' : 'm') + '"><span class="small muted">' + esc(m.author === 'grok' ? 'Grok' : (m.by || 'You')) + ' · ' + esc(niceTime(m.time)) + (m.page ? ' · ' + esc(m.page) : '') + '</span><div>' + esc(m.text) + '</div></div>'; }).join('') : '<div class="small muted">Ask anything about this page. Replies can take a few minutes.</div>') + '</div>' +
      '<form data-form="askSend" class="ask-form">' + ctxChipHTML() + '<textarea class="in" id="askText" name="text" required placeholder="What are you dealing with?">' + esc(keep) + '</textarea><div class="btn-row">' +
      (canTalk ? '<button class="btn" type="button" data-act="askMic" id="askMic">' + ic('chat') + 'Talk</button>' : '<span class="small muted">To talk, tap the mic on your phone keyboard.</span>') +
      '<button class="btn primary" type="submit">Send</button></div></form>';
    var th = $('#askThread'); if (th) th.scrollTop = th.scrollHeight;
  }
  var askRec = null;
  function askMic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
    if (askRec) { askRec.stop(); return; }
    askRec = new SR(); askRec.lang = 'en-US'; askRec.interimResults = true; askRec.continuous = true;
    var ta = $('#askText'), start = ta.value ? ta.value + ' ' : '', btn = $('#askMic');
    if (btn) btn.classList.add('on');
    askRec.onresult = function (e) { var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; ta.value = start + t; };
    askRec.onerror = function () { toast('Mic did not work here. Use the mic on your keyboard.'); };
    askRec.onend = function () { askRec = null; var b2 = $('#askMic'); if (b2) b2.classList.remove('on'); };
    askRec.start();
  }

  /* ---------- The Pulse: orders and money at a glance ---------- */
  function pagePulse() {
    var now = new Date(), ws = weekStart(now), we = new Date(ws); we.setDate(ws.getDate() + 7);
    var week = sums(function (e) { var d = parseISO(e.date); return d >= ws && d < we; });
    var month = sums(function (e) { var d = parseISO(e.date); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); });
    var all = sums(function () { return true; });
    var h = head('The Pulse', 'Orders and money at a glance.');
    h += '<div class="pulse-grid">' + ORDER_COLS.map(function (c) { var n = D.orders.filter(function (o) { return o.status === c.id; }).length; return '<a class="pulse-tile" href="#orders"><b>' + n + '</b><span>' + esc(c.short) + '</span></a>'; }).join('') + '</div>';
    h += readyToPackHTML();
    h += '<div class="grid3" style="margin-bottom:18px">' + statBlock('This week', week, 'pWeek') + statBlock('This month', month, 'pMonth') + statBlock('Spent so far (all time)', { inn: all.inn, out: all.out, net: -all.out }, 'pSpent') + '</div>';
    h += '<div class="grid2" style="margin-bottom:24px"><div class="card" style="margin:0">' + chanceHTML() + '</div>' + forecastHTML().replace('class="card"', 'class="card" style="margin:0"') + '</div>';
    return h;
  }
  // Next order to pack: the oldest paid order not packed yet.
  function readyToPackHTML() {
    var list = D.orders.filter(function (o) { return o.status === 'reserved' || o.status === 'printing'; }).sort(function (a, b) { return String(a.paidAt || '9').localeCompare(String(b.paidAt || '9')); });
    var o = list[0];
    var h = '<div class="card pack-next" id="packNext"><div class="card-k">' + ic('box') + 'Next order to pack</div>';
    if (!o) return h + '<div class="muted">No orders waiting to pack.</div></div>';
    var ob = oldBoxDims(), pd = D.money.calc.packDefaults || {};
    var box = o.twoBoxes ? 'Two boxes: lamp ' + [o.lampL || pd.lampL, o.lampW || pd.lampW, o.lampH || pd.lampH].join('x') + ', shade ' + [o.shadeL || pd.shadeL, o.shadeW || pd.shadeW, o.shadeH || pd.shadeH].join('x') + ' in' : 'Old box ' + [o.lampL || ob.L, o.lampW || ob.W, o.lampH || ob.H].join('x') + ' in';
    var wt = isNum(o.lampPounds) ? o.lampPounds + ' lb' + (o.twoBoxes ? (isNum(o.shadePounds) ? ' + ' + o.shadePounds + ' lb' : ' + shade Unknown, weigh it') : '') : 'Unknown, weigh it packed';
    var cid = o.twoBoxes ? 'ups2' : 'old', costs = (D.money.calc.destinations || []).map(function (d) { return d.cost && d.cost[cid]; }).filter(isNum).sort(function (a, b) { return a - b; });
    var price = costs.length ? money(costs[0]) + ' to ' + money(costs[costs.length - 1]) + ' (quoted range, exact price shows in Pirate Ship once weighed)' : 'Unknown';
    return h + '<div class="pack-title">' + esc(o.orderId || 'Order') + ' · ' + esc(o.items || '') + '</div><dl class="facts"><dt>Box</dt><dd>' + esc(box) + (o.dimsDefault ? ' <span class="tag est">DEFAULT</span>' : '') + '</dd><dt>Weight</dt><dd>' + esc(wt) + '</dd><dt>Pirate Ship price</dt><dd>' + esc(price) + ' <span class="tag est">EST</span></dd><dt>Ship to</dt><dd>' + esc([o.city, o.state, o.zipcode].filter(Boolean).join(' ') || 'Unknown') + '</dd></dl><a class="btn sm" href="#orders">Open Orders</a></div>';
  }
  // Paste an Etsy or Shopify order email or a few lines; fills the order form. Nothing saves until you tap Save.
  function parseOrderText(t) {
    var d = {}, lines = String(t || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var m = t.match(/order\s*(?:number|no\.?|#|id)?\s*[:#]?\s*#?\s*([A-Z0-9][A-Z0-9-]{3,})/i); if (m) d.orderId = m[1];
    m = t.match(/[\w.+-]+@[\w-]+\.[\w.]+/); if (m) d.email = m[0];
    var csz = -1; lines.forEach(function (l, i) { if (csz < 0 && /^(.+?),?\s+([A-Z]{2})\s+(\d{5})(?:-\d{4})?$/.test(l)) csz = i; });
    if (csz >= 0) {
      var mm = lines[csz].match(/^(.+?),?\s+([A-Z]{2})\s+(\d{5})/); d.city = mm[1].replace(/,$/, ''); d.state = mm[2]; d.zipcode = mm[3];
      if (csz >= 1) d.address = lines[csz - 1];
      if (csz >= 2) { if (/^(apt|unit|suite|ste|#)/i.test(lines[csz - 1]) && csz >= 3) { d.address2 = lines[csz - 1]; d.address = lines[csz - 2]; d.name = lines[csz - 3]; } else d.name = lines[csz - 2]; }
    }
    var sh = lines.findIndex(function (l) { return /^ship(ping)?\s*(to|address)\s*:?$/i.test(l); }); if (sh >= 0 && lines[sh + 1] && !d.name) d.name = lines[sh + 1];
    m = t.match(/(cactus|glove|pumpkin|keychain|keyring|sphere|cube|orbit)[^\n]*/i); if (m) d.items = m[0].slice(0, 80);
    d.channel = /etsy/i.test(t) ? 'Etsy' : (/shopify/i.test(t) ? 'Shopify' : '');
    m = t.match(/(20\d\d-\d\d-\d\d)/); d.paidAt = m ? m[1] : todayISO();
    return d;
  }

  /* ---------- My Accounts (owner links) ---------- */
  function pageLinks() {
    var links = D.links || [];
    var h = head('My Accounts', 'Your own management pages, not the public shop pages. Each opens in a new tab. Sign in once on each device.', '<button class="btn sm" data-act="linksEdit">' + (ui.linksEdit ? 'Done editing' : 'Edit links') + '</button>');
    if (ui.linksEdit) {
      h += '<div class="card"><p class="muted small">Mike and Emma can both change these. They save in the shared data. Links must start with https://</p>' + links.map(function (l) {
        return '<div class="form-grid link-edit"><label class="f"><span>Name</span><input class="in" data-change="linkField" data-id="' + esc(l.id) + '" data-field="name" value="' + esc(l.name || '') + '"></label>' +
          '<label class="f"><span>Link</span><input class="in" data-change="linkField" data-id="' + esc(l.id) + '" data-field="url" inputmode="url" value="' + esc(l.url || '') + '" placeholder="' + UNKNOWN + '"></label>' +
          '<label class="f"><span>Note</span><input class="in" data-change="linkField" data-id="' + esc(l.id) + '" data-field="note" value="' + esc(l.note || '') + '"></label></div>';
      }).join('') + '</div>';
      return h;
    }
    h += '<div class="links" id="linkGrid">' + links.map(function (l) {
      if (!l.url) return '<div class="link-btn none"><span class="link-n">' + esc(l.name) + '</span><span class="unknown">' + UNKNOWN + '</span></div>';
      var host = l.url.replace(/^https:\/\//, '').split('/')[0];
      return '<a class="link-btn" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer"><span class="link-n">' + esc(l.name) + ic('out') + '</span><span class="link-h">' + esc(host) + '</span>' + (l.note ? '<span class="link-note">' + esc(l.note) + '</span>' : '') + '</a>';
    }).join('') + '</div>';
    return h;
  }

  /* ---------- 2 Lamps ---------- */

  function buildRefHTML(L) {
    var R = L.buildRef;
    if (!R) return '';
    function acc(title, body) {
      if (!body) return '';
      return '<details class="mini"><summary>' + esc(title) + '</summary><div class="inner" style="padding-top:8px">' + body + '</div></details>';
    }
    var h = '<section class="section" id="buildRef-' + esc(L.id) + '"><div class="section-title"><h2>Lamp build reference</h2></div>';
    h += '<div class="banner">' + esc(R.source || 'From ChatGPT, unconfirmed until Mike or a record backs it') + '. Existing facts above were not changed.</div>';
    if (R.heading) h += '<p class="small muted">' + esc(R.heading) + '</p>';
    if (R.note) h += '<p>' + esc(R.note) + '</p>';
    if (R.conflicts && R.conflicts.length) {
      h += '<div class="banner" id="buildRefConflicts"><b>Conflicts with our records.</b> We kept the existing data.</div><ul>';
      R.conflicts.forEach(function (c) {
        h += '<li><b>' + esc(c.field) + '</b> — kept ' + esc(c.kept || 'our record') + '.<div class="small">Ours: ' + esc(c.existing || '') + '</div><div class="small muted">ChatGPT: ' + esc(c.chatgpt || '') + '</div></li>';
      });
      h += '</ul>';
    }
    if (R.kept && R.kept.length) {
      h += acc('What we kept from our records', '<ul>' + R.kept.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>');
    }
    if (R.parts && R.parts.length) {
      var body = R.parts.map(function (p) {
        return '<div class="card" style="padding:10px 12px;margin-bottom:8px"><b>' + esc(p.name || '') + '</b> <span class="muted">× ' + esc(p.qty || '') + '</span>' +
          '<div class="small">' + esc([p.material, p.color].filter(Boolean).join(' · ')) + '</div>' +
          (p.printer ? '<div class="small muted">Printer: ' + esc(p.printer) + '</div>' : '') +
          (p.notes ? '<div class="small">' + esc(p.notes) + '</div>' : '') + '</div>';
      }).join('');
      h += acc('Part list (' + R.parts.length + ')', body);
    }
    h += acc('Hardware', R.hardware ? '<p>' + esc(R.hardware) + '</p>' : '');
    h += acc('Wiring and electronics', R.wiring ? '<p>' + esc(R.wiring) + '</p>' : '');
    h += acc('Print settings', R.printSettings ? '<p>' + esc(R.printSettings) + '</p>' : '');
    if (R.assembly && R.assembly.length) h += acc('Assembly, step by step', '<ol>' + R.assembly.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>');
    if (R.checks && R.checks.length) h += acc('Five checks', '<ol>' + R.checks.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>');
    h += acc('Measurements', R.measurements ? '<p>' + esc(R.measurements) + '</p>' : '');
    h += acc('Known issues', R.issues ? '<p>' + esc(R.issues) + '</p>' : '');
    if (R.unknowns && R.unknowns.length) {
      h += acc('Gaps to fill (' + R.unknowns.length + ' UNKNOWN)', '<p class="small muted">Each of these is a gap ChatGPT could not fill. Tick the matching item under Still needs you when you confirm it.</p><ul>' + R.unknowns.map(function (u) { return '<li class="muted">' + esc(u) + '</li>'; }).join('') + '</ul>');
    }
    h += '<p class="small muted">Unconfirmed ChatGPT reference, loaded ' + esc((R.loadedAt || '').slice(0, 16)) + ' CT.</p></section>';
    return h;
  }
  function pageLamps(arg) {
    var i = Math.max(0, Math.min(D.lamps.length - 1, parseInt(arg || '0', 10) || 0));
    var L = D.lamps[i];
    if (!L) return head('Lamps') + '<div class="empty">No products yet.</div>';
    var builds = D.builds.filter(function (b) { return b.lampId === L.id; }).length;
    var h = head(L.name, (L.nickname ? esc(L.nickname) + ' · ' : '') + 'Lamp ' + (i + 1) + ' of ' + D.lamps.length);
    h += '<div class="lamp-picker">' + D.lamps.map(function (x, j) { return '<a href="#lamps/' + j + '" class="' + (j === i ? 'active' : '') + '">' + esc(x.short || x.name) + '</a>'; }).join('') + '</div>';
    var lu = D.units.filter(function (u) { return u.lampId === L.id; });
    var chips = [];
    lu.forEach(function (u) { chips.push('<span class="chip st-' + esc(u.state || 'unknown') + '">' + esc(u.id) + ' · ' + esc(unitStateName(u.state)) + '</span>'); });
    if (L.batch) chips.push('<span class="chip">' + esc(L.batch) + '</span>');
    if (chips.length) h += '<div class="chips" id="lampChips">' + chips.join('') + '</div>';
    if (L.banner) h += '<div class="banner">' + esc(L.banner) + '</div>';
    if (L.photos && L.photos.length) h += '<div class="photos">' + L.photos.map(function (p) { return '<figure><img src="' + esc(p.src) + '" alt="' + esc(p.caption) + '" data-act="zoom"><figcaption>' + esc(p.caption) + '</figcaption></figure>'; }).join('') + '</div>';
    else h += '<div class="empty">No photos yet.</div>';
    h += '<div class="card"><div class="form-grid">' +
      '<label class="f"><span>Status</span><textarea class="in short" data-change="lampField" data-id="' + esc(L.id) + '" data-field="status" placeholder="' + UNKNOWN + '">' + esc(L.status || '') + '</textarea></label>' +
      '<label class="f"><span>Batch</span><input class="in" data-change="lampField" data-id="' + esc(L.id) + '" data-field="batch" value="' + esc(L.batch || '') + '" placeholder="' + UNKNOWN + '"></label></div>' +
      '<p class="muted small">Logged as built in this app: <b id="buildCount">' + builds + '</b></p>' +
      buildButtons(L, builds) +
      (ui.lastBuild && ui.lastBuild.lampId === L.id ? buildResultHTML(ui.lastBuild) + filmReminderHTML(L.id) : '') + '</div>';
    if (L.facts && L.facts.length) h += '<section class="section"><div class="section-title"><h2>Facts</h2></div><dl class="facts">' + L.facts.map(function (f) { return '<dt>' + esc(f.label) + '</dt><dd>' + unk(f.value) + estTag(f.est) + (f.source ? '<div class="source">' + esc(f.source) + '</div>' : '') + '</dd>'; }).join('') + '</dl></section>';
    h += buildRefHTML(L);
    h += '<section class="section"><div class="section-title"><h2>Parts used per lamp</h2><a class="small" href="#parts">Change amounts</a></div>';
    if (L.usage && L.usage.length) {
      h += '<div class="table-wrap"><table><thead><tr><th>Part</th><th class="num">Per lamp</th><th class="num">On hand</th></tr></thead><tbody>' + L.usage.map(function (u) {
        var it = item(u.itemId);
        return '<tr><td>' + esc(it ? it.name : u.itemId) + (u.note ? '<div class="small muted">' + esc(u.note) + '</div>' : '') + '</td><td class="num nowrap">' + (isNum(u.qty) ? fmtQty(u.qty) + ' ' + esc(it ? it.unit : '') : '<span class="unknown">Unknown</span>') + estTag(u.est) + '</td><td class="num nowrap">' + (it && isNum(it.onHand) ? fmtQty(it.onHand) + ' ' + esc(it.unit) : '<span class="unknown">Not counted</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    } else h += '<div class="empty">' + UNKNOWN + '. No parts list on file for this lamp.</div>';
    if (L.usageNote) h += '<p class="small muted">' + esc(L.usageNote) + '</p>';
    h += '</section>';
    h += '<section class="section"><div class="section-title"><h2>Print order</h2></div>' + (L.printOrder && L.printOrder.length ? '<ol class="plain">' + L.printOrder.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol>' : '<div class="empty">' + UNKNOWN + '</div>') + '</section>';
    h += checkList('Build checklist', L, 'build');
    h += unitsHTML(L);
    if (L.unknowns && L.unknowns.length) h += '<section class="section"><div class="section-title"><h2>Still unknown</h2></div><ul>' + L.unknowns.map(function (u) { return '<li class="muted">' + esc(u) + '</li>'; }).join('') + '</ul></section>';
    h += '<section class="section"><div class="section-title"><h2>Notes</h2></div><textarea class="in" data-change="lampField" data-id="' + esc(L.id) + '" data-field="notes" placeholder="Anything about this lamp">' + esc(L.notes || '') + '</textarea>' + (L.source ? '<div class="source">Sources: ' + esc(L.source) + '</div>' : '') + '</section>';
    h += '<div class="pager">' + (i > 0 ? '<a class="btn" href="#lamps/' + (i - 1) + '">&#8592; ' + esc(D.lamps[i - 1].short || D.lamps[i - 1].name) + '</a>' : '<span></span>') +
      (i < D.lamps.length - 1 ? '<a class="btn primary" id="nextLamp" href="#lamps/' + (i + 1) + '">Next: ' + esc(D.lamps[i + 1].short || D.lamps[i + 1].name) + ' &#8594;</a>' : '<span></span>') + '</div>';
    return h;
  }
  function buildButtons(L, builds) {
    if (L.production === false) return '<p class="small muted" id="buildOff">Mark lamp built is off for this one. It is a design or paused, not a lamp you make now.</p>';
    if (ui.buildAsk === L.id) {
      return '<div class="banner info" id="buildAsk"><b>Log one ' + esc(L.short || L.name) + ' build?</b> It takes the parts off your stock. It does not add a sellable lamp, only passing all 5 checks on a unit does that.' +
        '<div class="btn-row"><button class="btn primary" data-act="markBuilt" data-mode="parts" data-id="' + esc(L.id) + '">Parts only (it was already printed)</button>' +
        '<button class="btn" data-act="markBuilt" data-mode="full" data-id="' + esc(L.id) + '">Printed and built (filament and parts)</button>' +
        '<button class="btn ghost" data-act="buildCancel">Cancel</button></div></div>';
    }
    return '<div class="btn-row"><button class="btn primary" data-act="buildAsk" data-id="' + esc(L.id) + '">Mark lamp built</button>' +
      (builds ? '<button class="btn" data-act="undoBuilt" data-id="' + esc(L.id) + '">Undo last build</button>' : '') + '</div>';
  }
  function unitStateName(st) { return st || 'state Unknown, needs Mike'; }
  var UNIT_STATES = ['printing', 'printed', 'assembled', 'checked', 'reserved', 'packed', 'handed to carrier', 'failed'];
  // Timeline works for any product: tap a stage to stamp it with the time, tap again to clear it.
  function timelineHTML(u) {
    var order = ['printing', 'printed', 'assembled', 'checked', 'reserved', 'packed', 'handed to carrier'];
    var si = order.indexOf(u.state);
    return '<div class="timeline" id="tl-' + esc(u.id) + '">' + TIMELINE.map(function (st) {
      var t = (u.timeline || {})[st[0]], fromState = !t && ((st[0] === 'printed' && si >= 1) || (st[0] === 'assembled' && si >= 2) || (st[0] === 'sold' && si >= 4));
      return '<button type="button" class="tl-step' + (t || fromState ? ' on' : '') + '" data-act="tl" data-id="' + esc(u.id) + '" data-stage="' + st[0] + '"><span class="tl-dot"></span><span class="tl-n">' + st[1] + '</span><span class="tl-t">' + (t ? esc(niceDT(t.at)) : (fromState ? 'from state' : 'not yet')) + '</span></button>';
    }).join('') + '</div>';
  }
  function unitsHTML(L) {
    var list = D.units.filter(function (u) { return u.lampId === L.id; });
    var tmpl = L.qcTemplate || [];
    var h = '<section class="section" id="units"><div class="section-title"><h2>Units and QC checks</h2><span class="muted small">Only Mike passes a check, with initials and time</span></div>';
    if (!list.length) h += '<div class="empty">No units of this lamp on file.</div>';
    h += '<ul class="tasks">' + list.map(function (u) {
      var key = 'unit:' + u.id, n = (u.checks || []).filter(function (c) { return c && c.by === 'Mike'; }).length, passed = unitPassed(u);
      return '<li class="task ' + (isOpen(key) ? 'open' : '') + '" id="unit-' + esc(u.id) + '"><div class="t-row"><span class="tag ' + (passed ? 'ok' : 'unk') + '" style="margin:6px 0 0">' + (passed ? 'PASSED' : n + ' of 5') + '</span><button class="t-title" data-act="toggle" data-key="' + key + '">' + esc(u.id) + '<span class="chev">&#9656;</span><span class="t-meta">' + esc(u.state || '') + (u.reservedFor ? ' · reserved for ' + esc(u.reservedFor) : '') + '</span></button></div><div class="t-detail">' +
        (u.note ? '<p class="muted small">' + esc(u.note) + '</p>' : '') + timelineHTML(u) +
        '<div class="form-grid"><label class="f"><span>State</span><select class="in" data-change="unitField" data-field="state" data-id="' + esc(u.id) + '">' + UNIT_STATES.map(function (st) { return '<option' + (u.state === st ? ' selected' : '') + '>' + st + '</option>'; }).join('') + '</select></label>' +
        '<label class="f"><span>Reserved for order</span><input class="in" data-change="unitField" data-field="reservedFor" data-id="' + esc(u.id) + '" value="' + esc(u.reservedFor || '') + '" placeholder="blank = free to sell"></label></div>' +
        '<ul class="steps qc">' + tmpl.map(function (txt, i) {
          var c = (u.checks || [])[i];
          return '<li class="' + (c ? 'sdone' : '') + '"><span><b>' + esc(txt) + '</b>' + (L.qcHow && L.qcHow[i] ? '<br><span class="small muted">' + esc(L.qcHow[i]) + '</span>' : '') +
            (c ? '<br><span class="small ok-t">Passed by ' + esc(c.initials || c.by) + ', ' + niceDT(c.at) + '</span>' : '<br><span class="small muted">Not passed</span>') + '</span>' +
            (c ? '<button class="btn sm ghost" data-act="qcUndo" data-id="' + esc(u.id) + '" data-i="' + i + '">Undo</button>' : '<button class="btn sm" data-act="qcPass" data-id="' + esc(u.id) + '" data-i="' + i + '">Pass</button>') + '</li>';
        }).join('') + '</ul></div></li>';
    }).join('') + '</ul>';
    h += '<details class="adder" id="addUnit-' + esc(L.id) + '"><summary>+ Add a unit</summary><div class="inner"><form data-form="unitAdd" data-id="' + esc(L.id) + '" class="form-grid"><label class="f"><span>Unit id (like CACTUS-03)</span><input class="in" name="uid" required></label><label class="f"><span>&nbsp;</span><button class="btn" type="submit">Add unit</button></label></form></div></details>';
    return h + '</section>';
  }
  function checkList(title, L, field) {
    var list = L[field] || [];
    var h = '<section class="section"><div class="section-title"><h2>' + esc(title) + '</h2>' + (list.some(function (c) { return c.done; }) ? '<button class="btn sm ghost" data-act="lampClear" data-id="' + esc(L.id) + '" data-field="' + field + '">Untick all</button>' : '') + '</div>';
    if (!list.length) return h + '<div class="empty">' + UNKNOWN + '</div></section>';
    return h + '<ul class="steps">' + list.map(function (c, i) {
      return '<li class="' + (c.done ? 'sdone' : '') + '"><input type="checkbox" class="cb small" data-act="lampCheck" data-id="' + esc(L.id) + '" data-field="' + field + '" data-i="' + i + '" ' + (c.done ? 'checked' : '') + '><span>' + esc(c.text) + (c.how ? '<br><span class="small muted">' + esc(c.how) + '</span>' : '') + '</span></li>';
    }).join('') + '</ul></section>';
  }
  function filmReminderHTML(lampId) {
    var L = lampById(lampId); if (!L) return '';
    return '<div class="banner info" id="filmReminder"><b>Film this build.</b> A 10 second clip of the ' + esc(L.short || L.name) + ' lit up, while it is on the bench. <button class="btn sm" data-act="filmTask" data-id="' + esc(L.id) + '">Add to Content</button></div>';
  }
  function buildResultHTML(b) {
    var h = '<div class="banner info" id="buildResult"><b>Logged a build.</b> ';
    if (b.deducted.length) h += 'Took off: ' + b.deducted.map(function (d) { var it = item(d.itemId); return esc(fmtQty(d.qty) + ' ' + (it ? it.unit + ' ' + it.name : d.itemId)); }).join(', ') + '. ';
    if (b.printedSkipped && b.printedSkipped.length) h += '<br>Filament left alone (parts only build).';
    var negs = D.inventory.filter(function (it) { return isNum(it.onHand) && it.onHand < 0; });
    if (negs.length) h += '<br><b>Below zero now:</b> ' + negs.map(function (it) { return esc(it.name + ' ' + fmtQty(it.onHand)); }).join(', ') + '. Recount these.';
    if (b.skipped.length) h += '<br>Not taken off because nobody has counted it yet: ' + b.skipped.map(function (id) { var it = item(id); return esc(it ? it.name : id); }).join(', ') + '. Type the count in Parts & Filament.';
    var low = lowItems();
    var gk = {}; low.forEach(function (it) { gk[it.group || 'other'] = (gk[it.group || 'other'] || 0) + 1; });
    if (low.length) h += '<div class="chips small" id="lowKinds">' + Object.keys(gk).map(function (k) { return '<span class="tag low">' + esc(k) + ' low: ' + gk[k] + '</span>'; }).join(' ') + '</div>';
    if (low.length) h += '<br><b>Needs reorder:</b> ' + low.map(function (it) { return esc(it.name); }).join(', ') + ' · <a href="#restock">Open Restock</a>';
    return h + '</div>';
  }
  function markBuilt(lampId, mode) {
    var L = lampById(lampId); if (!L) return false;
    var b = { id: uid('b'), lampId: lampId, time: nowStamp(), by: who(), mode: mode || 'full', deducted: [], skipped: [], printedSkipped: [] };
    var plan = [];
    (L.usage || []).forEach(function (u) {
      var it = item(u.itemId);
      if (!it || !isNum(u.qty)) return;
      if (b.mode === 'parts' && it.group === 'filament') { b.printedSkipped.push(u.itemId); return; }
      if (!isNum(it.onHand)) { b.skipped.push(u.itemId); return; }
      plan.push({ it: it, u: u });
    });
    var neg = plan.filter(function (p) { return p.it.onHand - p.u.qty < 0; });
    if (neg.length && !confirm('These would go below zero:\n' + neg.map(function (p) { return p.it.name + ': ' + fmtQty(p.it.onHand) + ' ' + p.it.unit + ' on hand, needs ' + fmtQty(p.u.qty); }).join('\n') + '\n\nLog the build anyway? The counts will show as negative so you can fix them.')) return false;
    plan.forEach(function (p) { p.it.onHand = Math.round((p.it.onHand - p.u.qty) * 100) / 100; b.deducted.push({ itemId: p.u.itemId, qty: p.u.qty }); });
    D.builds.push(b);
    ui.lastBuild = b; ui.buildAsk = null; saveUI();
    save(); toast((L.short || L.name) + ' logged as built' + (b.mode === 'parts' ? ' (parts only)' : ''));
    return true;
  }
  function undoBuilt(lampId) {
    for (var i = D.builds.length - 1; i >= 0; i--) {
      var b = D.builds[i];
      if (b.lampId !== lampId) continue;
      b.deducted.forEach(function (d) { var it = item(d.itemId); if (it && isNum(it.onHand)) it.onHand = Math.round((it.onHand + d.qty) * 100) / 100; });
      D.builds.splice(i, 1); ui.lastBuild = null; saveUI(); save(); toast('Last build undone, parts put back'); return;
    }
  }

  /* ---------- 3 Money ---------- */
  function weekStart(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); var day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x; }
  function parseISO(s) { var p = (s || '').split('-'); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
  function sums(filter) {
    var inn = 0, out = 0;
    D.money.entries.forEach(function (e) { if (!filter(e)) return; var a = num(e.amount) || 0; if (e.type === 'in') inn += a; else out += a; });
    return { inn: inn, out: out, net: inn - out };
  }
  function statBlock(label, s, id) {
    return '<div class="stat" id="' + id + '"><div class="k">' + esc(label) + '</div><div class="v ' + (s.net >= 0 ? 'pos' : 'neg') + '">' + money(s.net) + '</div><div class="small muted">In ' + money(s.inn) + ' · Out ' + money(s.out) + '</div></div>';
  }
  // Estimate only. Uses logged sales (money in), open orders, stock that is ready, and ad spend. Never invents a sale.
  function forecast() {
    var now = new Date(), ins = D.money.entries.filter(function (e) { return e.type === 'in' && num(e.amount) > 0; });
    var monthStart = new Date(now.getFullYear(), now.getMonth(), 1), monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59);
    var by = D.money.goalBy ? parseISO(D.money.goalBy) : monthEnd; if (isNaN(by)) by = monthEnd;
    var inMonth = ins.filter(function (e) { var d = parseISO(e.date); return d >= monthStart && d <= now; }).reduce(function (a, e) { return a + num(e.amount); }, 0);
    var first = ins.length ? ins.map(function (e) { return parseISO(e.date); }).sort(function (a, b) { return a - b; })[0] : null;
    var spanDays = first ? Math.max(7, (now - first) / 86400000) : 0;
    var avgSale = ins.length ? ins.reduce(function (a, e) { return a + num(e.amount); }, 0) / ins.length : null;
    var prices = (D.money.calc.lamps || []).map(function (l) { return l.prices && l.prices.etsy; }).filter(isNum);
    var listPrice = prices.length ? prices.reduce(function (a, b) { return a + b; }, 0) / prices.length : null;
    var ready = D.units.filter(function (u) { return ['assembled', 'checked'].indexOf(u.state) >= 0 && !u.reservedFor; }).length;
    var coming = D.units.filter(function (u) { return ['printing', 'printed'].indexOf(u.state) >= 0; }).length;
    var openOrders = D.orders.filter(function (o) { return o.status !== 'shipped'; }).length;
    var monthAds = D.money.entries.filter(function (e) { return e.type === 'out' && e.adPlatform && parseISO(e.date) >= monthStart; }).reduce(function (a, e) { return a + num(e.amount); }, 0);
    var daysLeft = Math.max(0, (by - now) / 86400000);
    var f = { inMonth: inMonth, salesCount: ins.length, avgSale: avgSale, listPrice: listPrice, ready: ready, coming: coming, openOrders: openOrders, monthAds: monthAds, by: by, daysLeft: daysLeft, enough: ins.length >= 3 && spanDays >= 7 };
    if (f.enough) {
      f.perDay = ins.length / spanDays; f.expSales = Math.min(f.perDay * daysLeft, ready + coming);
      f.expected = inMonth + f.expSales * avgSale;
    }
    var gn = goalNow(now), g = gn ? gn.v : null, P = planOf();
    f.planAov = P ? num(P.scen.real.aov) : null; f.goalOwn = gn ? gn.own : false; f.goalProfit = gn ? gn.profit : null;
    if (isNum(g) && g > 0) {
      f.goal = g; f.need = Math.max(0, Math.ceil((g - inMonth) / (avgSale || f.planAov || listPrice || 80)));
      if (f.enough) {
        var lam = f.perDay * daysLeft, p = 0, term = Math.exp(-lam);
        for (var k = 0; k < f.need; k++) { p += term; term = term * lam / (k + 1); }
        f.chance = f.need === 0 ? 100 : (f.need > ready + coming ? 0 : Math.round(Math.max(0, Math.min(1, 1 - p)) * 100));
      }
    }
    return f;
  }

  /* ---------- Money plan (8 weeks). Inputs live in D.money.plan so Mike can edit them. Every number is EST. ---------- */
  var PLAN_KEYS = ['cons', 'real', 'stretch'];
  function planOf() { var P = D.money.plan; return P && P.scen && P.weeks && P.weeks.length ? P : null; }
  function dDays(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000) + 1; }
  function planCalc() {
    var P = planOf(); if (!P) return null;
    var out = { weeks: [], months: {}, tot: {} }, n = P.weeks.length;
    PLAN_KEYS.forEach(function (k) { out.tot[k] = { visits: 0, orders: 0, rev: 0, profit: 0 }; });
    P.weeks.forEach(function (w, i) {
      var days = dDays(w.start, w.end), row = { n: i + 1, start: w.start, end: w.end, days: days };
      PLAN_KEYS.forEach(function (k) {
        var S = P.scen[k], v1 = num(S.v1) || 0, v8 = num(S.v8) || 0;
        var visits = (v1 + (v8 - v1) * (n > 1 ? i / (n - 1) : 0)) * days / 7;
        var orders = Math.min((num(S.cap) || 0) * days / 7, visits * (num(S.conv) || 0) / 100);
        var r = { visits: visits, orders: orders, rev: orders * (num(S.aov) || 0), profit: orders * (num(S.ppo) || 0) };
        row[k] = r; ['visits', 'orders', 'rev', 'profit'].forEach(function (f) { out.tot[k][f] += r[f]; });
        for (var d = 0; d < days; d++) {
          var dt = parseISO(w.start); dt.setDate(dt.getDate() + d);
          var mk = dt.getFullYear() + '-' + pad(dt.getMonth() + 1);
          out.months[mk] = out.months[mk] || {}; var m = out.months[mk][k] = out.months[mk][k] || { orders: 0, rev: 0, profit: 0 };
          m.orders += r.orders / days; m.rev += r.rev / days; m.profit += r.profit / days;
        }
      });
      out.weeks.push(row);
    });
    return out;
  }
  function planActual() {
    var P = planOf(), st = P ? parseISO(P.start) : new Date(0), o = 0, inn = 0, outv = 0;
    D.money.entries.forEach(function (e) { var d = parseISO(e.date); if (d < st) return; var a = num(e.amount) || 0; if (e.type === 'in') { inn += a; if (/sale/i.test(e.category || '')) o++; } else outv += a; });
    return { orders: o, rev: inn, profit: inn - outv };
  }
  function planMonthTarget(now) {
    var c = planCalc(); if (!c) return null; var mk = now.getFullYear() + '-' + pad(now.getMonth() + 1);
    return c.months[mk] ? c.months[mk].real : null;
  }
  function goalNow(now) {
    var g = num(D.money.goal); if (isNum(g) && g > 0) return { v: g, own: true };
    var t = planMonthTarget(now || new Date()); return t && t.rev > 0 ? { v: Math.round(t.rev), own: false, profit: Math.round(t.profit) } : null;
  }
  function mileHit(m, a) { return (m.k === 'orders' ? a.orders : m.k === 'profit' ? a.profit : a.rev) >= m.at; }
  function mileWeek(m, c) {
    var cum = { orders: 0, rev: 0, profit: 0 };
    for (var i = 0; i < c.weeks.length; i++) { var r = c.weeks[i].real; cum.orders += r.orders; cum.rev += r.rev; cum.profit += r.profit; if (mileHit(m, cum)) return c.weeks[i]; }
    return null;
  }
  function moneyMilesHTML(compact) {
    var P = planOf(); if (!P || !(P.milestones || []).length) return '';
    var c = planCalc(), a = planActual(), ms = P.milestones, hit = ms.filter(function (m) { return mileHit(m, a); }).length;
    var next = ms.filter(function (m) { return !mileHit(m, a); })[0], nw = next ? mileWeek(next, c) : null;
    var pct = Math.round(100 * hit / ms.length);
    var h = '<div class="prog money-miles" id="moneyMiles"><div class="card-k">' + ic('money') + 'Money milestones <span class="tag est">EST</span></div><div class="prog-track"><i class="prog-fill" style="width:' + pct + '%"></i>' +
      ms.map(function (m, i) { return '<span class="prog-mark' + (mileHit(m, a) ? ' hit' : '') + '" style="left:' + Math.round(100 * (i + 1) / ms.length) + '%" title="' + esc(m.text) + '"></span>'; }).join('') + '</div>' +
      '<div class="prog-row"><span class="prog-msg" id="moneyNext">' + (next ? 'Next: ' + esc(next.text) + (nw ? '. Realistic plan gets there the week of ' + esc(niceDay(nw.start)) + '.' : '. Past the realistic plan, stretch only.') : 'Every milestone hit. Time for a bigger plan.') + '</span><span class="prog-n">' + hit + ' of ' + ms.length + '</span></div>';
    if (!compact) h += '<ul class="miles-list">' + ms.map(function (m) { var w = mileWeek(m, c), ok = mileHit(m, a); return '<li class="' + (ok ? 'hit' : '') + '">' + (ok ? ic('check') : '<span class="dot"></span>') + '<b>' + esc(m.text) + '</b><span class="muted small">' + (ok ? 'Done' : w ? 'Plan: week of ' + esc(niceDay(w.start)) : 'Stretch only') + '</span></li>'; }).join('') + '</ul><div class="small muted">Counts only real money you log here from ' + esc(niceDay(P.start)) + ' on. So far: ' + a.orders + ' sales, ' + money(a.rev) + ' in, ' + money(a.profit) + ' in minus out.</div>';
    return h + '</div>';
  }
  function niceDay(iso) { var d = parseISO(iso); return d.toLocaleDateString([], { month: 'short', day: 'numeric' }); }
  function r0(x) { return x >= 10 ? String(Math.round(x)) : x.toFixed(1); }
  function moneyPlanHTML() {
    var P = planOf(), h = '<section class="section" id="moneyPlan"><div class="section-title"><h2>8 week money plan <span class="tag est">EST</span></h2><span class="muted small">' + (P ? esc(niceDay(P.start)) + ' to ' + esc(niceDay(P.end)) : '') + '</span></div>';
    if (!P) return h + '<div class="empty">No plan loaded yet. Grok writes it into the shared data.</div></section>';
    var c = planCalc(), a = planActual();
    h += '<p class="small muted">' + esc(P.summary || '') + '</p><div class="grid3 plan-tiles">' + PLAN_KEYS.map(function (k) { var S = P.scen[k], t = c.tot[k];
      return '<div class="card plan-tile ' + k + '" id="plan-' + k + '"><div class="card-k">' + esc(S.label) + '</div><div class="plan-big">' + money(Math.round(t.profit)) + ' <span class="small muted">profit</span></div><div class="small muted">' + r0(t.orders) + ' orders · ' + money(Math.round(t.rev)) + ' in · ' + Math.round(t.visits) + ' visits over 8 weeks</div></div>'; }).join('') + '</div>';
    var mks = Object.keys(c.months).sort();
    h += '<div class="table-wrap"><table id="planMonths"><thead><tr><th>Month</th>' + PLAN_KEYS.map(function (k) { return '<th class="num">' + esc(P.scen[k].label) + '</th>'; }).join('') + '</tr></thead><tbody>' + mks.map(function (mk) {
      var d = parseISO(mk + '-01'), nm = d.toLocaleDateString([], { month: 'long', year: 'numeric' });
      return '<tr><td>' + esc(nm) + '</td>' + PLAN_KEYS.map(function (k) { var m = c.months[mk][k]; return '<td class="num"><b>' + money(Math.round(m.profit)) + '</b> profit<div class="small muted">' + r0(m.orders) + ' orders · ' + money(Math.round(m.rev)) + ' in</div></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    h += '<details class="mini" id="planWeeksBox"><summary>Week by week</summary><div class="table-wrap"><table id="planWeeks"><thead><tr><th>Week</th>' + PLAN_KEYS.map(function (k) { return '<th class="num">' + esc(P.scen[k].label) + '</th>'; }).join('') + '</tr></thead><tbody>' + c.weeks.map(function (w) {
      return '<tr><td class="nowrap">' + w.n + '. ' + esc(niceDay(w.start)) + ' to ' + esc(niceDay(w.end)) + '</td>' + PLAN_KEYS.map(function (k) { var r = w[k]; return '<td class="num"><b>' + money(Math.round(r.profit)) + '</b><div class="small muted">' + Math.round(r.visits) + ' visits · ' + r0(r.orders) + ' orders · ' + money(Math.round(r.rev)) + ' in</div></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></details>';
    h += moneyMilesHTML(false);
    h += '<div class="card must" id="mustTrue"><div class="card-k">' + ic('check') + 'What has to be true</div><p class="small muted">The realistic plan only works if these happen. Tick them as they do.</p><ul class="must-list">' + (P.must || []).map(function (m) {
      return '<li><label><input type="checkbox" data-change="planMust" data-id="' + esc(m.id) + '"' + (m.done ? ' checked' : '') + '> <span>' + esc(m.text) + '</span></label></li>'; }).join('') + '</ul></div>';
    h += '<details class="mini" id="planInputs"><summary>Change the numbers</summary><p class="small muted">Visits go up in a straight line from week 1 to week 8. Orders = visits x conversion, never more than what you can build a week. Profit per order is after postage, supplies, parts and fees.</p>' + PLAN_KEYS.map(function (k) { var S = P.scen[k];
      return '<form data-form="planEdit" data-id="' + k + '" class="form-grid card plan-form"><div class="card-k" style="grid-column:1/-1">' + esc(S.label) + '</div>' +
        [['v1', 'Visits a week, week 1'], ['v8', 'Visits a week, week 8'], ['conv', 'Conversion (%)'], ['aov', 'Average order ($)'], ['ppo', 'Profit per order ($)'], ['cap', 'Most you can build a week']].map(function (f) {
          return '<label class="f"><span>' + f[1] + '</span><input class="in" name="' + f[0] + '" inputmode="decimal" value="' + esc(String(S[f[0]])) + '"></label>'; }).join('') +
        '<label class="f"><span>&nbsp;</span><button class="btn" type="submit">Save</button></label>' + (S.why ? '<div class="small muted" style="grid-column:1/-1">' + esc(S.why) + '</div>' : '') + '</form>'; }).join('') + '</details>';
    h += '<details class="mini" id="planSources"><summary>Where the numbers come from</summary><ul class="small muted">' + (P.sources || []).map(function (x) { return '<li>' + esc(x.text) + (x.url ? ' <a href="' + esc(x.url) + '" target="_blank" rel="noopener">source</a>' : '') + '</li>'; }).join('') + '</ul>' + (P.unknowns && P.unknowns.length ? '<div class="small"><b>Unknown, needs Mike</b></div><ul class="small muted">' + P.unknowns.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '<div class="small muted">Made ' + esc(P.made || '') + ' by ' + esc(P.by || 'Grok') + '. Estimates, not promises.</div></details>';
    return h + '</section>';
  }
  function chanceHTML(compact) {
    var f = forecast(), byTxt = f.by.toLocaleDateString([], { month: 'short', day: 'numeric' });
    var h = '<div class="chance" id="chance"><div class="card-k">' + ic('flame') + 'Money target <span class="tag est">EST</span></div>';
    if (!f.goal) h += '<div class="chance-v">No target set yet.</div><div class="small muted">Set your own number on <a href="#money">Money</a>. Logged so far this month: ' + money(f.inMonth) + '.</div>';
    else {
      h += '<div class="chance-v"><b>' + money(f.inMonth) + '</b> of <b>' + money(f.goal) + '</b> in by ' + esc(byTxt) + '</div>' + (f.goalOwn ? '' : '<div class="small muted">Realistic plan target' + (f.goalProfit ? ', about ' + money(f.goalProfit) + ' profit' : '') + '. <a href="#money">See the plan</a>.</div>');
      if (f.chance !== undefined) h += '<div class="chance-p"><b>' + f.chance + '%</b> estimated chance at your current pace. ' + (f.need ? 'About ' + f.need + ' more ' + (f.need === 1 ? 'sale' : 'sales') + ' gets you there.' : 'You are there.') + '</div>';
      else h += '<div class="chance-p">No percent yet. It shows after 3 logged sales over a week, so it comes from real sales. About ' + f.need + ' more ' + (f.need === 1 ? 'order' : 'orders') + ' at ' + money(f.avgSale || f.planAov || f.listPrice || 80) + ' gets you there.</div>';
    }
    if (!compact) h += '<details class="mini"><summary>How this is worked out</summary><ul class="small muted">' +
      '<li>Sales logged: ' + f.salesCount + (f.avgSale ? ', average ' + money(f.avgSale) : '') + '. Only money in entries count.</li>' +
      '<li>Pace: ' + (f.enough ? (f.perDay * 7).toFixed(1) + ' sales a week' : 'Unknown, not enough sales logged') + '.</li>' +
      '<li>Ready to sell: ' + f.ready + ' units. Coming (printing or printed): ' + f.coming + '. Sales cannot go past what you have.</li>' +
      '<li>Open orders: ' + f.openOrders + ' (already paid, so already counted if logged).</li>' +
      '<li>Ad spend this month: ' + money(f.monthAds) + '.</li>' +
      '<li>Average order used when there are no sales: ' + (f.planAov ? money(f.planAov) + ' (plan, product plus shipping)' : f.listPrice ? money(f.listPrice) : 'Unknown') + '.</li>' +
      '<li>Target: ' + (f.goalOwn ? 'your own number.' : f.goal ? 'the realistic plan for this month. Type your own on Money to change it.' : 'none.') + '</li>' +
      '<li>This is an estimate, not a promise.</li></ul></details>';
    return h + '</div>';
  }
  function forecastHTML() {
    var f = forecast();
    return '<div class="card" id="forecast"><div class="card-k">' + ic('arrow') + 'Predicted incoming <span class="tag est">EST</span></div>' +
      (f.enough ? '<div class="goal-v"><b>' + money(f.expected) + '</b> by ' + esc(f.by.toLocaleDateString([], { month: 'short', day: 'numeric' })) + ' at your current pace</div><div class="small muted">' + money(f.inMonth) + ' logged plus about ' + f.expSales.toFixed(1) + ' more sales at ' + money(f.avgSale) + '. Capped at the ' + (f.ready + f.coming) + ' units you have or are making.</div>'
        : '<div class="goal-v">Unknown for now</div><div class="small muted">Needs at least 3 logged sales over a week. If every ready unit sold at list price: ' + (f.listPrice ? money(f.ready * f.listPrice) : 'Unknown') + ' (' + f.ready + ' ready). That is a ceiling, not a forecast.</div>') + '</div>';
  }
  function adSpendHTML() {
    var ads = D.money.entries.filter(function (e) { return e.type === 'out' && e.adPlatform; });
    var h = '<section class="section" id="adSpend"><div class="section-title"><h2>Ad spend</h2><span class="muted small">' + money(ads.reduce(function (a, e) { return a + num(e.amount); }, 0)) + ' total</span></div>';
    h += '<form data-form="adSave" class="form-grid card"><label class="f"><span>Day</span><input class="in" type="date" name="date" value="' + todayISO() + '"></label><label class="f"><span>Platform</span><select class="in" name="platform">' + AD_PLATFORMS.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></label><label class="f"><span>Spent ($)</span><input class="in" name="amount" inputmode="decimal" required placeholder="0.00"></label><label class="f"><span>&nbsp;</span><button class="btn primary" type="submit">Log ad spend</button></label></form>';
    var rows = AD_PLATFORMS.map(function (pl) {
      var sp = ads.filter(function (e) { return e.adPlatform === pl; }).reduce(function (a, e) { return a + num(e.amount); }, 0);
      var sales = D.money.entries.filter(function (e) { return e.type === 'in' && e.adPlatform === pl; });
      var inn = sales.reduce(function (a, e) { return a + num(e.amount); }, 0);
      return { pl: pl, sp: sp, n: sales.length, inn: inn };
    }).filter(function (r) { return r.sp || r.n; });
    h += rows.length ? '<div class="table-wrap"><table><thead><tr><th>Platform</th><th class="num">Spent</th><th class="num">Sales from ads</th><th class="num">Back per $1</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(r.pl) + '</td><td class="num">' + money(r.sp) + '</td><td class="num">' + r.n + ' · ' + money(r.inn) + '</td><td class="num">' + (r.sp ? '$' + (r.inn / r.sp).toFixed(2) : '<span class="faint">no spend</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">No ad spend logged. Log it by day above. To tie a sale to an ad, pick the platform under "Came from an ad" when you log the sale.</div>';
    return h + '</section>';
  }
  function goalHTML(inn, now) {
    var own = num(D.money.goal), hasOwn = isNum(own) && own > 0, gn = goalNow(now), g = gn ? gn.v : null, has = !!gn, pct = has ? Math.min(100, Math.round(100 * inn / g)) : 0;
    var mName = now.toLocaleDateString([], { month: 'long' });
    var anyIn = D.money.entries.some(function (e) { return e.type === 'in'; });
    return '<div class="card goal" id="goalStrip"><div class="goal-top"><div><div class="card-k">' + ic('money') + mName + ' goal</div>' +
      '<div class="goal-v"><b id="goalIn">' + money(inn) + '</b> in so far' + (has ? ' of <b>' + money(g) + '</b>' : '') + '</div>' +
      '<div class="small muted">Only real sales you logged below count. ' + (anyIn ? '' : 'No sales logged yet.') + '</div></div>' +
      '<div class="goal-ins"><label class="f goal-in"><span>Your own number for ' + esc(mName) + ' ($)</span><input class="in" data-change="moneyGoal" inputmode="decimal" placeholder="' + (has && !hasOwn ? 'Plan: ' + esc(String(g)) : 'Not set') + '" value="' + (hasOwn ? esc(String(own)) : '') + '"></label><label class="f goal-in"><span>By (blank = end of month)</span><input class="in" type="date" data-change="moneyGoalBy" value="' + esc(D.money.goalBy || '') + '"></label></div></div>' +
      (has ? '<div class="prog-track goal-track"><i class="prog-fill" style="width:' + pct + '%"></i></div><div class="small muted">' + pct + '% of ' + (hasOwn ? 'your number' : 'the realistic plan (EST' + (gn.profit ? ', about ' + money(gn.profit) + ' profit' : '') + ')') + (inn < g ? ', ' + money(g - inn) + ' to go.' : '. You hit it.') + '</div>' : '<div class="small muted">Goal not set. Type your own number and the bar shows up.</div>') + '</div>';
  }
  function pageMoney() {
    var now = new Date(), ws = weekStart(now), we = new Date(ws); we.setDate(ws.getDate() + 7);
    var week = sums(function (e) { var d = parseISO(e.date); return d >= ws && d < we; });
    var month = sums(function (e) { var d = parseISO(e.date); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); });
    var all = sums(function () { return true; });
    var h = head('Money', 'Every dollar in and out of the business. Log it the second it happens.');
    h += '<div class="grid3" style="margin-bottom:18px">' + statBlock('This week (Mon to Sun)', week, 'sumWeek') + statBlock('This month', month, 'sumMonth') + statBlock('All time in this app', all, 'sumAll') + '</div>';
    h += goalHTML(month.inn, now) + '<div class="grid2" style="margin-bottom:24px"><div class="card" style="margin:0">' + chanceHTML() + '</div>' + forecastHTML().replace('class="card"', 'class="card" style="margin:0"') + '</div>' + moneyPlanHTML() + adSpendHTML();
    var ed = ui.editMoney ? D.money.entries.filter(function (e) { return e.id === ui.editMoney; })[0] : null;
    var e = ed || { date: todayISO(), type: 'out' };
    h += '<div class="card"><h2>' + (ed ? 'Edit entry' : 'Log money') + '</h2><form data-form="moneySave" data-id="' + esc(ed ? ed.id : '') + '"><div class="form-grid">' +
      '<label class="f"><span>Date</span><input class="in" type="date" name="date" value="' + esc(e.date) + '" required></label>' +
      '<label class="f"><span>Money in or out</span><select class="in" name="type"><option value="out"' + (e.type === 'out' ? ' selected' : '') + '>Out (spent)</option><option value="in"' + (e.type === 'in' ? ' selected' : '') + '>In (got paid)</option></select></label>' +
      '<label class="f"><span>Amount ($)</span><input class="in" name="amount" inputmode="decimal" required value="' + esc(e.amount === undefined ? '' : e.amount) + '" placeholder="0.00"></label>' +
      '<label class="f"><span>Category</span><input class="in" name="category" list="moneyCats" value="' + esc(e.category || '') + '" placeholder="Filament, Shipping, Sale..."></label>' +
      '<label class="f"><span>Vendor or buyer</span><input class="in" name="vendor" value="' + esc(e.vendor || '') + '" placeholder="Amazon, Etsy, Pirate Ship..."></label>' +
      '<label class="f"><span>Note</span><input class="in" name="note" value="' + esc(e.note || '') + '"></label>' +
      '<label class="f"><span>Product (optional, for real profit per product)</span><select class="in" name="lampId"><option value="">Not tied to a product</option>' + D.lamps.map(function (L) { return '<option value="' + esc(L.id) + '"' + (e.lampId === L.id ? ' selected' : '') + '>' + esc(L.short || L.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f"><span>Order ID (optional)</span><input class="in" name="orderRef" value="' + esc(e.orderRef || '') + '"></label>' +
      '<label class="f"><span>Came from an ad (optional)</span><select class="in" name="adPlatform"><option value="">No, or not sure</option>' + AD_PLATFORMS.map(function (x) { return '<option' + (e.adPlatform === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label></div>' +
      '<datalist id="moneyCats">' + D.money.categories.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
      '<div class="btn-row"><button class="btn primary" type="submit">' + (ed ? 'Save changes' : 'Add entry') + '</button>' + (ed ? '<button class="btn" type="button" data-act="cancelMoney">Cancel</button>' : '') + '</div></form></div>';
    var rows = D.money.entries.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || (b.created || '').localeCompare(a.created || ''); });
    h += '<section class="section"><div class="section-title"><h2>Log</h2><span class="muted small" id="moneyCount">' + rows.length + ' entries</span></div>';
    if (!rows.length) h += '<div class="empty">Nothing logged yet. Start with the next thing you buy or sell.</div>';
    else h += '<div class="table-wrap"><table><thead><tr><th>Date</th><th>In/Out</th><th class="num">Amount</th><th>Category</th><th>Vendor</th><th>Product</th><th>Note</th><th></th></tr></thead><tbody>' + rows.map(function (r) {
      var rl = r.lampId ? lampById(r.lampId) : null;
      return '<tr><td class="nowrap">' + esc(r.date) + '</td><td>' + (r.type === 'in' ? '<span class="tag ok">IN</span>' : '<span class="tag low">OUT</span>') + '</td><td class="num">' + money(num(r.amount)) + '</td><td>' + esc(r.category) + '</td><td>' + esc(r.vendor) + '</td><td>' + (rl ? esc(rl.short || rl.name) : '') + (r.orderRef ? '<div class="small muted">' + esc(r.orderRef) + '</div>' : '') + '</td><td>' + esc(r.note) + (r.by ? ' <span class="faint small">(' + esc(r.by) + ')</span>' : '') + '</td><td class="nowrap"><button class="btn sm" data-act="editMoney" data-id="' + esc(r.id) + '">Edit</button> <button class="btn sm danger" data-act="delMoney" data-id="' + esc(r.id) + '">Delete</button></td></tr>';
    }).join('') + '</tbody></table></div>';
    h += '</section>' + realProfitHTML() + calcHTML();
    return h;
  }
  function realProfitHTML() {
    var rows = D.lamps.map(function (L) {
      var es = D.money.entries.filter(function (e) { return e.lampId === L.id; });
      if (!es.length) return null;
      var inn = 0, out = 0, sales = 0;
      es.forEach(function (e) { var a = num(e.amount) || 0; if (e.type === 'in') { inn += a; if (/sale/i.test(e.category || '')) sales++; } else out += a; });
      return { L: L, inn: inn, out: out, net: inn - out, sales: sales };
    }).filter(Boolean);
    var h = '<section class="section" id="realProfit"><div class="section-title"><h2>Real profit per product (from your log)</h2></div>';
    if (!rows.length) return h + '<div class="empty">Nothing tied to a product yet. When you log a sale, its label, or its fees, pick the product in the form and the real numbers show here.</div></section>';
    return h + '<div class="table-wrap"><table><thead><tr><th>Product</th><th class="num">Sales</th><th class="num">In</th><th class="num">Out</th><th class="num">Profit</th><th class="num">Per sale</th></tr></thead><tbody>' + rows.map(function (r) {
      return '<tr><td>' + esc(r.L.short || r.L.name) + '</td><td class="num">' + r.sales + '</td><td class="num">' + money(r.inn) + '</td><td class="num">' + money(r.out) + '</td><td class="num"><b>' + money(r.net) + '</b></td><td class="num">' + (r.sales ? money(r.net / r.sales) : '<span class="faint">no sale yet</span>') + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="small muted">A sale counts when its category says Sale. Out includes anything you tied to that product: labels, fees, parts.</p></section>';
  }
  function calcHTML() {
    var c = D.money.calc, lamps = c.lamps || [], dests = c.destinations || [], s = ui.calc || {};
    var lampId = (lamps.filter(function (l) { return l.id === s.lamp; })[0] || lamps[0] || {}).id;
    var carrier = s.carrier || c.defaultCarrier || 'old';
    function sel(id, label, opts, cur) { return '<label class="f"><span>' + label + '</span><select class="in" id="' + id + '">' + opts.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === cur ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select></label>'; }
    return '<section class="section"><div class="section-title"><h2>Profit per unit and break even</h2><button class="btn sm ghost" type="button" id="c-reset">Reset numbers</button></div><div class="card" id="calc">' +
      (c.note ? '<div class="banner">' + esc(c.note) + '</div>' : '') +
      '<div class="form-grid">' +
      sel('c-lamp', 'Lamp', lamps, lampId) +
      sel('c-channel', 'Where it sells', c.channels || [], s.channel || 'etsy') +
      sel('c-carrier', 'Box and carrier', c.carriers || [], carrier) +
      sel('c-dest', 'Ship to (Pirate Ship quote)', dests, s.dest || c.defaultDest) +
      sel('c-supply', 'Boxes and packing figure', c.supplyOptions || [], s.supply || '') +
      '</div><label class="f check-line" id="c-offsite-wrap"><input type="checkbox" class="cb small" id="c-offsite"' + (s.offsite ? ' checked' : '') + '> <span>This sale came from an Etsy offsite ad (adds 15% of the order, max $100)</span></label>' +
      '<div class="form-grid">' +
      '<label class="f"><span>Item price ($)</span><input class="in" id="c-price" inputmode="decimal"></label>' +
      '<label class="f"><span>Shipping the buyer pays ($)</span><input class="in" id="c-ship" inputmode="decimal"></label>' +
      '<label class="f"><span>Parts cost ($)</span><input class="in" id="c-parts" inputmode="decimal"></label>' +
      '<label class="f"><span>Boxes and packing ($)</span><input class="in" id="c-supplies" inputmode="decimal"></label>' +
      '<label class="f"><span>Postage I pay ($)</span><input class="in" id="c-post" inputmode="decimal"></label>' +
      '<label class="f"><span>Profit I want ($)</span><input class="in" id="c-target" inputmode="decimal"></label>' +
      '</div><p class="small muted">Numbers you type stay put when you change the lists above. Reset numbers puts the defaults back.</p><div id="c-out"></div><div id="c-src" class="source"></div></div></section>';
  }
  function wireCalc() {
    var c = D.money.calc; if (!$('#calc') || !c.lamps || !c.lamps.length) return;
    var fields = ['price', 'ship', 'parts', 'supplies', 'post', 'target'];
    var s = ui.calc = ui.calc || {}; s.touched = s.touched || {}; s.vals = s.vals || {};
    function curLamp() { return c.lamps.filter(function (l) { return l.id === $('#c-lamp').value; })[0]; }
    function curCh() { return (c.channels || []).filter(function (x) { return x.id === $('#c-channel').value; })[0] || {}; }
    function curCarrier() { return (c.carriers || []).filter(function (x) { return x.id === $('#c-carrier').value; })[0] || {}; }
    function curSupply() { return (c.supplyOptions || []).filter(function (x) { return x.id === $('#c-supply').value; })[0]; }
    function defaults() {
      var lamp = curLamp(), ch = s.channel, car = curCarrier();
      var dest = (c.destinations || []).filter(function (d) { return d.id === s.dest; })[0];
      var pr = lamp.prices && lamp.prices[ch], sc = c.shipCharged && c.shipCharged[ch];
      var sup = curSupply();
      var post = dest && dest.cost ? (typeof dest.cost === 'object' ? dest.cost[car.id] : dest.cost) : null;
      return { price: isNum(pr) ? pr.toFixed(2) : '', ship: isNum(sc) ? sc.toFixed(2) : '', parts: isNum(lamp.parts) ? lamp.parts.toFixed(2) : '',
        supplies: sup && isNum(sup.cost) ? sup.cost.toFixed(2) : '', post: isNum(post) ? post.toFixed(2) : '', target: isNum(c.targetProfit) ? String(c.targetProfit) : '' };
    }
    function fill(changed) {
      s.lamp = $('#c-lamp').value; s.channel = $('#c-channel').value; s.dest = $('#c-dest').value; s.carrier = $('#c-carrier').value;
      if (changed === 'carrier' || !s.supplyTouched) {
        var boxes = curCarrier().boxes, want = (c.supplyOptions || []).filter(function (o) { return o.boxes === boxes; })[0];
        if (want && changed !== 'supply') $('#c-supply').value = want.id;
      }
      if (changed === 'supply') s.supplyTouched = true;
      s.supply = $('#c-supply').value; s.offsite = $('#c-offsite').checked;
      $('#c-offsite-wrap').style.display = curCh().offsite ? '' : 'none';
      var d = defaults();
      fields.forEach(function (f) { $('#c-' + f).value = s.touched[f] ? (s.vals[f] || '') : d[f]; });
      saveUI(); compute();
    }
    function compute() {
      var lamp = curLamp(), ch = curCh(), car = curCarrier(), sup = curSupply();
      var v = {}; fields.forEach(function (f) { v[f] = num($('#c-' + f).value); });
      var missing = [], out = '';
      if (!isNum(v.price)) missing.push('item price');
      if (!isNum(v.parts)) missing.push('parts cost');
      if (!isNum(v.post)) missing.push('postage');
      if (!isNum(v.ship)) {
        if (c.shipCharged && c.shipCharged[ch.id] === null) missing.push('shipping the buyer pays');
        else v.ship = 0;
      }
      var shipNote = c.shipChargedNote && c.shipChargedNote[ch.id];
      if (shipNote) out += '<div class="banner">' + esc(shipNote) + '</div>';
      if (ch.est) out += '<div class="banner info">' + esc(ch.name) + ' fee ' + (ch.pct * 100).toFixed(1) + '% + $' + Number(ch.fixed).toFixed(2) + ' is EST: ' + esc(ch.source || '') + '</div>';
      if (ch.adsNote) out += '<p class="small muted">' + esc(ch.adsNote) + '</p>';
      if (car.boxes === 'two' && !D.settings.twoBoxLive) out += '<p class="small muted">Two box numbers are a plan. The boxes are not bought and the weights are guesses.</p>';
      if (sup && sup.boxes === 'old' && car.boxes === 'old') out += '<p class="small muted">Old box figure is only the box. Padding and tape cost for the old box are ' + UNKNOWN + '.</p>';
      if (missing.length) { $('#c-out').innerHTML = out + '<div class="empty" id="c-missing">Profit: ' + UNKNOWN + '. Missing: ' + missing.join(', ') + '.</div>'; $('#c-src').textContent = lamp && lamp.source ? 'Parts: ' + lamp.source : ''; return; }
      var P = isNum(ch.pct) ? ch.pct : 0, F = isNum(ch.fixed) ? ch.fixed : 0;
      var revenue = v.price + v.ship, fees = P * revenue + F, cost = v.parts + (v.supplies || 0) + v.post;
      var off = (ch.offsite && $('#c-offsite').checked) ? Math.min(ch.offsite * revenue, ch.offsiteCap || 1e9) : 0;
      var P2 = P + ((ch.offsite && $('#c-offsite').checked) ? ch.offsite : 0);
      var profit = revenue - cost - fees - off;
      var breakEven = (cost + F) / (1 - P2) - v.ship;
      var forTarget = isNum(v.target) ? (cost + F + v.target) / (1 - P2) - v.ship : null;
      out += '<div class="grid3" style="margin-top:8px">' +
        '<div class="stat"><div class="k">Profit per unit</div><div class="v ' + (profit >= 0 ? 'pos' : 'neg') + '" id="c-profit">' + money(profit) + '</div><div class="small muted">after fees, before your time</div></div>' +
        '<div class="stat"><div class="k">Break even price</div><div class="v" id="c-be">' + money(breakEven) + '</div><div class="small muted">item price where profit is $0</div></div>' +
        '<div class="stat"><div class="k">Price for ' + (isNum(v.target) ? '$' + v.target : 'target') + ' profit</div><div class="v">' + (forTarget === null ? '<span class="unknown">set a target</span>' : money(forTarget)) + '</div><div class="small muted">same shipping charge</div></div></div>' +
        '<div class="table-wrap" style="margin-top:16px"><table><tbody>' +
        '<tr><td>Buyer pays (item + shipping)</td><td class="num">' + money(revenue) + '</td></tr>' +
        '<tr><td>Parts' + estTag(lamp && lamp.partsEst) + '</td><td class="num">-' + money(v.parts) + '</td></tr>' +
        '<tr><td>Boxes and packing' + estTag(sup ? sup.est : true) + '</td><td class="num">-' + money(v.supplies || 0) + '</td></tr>' +
        '<tr><td>Postage, ' + esc(car.name || '') + estTag(car.est) + '</td><td class="num">-' + money(v.post) + '</td></tr>' +
        '<tr><td>' + esc(ch.name || '') + ' fees (' + (P * 100).toFixed(1) + '% + $' + F.toFixed(2) + ')' + estTag(ch.est) + '</td><td class="num">-' + money(fees) + '</td></tr>' +
        (off ? '<tr><td>Etsy offsite ad fee (15%)</td><td class="num">-' + money(off) + '</td></tr>' : '') +
        '<tr><td><b>Profit</b></td><td class="num"><b>' + money(profit) + '</b></td></tr></tbody></table></div>';
      $('#c-out').innerHTML = out;
      $('#c-src').textContent = (lamp && lamp.source ? 'Parts: ' + lamp.source + '. ' : '') + (sup ? 'Packing: ' + sup.name + '. ' : '') + (ch.source ? 'Fees: ' + ch.source : '');
    }
    $('#c-lamp').onchange = function () { fill('lamp'); };
    $('#c-channel').onchange = function () { fill('channel'); };
    $('#c-dest').onchange = function () { fill('dest'); };
    $('#c-carrier').onchange = function () { fill('carrier'); };
    $('#c-supply').onchange = function () { fill('supply'); };
    $('#c-offsite').onchange = function () { s.offsite = this.checked; saveUI(); compute(); };
    $('#c-reset').onclick = function () { s.touched = {}; s.vals = {}; s.supplyTouched = false; fill('reset'); toast('Calculator back to defaults'); };
    fields.forEach(function (f) { $('#c-' + f).oninput = function () { s.touched[f] = true; s.vals[f] = this.value; saveUI(); compute(); }; });
    fill('init');
  }

  /* ---------- 4 Parts & Filament ---------- */
  function status(it) {
    if (!isNum(it.onHand)) return { k: 'unk', t: 'Not counted' };
    if (it.onHand <= 0) return { k: 'out', t: 'Out' };
    if (isNum(it.reorderAt) && it.onHand <= it.reorderAt) return { k: 'low', t: 'Low' };
    if (!isNum(it.reorderAt)) return { k: 'unk', t: 'No reorder level' };
    return { k: 'ok', t: 'OK' };
  }
  function lowItems() { return D.inventory.filter(function (it) { var s = status(it).k; return s === 'low' || s === 'out'; }); }
  function countModeHTML() {
    var i = Math.max(0, Math.min(D.inventory.length - 1, ui.countIdx || 0)), it = D.inventory[i];
    var h = head('Count mode', 'Item ' + (i + 1) + ' of ' + D.inventory.length + '. Type what you have, then Next.', '<button class="btn" data-act="countExit">Done counting</button>');
    if (!it) return h;
    var lp = it.lastPaid;
    return h + '<div class="card count-card" id="countCard"><div class="small muted">' + esc((GROUPS.filter(function (g) { return g.id === it.group; })[0] || {}).name || '') + '</div><h2 style="font-size:1.5em">' + esc(it.name) + '</h2>' +
      (it.notes ? '<p class="muted">' + esc(it.notes) + '</p>' : '') + (lp && lp.pack ? '<p class="small muted">Usually bought as ' + esc(lp.pack) + '</p>' : '') +
      '<label class="f"><span>On hand (' + esc(it.unit) + ')</span><input class="in big" id="countInput" data-change="countValue" data-id="' + esc(it.id) + '" inputmode="decimal" value="' + (isNum(it.onHand) ? fmtQty(it.onHand) : '') + '" placeholder="?"></label>' +
      '<div class="btn-row"><button class="btn" data-act="countStep" data-d="-1"' + (i === 0 ? ' disabled' : '') + '>&#8592; Back</button><button class="btn primary" data-act="countStep" data-d="1"' + (i === D.inventory.length - 1 ? ' disabled' : '') + '>Next &#8594;</button></div>' +
      '<p class="small muted">Filament: weigh the spool and take off the empty spool weight. Leave it blank if you do not have it in front of you.</p></div>';
  }
  // Fill meter: full at 3x the reorder level. No meter when the count or the level is unknown.
  function meterHTML(it) {
    if (!isNum(it.onHand) || !isNum(it.reorderAt) || it.reorderAt <= 0) return '';
    var f = Math.max(0, Math.min(1, it.onHand / (it.reorderAt * 3)));
    return '<span class="meter' + (it.onHand <= it.reorderAt ? ' low' : '') + '" title="' + Math.round(f * 100) + '% of a full shelf (3x reorder level)"><i style="width:' + Math.max(4, Math.round(f * 100)) + '%"></i></span>';
  }
  function pageParts() {
    if (ui.countMode) return countModeHTML();
    var h = head('Parts & Filament', 'What you have, what each product uses, and when to reorder.', '<button class="btn" data-act="countMode">Count mode</button>');
    var low = lowItems();
    var unknownCount = D.inventory.filter(function (i) { return !isNum(i.onHand); }).length;
    if (unknownCount) h += '<div class="banner">' + unknownCount + ' items have no count yet. Nobody has counted stock (the Workshop sheet is blank too). Tap Count mode to go one item at a time, or type in the On hand boxes. The app does the math from then on.</div>';
    h += '<div class="btn-row"><button class="btn sm" data-act="suggestReorder">Suggest reorder levels (2 builds worth)</button></div>';
    h += '<div class="card top3" id="needsReorder"><h2>Needs reorder</h2>' + (low.length ? '<ul>' + low.map(function (it) { return '<li><span>' + esc(it.name) + ' · ' + fmtQty(it.onHand) + ' ' + esc(it.unit) + ' left</span>' + meterHTML(it) + '</li>'; }).join('') + '</ul><a class="btn sm" href="#restock">Open Restock</a>' : '<p class="muted">Nothing is low right now' + (unknownCount ? ' (only counts items that have a count and a reorder level)' : '') + '.</p>') + '</div>';
    GROUPS.forEach(function (g) {
      var list = D.inventory.filter(function (it) { return it.group === g.id; });
      h += '<section class="section"><div class="section-title"><h2>' + esc(g.name) + '</h2><span class="muted small">' + list.length + ' items</span></div>';
      if (!list.length) { h += '<div class="empty">None yet.</div></section>'; return; }
      h += '<div class="table-wrap"><table class="inv"><thead><tr><th>Item</th><th>On hand</th><th>Reorder at</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (it) {
        var st = status(it), step = it.unit === 'g' ? 100 : 1;
        if (ui.editItem === it.id) return '<tr><td colspan="5">' + itemForm(it) + '</td></tr>';
        return '<tr id="inv-' + esc(it.id) + '"><td data-l="Item"><b>' + esc(it.name) + '</b><div class="small muted">' + esc(it.unit) + (it.vendor ? ' · ' + esc(it.vendor) : '') + (it.notes ? ' · ' + esc(it.notes) : '') + '</div></td>' +
          '<td data-l="On hand" class="nowrap"><span class="qty-ctl"><button data-act="qty" data-id="' + esc(it.id) + '" data-d="-' + step + '" aria-label="Less">&minus;</button><input data-change="onHand" data-id="' + esc(it.id) + '" inputmode="decimal" value="' + (isNum(it.onHand) ? fmtQty(it.onHand) : '') + '" placeholder="?" aria-label="On hand"><button data-act="qty" data-id="' + esc(it.id) + '" data-d="' + step + '" aria-label="More">+</button></span>' + meterHTML(it) + '</td>' +
          '<td data-l="Reorder at"><input class="in rq" data-change="reorderAt" data-id="' + esc(it.id) + '" inputmode="decimal" value="' + (isNum(it.reorderAt) ? fmtQty(it.reorderAt) : '') + '" placeholder="?" aria-label="Reorder at"></td>' +
          '<td data-l="Status"><span class="tag ' + st.k + '">' + st.t + '</span></td>' +
          '<td class="nowrap"><button class="btn sm" data-act="editItem" data-id="' + esc(it.id) + '">Edit</button></td></tr>';
      }).join('') + '</tbody></table></div></section>';
    });
    h += '<details class="adder" id="addItem"><summary>+ Add an item</summary><div class="inner">' + itemForm(null) + '</div></details>';
    h += '<section class="section"><div class="section-title"><h2>What each product uses</h2></div><p class="muted small">This is what "Mark built" takes off. EST means nobody has weighed or sliced it for real yet. Type a real number and the EST tag goes away.</p><ul class="tasks">';
    D.lamps.forEach(function (L) {
      var key = 'usage:' + L.id;
      h += '<li class="task ' + (isOpen(key) ? 'open' : '') + '"><div class="t-row"><button class="t-title" data-act="toggle" data-key="' + key + '">' + esc(L.name) + '<span class="chev">&#9656;</span><span class="t-meta">' + (L.usage || []).length + ' parts listed</span></button></div><div class="t-detail">' +
        '<div class="table-wrap"><table><thead><tr><th>Part</th><th>Per lamp</th><th></th></tr></thead><tbody>' + (L.usage || []).map(function (u, i) {
          var it = item(u.itemId);
          return '<tr><td>' + esc(it ? it.name : u.itemId) + estTag(u.est) + '<div class="small muted">' + esc(u.note || '') + '</div></td><td class="nowrap"><input class="in rq" data-change="usageQty" data-id="' + esc(L.id) + '" data-i="' + i + '" value="' + (isNum(u.qty) ? fmtQty(u.qty) : '') + '" placeholder="?"> ' + esc(it ? it.unit : '') + '</td><td><button class="btn sm danger" data-act="usageDel" data-id="' + esc(L.id) + '" data-i="' + i + '">Remove</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<form class="form-grid" data-form="usageAdd" data-id="' + esc(L.id) + '"><label class="f"><span>Add part</span><select class="in" name="itemId">' + D.inventory.map(function (it) { return '<option value="' + esc(it.id) + '">' + esc(it.name) + '</option>'; }).join('') + '</select></label><label class="f"><span>Amount per lamp</span><input class="in" name="qty" inputmode="decimal" required></label><label class="f"><span>&nbsp;</span><button class="btn" type="submit">Add</button></label></form>' +
        '</div></li>';
    });
    h += '</ul></section>';
    h += '<section class="section"><div class="section-title"><h2>Packing used per shipped order</h2></div><p class="muted small">Taken off when an order reaches Packed. Old box orders use the old box lines, two box orders use the two box lines. Estimates from the Workshop Coordinator kraft paper plan.</p><div class="table-wrap"><table><tbody>' + (D.packUsage || []).map(function (u) { var it = item(u.itemId); return '<tr><td>' + esc(it ? it.name : u.itemId) + estTag(u.est) + (u.box ? '<div class="small muted">' + (u.box === 'old' ? 'old box orders' : 'two box orders') + '</div>' : '') + (u.note ? '<div class="small muted">' + esc(u.note) + '</div>' : '') + '</td><td class="num">' + (isNum(u.qty) ? fmtQty(u.qty) + ' ' + esc(it ? it.unit : '') : '<span class="unknown">Unknown</span>') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
    var hist = D.builds.slice().reverse().slice(0, 30);
    h += '<section class="section"><div class="section-title"><h2>Build history</h2></div>' + (hist.length ? '<div class="table-wrap"><table><thead><tr><th>When</th><th>Lamp</th><th>Took off</th></tr></thead><tbody>' + hist.map(function (b) { var L = lampById(b.lampId); return '<tr><td class="nowrap">' + niceTime(b.time) + (b.by ? '<div class="small muted">' + esc(b.by) + '</div>' : '') + '</td><td>' + esc(L ? L.name : b.lampId) + '</td><td class="small">' + (b.deducted.map(function (d) { var it = item(d.itemId); return esc(fmtQty(d.qty) + ' ' + (it ? it.unit + ' ' + it.name : d.itemId)); }).join(', ') || 'Nothing (no counts set)') + (b.skipped.length ? '<br><span class="muted">Skipped, not counted: ' + b.skipped.length + '</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">No builds logged yet. Hit "Mark lamp built" on a lamp page.</div>') + '</section>';
    return h;
  }
  function itemForm(it) {
    var x = it || { group: 'filament', unit: 'g' };
    var lp = x.lastPaid || {};
    return '<form data-form="itemSave" data-id="' + esc(x.id || '') + '"><div class="form-grid">' +
      '<label class="f"><span>Name</span><input class="in" name="name" required value="' + esc(x.name || '') + '"></label>' +
      '<label class="f"><span>Group</span><select class="in" name="group">' + GROUPS.map(function (g) { return '<option value="' + g.id + '"' + (x.group === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f"><span>Unit (g, pcs, ft, roll)</span><input class="in" name="unit" value="' + esc(x.unit || '') + '"></label>' +
      '<label class="f"><span>On hand</span><input class="in" name="onHand" inputmode="decimal" value="' + (isNum(x.onHand) ? x.onHand : '') + '"></label>' +
      '<label class="f"><span>Reorder when at or below</span><input class="in" name="reorderAt" inputmode="decimal" value="' + (isNum(x.reorderAt) ? x.reorderAt : '') + '"></label>' +
      '<label class="f"><span>Where I buy it</span><input class="in" name="vendor" value="' + esc(x.vendor || '') + '"></label>' +
      '<label class="f"><span>Link</span><input class="in" name="link" value="' + esc(x.link || '') + '"></label>' +
      '<label class="f"><span>Last paid ($)</span><input class="in" name="lpPrice" inputmode="decimal" value="' + (isNum(lp.price) ? lp.price : '') + '"></label>' +
      '<label class="f"><span>For how much (pack)</span><input class="in" name="lpPack" value="' + esc(lp.pack || '') + '"></label>' +
      '<label class="f"><span>Date paid</span><input class="in" type="date" name="lpDate" value="' + esc(lp.date || '') + '"></label>' +
      '<label class="f"><span>Notes</span><input class="in" name="notes" value="' + esc(x.notes || '') + '"></label></div>' +
      '<div class="btn-row"><button class="btn primary" type="submit">Save</button>' + (x.id ? '<button class="btn" type="button" data-act="cancelItem">Cancel</button><button class="btn danger" type="button" data-act="delItem" data-id="' + esc(x.id) + '">Delete item</button>' : '') + '</div></form>';
  }

  /* ---------- 5 Restock ---------- */
  function pageRestock() {
    var h = head('Restock', 'Your shopping list and the packaging to order, with links.');
    h += resupplyHTML();
    h += '<div class="banner">Prices here are only what someone actually saw, with the date and the store. Prices change, so check the link before you buy. Nothing here buys anything.</div>';
    var low = lowItems();
    var list = low.concat(D.inventory.filter(function (it) { return it.onList && low.indexOf(it) < 0; }));
    h += '<section class="section"><div class="section-title"><h2>Shopping list</h2><span class="muted small" id="shopCount">' + list.length + ' items</span></div>';
    if (!list.length) h += '<div class="empty">Nothing on the list. Items land here when on hand drops to the reorder level, or when you tap "Add to list" below.</div>';
    list.forEach(function (it) { h += restockCard(it, true); });
    h += '</section><section class="section"><div class="section-title"><h2>Everything I buy</h2></div>';
    D.inventory.filter(function (it) { return list.indexOf(it) < 0; }).forEach(function (it) { h += restockCard(it, false); });
    h += '</section>';

    var deals = D.restock.deals.slice().sort(function (a, b) { return (b.seen || '').localeCompare(a.seen || ''); });
    h += '<section class="section"><div class="section-title"><h2>Deal finds</h2><span class="muted small">Grok Bot and the other bots add rows here</span></div>';
    h += deals.length ? '<div class="table-wrap"><table><thead><tr><th>Item</th><th class="num">Price</th><th>Seen</th><th>Where</th><th>Found by</th><th></th></tr></thead><tbody>' + deals.map(function (d) {
      var it = item(d.itemId);
      return '<tr' + (d.stale ? ' class="stale"' : '') + '><td><b>' + esc(d.itemName || (it ? it.name : '')) + '</b>' + (d.stale ? ' <span class="tag unk">STALE</span>' : '') + '<div class="small muted">' + esc(d.note || '') + '</div></td><td class="num nowrap">' + money(num(d.price)) + (d.pack ? '<div class="small muted">' + esc(d.pack) + '</div>' : '') + '</td><td class="nowrap">' + esc(d.seen || '') + '</td><td>' + (d.url ? '<a href="' + esc(d.url) + '" target="_blank" rel="noopener">' + esc(d.source || 'link') + '</a>' : esc(d.source || '')) + '</td><td>' + esc(d.foundBy || '') + '</td><td><button class="btn sm danger" data-act="delDeal" data-id="' + esc(d.id) + '">Delete</button></td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="empty">No deal finds yet.</div>';
    h += '<details class="adder" id="addDeal"><summary>+ Add a deal I saw</summary><div class="inner"><form data-form="dealSave"><div class="form-grid">' +
      '<label class="f"><span>Item</span><select class="in" name="itemId">' + D.inventory.map(function (it) { return '<option value="' + esc(it.id) + '">' + esc(it.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f"><span>Price ($)</span><input class="in" name="price" inputmode="decimal" required></label>' +
      '<label class="f"><span>Pack (like 2 kg, 25 boxes)</span><input class="in" name="pack"></label>' +
      '<label class="f"><span>Store</span><input class="in" name="source" required></label>' +
      '<label class="f"><span>Link</span><input class="in" name="url"></label>' +
      '<label class="f"><span>Date seen</span><input class="in" type="date" name="seen" value="' + todayISO() + '"></label>' +
      '<label class="f"><span>Note</span><input class="in" name="note"></label></div><div class="btn-row"><button class="btn primary" type="submit">Add deal</button></div></form></div></details></section>';
    return h;
  }
  var PACK_STATUSES = ['Not ordered', 'In cart, not ordered', 'Ordered', 'Have it', 'Skip'];
  function packTag(st) { return st === 'Ordered' || st === 'Have it' ? 'ok' : st === 'In cart, not ordered' ? 'low' : 'unk'; }
  function packLabel(x) {
    var lb = x.label || (x.needsBrowser ? 'needs-browser' : '');
    if (!lb) return '';
    var k = /verified/i.test(lb) ? 'ok' : /needs-browser/i.test(lb) ? 'low' : 'unk';
    return ' <span class="tag ' + k + '">' + esc(lb) + '</span>';
  }
  function packCard(x) {
    var per = x.perUnit || x.perLamp || '';
    return '<div class="card pack-card' + (x.recommended ? ' is-rec' : '') + '" id="rs-' + esc(x.id) + '"><div class="pack-top"><div><b>' + esc(x.item) + '</b> <span class="tag ' + packTag(x.status) + '">' + esc(x.status || 'Not ordered') + '</span>' + (x.recommended ? ' <span class="tag ok">Recommended</span>' : '') +
      '<div class="small muted">' + (x.qty ? esc(x.qty) + (x.where ? ' · ' : '') : '') + esc(x.where || '') + '</div></div>' +
      '<div class="btn-row">' + (x.url ? '<a class="btn sm primary" href="' + esc(x.url) + '" target="_blank" rel="noopener">Open link</a>' : '') +
      (x.status !== 'Ordered' && x.status !== 'Have it' && x.status !== 'Skip' ? '<button class="btn sm" data-act="resupplyOrdered" data-id="' + esc(x.id) + '">I ordered this</button>' : '') + '</div></div>' +
      '<div class="pack-facts"><div><div class="small muted">Price</div>' + (x.price ? esc(x.price) : '<span class="unknown">' + UNKNOWN + '</span>') + packLabel(x) + '</div>' +
      (per ? '<div><div class="small muted">Per box or unit</div>' + esc(per) + '</div>' : '') +
      (x.seen ? '<div><div class="small muted">Price seen</div>' + esc(x.seen) + '</div>' : '') + '</div>' +
      (x.note ? '<p class="small muted pack-note">' + esc(x.note) + '</p>' : '') +
      '<label class="f pack-st"><span>Status</span><select class="in sm" data-change="resupplyStatus" data-id="' + esc(x.id) + '">' + PACK_STATUSES.map(function (st) { return '<option' + (x.status === st ? ' selected' : '') + '>' + st + '</option>'; }).join('') + '</select></label></div>';
  }
  function packGroup(r, group) { return (r.rows || []).filter(function (x) { return x.group === group || (group === 'must' && x.group === 'first'); }); }
  function packPlansHTML(r) {
    var plans = r.plans || []; if (!plans.length) return '';
    var h = '<div class="pack-block" id="packTotals"><div class="card-k">Totals before tax</div><p class="small muted">Nothing in these totals is ordered. Tax is EST 8.25%.</p>';
    if (r.recommend) h += '<p class="small">' + esc(r.recommend) + '</p>';
    h += '<div class="table-wrap"><table><thead><tr><th>Plan</th><th>What it includes</th><th class="num">Before tax</th><th class="num">With tax EST</th></tr></thead><tbody>' + plans.map(function (p) {
      return '<tr><td><b>' + esc(p.label) + '</b></td><td class="small">' + esc(p.includes || '') + (p.totalIfNote ? '<div class="muted">' + esc(p.totalIfNote) + ': ' + money(p.totalIf) + '</div>' : '') + '</td><td class="num"><b>' + money(p.total) + '</b>' + (isNum(p.inCart) ? '<div class="small muted">' + money(p.inCart) + ' in the cart now</div>' : '') + '</td><td class="num">' + (isNum(p.tax) ? money(p.tax) : '') + '</td></tr>';
    }).join('') + '</tbody></table></div></div>';
    return h;
  }
  function resupplyHTML() {
    var r = D.restock.resupply; if (!r || !r.rows || !r.rows.length) return '';
    var must = packGroup(r, 'must'), later = packGroup(r, 'later'), scale = packGroup(r, 'scale'), cont = packGroup(r, 'contingency'), alts = packGroup(r, 'alts');
    var rest = r.rows.filter(function (x) { return ['must', 'first', 'later', 'scale', 'contingency', 'alts'].indexOf(x.group) < 0; });
    var open = r.rows.filter(function (x) { return x.status === 'Not ordered' || x.status === 'In cart, not ordered'; }).length;
    var h = '<section class="section" id="resupply"><div class="section-title"><h2>Packaging to order</h2><span class="muted small">' + open + ' still to order</span></div>';
    if (r.note) h += '<div class="banner">' + esc(r.note) + '</div>';
    if (must.length) {
      h += '<div class="pack-block" id="packMust"><div class="card-k">Must-have now</div>';
      if (r.cartNote) h += '<p class="small muted">' + esc(r.cartNote) + (isNum(r.cartTotal) ? ' Cart subtotal ' + money(r.cartTotal) + ' before tax' + (isNum(r.taxEst) ? ' (tax EST ' + r.taxEst + '%)' : '') + '.' : '') + '</p>';
      h += must.map(packCard).join('');
      if (isNum(r.cartTotal)) h += '<div class="pack-total"><b>Cart subtotal ' + money(r.cartTotal) + '</b><span class="small muted"> (C1 and C2) before tax. Not ordered. With the kraft roll at $34.00: $117.97.</span></div>';
      h += '</div>';
    }
    if (scale.length) h += '<div class="pack-block" id="packScale"><div class="card-k">Shipping scale</div><p class="small muted">Not part of the packaging cart. Do not add until you say so. Listing accuracy is not a test; check it with a known weight after it arrives.</p>' + scale.map(packCard).join('') + '</div>';
    if (later.length) h += '<div class="pack-block" id="packLater"><div class="card-k">Later, after you count what you have</div>' + later.map(packCard).join('') + '</div>';
    if (cont.length) h += '<div class="pack-block" id="packContingency"><div class="card-k">Contingency, only if the 16x8x8 does not fit</div>' + cont.map(packCard).join('') + '</div>';
    if (alts.length) h += '<div class="pack-block" id="packAlts"><div class="card-k">Alternates</div>' + alts.map(packCard).join('') + '</div>';
    h += packPlansHTML(r);
    if (rest.length) h += '<details class="mini" id="packFile"><summary>Also on file (' + rest.length + ')</summary>' + rest.map(packCard).join('') + '</details>';
    if (r.source) h += '<div class="source">' + esc(r.source) + '</div>';
    return h + '</section>';
  }
  function restockCard(it, onList) {
    var st = status(it), lp = it.lastPaid;
    var deals = D.restock.deals.filter(function (d) { return d.itemId === it.id && !d.stale; }).sort(function (a, b) { var ua = isNum(a.unitPrice) ? a.unitPrice : 1e9, ub = isNum(b.unitPrice) ? b.unitPrice : 1e9; return ua - ub || (b.seen || '').localeCompare(a.seen || ''); });
    var best = deals[0];
    return '<div class="card rcard" style="padding:16px 18px;margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>' + esc(it.name) + '</b> <span class="tag ' + st.k + '">' + st.t + '</span><div class="small muted">On hand: ' + (isNum(it.onHand) ? fmtQty(it.onHand) + ' ' + esc(it.unit) : 'not counted') + (it.vendor ? ' · Usually from ' + esc(it.vendor) : '') + '</div></div>' +
      '<div class="btn-row" style="margin:0">' + (it.link ? '<a class="btn sm" href="' + esc(it.link) + '" target="_blank" rel="noopener">Open link</a>' : '') + (onList ? (it.onList ? '<button class="btn sm" data-act="listToggle" data-id="' + esc(it.id) + '">Take off list</button>' : '') : '<button class="btn sm" data-act="listToggle" data-id="' + esc(it.id) + '">Add to list</button>') + '</div></div>' +
      '<div class="grid2" style="margin-top:10px"><div><div class="small muted">Last paid</div>' + (lp && isNum(lp.price) ? money(lp.price) + ' for ' + esc(lp.pack || '?') + ' <span class="small muted">on ' + esc(lp.date || '?') + (lp.source ? ', ' + esc(lp.source) : '') + '</span>' : '<span class="unknown">No receipt on file</span>') + '</div>' +
      '<div><div class="small muted">Best price seen' + (deals.length > 1 ? ' (' + deals.length + ' recorded)' : '') + '</div>' + (best ? money(num(best.price)) + ' for ' + esc(best.pack || '?') + ' <span class="small muted">seen ' + esc(best.seen) + ' at ' + (best.url ? '<a href="' + esc(best.url) + '" target="_blank" rel="noopener">' + esc(best.source) + '</a>' : esc(best.source)) + ', by ' + esc(best.foundBy || '?') + '</span>' : '<span class="unknown">None recorded yet</span>') + '</div></div></div>';
  }

  /* ---------- 6 Orders ---------- */
  function addBusinessDays(iso, n) {
    var p = (iso || '').split('-'); if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]); var added = 0;
    while (added < n) { d.setDate(d.getDate() + 1); var w = d.getDay(); if (w !== 0 && w !== 6) added++; }
    return d;
  }
  function dueInfo(o) {
    if (!o.paidAt || o.status === 'shipped') return null;
    var due = addBusinessDays(o.paidAt, D.settings.dispatchDays || 3); if (!due) return null;
    var end = new Date(due); end.setHours(23, 59, 59, 0);
    var left = end - new Date();
    var k = left < 0 ? 'late' : (left < 24 * 3600000 ? 'soon' : 'okd');
    return { due: due, k: k, text: (k === 'late' ? 'LATE, was due ' : (k === 'soon' ? 'Due soon: ' : 'Hand over by ')) + due.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) };
  }
  function oldBoxDims() { var d = D.money.calc.oldBox || { L: 19, W: 15, H: 15 }; return d; }
  function pageOrders() {
    var h = head('Orders', 'Move each order left to right. It ships only when the carrier has it.', '<button class="btn" data-act="exportPirate">Export Pirate Ship CSV</button>');
    h += readyToPackHTML();
    h += '<div class="banner info">A label made is not shipped. Handed to carrier needs the carrier and the date you handed it over or it was scanned. Packing supplies come off stock when an order reaches Packed. Ship from: ' + esc(D.settings.shipFrom || 'your Pirate Ship address') + ' in Pirate Ship. Promise: hand over within ' + (D.settings.dispatchDays || 3) + ' business days of the paid date.</div>';
    if (ui.csvProblems && ui.csvProblems.length) h += '<div class="banner" id="csvProblems"><b>Not exported. Fix these first, then export again:</b><ul>' + ui.csvProblems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    h += '<div class="board">' + ORDER_COLS.map(function (col, ci) {
      var list = D.orders.filter(function (o) { return o.status === col.id; });
      return '<div class="col" id="col-' + col.id + '"><h3>' + esc(col.name) + '<span>' + list.length + '</span></h3>' + (list.length ? list.map(function (o) {
        var du = dueInfo(o);
        return '<div class="ocard" id="ord-' + esc(o.id) + '"><div class="ot">' + esc(o.orderId || 'No order #') + '</div><div>' + esc(o.items || '') + '</div><div class="small muted">' + esc(o.name || '') + (o.channel ? ' · ' + esc(o.channel) : '') + (o.paidAt ? ' · paid ' + esc(o.paidAt) : '') + '</div>' +
          (o.unitId ? '<div class="small">Unit: ' + esc(o.unitId) + '</div>' : '') +
          (du ? '<div><span class="tag ' + (du.k === 'okd' ? 'unk' : 'low') + '">' + esc(du.text) + '</span></div>' : '') +
          (o.carrier ? '<div class="small">' + esc(o.carrier) + (o.handedAt ? ', handed over ' + esc(o.handedAt) : '') + '</div>' : '') +
          (o.tracking1 ? '<div class="small">Tracking 1: ' + esc(o.tracking1) + '</div>' : '') + (o.tracking2 ? '<div class="small">Tracking 2: ' + esc(o.tracking2) + '</div>' : '') +
          '<div class="btn-row">' + (ci > 0 ? '<button class="btn sm" data-act="moveOrder" data-id="' + esc(o.id) + '" data-d="-1" aria-label="Move back">&#8592;</button>' : '') + (ci < ORDER_COLS.length - 1 ? '<button class="btn sm primary" data-act="moveOrder" data-id="' + esc(o.id) + '" data-d="1">' + esc(ORDER_COLS[ci + 1].short) + ' &#8594;</button>' : '') + '<button class="btn sm" data-act="editOrder" data-id="' + esc(o.id) + '">Open</button></div></div>';
      }).join('') : '<div class="small faint">Empty</div>') + '</div>';
    }).join('') + '</div>';
    var ed = ui.editOrder ? D.orders.filter(function (o) { return o.id === ui.editOrder; })[0] : null;
    if (!ed && ui.orderDraft) ed = ui.orderDraft;
    h += '<details class="adder" id="quickAdd"><summary>+ Quick add from a pasted order</summary><div class="inner"><label class="f"><span>Paste the order email or the ship to lines</span><textarea class="in" id="quickPaste" placeholder="Order #1234&#10;Jane Buyer&#10;12 Main St&#10;Austin, TX 78701&#10;Cactus lamp"></textarea></label><button class="btn primary" data-act="quickParse">Fill the order form</button> <span class="small muted">Nothing saves until you check it and tap Save.</span></div></details>';
    h += '<details class="adder" ' + (ed ? 'open' : '') + ' id="orderForm"><summary>' + (ed ? 'Order ' + esc(ed.orderId || '') : '+ Add an order') + '</summary><div class="inner">' + orderForm(ed) + '</div></details>';
    h += problemsHTML() + followUpsHTML();
    h += packingHelp();
    return h;
  }
  function packingHelp() {
    var pk = D.packing || {};
    function acc(key, title, body) { return '<li class="task ' + (isOpen(key) ? 'open' : '') + '"><div class="t-row"><button class="t-title" data-act="toggle" data-key="' + key + '">' + esc(title) + '<span class="chev">&#9656;</span></button></div><div class="t-detail">' + body + '</div></li>'; }
    var h = '<section class="section" id="packHelp"><div class="section-title"><h2>How to pack and ship</h2></div><ul class="tasks">';
    if (pk.steps) h += acc('pack:steps', 'Packing card, 8 steps', '<ol>' + pk.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' + (pk.checklist ? '<p><b>Mike initials before it is sealed:</b></p><ul>' + pk.checklist.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''));
    if (pk.twoBox) h += acc('pack:two', 'Two box plan (once the small boxes are bought)', '<p>' + esc(pk.twoBox) + '</p><p class="small muted">Until then new orders start in the old 18x14x14 box. Settings has the switch.</p>');
    if (pk.kraft) h += acc('pack:kraft', 'Padding: kraft paper plan', '<p>' + esc(pk.kraft) + '</p>');
    if (pk.cards) h += acc('pack:cards', 'Thank you cards', '<p>' + esc(pk.cards) + '</p>');
    if (pk.dim) h += acc('pack:dim', 'Box size rule (USPS: divide by 139 over 1,728 cubic inches)', '<p>' + esc(pk.dim) + '</p><p>Weigh each real packed box by itself. In the two box plan that means two weights, one per box.</p>');
    h += '</ul>' + (pk.source ? '<div class="source">' + esc(pk.source) + '</div>' : '') + '</section>';
    return h;
  }
  function orderForm(o) {
    var d = D.money.calc.packDefaults || {}, ob = oldBoxDims(), two = !!D.settings.twoBoxLive;
    o = o || { status: 'reserved', paidAt: todayISO(), country: 'US', channel: 'Etsy', twoBoxes: two,
      lampL: two ? d.lampL : ob.L, lampW: two ? d.lampW : ob.W, lampH: two ? d.lampH : ob.H, shadeL: d.shadeL, shadeW: d.shadeW, shadeH: d.shadeH, dimsDefault: true };
    function f(name, label, attrs) { return '<label class="f"><span>' + label + '</span><input class="in" name="' + name + '" value="' + esc(o[name] === null || o[name] === undefined ? '' : o[name]) + '" ' + (attrs || '') + '></label>'; }
    var need = ui.needHandoff === o.id;
    return '<form data-form="orderSave" data-id="' + esc(o.id || '') + '"><h3>Order</h3><div class="form-grid">' +
      f('orderId', 'Order ID (must be new)', 'required') + f('paidAt', 'Paid on (starts the ' + (D.settings.dispatchDays || 3) + ' business day clock)', 'type="date"') +
      '<label class="f"><span>Channel</span><select class="in" name="channel">' + ['Etsy', 'Shopify', 'Facebook Marketplace', 'Local DM', 'Other'].map(function (c) { return '<option' + (o.channel === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label class="f"><span>Status</span><select class="in" name="status">' + ORDER_COLS.map(function (c) { return '<option value="' + c.id + '"' + (o.status === c.id ? ' selected' : '') + '>' + c.name + '</option>'; }).join('') + '</select></label>' +
      f('unitId', 'Unit (like CACTUS-01). Blank if it still needs printing') + f('items', 'Order items (what they bought)') + '</div>' +
      (need ? '<div class="banner" id="handoffNeeded">To mark it handed to carrier, fill the carrier and the date it was handed over or scanned.</div>' : '') +
      '<h3>Carrier and tracking</h3><div class="form-grid">' +
      '<label class="f"><span>Carrier and service</span><select class="in" name="carrier"><option value="">Not picked yet</option>' + CARRIERS.map(function (c) { return '<option' + (o.carrier === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      f('tracking1', 'Tracking, box 1 (lamp)') + f('tracking2', 'Tracking, box 2 (shade)') + f('handedAt', 'Handed over or first scan on', 'type="date"') + '</div>' +
      '<h3>Ship to (Pirate Ship fields)</h3><div class="form-grid">' + f('name', 'Name') + f('company', 'Company') + f('email', 'Email', 'type="email"') + f('address', 'Address') + f('address2', 'Address Line 2') + f('city', 'City') + f('state', 'State (2 letters)') + f('zipcode', 'Zipcode', 'inputmode="numeric"') + f('country', 'Country (2 letters)') + '</div>' +
      '<h3>Box 1: lamp' + (o.twoBoxes ? '' : ' (old 18x14x14 box, outside about 19x15x15)') + '</h3><div class="form-grid">' + f('lampPounds', 'Pounds (4.5 = 4 lb 8 oz)', 'inputmode="decimal"') + f('lampL', 'Length in', 'inputmode="decimal"') + f('lampW', 'Width in', 'inputmode="decimal"') + f('lampH', 'Height in', 'inputmode="decimal"') + '</div>' +
      '<label class="f check-line"><input type="checkbox" class="cb small" name="twoBoxes" ' + (o.twoBoxes ? 'checked' : '') + '> <span>Ships a second box (shade). Only once the small boxes are bought</span></label>' +
      '<h3>Box 2: shade</h3><div class="form-grid">' + f('shadePounds', 'Pounds', 'inputmode="decimal"') + f('shadeL', 'Length in', 'inputmode="decimal"') + f('shadeW', 'Width in', 'inputmode="decimal"') + f('shadeH', 'Height in', 'inputmode="decimal"') + '</div>' +
      '<p class="small muted">Weights start blank on purpose: weigh each real packed box. Sizes start at the box measured outside (estimated). ' + (o.dimsDefault ? '<b>These are still the default sizes. Measure the real box.</b>' : '') + '</p>' +
      '<label class="f check-line"><input type="checkbox" class="cb small" name="dimsMeasured"' + (o.id && !o.dimsDefault ? ' checked' : '') + '> <span>I measured these sizes on the real packed box</span></label>' +
      '<label class="f"><span>Notes</span><textarea class="in" name="notes">' + esc(o.notes || '') + '</textarea></label>' +
      '<div class="btn-row"><button class="btn primary" type="submit">Save order</button>' + (o.id ? '<button class="btn" type="button" data-act="cancelOrder">Close</button><button class="btn danger" type="button" data-act="delOrder" data-id="' + esc(o.id) + '">Delete order</button>' : '') + '</div></form>';
  }
  function csvCell(v) { v = v === null || v === undefined ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function csvOrders() { return D.orders.filter(function (o) { return o.status === 'packed'; }); }
  function csvProblems() {
    var out = [];
    csvOrders().forEach(function (o) {
      var id = o.orderId || 'an order', miss = [];
      ['name', 'address', 'city', 'zipcode'].forEach(function (k) { if (!o[k]) miss.push(k === 'zipcode' ? 'zipcode' : k); });
      if (!/^[A-Za-z]{2}$/.test(o.state || '')) miss.push('2 letter state');
      if (!/^[A-Za-z]{2}$/.test(o.country || '')) miss.push('2 letter country');
      [['lamp', 'box 1']].concat(o.twoBoxes ? [['shade', 'box 2']] : []).forEach(function (bx) {
        if (!isNum(o[bx[0] + 'Pounds']) || o[bx[0] + 'Pounds'] <= 0) miss.push(bx[1] + ' pounds');
        ['L', 'W', 'H'].forEach(function (k) { if (!isNum(o[bx[0] + k]) || o[bx[0] + k] <= 0) miss.push(bx[1] + ' ' + { L: 'length', W: 'width', H: 'height' }[k]); });
      });
      if (miss.length) out.push(id + ': missing ' + miss.join(', '));
      if (o.dimsDefault) out.push(id + ': box sizes are still the defaults. Measure the real box and save the order');
    });
    return out;
  }
  function pirateCSV() {
    var cols = ['Email', 'Name', 'Company', 'Address', 'Address Line 2', 'City', 'State', 'Zipcode', 'Country', 'Order ID', 'Order Items', 'Pounds', 'Length', 'Width', 'Height'];
    var rows = [cols.join(',')];
    csvOrders().forEach(function (o) {
      var base = [o.email, o.name, o.company, o.address, o.address2, o.city, (o.state || '').toUpperCase(), o.zipcode, (o.country || 'US').toUpperCase()];
      rows.push(base.concat([o.twoBoxes ? o.orderId + '-LAMP' : o.orderId, o.items, o.lampPounds, o.lampL, o.lampW, o.lampH]).map(csvCell).join(','));
      if (o.twoBoxes) rows.push(base.concat([o.orderId + '-SHADE', (o.items || '') + ' (shade)', o.shadePounds, o.shadeL, o.shadeW, o.shadeH]).map(csvCell).join(','));
    });
    return rows.join('\r\n');
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'application/octet-stream' });
    if (window.navigator && window.navigator.msSaveBlob) { window.navigator.msSaveBlob(blob, name); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function deductPacking(o) {
    var done = [], skipped = [], kind = o.twoBoxes ? 'two' : 'old';
    (D.packUsage || []).forEach(function (u) {
      if (u.box && u.box !== kind) return;
      if (!o.twoBoxes && u.secondBoxOnly) return;
      var it = item(u.itemId); if (!it || !isNum(u.qty)) return;
      if (!isNum(it.onHand)) { skipped.push(it.name); return; }
      it.onHand = Math.round((it.onHand - u.qty) * 100) / 100; done.push({ itemId: u.itemId, qty: u.qty });
    });
    o.packDeducted = done;
    return { done: done, skipped: skipped };
  }
  function restorePacking(o) {
    (o.packDeducted || []).forEach(function (d) { var it = item(d.itemId); if (it && isNum(it.onHand)) it.onHand = Math.round((it.onHand + d.qty) * 100) / 100; });
    o.packDeducted = null;
  }

  /* ---------- 7 Content Today ---------- */
  function pageContent() {
    var c = D.content, total = c.steps.length, done = c.steps.filter(function (s) { return s.done; }).length;
    var h = head('Content Today', esc(c.title || '') + ' · ' + done + ' of ' + total + ' done');
    if (c.date && c.date !== todayISO()) h += '<div class="banner">Carried over from ' + niceDate(c.date) + '. Unfinished steps stay until they are done. Tap Start a new day to clear the finished ones.</div>';
    h += postIdeaHTML();
    if (c.intro) h += '<div class="card top3">' + esc(c.intro) + (c.source ? '<div class="source">From: ' + esc(c.source) + '</div>' : '') + '</div>';
    c.sections.forEach(function (s, si) {
      var list = c.steps.filter(function (x) { return x.sectionId === s.id; });
      if (!list.length) return;
      h += '<section class="section"><div class="section-title"><h2>Step ' + (si + 1) + ': ' + esc(s.name) + '</h2><span class="muted small">' + list.filter(function (x) { return x.done; }).length + ' / ' + list.length + '</span></div><ul class="tasks">' + list.map(function (x) { return taskHTML('content', x); }).join('') + '</ul></section>';
    });
    h += '<div class="btn-row"><button class="btn" data-act="contentCarry">Start a new day: clear finished, keep the rest</button></div>';
    if (c.doneLog && c.doneLog.length) h += '<details class="mini" id="contentDone"><summary>Finished before (' + c.doneLog.length + ')</summary><ul>' + c.doneLog.slice(-30).reverse().map(function (x) { return '<li>' + esc(x.title) + ' <span class="small faint">' + esc(niceTime(x.doneAt)) + '</span></li>'; }).join('') + '</ul></details>';
    h += '<details class="adder"><summary>+ Add a step (goes to the top)</summary><div class="inner">' + taskForm('content', null) + '</div></details>';
    h += '<div class="btn-row"><button class="btn ghost" data-act="contentReset">Untick everything</button></div>';
    return h;
  }

  /* ---------- 8 Ideas ---------- */
  function pageIdeas() {
    var h = head('Ideas', 'New things to make, ranked.');
    h += '<div class="banner info">Rules: it has to print at home on the Centauri Carbon 2 or the Snapmaker U1. No CNC, no metal parts made here. Anything bought (LEDs, screws, magnets, sand) counts against profit. Numbers marked EST are Product Lab estimates. Nothing has been modeled or sliced yet.</div>';
    var list = D.ideas.slice().sort(function (a, b) { return (a.rank || 99) - (b.rank || 99); });
    h += '<ul class="tasks">';
    list.forEach(function (x) {
      var key = 'idea:' + x.id;
      h += '<li class="task ' + (isOpen(key) ? 'open' : '') + '"><div class="t-row"><span class="tag acc" style="margin:4px 0 0">#' + esc(x.rank || '?') + '</span><button class="t-title" data-act="toggle" data-key="' + key + '">' + esc(x.name) + '<span class="chev">&#9656;</span><span class="t-meta">' + esc(x.price || '') + (x.margin ? ' · margin ' + esc(x.margin) + (x.est ? ' EST' : '') : '') + ' · ' + esc(x.status || 'New') + '</span></button></div><div class="t-detail">' +
        (x.pitch ? '<p>' + esc(x.pitch) + '</p>' : '') + (x.metalNote ? '<div class="banner">' + esc(x.metalNote) + '</div>' : '') +
        '<dl class="facts">' +
        '<dt>Price range</dt><dd>' + unk(x.price) + '</dd>' +
        '<dt>Cost to make</dt><dd>' + unk(x.cost) + estTag(x.est && x.cost) + '</dd>' +
        '<dt>Margin</dt><dd>' + unk(x.margin) + estTag(x.est && x.margin) + '</dd>' +
        '<dt>Print time</dt><dd>' + unk(x.hours) + estTag(x.est && x.hours) + '</dd>' +
        '<dt>Who buys</dt><dd>' + unk(x.buyers) + '</dd>' +
        '<dt>Proof it sells</dt><dd>' + unk(x.evidence) + '</dd>' +
        (x.firstStep ? '<dt>First test</dt><dd>' + esc(x.firstStep) + '</dd>' : '') + '</dl>' +
        '<div class="form-grid" style="margin-top:14px"><label class="f"><span>Status</span><select class="in" data-change="ideaField" data-field="status" data-id="' + esc(x.id) + '">' + ['New', 'Want to test', 'Testing', 'Making it', 'Dropped'].map(function (s) { return '<option' + (x.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
        '<label class="f"><span>Rank</span><input class="in" data-change="ideaField" data-field="rank" data-id="' + esc(x.id) + '" inputmode="numeric" value="' + esc(x.rank || '') + '"></label></div>' +
        '<label class="f"><span>My notes</span><textarea class="in" data-change="ideaField" data-field="notes" data-id="' + esc(x.id) + '">' + esc(x.notes || '') + '</textarea></label>' +
        (x.source ? '<div class="source">Source: ' + esc(x.source) + '</div>' : '') +
        '<div class="btn-row"><button class="btn sm danger" data-act="delIdea" data-id="' + esc(x.id) + '">Delete idea</button></div></div></li>';
    });
    h += '</ul><details class="adder" style="margin-top:20px"><summary>+ Add an idea</summary><div class="inner"><form data-form="ideaSave"><div class="form-grid">' +
      '<label class="f"><span>Name</span><input class="in" name="name" required></label><label class="f"><span>Price range</span><input class="in" name="price"></label><label class="f"><span>Who buys</span><input class="in" name="buyers"></label></div>' +
      '<label class="f"><span>What is it</span><textarea class="in" name="pitch"></textarea></label><div class="btn-row"><button class="btn primary" type="submit">Add idea</button></div></form></div></details>';
    return h;
  }

  function chatThreadHTML() {
    var m = D.chat.messages;
    return m.length ? m.map(function (x) {
      var isG = x.author === 'grok';
      return '<div class="msg ' + (isG ? 'grok' : 'mike') + '"><span class="who">' + (isG ? 'Grok' : esc(x.by || 'Mike')) + ' · ' + niceTime(x.time) + (!isG && D.chat.toGrok.indexOf(x.id) >= 0 ? ' · waiting on Grok' : '') + '</span>' + (x.context && x.context.title ? '<span class="msg-about">About: ' + esc(x.context.title) + '</span>' : '') + esc(x.text) + '</div>';
    }).join('') : '<div class="empty">No messages yet. Type something below.</div>';
  }
  // Refresh button (Chat page and the Ask Grok box): pulls the latest saved copy now instead of waiting for the 8 second check.
  var refreshState = '', refreshNote = '', refreshNoteTimer = null;
  function refreshLabel() { return refreshState === 'busy' ? 'Checking' : refreshState === 'done' ? 'Updated' : 'Refresh'; }
  function paintRefresh() {
    [].slice.call(document.querySelectorAll('[data-act=refreshNow]')).forEach(function (b) { b.textContent = refreshLabel(); b.disabled = refreshState === 'busy'; b.classList.toggle('is-updated', refreshState === 'done'); });
    var n = $('#chatRefreshNote'); if (n) n.textContent = refreshNote;
    var an = $('#askRefreshNote'); if (an) an.textContent = refreshNote;
  }
  function setRefreshNote(txt, ms) {
    refreshNote = txt; clearTimeout(refreshNoteTimer);
    if (ms) refreshNoteTimer = setTimeout(function () { refreshNote = ''; refreshState = ''; paintRefresh(); }, ms);
    paintRefresh();
  }
  function refreshNow() {
    if (refreshState === 'busy') return;
    refreshState = 'busy'; setRefreshNote('');
    if (!serverMode) {
      var had = !!(D.chat && D.chat.fromGrok && D.chat.fromGrok.length);
      if (had) { normalize(D); save(); }
      var th0 = $('#thread'); if (th0) th0.innerHTML = chatThreadHTML();
      refreshState = 'done'; setRefreshNote(had ? 'Updated. New messages are below.' : 'Updated. This copy is not online.', 3000); return;
    }
    fetchServer(function (disk, status, tag) {
      if (status === 200 && disk && disk.meta) {
        var before = JSON.stringify(D.chat && D.chat.messages);
        var hadReplies = !!(disk.chat && disk.chat.fromGrok && disk.chat.fromGrok.length);
        if (tag !== baseTag || hadReplies) mergeIn(disk, tag);
        if (D.chat && D.chat.fromGrok && D.chat.fromGrok.length) { normalize(D); save(); }
        var changed = before !== JSON.stringify(D.chat && D.chat.messages);
        // Show the newest chat even if the redraw was held back for typing. Only the thread is redrawn, so the text box is left alone.
        var th = $('#thread'); if (th) th.innerHTML = chatThreadHTML();
        var at = $('#askThread'); if (at) { var keepTop = at.scrollTop; renderAsk(); }
        refreshState = 'done';
        setRefreshNote(changed ? 'Updated. New messages are below.' : 'Updated. No new messages.', 3000);
      } else if (status === 401) {
        refreshState = ''; needLogin('Signed out. Sign in again.');
      } else {
        refreshState = ''; setRefreshNote('Could not refresh. Check your connection and try again.', 4000);
      }
    });
  }


  /* ---------- Video ideas: Emma reads, ticks, confirms; each idea has its own Ask box ---------- */
  // Lives in D.videoIdeas = { ideas: [...], picked: { ids, at, by } }. Ticks stay on this device until Confirm picks.
  var CTX_MAX_AGE = 3 * 3600000;
  function ctxAttrs(kind, id, title) { return ' data-ctx-kind="' + esc(kind) + '" data-ctx-id="' + esc(id) + '" data-ctx-title="' + esc(title || '') + '"'; }
  function liveCtx() { var c = ui.lastCtx; if (!c || !c.kind || !c.id) return null; var t = new Date(c.at).getTime(); return (!t || Date.now() - t > CTX_MAX_AGE) ? null : c; }
  function sendCtx() {
    var c = liveCtx(); if (!c) return null;
    var o = { kind: c.kind, id: c.id, title: c.title || '', page: c.page || '', at: c.at };
    if (c.kind === 'idea') { var x = viIdea(c.id); if (x) o.detail = x.lamps || ''; }
    return o;
  }
  function ctxChipHTML() {
    var c = liveCtx(); if (!c) return '';
    return '<div class="ctx-chip small"><span>About: <b>' + esc(c.title || c.id) + '</b></span><button type="button" class="btn sm ghost" data-act="ctxClear">Not about that</button></div>';
  }
  function vi() { return D && isObj(D.videoIdeas) ? D.videoIdeas : null; }
  function viIdeas() { var v = vi(); return v && Array.isArray(v.ideas) ? v.ideas : []; }
  function viIdea(id) { return viIdeas().filter(function (x) { return x.id === id; })[0] || null; }
  function viPickedIds() { var v = vi(), p = v && v.picked; return p && Array.isArray(p.ids) ? p.ids.filter(function (id) { return !!viIdea(id); }) : []; }
  function viDraft() { if (!Array.isArray(ui.viDraft)) ui.viDraft = viPickedIds().slice(); ui.viDraft = ui.viDraft.filter(function (id) { return !!viIdea(id); }); return ui.viDraft; }
  function paintViCount() {
    var n = viDraft().length;
    [].slice.call(document.querySelectorAll('.vi-count')).forEach(function (e) { e.textContent = n ? n + ' picked' : 'Nothing picked yet'; });
    [].slice.call(document.querySelectorAll('[data-act=viConfirm]')).forEach(function (b) { b.textContent = n ? 'Confirm picks (' + n + ')' : 'Confirm picks'; });
  }
  function viTags(x) {
    var t = (x.use || []).map(function (u) { return '<span class="tag ' + (/Meta ad/.test(u) ? 'ok' : 'unk') + '">' + esc(u) + '</span>'; }).join('');
    if (x.top3) t = '<span class="tag acc">Emma\'s top 3 so far</span>' + t;
    if (!x.metaAd) t += '<span class="tag low">No paid ads (middle finger)</span>';
    return t;
  }
  function viThreadHTML(id) {
    var mine = D.chat.messages.filter(function (m) { return m.author !== 'grok' && m.context && m.context.kind === 'idea' && m.context.id === id; });
    if (!mine.length) return '';
    var ids = mine.map(function (m) { return m.id; });
    var rows = D.chat.messages.filter(function (m) { return ids.indexOf(m.id) >= 0 || (m.author === 'grok' && m.replyTo && ids.indexOf(m.replyTo) >= 0); }).slice(-6);
    return '<div class="vi-thread">' + rows.map(function (m) {
      var g = m.author === 'grok';
      return '<div class="vi-msg ' + (g ? 'g' : 'm') + '"><span class="small muted">' + (g ? 'Grok' : esc(m.by || 'You')) + ' · ' + esc(niceTime(m.time)) + (!g && D.chat.toGrok.indexOf(m.id) >= 0 ? ' · waiting on Grok' : '') + '</span><div>' + esc(m.text) + '</div></div>';
    }).join('') + '</div>';
  }
  function viAskHTML(x) {
    return '<form data-form="viAsk" data-id="' + esc(x.id) + '" class="vi-ask">' + viThreadHTML(x.id) +
      '<label class="f"><span>Questions or changes for this one</span><textarea class="in" name="text" rows="2" enterkeyhint="send" placeholder="Like: can we do this one without the gift bag?" aria-label="Ask about ' + esc(x.title) + '"></textarea></label>' +
      '<div class="btn-row"><button class="btn primary sm" type="submit">Send to Grok</button><span class="small muted">Enter sends. Grok knows it is about ' + esc(x.title) + '.</span></div></form>';
  }
  function viDetailHTML(x) {
    function row(k, v) { return v ? '<div class="vi-row"><b>' + k + '</b><span>' + esc(v) + '</span></div>' : ''; }
    return '<div class="vi-detail">' + row('Hook', x.hook) +
      ((x.shots || []).length ? '<div class="vi-row"><b>Shots</b><ol class="vi-shots">' + x.shots.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>' : '') +
      row('On screen text', x.onScreen) + row('Light', x.light) + row('Angle', x.angle) + row('Set and props', x.set) +
      row('Music', x.music) + row('Caption', x.caption) + row('Needs', x.needs) + '</div>';
  }
  function viHeadHTML(x, n) {
    return '<div class="vi-title"><span class="vi-n">' + n + '</span><span>' + esc(x.title) + '</span></div>' +
      '<div class="vi-meta small muted">' + esc(x.lamps || '') + ' · about ' + esc(x.time || '') + '</div>' +
      '<div class="vi-tags">' + viTags(x) + '</div>' +
      '<p class="vi-what">' + esc(x.what || '') + '</p>';
  }
  function viPickCardHTML(x, n, on) {
    var fk = 'vi:' + x.id, open = !!(ui.fold && ui.fold[fk]);
    return '<li class="vi-card' + (on ? ' on' : '') + '" id="vi-' + esc(x.id) + '"' + ctxAttrs('idea', x.id, x.title) + '>' +
      '<label class="vi-pick"><input type="checkbox" class="cb vi-cb" data-change="viTick" data-id="' + esc(x.id) + '"' + (on ? ' checked' : '') + ' aria-label="Pick ' + esc(x.title) + '"><span class="vi-pick-l">' + (on ? 'Picked' : 'Pick this') + '</span></label>' +
      viHeadHTML(x, n) +
      '<details class="vi-more" data-fold="' + esc(fk) + '"' + (open ? ' open' : '') + '><summary>Shots, light, angle, set, music</summary>' + viDetailHTML(x) + viAskHTML(x) + '</details></li>';
  }
  function viChosenCardHTML(x, n) {
    return '<li class="vi-card chosen" id="vi-' + esc(x.id) + '"' + ctxAttrs('idea', x.id, x.title) + '>' + viHeadHTML(x, n) + viDetailHTML(x) + viAskHTML(x) + '</li>';
  }
  function viTodayCardHTML() {
    var all = viIdeas(); if (!all.length) return '';
    var p = viPickedIds();
    return '<div class="card vi-today"><div class="card-k">Video ideas</div>' +
      (p.length ? '<p><b>Picked to film (' + p.length + '):</b> ' + esc(p.map(function (id) { return viIdea(id).title; }).join(', ')) + '</p>' : '<p>' + all.length + ' ideas to read through. Tick the ones you want to film and confirm.</p>') +
      '<div class="btn-row"><a class="btn primary" href="#videos">' + (p.length ? 'Open the filming cards' : 'Pick the videos') + '</a></div></div>';
  }
  function pageVideos() {
    var all = viIdeas(), v = vi();
    var h = head('Video ideas', all.length ? all.length + ' ideas, real footage only' : '');
    if (!all.length) return h + '<div class="card"><p>No video ideas here yet. Ask Grok in the chat for a list.</p></div>';
    var picked = viPickedIds(), showAll = !picked.length || !!ui.viAll;
    if (picked.length) {
      var pk = v.picked || {};
      h += '<div class="card vi-picked-head"><div class="card-k">Picked to film</div><p class="small muted">' + picked.length + ' picked' + (pk.by ? ' by ' + esc(pk.by) : '') + (pk.at ? ' · ' + esc(niceTime(pk.at)) : '') + '. Everything you need for each one is on its card.</p>' +
        '<div class="btn-row"><button class="btn" type="button" data-act="viChange">Change picks</button></div></div>';
      h += '<ol class="vi-list chosen-list" id="viChosen">' + picked.map(function (id, i) { return viChosenCardHTML(viIdea(id), i + 1); }).join('') + '</ol>';
      h += '<div class="btn-row"><button class="btn" type="button" data-act="viAll" id="viAllBtn" aria-expanded="' + showAll + '">' + (showAll ? 'Hide the other ideas' : 'Show all ideas (' + all.length + ')') + '</button></div>';
    } else {
      h += '<div class="banner info">' + esc((v && v.note) || 'Tick the ones you want, then Confirm picks.') + ' Tap a card to see the shots. Each card has its own box for questions.</div>';
    }
    if (showAll) {
      var dr = viDraft();
      h += '<div id="viList" class="vi-form"><div class="vi-bar"><span class="vi-count">' + (dr.length ? dr.length + ' picked' : 'Nothing picked yet') + '</span><button class="btn primary" type="button" data-act="viConfirm">' + (dr.length ? 'Confirm picks (' + dr.length + ')' : 'Confirm picks') + '</button></div>' +
        '<ol class="vi-list">' + all.map(function (x, i) { return viPickCardHTML(x, i + 1, dr.indexOf(x.id) >= 0); }).join('') + '</ol>' +
        '<div class="btn-row"><button class="btn primary lg" type="button" data-act="viConfirm">' + (dr.length ? 'Confirm picks (' + dr.length + ')' : 'Confirm picks') + '</button></div></div>';
    }
    if (v && v.source) h += '<div class="source">Source: ' + esc(v.source) + '</div>';
    return h;
  }
  function viConfirm() {
    var v = vi(); if (!v) return;
    var ids = viIdeas().map(function (x) { return x.id; }).filter(function (id) { return viDraft().indexOf(id) >= 0; });
    if (!ids.length) { toast('Tick at least one idea first'); return; }
    var before = viPickedIds();
    v.picked = { ids: ids, at: nowStamp(), by: who() };
    ui.viAll = false; ui.viDraft = null; saveUI();
    var titles = ids.map(function (id) { return viIdea(id).title; });
    if (before.join('|') !== ids.join('|')) {
      var m = { id: uid('msg'), author: 'mike', by: who(), time: nowStamp(), text: 'Picked to film: ' + titles.join(', '), page: 'videos', context: { kind: 'videoPicks', id: 'picks', title: 'Video picks', ids: ids, page: 'videos', at: nowStamp() } };
      D.chat.messages.push(m); D.chat.toGrok.push(m.id); save(); pingGrok(m, 'videos');
    } else save();
    render(); window.scrollTo(0, 0); toast('Picks saved. ' + ids.length + ' to film.');
  }
  function viAsk(form, fd) {
    var id = form.getAttribute('data-id'), x = viIdea(id), text = (fd.text || '').trim();
    if (!x || !text) return;
    var m = { id: uid('msg'), author: 'mike', by: who(), time: nowStamp(), text: text, page: 'videos', context: { kind: 'idea', id: x.id, title: x.title, detail: x.lamps || '', page: 'videos', at: nowStamp() } };
    D.chat.messages.push(m); D.chat.toGrok.push(m.id);
    ui.lastCtx = { kind: 'idea', id: x.id, title: x.title, page: 'videos', at: nowStamp() }; saveUI();
    var ta = form.querySelector('textarea'); if (ta) { ta.value = ''; ta.blur(); }
    save(); render(true); toast('Sent. Grok answers on this card and in Chat.'); pingGrok(m, 'videos');
  }

  /* ---------- 9 Chat ---------- */
  function pageChat() {
    var h = head('Chat with Grok', 'Leave a note. Grok reads it and answers here.');
    h += '<div class="banner"><b>Chat with Grok:</b> ' + (pingState === 'on' ? 'Grok got a ping when you sent that. Answers usually show up here within a couple of minutes, and this page updates by itself.' : 'Type here and Grok answers here. Replies can be a few minutes behind. They are not instant, and this page updates by itself.') + (cloudMode ? '' : ' This copy is not online, so Grok cannot see it until you use Shift Desk online.') + '</div>';
    var m = D.chat.messages;
    h += '<div class="chat-tools"><button class="btn" type="button" data-act="refreshNow" id="chatRefresh">' + refreshLabel() + '</button><span class="small muted" id="chatRefreshNote" role="status">' + esc(refreshNote) + '</span></div>';
    h += '<div class="thread" id="thread">' + chatThreadHTML() + '</div>';
    h += '<form data-form="chatSend" class="card">' + ctxChipHTML() + '<label class="f"><span>Message to Grok (sending as ' + esc(who()) + ')</span><textarea class="in" name="text" required placeholder="Like: I used 2 rolls of tape, fix the count. Or: what should I film tomorrow?"></textarea></label><div class="btn-row"><button class="btn primary" type="submit">Send</button>' +
      '<button class="btn" type="button" data-act="refreshNow">' + refreshLabel() + '</button>' +
      (D.chat.toGrok.length ? '<button class="btn" type="button" data-act="copyUnanswered">Copy unanswered for Grok (' + D.chat.toGrok.length + ')</button>' : '') + '</div></form>';
    return h;
  }

  /* ---------- 10 Settings ---------- */
  function pageSettings() {
    var h = head('Settings', 'Backups, look, and how this app works.');
    h += '<div class="settings-logo"><img src="assets/logo-tagline-600.png" alt="AfterShift Works"></div>';
    h += '<div class="card"><h2>Who is using this device</h2><p class="muted small">Saved on this device only, so Emma on her phone and Mike on the PC each keep their own name. It goes on chat messages, money entries, builds and ticked tasks. Only Mike can pass a QC check.</p><div class="btn-row">' + ['Mike', 'Emma'].map(function (n) { return '<button class="btn ' + (who() === n ? 'primary' : '') + '" data-act="setUser" data-v="' + n + '">' + n + '</button>'; }).join('') + '</div></div>';
    if (cloudMode) { var se = loadSess() || {}; h += '<div class="card" id="cloudCard"><h2>Shift Desk online</h2><p>Signed in as <b>' + esc(se.email || '') + '</b>. The data lives in your private Supabase project (shift-desk). Only signed in members can read or change it.</p><div class="btn-row"><button class="btn" data-act="signOut">Sign out on this device</button>' + (location.protocol !== 'https:' ? '<button class="btn ghost" data-act="cloudOff">Go back to the copy on this PC</button>' : '') + '</div><p class="small muted">Sign out also clears the copy saved on this device.</p></div>' +
      '<div class="card" id="pwCard"><h2>Change my password</h2><p class="muted small">Pick your own password. Use at least 10 characters. Only you will know it.</p><form data-form="pwChange" class="form-grid" autocomplete="on"><input type="text" name="username" autocomplete="username" value="' + esc(se.email || '') + '" hidden>' +
      '<label class="f"><span>New password</span><input class="in" type="password" name="p1" autocomplete="new-password" minlength="10" required></label>' +
      '<label class="f"><span>New password again</span><input class="in" type="password" name="p2" autocomplete="new-password" minlength="10" required></label>' +
      '<div class="btn-row"><button class="btn primary" type="submit">Save my new password</button></div></form></div>'; }
    else if (CLOUD) h += '<div class="card" id="cloudCard"><h2>Shift Desk online</h2><p>Use the one shared copy that Mike, Emma and Grok all see, behind a sign in. This copy here stays as it is, as a fallback.</p><div class="btn-row"><button class="btn primary" data-act="cloudOn">Use Shift Desk online on this device</button></div><p class="small muted">To bring this copy\'s changes along, Export a backup here first, then Import it once you are signed in.</p></div>';
    var pre = null; try { pre = localStorage.getItem(KEY + '-preimport'); } catch (e) {}
    h += '<div class="card"><h2>Backup</h2><p>Export saves everything into one file called data.json. Do it every few days and before clearing the browser. Import loads a data.json back in. It checks the file first and shows what is in it before anything is replaced.</p>' +
      '<div class="btn-row"><button class="btn primary" data-act="export">Export backup (data.json)</button><button class="btn" data-act="import">Import backup</button>' + (pre ? '<button class="btn ghost" data-act="undoImport">Undo last import</button>' : '') + '</div>' +
      (D.meta.lastExport ? '<p class="small muted">Last backup ' + niceTime(D.meta.lastExport) + '</p>' : '<p class="small muted">No backup yet.</p>') + '</div>';
    h += '<div class="card" id="phoneNote"><h2>Phone and PC</h2>' + (cloudMode ?
      '<p><b>Everyone shares one copy.</b> Mike\'s phone, Emma\'s phone and the PC all open the same Shift Desk address and sign in. If two people change things at the same moment, the app merges them item by item. With no signal, changes are saved on the phone and sync when it is back online.</p><p><b>Add it to the iPhone home screen:</b> open the Shift Desk address in Safari, tap the Share button (square with an arrow), scroll down, tap Add to Home Screen, then tap Add. On Android: open it in Chrome, tap the three dots, then Add to Home screen.</p>' :
      serverMode ?
      '<p><b>This is the shared copy.</b> The PC and any phone that opens this same address use one set of data saved on BigLlama. If two people change things at the same moment, the app merges them item by item.</p><p>A phone or browser that opened the app some other way (a saved file, the double click version) keeps its own separate data. Only Export and Import move data between separate copies.</p>' :
      '<p><b>The phone copy and the PC copy keep separate data.</b> A change on one does not show up on the other by itself. To move data, Export on one and Import on the other.</p>' +
      '<p>Easier way: on BigLlama run <b>Start Shift Desk (phone access).bat</b>. It shows an address like http://192.168.x.x:8765. Open that on the phone while on the same Wi-Fi. Then the phone and the PC both use the one copy saved on BigLlama, and Grok can read it too. BigLlama has to be on.</p>' +
      '<p class="small muted">Same rule on the PC: the double click version (index.html) and the Start Shift Desk version keep separate data. Pick one. If you switch, Export from the old one and Import into the new one once.</p>') +
      '<p class="small muted">iPhone: open the address in Safari, tap Share, then Add to Home Screen. It opens full screen like an app. Emma can do the same on her phone. Anyone on your home Wi-Fi could open the phone address, so only run the phone version at home.</p></div>';
    h += '<div class="card"><h2>Shipping setup</h2>' + toggleHTML('twoBoxLive', D.settings.twoBoxLive, 'The small boxes are bought and in use') + '<p class="small muted">Off: new orders start in the old 18x14x14 box. On: new orders start with the lamp box and the shade box. Ship from: ' + esc(D.settings.shipFrom || '') + '.</p></div>';
    h += '<div class="card"><h2>Look (this device)</h2><div class="btn-row">' +
      '<button class="btn ' + (ui.textSize !== 'large' ? 'primary' : '') + '" data-act="textSize" data-v="normal">Normal text</button><button class="btn ' + (ui.textSize === 'large' ? 'primary' : '') + '" data-act="textSize" data-v="large">Bigger text</button></div><div class="btn-row">' +
      '<button class="btn ' + (ui.theme !== 'dim' ? 'primary' : '') + '" data-act="theme" data-v="aftershift">AfterShift (charcoal and orange)</button><button class="btn ' + (ui.theme === 'dim' ? 'primary' : '') + '" data-act="theme" data-v="dim">Extra dim for late nights</button></div></div>';
    h += '<div class="card"><h2>Where the data lives</h2><p>' + (serverMode ? '<span class="tag ok">SHARED</span> Saving to <b>data/data.json</b> in the app folder on BigLlama, plus a copy in this browser.' : '<span class="tag unk">BROWSER ONLY</span> Saving inside this browser only. Run <b>Start Shift Desk.bat</b> to save to disk so Grok can read and update it.') + '</p>' +
      '<p class="small muted">How Grok updates it: through the running app at /api/data, sending back the version it read (If-Match). If the file changed in between, the app refuses and Grok reads it again, so nobody overwrites anybody. The open app picks changes up within about 10 seconds. The data is plain lists with ids (tasks, lamps, units, inventory, money, orders, ideas, chat), so it can move to a private online database later without starting over.</p></div>';
    h += '<div class="card"><h2>Where the facts came from</h2><ul class="small">' + D.sources.map(function (s) { return '<li><b>' + esc(s.owner) + '</b>: ' + esc(s.name) + '<div class="faint">' + esc(s.path) + '</div></li>'; }).join('') + '</ul><p class="small muted">Starting data made ' + niceTime(D.meta.createdAt) + ' CT.</p></div>';
    h += '<div class="card"><h2>Start over</h2><p class="muted">Wipes everything in this copy and loads the starting data again. Export a backup first.</p><button class="btn danger" data-act="reset">Reset to starting data</button></div>';
    return h;
  }

  /* ---------- events ---------- */
  function orderById(id) { return D.orders.filter(function (x) { return x.id === id; })[0]; }
  function releaseUnit(o) { var u = o.unitId ? unitById(o.unitId) : null; if (u && u.reservedFor === o.orderId) { u.reservedFor = ''; if (u.state === 'reserved') u.state = 'checked'; } }
  function setOrderStatus(o, st, from) {
    var was = colIndex(from !== undefined ? (from || 'printing') : o.status), now = colIndex(st);
    o.status = st;
    if (now >= PACKED_AT && was < PACKED_AT) { var r = deductPacking(o); toast('Packed. Packing supplies taken off stock' + (r.skipped.length ? ' (some are not counted yet)' : '')); }
    if (now < PACKED_AT && was >= PACKED_AT) restorePacking(o);
    if (st === 'shipped' && !o.shippedAt) o.shippedAt = nowStamp();
    if (st !== 'shipped') o.shippedAt = null;
    var u = o.unitId ? unitById(o.unitId) : null;
    if (u) {
      u.reservedFor = o.orderId;
      if (st === 'shipped') u.state = 'handed to carrier';
      else if (now >= PACKED_AT) u.state = 'packed';
      else if (unitPassed(u) && (u.state === 'checked' || u.state === 'packed')) u.state = 'reserved';
    }
  }
  function suggestReorder() {
    var need = {};
    D.lamps.forEach(function (L) { if (L.production === false) return; (L.usage || []).forEach(function (u) { if (isNum(u.qty)) need[u.itemId] = Math.max(need[u.itemId] || 0, u.qty); }); });
    return D.inventory.filter(function (it) { return need[it.id] && !isNum(it.reorderAt); }).map(function (it) { return { it: it, level: Math.ceil(need[it.id] * 2) }; });
  }
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var a = el.getAttribute('data-act'), id = el.getAttribute('data-id'), t, sc;
    switch (a) {
      case 'menu': document.body.classList.toggle('menu-open'); break;
      case 'scrim': document.body.classList.remove('menu-open'); break;
      case 'toggle':
        var k = el.getAttribute('data-key'); setOpen(k, !isOpen(k));
        var li = el.closest('.task'); if (li) { li.classList.toggle('open', isOpen(k)); el.setAttribute('aria-expanded', isOpen(k) ? 'true' : 'false'); }
        break;
      case 'lowEnergy': ui.lowEnergy = !ui.lowEnergy; saveUI(); rerender(); break;
      case 'viAll': ui.viAll = !ui.viAll; if (ui.viAll) ui.viDraft = viPickedIds().slice(); saveUI(); rerender(); break;
      case 'viChange': ui.viAll = true; ui.viDraft = viPickedIds().slice(); saveUI(); render(true); var vl = $('#viList'); if (vl) vl.scrollIntoView({ block: 'start' }); break;
      case 'viConfirm': viConfirm(); break;
      case 'ctxClear': ui.lastCtx = null; saveUI(); [].slice.call(document.querySelectorAll('.ctx-chip')).forEach(function (c) { c.remove(); }); break;
      case 'askOpen': $('#askPanel').hidden = false; renderAsk(); setTimeout(function () { var t2 = $('#askText'); if (t2) t2.focus(); }, 30); break;
      case 'askClose': $('#askPanel').hidden = true; if (askRec) askRec.stop(); break;
      case 'askMic': askMic(); break;
      case 'vaultLock': vaultLock(); break;
      case 'vaultShow': vaultMem.show[id] = !vaultMem.show[id]; vaultTouch(); rerender(); break;
      case 'vaultCopy': var ve = (vaultMem.entries || []).filter(function (x) { return x.id === id; })[0]; if (ve && navigator.clipboard) navigator.clipboard.writeText(ve[el.getAttribute('data-f')] || '').then(function () { toast('Copied'); }, function () { toast('Copy did not work here'); }); vaultTouch(); break;
      case 'vaultDel': if (vaultMem.key && confirm('Delete this login for good?')) { vaultMem.entries = vaultMem.entries.filter(function (x) { return x.id !== id; }); vaultSeal().then(rerender); } break;
      case 'vaultExport': if (D.vault) download('shift-desk-logins-locked.json', JSON.stringify(D.vault, null, 1), 'application/json'); break;
      case 'pushOn': pushOn(); break;
      case 'pushTest': pushTest(); break;
      case 'remDel': D.reminders = D.reminders.filter(function (x) { return x.id !== id; }); save(); rerender(); break;
      case 'creatorImport': $('#creatorFile').click(); break;
      case 'creatorFilter': ui.creatorFilter = id; saveUI(); rerender(); break;
      case 'top3Only': ui.top3Only = !ui.top3Only; saveUI(); rerender(); break;
      case 'todayFor': ui.todayFor = id; saveUI(); rerender(); break;
      case 'waitDone': var wd = (D.waiting || []).filter(function (x) { return x.id === id; })[0]; if (wd) { wd.done = !wd.done; wd.doneAt = wd.done ? nowStamp() : null; save(); rerender(); } break;
      case 'waitDel': D.waiting = (D.waiting || []).filter(function (x) { return x.id !== id; }); save(); rerender(); break;
      case 'tl':
        var tu = unitById(id), stg = el.getAttribute('data-stage'); if (!tu) break;
        tu.timeline = tu.timeline || {}; if (tu.timeline[stg]) delete tu.timeline[stg]; else tu.timeline[stg] = { at: nowStamp(), by: who() };
        save(); rerender(); break;
      case 'contentCarry':
        var keep = [], fin = [];
        D.content.steps.forEach(function (x) { (x.done ? fin : keep).push(x); });
        fin.forEach(function (x) { D.content.doneLog.push({ id: x.id, title: x.title, doneAt: x.doneAt || nowStamp() }); });
        D.content.steps = keep; D.content.date = todayISO(); save(); rerender(); toast(fin.length + ' finished moved to the done list. ' + keep.length + ' carry over.'); break;
      case 'quickParse':
        var raw = ($('#quickPaste') || {}).value || ''; var dr = parseOrderText(raw);
        if (!dr.orderId && !dr.name) { toast('Could not find an order number or a name in that text'); break; }
        ui.orderDraft = dr; ui.editOrder = null; rerender(); var of = $('#orderForm'); if (of) { of.open = true; of.scrollIntoView({ block: 'start' }); } toast('Filled from the paste. Check it, then Save.'); break;
      case 'filmTask':
        var fl = lampById(id); if (!fl) break;
        var ftitle = 'Film the ' + (fl.short || fl.name) + ' build';
        if (!D.content.steps.some(function (x) { return x.title === ftitle && !x.done; })) { D.content.steps.unshift({ id: uid('c'), sectionId: (D.content.sections[0] || {}).id || '', title: ftitle, done: false, notes: 'Short clip: the finished piece lit up, a slow turn, then the detail shot.', copy: '', steps: [] }); save(); }
        toast('Added to Content, at the top'); rerender(); break;
      case 'captionCopy': var cta = document.querySelector('#postIdea textarea'); if (cta) { copyText(cta.value); toast('Copied'); } break;
      case 'pqDone': var pq = D.printQueue.filter(function (x) { return x.id === id; })[0]; if (pq) { pq.status = 'done'; pq.doneAt = nowStamp(); var nx = D.printQueue.filter(function (x) { return x.printerId === pq.printerId && x.status === 'next'; })[0]; save(); rerender(); toast(nx ? 'Done. Next up: ' + nx.what : 'Done. Printer is free'); } break;
      case 'pqStart': var ps = D.printQueue.filter(function (x) { return x.id === id; })[0]; if (ps) { ps.status = 'on'; ps.startedAt = nowStamp(); save(); rerender(); } break;
      case 'pqDel': D.printQueue = D.printQueue.filter(function (x) { return x.id !== id; }); save(); rerender(); break;
      case 'resupplyOrdered': var ro = ((D.restock.resupply || {}).rows || []).filter(function (x) { return x.id === id; })[0]; if (ro) { ro.status = 'Ordered'; ro.statusBy = who(); ro.statusAt = nowStamp(); save(); rerender(); toast('Marked as ordered. It now shows on Waiting on.'); } break;
      case 'followDone': var fo = D.orders.filter(function (x) { return x.id === id; })[0]; if (fo) { fo.followUpDone = nowStamp(); save(); rerender(); toast('Marked as sent'); } break;
      case 'secToggle':
        ui.sec = ui.sec || {}; var secEl = document.getElementById('sec-' + id); var nowOpen = !(secEl && secEl.classList.contains('is-open'));
        ui.sec[id] = nowOpen; if (!nowOpen) D.today.tasks.forEach(function (x) { if (x.sectionId === id) setOpen('today:' + x.id, false); }); saveUI();
        if (secEl) { secEl.classList.toggle('is-open', nowOpen); secEl.classList.toggle('is-closed', !nowOpen); el.setAttribute('aria-expanded', nowOpen ? 'true' : 'false'); }
        break;
      case 'goNext':
        document.body.classList.remove('menu-open');
        setOpen('today:' + id, true); var gt = findTask('today', id); if (gt && ui.sec) { delete ui.sec[gt.sectionId]; saveUI(); }
        if (route().page !== 'today') location.hash = '#today'; else rerender();
        setTimeout(function () { var tg = document.getElementById('task-' + id); if (tg) { tg.scrollIntoView({ block: 'center' }); tg.classList.add('flash'); setTimeout(function () { tg.classList.remove('flash'); }, 900); } }, 80);
        break;
      case 'linksEdit': ui.linksEdit = !ui.linksEdit; rerender(); break;
      case 'todayDone': case 'contentDone':
        sc = a === 'todayDone' ? 'today' : 'content'; t = findTask(sc, id); if (!t) break;
        t.done = el.getAttribute('data-force') ? true : el.checked; t.doneAt = t.done ? nowStamp() : null; t.doneBy = t.done ? who() : null; if (t.done && sc === 'today') logDay();
        save(); rerender(); break;
      case 'todayStep': case 'contentStep':
        sc = a === 'todayStep' ? 'today' : 'content'; t = findTask(sc, id); if (!t) break;
        var stp = t.steps[+el.getAttribute('data-i')]; stp.done = el.getAttribute('data-force') ? true : el.checked; stp.doneAt = stp.done ? nowStamp() : null; if (stp.done && sc === 'today') logDay();
        if (t.steps.every(function (s) { return s.done; }) && !t.done) { t.done = true; t.doneAt = nowStamp(); t.doneBy = who(); toast('All steps done, task ticked'); }
        save(); rerender(); break;
      case 'extraStep':
        t = findTask('today', id); if (!t || !Array.isArray(t.extraLists)) break;
        var xl = t.extraLists[+el.getAttribute('data-l')], xs = xl && xl.steps && xl.steps[+el.getAttribute('data-i')];
        if (!xs) break;
        xs.done = el.checked; xs.doneAt = xs.done ? nowStamp() : null; if (xs.done) logDay();
        save(); rerender(); break;
      case 'star':
        var top = D.today.top3, pos = top.indexOf(id);
        if (pos >= 0) top.splice(pos, 1); else { if (top.filter(function (i2) { var t2 = findTask('today', i2); return t2 && inView(t2); }).length >= 3) { toast('Top 3 is full. Take one out first.'); break; } top.push(id); }
        save(); rerender(); break;
      case 'todayEdit': case 'contentEdit': ui.editing = (a === 'todayEdit' ? 'today:' : 'content:') + id; rerender(); break;
      case 'cancelEdit': ui.editing = null; rerender(); break;
      case 'todayDelete': case 'contentDelete':
        sc = a === 'todayDelete' ? 'today' : 'content'; t = findTask(sc, id);
        if (t && confirm('Delete "' + t.title + '"?')) { var l = listFor(sc); l.splice(l.indexOf(t), 1); if (sc === 'today') D.today.top3 = D.today.top3.filter(function (x) { return x !== id; }); save(); rerender(); toast('Deleted'); }
        break;
      case 'jump': ev.preventDefault(); setOpen('today:' + id, true); var jt = findTask('today', id); if (jt && ui.sec) { delete ui.sec[jt.sectionId]; saveUI(); } rerender(); var target = document.getElementById('task-' + id); if (target) target.scrollIntoView({ block: 'center' }); break;
      case 'newDay':
        if (!confirm('Untick everything on Today and set it to today\'s date?')) break;
        D.today.tasks.forEach(function (x) { x.done = false; x.doneAt = null; x.doneBy = null; (x.steps || []).forEach(function (s) { s.done = false; }); }); D.today.date = todayISO(); save(); rerender(); break;
      case 'contentReset': if (!confirm('Untick every content step?')) break; D.content.steps.forEach(function (x) { x.done = false; x.doneAt = null; (x.steps || []).forEach(function (s) { s.done = false; }); }); save(); rerender(); break;
      case 'copy': copyText(el.getAttribute('data-text')); break;
      case 'zoom': $('#lightboxImg').src = el.src; $('#lightbox').classList.add('show'); break;
      case 'closeLightbox': $('#lightbox').classList.remove('show'); break;
      case 'buildAsk': ui.buildAsk = id; rerender(); break;
      case 'buildCancel': ui.buildAsk = null; rerender(); break;
      case 'markBuilt': markBuilt(id, el.getAttribute('data-mode') || 'full'); rerender(); break;
      case 'undoBuilt': if (confirm('Undo the last build of this lamp and put the parts back?\nIf you recounted stock since that build, the parts get added on top of your new count.')) { undoBuilt(id); rerender(); } break;
      case 'qcPass':
        var qu = unitById(id), qi = +el.getAttribute('data-i');
        if (!qu) break;
        if (who() !== 'Mike') { toast('Only Mike passes a check. This device is set to ' + who() + ' (Settings).'); break; }
        var ini = prompt('Mike, type your initials to pass check ' + (qi + 1) + ' on ' + qu.id + ':');
        if (!ini || !ini.trim()) { toast('Not passed. Initials are needed.'); break; }
        qu.checks = qu.checks || [null, null, null, null, null];
        qu.checks[qi] = { by: 'Mike', initials: ini.trim().toUpperCase(), at: nowStamp() };
        if (unitPassed(qu) && (qu.state === 'printed' || qu.state === 'assembled' || !qu.state)) { qu.state = 'checked'; toast(qu.id + ' passed all 5 checks'); }
        save(); rerender(); break;
      case 'qcUndo':
        var qu2 = unitById(id), qi2 = +el.getAttribute('data-i');
        if (!qu2) break;
        if (who() !== 'Mike') { toast('Only Mike changes a check.'); break; }
        if (!confirm('Take back the pass on check ' + (qi2 + 1) + ' for ' + qu2.id + '?')) break;
        qu2.checks[qi2] = null; if (qu2.state === 'checked') qu2.state = 'assembled';
        save(); rerender(); break;
      case 'refreshNow': refreshNow(); break;
      case 'loadPending':
        if (formDirty && !confirm('You have typing that is not saved yet. Load the new changes anyway? Your typing will be cleared.')) break;
        render(true); break;
      case 'undoImport':
        var pre = null; try { pre = JSON.parse(localStorage.getItem(KEY + '-preimport')); } catch (e2) {}
        if (!pre || !confirm('Go back to the data from before the last import?')) break;
        D = normalize(pre); save(); localStorage.removeItem(KEY + '-preimport'); render(); toast('Back to the data from before the import'); break;
      case 'countMode': ui.countIdx = 0; ui.countMode = true; rerender(); window.scrollTo(0, 0); break;
      case 'countExit': ui.countMode = false; rerender(); break;
      case 'countStep': ui.countIdx = Math.max(0, Math.min(D.inventory.length - 1, (ui.countIdx || 0) + (+el.getAttribute('data-d')))); rerender(); var ci2 = $('#countInput'); if (ci2) ci2.focus(); break;
      case 'suggestReorder':
        var sug = suggestReorder();
        if (!sug.length) { toast('Nothing to suggest. Every item used by a product already has a reorder level.'); break; }
        if (!confirm('Set a reorder level of 2 builds worth on ' + sug.length + ' items that have none? (Uses the EST amounts per product. You can change any of them.)')) break;
        sug.forEach(function (x) { x.it.reorderAt = x.level; }); save(); rerender(); toast('Reorder levels set on ' + sug.length + ' items'); break;
      case 'signOut': if (confirm('Sign out of Shift Desk on this device? The copy saved on this device is cleared too.')) signOut(); break;
      case 'cloudOn': ui.cloud = true; saveUI(); location.reload(); break;
      case 'cloudOff': ui.cloud = false; saveUI(); location.reload(); break;
      case 'twoBoxLive': D.settings.twoBoxLive = !D.settings.twoBoxLive; save(); rerender(); break;
      case 'lampCheck': lampById(id)[el.getAttribute('data-field')][+el.getAttribute('data-i')].done = el.checked; save(); rerender(); break;
      case 'lampClear': lampById(id)[el.getAttribute('data-field')].forEach(function (c) { c.done = false; }); save(); rerender(); break;
      case 'editMoney': ui.editMoney = id; rerender(); window.scrollTo(0, 0); break;
      case 'cancelMoney': ui.editMoney = null; rerender(); break;
      case 'delMoney': if (confirm('Delete this entry?')) { D.money.entries = D.money.entries.filter(function (e) { return e.id !== id; }); save(); rerender(); toast('Deleted'); } break;
      case 'qty': var it = item(id); it.onHand = Math.max(0, Math.round(((isNum(it.onHand) ? it.onHand : 0) + num(el.getAttribute('data-d'))) * 100) / 100); save(); rerender(); break;
      case 'editItem': ui.editItem = id; rerender(); break;
      case 'cancelItem': ui.editItem = null; rerender(); break;
      case 'delItem':
        var it2 = item(id);
        if (it2 && confirm('Delete ' + it2.name + '? Lamps that use it lose that line.')) { D.inventory = D.inventory.filter(function (x) { return x.id !== id; }); D.lamps.forEach(function (Lx) { Lx.usage = (Lx.usage || []).filter(function (u) { return u.itemId !== id; }); }); ui.editItem = null; save(); rerender(); }
        break;
      case 'usageDel': lampById(id).usage.splice(+el.getAttribute('data-i'), 1); save(); rerender(); break;
      case 'listToggle': var it3 = item(id); it3.onList = !it3.onList; save(); rerender(); break;
      case 'delDeal': if (confirm('Delete this deal?')) { D.restock.deals = D.restock.deals.filter(function (x) { return x.id !== id; }); save(); rerender(); } break;
      case 'moveOrder':
        var o = orderById(id); if (!o) break;
        var ni = Math.max(0, Math.min(ORDER_COLS.length - 1, colIndex(o.status) + (+el.getAttribute('data-d'))));
        if (ORDER_COLS[ni].id === 'shipped') {
          if (!o.carrier || !o.handedAt) { ui.needHandoff = o.id; ui.editOrder = o.id; rerender(); var fm = $('#orderForm'); if (fm) fm.scrollIntoView(); toast('Fill the carrier and the handed over date first'); break; }
          if (!confirm('Mark ' + (o.orderId || 'this order') + ' handed to carrier? Only after the carrier scanned it or you handed it over.')) break;
        }
        setOrderStatus(o, ORDER_COLS[ni].id); save(); rerender(); break;
      case 'editOrder': ui.editOrder = id; rerender(); var ofm = $('#orderForm'); if (ofm) ofm.scrollIntoView(); break;
      case 'cancelOrder': ui.editOrder = null; ui.needHandoff = null; rerender(); break;
      case 'delOrder': if (confirm('Delete this order?')) { var od = orderById(id); if (od) { if (colIndex(od.status) >= PACKED_AT) restorePacking(od); releaseUnit(od); } D.orders = D.orders.filter(function (x) { return x.id !== id; }); ui.editOrder = null; save(); rerender(); } break;
      case 'exportPirate':
        var n = csvOrders().length;
        if (!n) { ui.csvProblems = null; toast('No orders in Packed. Only packed and weighed orders go to Pirate Ship.'); rerender(); break; }
        var probs = csvProblems();
        if (probs.length) { ui.csvProblems = probs; rerender(); toast('Not exported. See the list at the top.'); break; }
        ui.csvProblems = null; rerender();
        download('pirateship-' + todayISO() + '.csv', pirateCSV(), 'text/csv'); toast('Pirate Ship CSV saved (' + n + ' orders). Upload it straight to Pirate Ship, do not open it in Excel first'); break;
      case 'delIdea': if (confirm('Delete this idea?')) { D.ideas = D.ideas.filter(function (x) { return x.id !== id; }); save(); rerender(); } break;
      case 'copyUnanswered':
        copyText('From my Shift Desk chat:\n' + D.chat.messages.filter(function (m) { return D.chat.toGrok.indexOf(m.id) >= 0; }).map(function (m) { return '[' + niceTime(m.time) + '] ' + (m.by || 'Mike') + ': ' + m.text; }).join('\n')); break;
      case 'setUser': ui.user = el.getAttribute('data-v'); ui.userChosen = true; saveUI(); rerender(); toast('This device is now ' + ui.user); break;
      case 'export': D.meta.lastExport = nowStamp(); save(); download('data.json', JSON.stringify(D, null, 2), 'application/json'); toast('Backup saved as data.json'); rerender(); break;
      case 'import': $('#importFile').click(); break;
      case 'textSize': ui.textSize = el.getAttribute('data-v'); applyLook(); saveUI(); rerender(); break;
      case 'theme': ui.theme = el.getAttribute('data-v'); applyLook(); saveUI(); rerender(); break;
      case 'reset':
        if (confirm('Wipe everything here and load the starting data? Export first if you want to keep it.')) { var rev = D.meta.rev; D = normalize(seed()); D.meta.rev = rev; ui = { user: ui.user, textSize: ui.textSize, theme: ui.theme }; saveUI(); save(); applyLook(); rerender(); toast('Reset done'); }
        break;
    }
  });
  // Remember which extra checklists are open (per device), so a redraw does not close them.
  document.addEventListener('toggle', function (ev) {
    var d = ev.target; if (!d || !d.getAttribute || !d.hasAttribute('data-fold')) return;
    ui.fold = ui.fold || {}; var k = d.getAttribute('data-fold');
    if (d.open) ui.fold[k] = 1; else delete ui.fold[k];
    saveUI();
  }, true);
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'importFile') { importFile(el.files[0]); el.value = ''; return; }
    if (el.id === 'creatorFile') { var cf = el.files[0]; el.value = ''; if (!cf) return; var rd2 = new FileReader(); rd2.onload = function () { try { var txt = String(rd2.result); var arr = /\.csv$/i.test(cf.name) ? parseCSV(txt) : JSON.parse(txt); if (!Array.isArray(arr)) arr = arr.creators || []; if (!arr.length) { toast('No creators in that file'); return; } importCreators(arr); } catch (e) { toast('Could not read that file'); } }; rd2.readAsText(cf); return; }
    var a = el.getAttribute('data-change'); if (!a) return;
    var id = el.getAttribute('data-id'), u;
    switch (a) {
      case 'lampField': lampById(id)[el.getAttribute('data-field')] = el.value; save(); toast('Saved'); break;
      case 'stepPick': case 'stepPickOwn':
        var pk = findTask('today', id), pst = pk && pk.steps && pk.steps[+el.getAttribute('data-i')];
        if (!pst || !pst.pick) break;
        if (a === 'stepPick') { pst.pick.value = el.value; pst.pick.by = el.value ? who() : null; pst.pick.at = el.value ? nowStamp() : null; if (el.value !== '__own') pst.pick.own = pst.pick.own || ''; }
        else pst.pick.own = el.value.trim();
        var picked = !!pst.pick.value && (pst.pick.value !== '__own' || !!pst.pick.own);
        if (picked && !pst.done) { pst.done = true; pst.doneAt = nowStamp(); logDay(); }
        else if (!picked && pst.done) { pst.done = false; pst.doneAt = null; }
        if (pk.steps.every(function (q) { return q.done; }) && !pk.done) { pk.done = true; pk.doneAt = nowStamp(); pk.doneBy = who(); toast('All picked, task ticked'); }
        else if (!pk.steps.every(function (q) { return q.done; }) && pk.done && !picked) { pk.done = false; pk.doneAt = null; pk.doneBy = null; }
        save(); rerender(); toast(picked ? 'Saved' : 'Choose one to finish this'); break;
      case 'viTick':
        var dr = viDraft(), vid = el.getAttribute('data-id'), at = dr.indexOf(vid);
        if (el.checked && at < 0) dr.push(vid); if (!el.checked && at >= 0) dr.splice(at, 1);
        saveUI(); paintViCount(); var card = el.closest('.vi-card'); if (card) card.classList.toggle('on', el.checked); break;
      case 'stepNote':
        var nt = findTask('today', id), nst = nt && nt.steps && nt.steps[+el.getAttribute('data-i')];
        if (!nst || !nst.noteBox) break;
        nst.noteBox.text = el.value.trim(); nst.noteBox.by = nst.noteBox.text ? who() : null; nst.noteBox.at = nst.noteBox.text ? nowStamp() : null;
        save(); toast('Saved'); break;
      case 'resupplyStatus': var rr = (D.restock.resupply.rows || []).filter(function (x) { return x.id === id; })[0]; if (rr) { rr.status = el.value; rr.statusBy = who(); rr.statusAt = nowStamp(); save(); rerender(); toast('Saved'); } break;
      case 'unitField': var uu = unitById(id); if (!uu) break; uu[el.getAttribute('data-field')] = el.getAttribute('data-field') === 'reservedFor' ? el.value.trim() : el.value; save(); rerender(); toast('Saved'); break;
      case 'countValue': var cit = item(id); if (!cit) break; cit.onHand = num(el.value); save(); toast(cit.name + ': ' + (isNum(cit.onHand) ? fmtQty(cit.onHand) + ' ' + cit.unit : 'cleared')); break;
      case 'creatorStatus': var cs2 = D.creators.filter(function (x) { return x.id === id; })[0]; if (cs2) { cs2.status = el.value; cs2.statusBy = who(); cs2.statusAt = nowStamp(); save(); toast('Saved'); } break;
      case 'creatorNotes': var cn = D.creators.filter(function (x) { return x.id === id; })[0]; if (cn) { cn.myNotes = el.value; save(); toast('Saved'); } break;
      case 'creatorQ': ui.creatorQ = el.value; rerender(); break;
      case 'moneyGoalBy': D.money.goalBy = el.value || null; save(); rerender(); break;
      case 'planMust': var pm = ((planOf() || {}).must || []).filter(function (x) { return x.id === el.dataset.id; })[0]; if (pm) { pm.done = el.checked; pm.doneAt = el.checked ? nowStamp() : null; save(); rerender(); } break;
      case 'moneyGoal': var gv = num(el.value); D.money.goal = isNum(gv) && gv > 0 ? gv : null; save(); rerender(); break;
      case 'linkField': var lk = (D.links || []).filter(function (x) { return x.id === id; })[0]; if (lk) { var fv = el.value.trim(); if (el.getAttribute('data-field') === 'url' && fv && !/^https:\/\//i.test(fv)) { toast('Links must start with https://'); el.value = lk.url || ''; break; } lk[el.getAttribute('data-field')] = fv; save(); toast('Saved'); } break;
      case 'onHand': var oh = num(el.value); if (isNum(oh) && oh < 0) { toast('Counts cannot go below zero'); oh = 0; } item(id).onHand = oh; save(); rerender(); break;
      case 'reorderAt': item(id).reorderAt = num(el.value); save(); rerender(); break;
      case 'usageQty': u = lampById(id).usage[+el.getAttribute('data-i')]; u.qty = num(el.value); u.est = false; save(); rerender(); toast('Saved'); break;
      case 'ideaField':
        var x = D.ideas.filter(function (i) { return i.id === id; })[0], f = el.getAttribute('data-field');
        x[f] = f === 'rank' ? num(el.value) : el.value; save(); if (f !== 'notes') rerender(); else toast('Saved'); break;
    }
  });
  document.addEventListener('submit', function (ev) {
    var form = ev.target, a = form.getAttribute('data-form'); if (!a) return;
    ev.preventDefault();
    if (a === 'login') { doLogin(form.elements.email.value.trim(), form.elements.password.value); return; }
    if (a === 'pwChange') {
      var p1 = form.elements.p1.value, p2 = form.elements.p2.value;
      if (p1.length < 10) { toast('Use at least 10 characters'); return; }
      if (p1 !== p2) { toast('The two do not match'); return; }
      withToken(function (tok) {
        if (!tok) { toast('Sign in again first'); return; }
        cloudXHR('PUT', '/auth/v1/user', { password: p1 }, tok, function (st, j) {
          if (st === 200) { form.reset(); toast('Password changed. Use it next time you sign in.'); }
          else toast((j && (j.msg || j.message || j.error_description)) ? String(j.msg || j.message || j.error_description).slice(0, 120) : 'Could not change it. Try again.');
        });
      });
      return;
    }
    var fd = {}; Array.prototype.forEach.call(form.elements, function (e) { if (!e.name) return; fd[e.name] = e.type === 'checkbox' ? e.checked : e.value.trim(); });
    var id = form.getAttribute('data-id');
    switch (a) {
      case 'todaySave': case 'contentSave':
        var sc = a === 'todaySave' ? 'today' : 'content', list = listFor(sc);
        var steps = (fd.steps || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        var t = id ? findTask(sc, id) : null;
        if (t) {
          var old = {}; (t.steps || []).forEach(function (s) { old[s.text] = s.done; });
          t.title = fd.title; t.sectionId = fd.sectionId; t.notes = fd.notes; if (sc === 'content') t.copy = fd.copy;
          t.steps = steps.map(function (s) { return { text: s, done: !!old[s] }; });
        } else {
          t = { id: uid('t'), sectionId: fd.sectionId, title: fd.title, done: false, steps: steps.map(function (s) { return { text: s, done: false }; }), notes: fd.notes, addedBy: who() };
          if (sc === 'content') t.copy = fd.copy;
          if (sc === 'content') list.unshift(t); else list.push(t);
        }
        ui.editing = null; save(); rerender(); toast('Saved'); break;
      case 'moneySave':
        var amt = num(fd.amount); if (!isNum(amt) || amt < 0) { toast('Type an amount like 24.98'); return; }
        var e = { date: fd.date || todayISO(), type: fd.type === 'in' ? 'in' : 'out', amount: Math.round(amt * 100) / 100, category: fd.category, vendor: fd.vendor, note: fd.note, lampId: fd.lampId || '', orderRef: fd.orderRef || '', adPlatform: fd.adPlatform || '' };
        if (id) { var ex = D.money.entries.filter(function (x) { return x.id === id; })[0]; if (ex) Object.keys(e).forEach(function (k) { ex[k] = e[k]; }); }
        else { e.id = uid('m'); e.created = nowStamp(); e.by = who(); D.money.entries.push(e); }
        if (e.category && D.money.categories.indexOf(e.category) < 0) D.money.categories.push(e.category);
        ui.editMoney = null; save(); rerender(); toast(id ? 'Entry updated' : 'Logged money ' + e.type); break;
      case 'captionSave': var ctext = (fd.text || '').trim(); if (!ctext) return; D.content.captions.push({ id: uid('cap'), date: todayISO(), text: ctext, status: 'draft', by: who(), for: 'Social Media Manager' }); save(); rerender(); toast('Saved for Social Media Manager'); break;
      case 'timeSave': var th = num(fd.hours); if (!isNum(th) || th <= 0 || th > 24) { toast('Hours like 1.5'); return; } D.timeLog.push({ id: uid('t'), date: fd.date || todayISO(), hours: th, what: fd.what, by: who() }); save(); rerender(); toast('Logged ' + th + 'h'); break;
      case 'pqSave': var busy = D.printQueue.some(function (x) { return x.printerId === fd.printerId && x.status === 'on'; }); var hh = num(fd.hours); D.printQueue.push({ id: uid('pq'), printerId: fd.printerId, what: fd.what, hours: isNum(hh) ? hh : null, status: busy ? 'next' : 'next', added: nowStamp() }); save(); rerender(); toast('Added to the queue'); break;
      case 'probSave': D.problems.push({ id: uid('pb'), date: fd.date || todayISO(), orderRef: fd.orderRef, kind: fd.kind, what: fd.what, fix: '', fixed: false, by: who() }); save(); rerender(); toast('Logged'); break;
      case 'probFix': var pbx = D.problems.filter(function (x) { return x.id === id; })[0]; if (pbx) { pbx.fix = fd.fix; pbx.fixed = !!(fd.fix || '').trim(); pbx.fixedAt = pbx.fixed ? nowStamp() : null; save(); rerender(); toast(pbx.fixed ? 'Fixed and closed' : 'Saved'); } break;
      case 'howtoEdit': var hj = D.howto.filter(function (x) { return x.id === id; })[0]; if (hj) { hj.steps = (fd.steps || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); save(); rerender(); toast('Saved'); } break;
      case 'howtoAdd': D.howto.push({ id: uid('h'), job: fd.job, when: fd.when, steps: (fd.steps || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean) }); save(); rerender(); toast('Added'); break;
      case 'planEdit':
        var PS = planOf(); if (!PS || !PS.scen[id]) break; var bad = false;
        ['v1', 'v8', 'conv', 'aov', 'ppo', 'cap'].forEach(function (f) { var v = num(fd[f]); if (!isNum(v) || v < 0) bad = true; else PS.scen[id][f] = v; });
        if (bad) { toast('Numbers only, like 1.5'); return; }
        PS.edited = nowStamp(); PS.editedBy = who(); save(); rerender(); toast('Plan updated'); break;
      case 'adSave':
        var aamt = num(fd.amount); if (!isNum(aamt) || aamt <= 0) { toast('Type what you spent, like 5.00'); return; }
        D.money.entries.push({ id: uid('m'), created: nowStamp(), by: who(), date: fd.date || todayISO(), type: 'out', amount: Math.round(aamt * 100) / 100, category: 'Ad spend', vendor: fd.platform, note: '', lampId: '', orderRef: '', adPlatform: fd.platform });
        if (D.money.categories.indexOf('Ad spend') < 0) D.money.categories.push('Ad spend');
        save(); rerender(); toast('Logged ' + money(aamt) + ' on ' + fd.platform); break;
      case 'waitSave':
        D.waiting.push({ id: uid('w'), what: fd.what, kind: fd.kind, from: fd.from, since: fd.since || todayISO(), expected: fd.expected || '', done: false, by: who() }); save(); rerender(); toast('Added to Waiting on'); break;
      case 'itemSave':
        var it = id ? item(id) : { id: uid('i') };
        it.name = fd.name; it.group = fd.group; it.unit = fd.unit || 'pcs'; it.onHand = num(fd.onHand); it.reorderAt = num(fd.reorderAt); it.vendor = fd.vendor; it.link = fd.link; it.notes = fd.notes;
        var lpNew = num(fd.lpPrice);
        if (lpNew !== null) {
          var oldLp = it.lastPaid || {};
          var same = oldLp.price === lpNew && (oldLp.pack || '') === fd.lpPack && (oldLp.date || '') === fd.lpDate;
          it.lastPaid = { price: lpNew, pack: fd.lpPack, date: fd.lpDate, source: same ? oldLp.source : 'Typed in by ' + who() };
        } else it.lastPaid = null;
        if (!id) D.inventory.push(it);
        ui.editItem = null; save(); rerender(); toast('Saved'); break;
      case 'usageAdd': var L = lampById(id); L.usage = L.usage || []; L.usage.push({ itemId: fd.itemId, qty: num(fd.qty), est: false }); save(); rerender(); toast('Added'); break;
      case 'dealSave':
        var dit = item(fd.itemId);
        D.restock.deals.push({ id: uid('d'), itemId: fd.itemId, itemName: dit ? dit.name : '', price: num(fd.price), pack: fd.pack, source: fd.source, url: fd.url, seen: fd.seen, foundBy: who(), note: fd.note });
        save(); rerender(); toast('Deal added'); break;
      case 'orderSave':
        ui.orderDraft = null;
        var o = id ? orderById(id) : { id: uid('o') };
        var oid = (fd.orderId || '').trim();
        if (!oid) { toast('Type an Order ID'); return; }
        if (D.orders.some(function (x) { return x.id !== o.id && String(x.orderId || '').trim().toLowerCase() === oid.toLowerCase(); })) { toast('Order ID ' + oid + ' is already on the board. Open that one instead.'); return; }
        if (fd.status === 'shipped' && (!fd.carrier || !fd.handedAt)) { ui.needHandoff = o.id; toast('Handed to carrier needs the carrier and the handed over date'); return; }
        var wasStatus = o.status, oldUnit = o.unitId;
        ['orderId', 'paidAt', 'channel', 'items', 'carrier', 'tracking1', 'tracking2', 'handedAt', 'name', 'company', 'email', 'address', 'address2', 'city', 'state', 'zipcode', 'country', 'notes', 'unitId'].forEach(function (k) { o[k] = fd[k] || ''; });
        o.orderId = oid; o.unitId = (o.unitId || '').toUpperCase(); o.state = (o.state || '').toUpperCase();
        ['lampPounds', 'lampL', 'lampW', 'lampH', 'shadePounds', 'shadeL', 'shadeW', 'shadeH'].forEach(function (k) { o[k] = num(fd[k]); });
        o.twoBoxes = !!fd.twoBoxes; o.country = (o.country || 'US').toUpperCase();
        var pd = D.money.calc.packDefaults || {}, ob = oldBoxDims();
        var defL = o.twoBoxes ? [pd.lampL, pd.lampW, pd.lampH] : [ob.L, ob.W, ob.H];
        var isDef = o.lampL === defL[0] && o.lampW === defL[1] && o.lampH === defL[2] && (!o.twoBoxes || (o.shadeL === pd.shadeL && o.shadeW === pd.shadeW && o.shadeH === pd.shadeH));
        o.dimsDefault = fd.dimsMeasured ? false : isDef;
        if (!id) { o.addedBy = who(); o.status = 'printing'; D.orders.push(o); }
        if (oldUnit && oldUnit !== o.unitId) releaseUnit({ unitId: oldUnit, orderId: oid });
        setOrderStatus(o, fd.status || 'reserved', wasStatus);
        var un = o.unitId ? unitById(o.unitId) : null;
        ui.editOrder = null; ui.needHandoff = null; save(); rerender();
        if (o.unitId && !un) toast('Order saved. No unit called ' + o.unitId + ' is on file');
        else if (un && !unitPassed(un)) toast('Order saved. Careful: ' + un.id + ' has not passed all 5 checks');
        else toast('Order saved');
        break;
      case 'unitAdd':
        var nid = (fd.uid || '').trim().toUpperCase();
        if (!nid) return;
        if (unitById(nid)) { toast(nid + ' is already on file'); return; }
        D.units.push({ id: nid, lampId: id, state: 'printed', reservedFor: '', checks: [null, null, null, null, null], note: 'Added by ' + who(), source: '' });
        setOpen('unit:' + nid, true); save(); rerender(); toast(nid + ' added'); break;
      case 'ideaSave': D.ideas.push({ id: uid('idea'), rank: D.ideas.length + 1, name: fd.name, price: fd.price, buyers: fd.buyers, pitch: fd.pitch, status: 'New', source: 'Added by ' + who() }); save(); rerender(); toast('Idea added'); break;
      case 'vaultCreate': case 'vaultUnlock': case 'vaultEntry': vaultSubmit(a, fd); break;
      case 'remSave': var rd = new Date(fd.at); if (isNaN(rd)) { toast('Pick a date and time'); return; } D.reminders.push({ id: uid('rem'), text: fd.text, at: rd.toISOString(), by: who() }); save(); rerender(); toast('Deadline added'); break;
      case 'askSend':
        var actx = askContext();
        var am = { id: uid('msg'), author: 'mike', by: who(), time: nowStamp(), text: fd.text, page: actx.page, pageTitle: actx.title };
        var actxF = sendCtx(); if (actxF) am.context = actxF;
        D.chat.messages.push(am); D.chat.toGrok.push(am.id); $('#askText').value = ''; save(); renderAsk(); toast('Sent to Grok');
        pingGrok(am, actx.page);
        break;
      case 'viAsk': viAsk(form, fd); break;
      case 'chatSend':
        if (!fd.text) return;
        var m = { id: uid('msg'), author: 'mike', by: who(), time: nowStamp(), text: fd.text };
        var mctx = sendCtx(); if (mctx) m.context = mctx;
        D.chat.messages.push(m); D.chat.toGrok.push(m.id); save(); render(); toast('Sent. Grok answers here.'); pingGrok(m, 'chat'); break;
    }
  });
  function checkBackup(d) {
    var errs = [];
    if (!isObj(d)) return ['it is not an Shift Desk data file'];
    if (d.schema !== 1) errs.push('schema is not 1');
    if (!isObj(d.meta)) errs.push('meta is missing');
    if (!Array.isArray(d.lamps) || !d.lamps.length) errs.push('no lamps');
    if (!Array.isArray(d.inventory) || !d.inventory.length) errs.push('no inventory');
    if (!isObj(d.money) || !Array.isArray(d.money.entries)) errs.push('money entries missing');
    if (!isObj(d.today) || !Array.isArray(d.today.tasks)) errs.push('Today tasks missing');
    if (!Array.isArray(d.orders)) errs.push('orders missing');
    return errs;
  }
  function importFile(file) {
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      var d; try { d = JSON.parse(r.result); } catch (e) { toast('That file is not a valid data.json'); return; }
      var errs = checkBackup(d);
      if (errs.length) { alert('Not imported. That file is missing parts, so loading it would wipe your data:\n- ' + errs.join('\n- ')); return; }
      var cnt = function (x) { return (x.money.entries || []).length + ' money entries, ' + x.inventory.length + ' stock items, ' + (x.orders || []).length + ' orders, ' + x.today.tasks.length + ' tasks, ' + ((x.chat && x.chat.messages) || []).length + ' chat messages'; };
      var losing = [];
      if (d.money.entries.length < D.money.entries.length) losing.push((D.money.entries.length - d.money.entries.length) + ' money entries');
      if (d.orders.length < D.orders.length) losing.push((D.orders.length - d.orders.length) + ' orders');
      if (d.inventory.length < D.inventory.length) losing.push((D.inventory.length - d.inventory.length) + ' stock items');
      if (!confirm('This backup has ' + cnt(d) + '.\nRight now you have ' + cnt(D) + '.\n\nReplace everything here with the backup?' + (losing.length ? '\n\nCareful: you would lose ' + losing.join(', ') + '.' : '') + '\nA copy of what you have now is kept so you can undo it in Settings.')) return;
      try { localStorage.setItem(KEY + '-preimport', JSON.stringify(D)); } catch (e2) {}
      var rev = Math.max(D.meta.rev || 0, (d.meta && d.meta.rev) || 0);
      D = normalize(d); D.meta.rev = rev; save(); applyLook(); render(); toast('Backup loaded');
    };
    r.readAsText(file);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    var tg = e.target;
    if (tg && tg.classList && tg.classList.contains('vi-cb')) { e.preventDefault(); viConfirm(); return; }
    if (tg && tg.tagName === 'TEXTAREA' && !e.shiftKey && tg.closest && tg.closest('form[data-form=viAsk]')) { e.preventDefault(); var f = tg.closest('form'); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }
  });
  // Remember what she last tapped or typed in (a task or a video idea), so a chat message says what it is about.
  function noteCtx(ev) {
    var el = ev.target && ev.target.closest && ev.target.closest('[data-ctx-kind]'); if (!el) return;
    if (ev.target.closest('[data-act=ctxClear]')) return;
    var c = { kind: el.getAttribute('data-ctx-kind'), id: el.getAttribute('data-ctx-id'), title: el.getAttribute('data-ctx-title'), page: route().page, at: nowStamp() };
    if (ui.lastCtx && ui.lastCtx.kind === c.kind && ui.lastCtx.id === c.id) { ui.lastCtx.at = c.at; saveUI(); return; }
    ui.lastCtx = c; saveUI();
  }
  document.addEventListener('focusin', noteCtx, true);
  document.addEventListener('click', noteCtx, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('#lightbox').classList.remove('show'); document.body.classList.remove('menu-open'); } });

  window.__ASW = { get data() { return D; }, save: function () { save(); }, get ui() { return ui; }, render: render, pirateCSV: pirateCSV, csvProblems: csvProblems, lowItems: lowItems, merge3: merge3, unitPassed: unitPassed, checkBackup: checkBackup, addBusinessDays: typeof addBusinessDays === 'function' ? addBusinessDays : null, isServer: function () { return serverMode; }, isCloud: function () { return cloudMode; }, get syncState() { return syncState; }, debug: function () { return { pushing: pushing, pushAgain: pushAgain, saveTimer: !!saveTimer, baseTag: baseTag, syncState: syncState, cloud: cloudMode, stats: stats, hidden: document.hidden, vis: document.visibilityState, focus: document.hasFocus() }; } };
  boot();
})();
