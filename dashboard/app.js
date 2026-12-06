// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, filters, a per-protocol detail view, the
// live-token peers and the method. No network: every byte it shows ships in data.js.
//
// Deep links, so each screenshot is one URL: #detail/<slug> opens a protocol,
// #filter/<category> filters the board, #watchlist shows the watchlist only,
// #live and #method open those tabs. The page recomputes a row's implied value
// from the snapshot figures it carries, so the code and board.json visibly agree.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var rows = DATA.rows || [];
  var live = DATA.live || [];
  var peers = DATA.peers || [];
  var state = { q: '', category: 'all', chain: 'all', wl: false, sort: 'implied', selected: null, tab: 'board' };

  var $ = function (id) { return document.getElementById(id); };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // The model in one function: TVL x peer multiple x launch odds, from the row's own figures.
  function impliedOf(r) {
    var growth = Math.min(DATA.model.growth_cap, Math.max(DATA.model.growth_floor, r.change_7d === null ? 0 : r.change_7d));
    var growthFactor = 1 + (growth / 100) * DATA.model.growth_weight;
    var age = r.age_days === null ? DATA.model.unknown_age_days : r.age_days;
    var ageRise = 0.5 + 0.5 * Math.min(Math.max(age / DATA.model.age_rise_days, 0), 1);
    var ageFactor = age > DATA.model.age_sag_days ? ageRise * DATA.model.age_sag_factor : ageRise;
    var odds = Math.min(DATA.model.odds_cap, Math.max(DATA.model.odds_floor,
      (DATA.model.odds_base + DATA.model.odds_category_weight * r.category_token_rate) * ageFactor * growthFactor));
    return Math.max(1, Math.round(r.tvl_usd * r.peer_multiple * odds));
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    out.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'growth') return (b.change_7d || 0) - (a.change_7d || 0);
      if (key === 'age') return (b.age_days || 0) - (a.age_days || 0);
      if (key === 'odds') return b.launch_odds - a.launch_odds;
      return b.implied_value_usd - a.implied_value_usd;
    });
    return out;
  }

  function fillSelect(el, values, allLabel) {
    var html = '<option value="all">' + esc(allLabel) + '</option>';
    values.forEach(function (v) { html += '<option value="' + esc(v) + '"' + (state[el.id === 'cat' ? 'category' : 'chain'] === v ? ' selected' : '') + '>' + esc(v) + '</option>'; });
    el.innerHTML = html;
  }

  function renderStats() {
    var top = rows[0];
    $('stats').innerHTML =
      stat(fmtUsd(top ? top.implied_value_usd : 0), 'Top implied value' + (top ? ' — ' + top.name : '')) +
      stat(String(DATA.watchlist_size), 'Watchlist protocols (floor $50M)') +
      stat(String(DATA.board_size), 'Board rows (' + DATA.early_size + ' early finds)') +
      stat(String(DATA.pre_token_count), 'Pre-token protocols in snapshot') +
      stat(String(DATA.live_size), 'Live-token peers shown') +
      stat(DATA.model_version, 'Model version');
    function stat(b, s) { return '<div class="stat"><b>' + esc(b) + '</b><span>' + esc(s) + '</span></div>'; }
  }

  function renderTable() {
    var list = filtered();
    $('count').textContent = list.length + ' of ' + rows.length + ' board rows' +
      (state.wl ? ' · watchlist only' : '') + (state.category !== 'all' ? ' · ' + state.category : '') +
      (state.chain !== 'all' ? ' · ' + state.chain : '') + (state.q ? ' · matching "' + state.q + '"' : '');
    var html = '';
    list.forEach(function (r) {
      var chg = r.change_7d === null ? '<span>n/a</span>' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + fmtPct(r.change_7d) + '</span>';
      html += '<tr data-slug="' + esc(r.slug) + '"' + (state.selected === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span><span class="sub">' + esc(r.slug) + '</span>' + (r.watchlist ? '<span class="badge">WATCHLIST</span>' : '') + '</td>' +
        '<td class="cat">' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + esc(r.chains.slice(0, 1).join(', ') || '—') + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '') + '</td>' +
        '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="num">' + chg + '</td>' +
        '<td class="num">' + fmtAge(r.age_days) + '</td>' +
        '<td class="num">' + r.peer_multiple.toFixed(2) + '×</td>' +
        '<td class="num">' + Math.round(r.launch_odds * 100) + '%</td>' +
        '<td class="num val">' + fmtUsd(r.implied_value_usd) + '</td></tr>';
    });
    $('rows').innerHTML = html || '<tr><td colspan="10">No rows match these filters.</td></tr>';
    Array.prototype.forEach.call(document.querySelectorAll('#rows tr[data-slug]'), function (tr) {
      tr.addEventListener('click', function () { select(tr.getAttribute('data-slug')); });
    });
  }

  function select(slug) {
    state.selected = slug;
    renderTable();
    renderDetail();
    var d = $('detail');
    if (d && !d.hidden) d.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  function renderDetail() {
    var box = $('detail');
    var r = rows.filter(function (x) { return x.slug === state.selected; })[0];
    if (!r) { box.hidden = true; box.innerHTML = ''; return; }
    var sameCat = live.filter(function (x) { return x.category === r.category; }).slice(0, 3);
    var comps = sameCat.length === 0 ? '<p class="note">No live-token peer in this category is in the top 24 shown; the multiple falls back to the category median or the global median of ' + DATA.global_multiple.toFixed(2) + '×.</p>'
      : '<p>Live peers in ' + esc(r.category || 'this category') + ': ' + sameCat.map(function (x) { return esc(x.name) + ' ' + fmtUsd(x.mcap_usd) + ' / ' + fmtUsd(x.tvl_usd) + ' = ' + (x.multiple === null ? 'n/a' : x.multiple.toFixed(2) + '×'); }).join(' · ') + '.</p>';
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    box.hidden = false;
    box.innerHTML =
      '<button class="close" id="close-detail">Close ×</button>' +
      '<p class="kicker">DETAIL · RANK #' + r.rank + (r.watchlist ? ' · ON THE WATCHLIST' : ' · EARLY FIND') + '</p>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<p class="lede">' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.join(', ') || 'no chain listed') + ' · tracked since ' + esc(r.listed_at || 'unknown date') + ' · records no token (no market cap, no CoinGecko id, no symbol in the snapshot).</p>' +
      '<div class="grid">' +
      cell(fmtUsd(r.tvl_usd), 'TVL') + cell(fmtPct(r.change_7d), 'TVL change, 7 days') + cell(fmtAge(r.age_days), 'Age with no token') +
      cell(r.peer_multiple.toFixed(2) + '×', 'Peer multiple (' + r.peer_count + (r.peer_count === 1 ? ' live peer)' : ' live peers)')) +
      cell(Math.round(r.category_token_rate * 100) + '%', 'Category token rate') +
      cell(fmtUsd(r.implied_fdv_usd), 'Implied FDV at peer pricing') +
      cell(Math.round(r.launch_odds * 100) + '%', 'Launch odds') +
      cell(fmtUsd(r.implied_value_usd), 'Implied value') +
      '</div>' +
      '<p class="formula">implied value = TVL ' + fmtUsd(r.tvl_usd) + ' × peer multiple ' + r.peer_multiple.toFixed(2) + '× = FDV ' + fmtUsd(r.implied_fdv_usd) + ' × launch odds ' + Math.round(r.launch_odds * 100) + '% = ' + fmtUsd(r.implied_value_usd) + ' &nbsp;·&nbsp; page recomputes: ' + fmtUsd(impliedOf(r)) + '</p>' +
      comps +
      '<h3>Farm plan — what to do, what it costs, how long it takes</h3><ol>' + steps + '</ol>';
    $('close-detail').addEventListener('click', function () { state.selected = null; renderTable(); renderDetail(); });
    function cell(b, s) { return '<div class="cell"><b>' + esc(b) + '</b><span>' + esc(s) + '</span></div>'; }
  }

  function renderLive() {
    $('live-rows').innerHTML = live.map(function (x) {
      return '<tr><td><span class="name">' + esc(x.name) + '</span><span class="sub">' + esc(x.slug) + '</span></td>' +
        '<td>' + esc(x.category || '—') + '</td><td>' + esc(x.chains.slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + fmtUsd(x.tvl_usd) + '</td><td class="num">' + fmtUsd(x.mcap_usd) + '</td>' +
        '<td class="num">' + (x.multiple === null ? 'n/a' : x.multiple.toFixed(2) + '×') + '</td>' +
        '<td class="num">' + fmtPct(x.change_7d) + '</td></tr>';
    }).join('');
  }

  function renderPeers() {
    var withPeers = peers.filter(function (p) { return p.peers > 0; }).sort(function (a, b) { return b.multiple - a.multiple; });
    $('peer-rows').innerHTML = withPeers.map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="num">' + p.peers + '</td><td class="num">' + p.multiple.toFixed(2) + '×</td><td class="num">' + Math.round(p.token_rate * 100) + '%</td></tr>';
    }).join('') + '<tr><td>Global fallback (fewer than 3 live peers)</td><td class="num">—</td><td class="num">' + DATA.global_multiple.toFixed(2) + '×</td><td class="num">—</td></tr>';
  }

  function renderMethod() {
    var m = DATA.model;
    $('method').innerHTML = '<div class="method-box"><p><strong>Implied value = TVL × peer multiple × launch odds.</strong></p>' +
      '<p>Peer multiple: the median market-cap / TVL of the category\u2019s live-token protocols (at least ' + m.min_peers + ' peers, else the global median of ' + DATA.global_multiple.toFixed(2) + '×), clamped to [' + m.multiple_floor + ', ' + m.multiple_cap + '].</p>' +
      '<p>Launch odds: <code>(' + m.odds_base + ' + ' + m.odds_category_weight + ' × category token rate) × age factor × growth factor</code>, clamped to [' + m.odds_floor + ', ' + m.odds_cap + ']. The age factor rises from 0.5 at launch to 1.0 at ' + Math.round(m.age_rise_days / 365) + ' years, then sags ×' + m.age_sag_factor + ' past ' + Math.round(m.age_sag_days / 365) + ' years. The growth factor is <code>1 + clamp(7d change, ' + m.growth_floor + '%, ' + m.growth_cap + '%) × ' + m.growth_weight + '</code>.</p>' +
      '<p>Every row is scored by the same function, from the snapshot\u2019s own figures. No protocol name is special-cased. A board of ' + DATA.board_size + ' rows covers all ' + DATA.watchlist_size + ' watchlist protocols plus the ' + DATA.early_size + ' other protocols the snapshot\u2019s own fields say could still launch a token — pre-token, and not a wrapped, staked or bridged product of a token that already trades.</p></div>';
  }

  function setTab(tab) {
    state.tab = tab;
    ['board', 'live', 'method'].forEach(function (t) { $('tab-' + t).hidden = t !== tab; });
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === tab);
    });
  }

  function applyHash() {
    var h = window.location.hash || '';
    var m = h.match(/^#detail\/(.+)$/);
    if (m) { setTab('board'); select(decodeURIComponent(m[1])); return; }
    m = h.match(/^#filter\/(.+)$/);
    if (m) {
      var cat = decodeURIComponent(m[1]);
      if (cat === 'watchlist') { state.wl = true; $('wl').checked = true; }
      else { state.category = cat; $('cat').value = cat; }
      setTab('board'); renderTable(); return;
    }
    if (h === '#watchlist') { state.wl = true; $('wl').checked = true; setTab('board'); renderTable(); return; }
    if (h === '#live') { setTab('live'); return; }
    if (h === '#method') { setTab('method'); return; }
  }

  function init() {
    $('asof').textContent = DATA.as_of;
    $('modelver').textContent = DATA.model_version;
    $('src').textContent = DATA.source;
    var cats = [...new Set(rows.map(function (r) { return r.category || 'Uncategorised'; }))].sort();
    var chains = [...new Set(rows.reduce(function (a, r) { return a.concat(r.chains); }, []))].sort();
    fillSelect($('cat'), cats, 'All categories');
    fillSelect($('chain'), chains, 'All chains');
    $('q').addEventListener('input', function () { state.q = $('q').value; renderTable(); });
    $('cat').addEventListener('change', function () { state.category = $('cat').value; renderTable(); });
    $('chain').addEventListener('change', function () { state.chain = $('chain').value; renderTable(); });
    $('wl').addEventListener('change', function () { state.wl = $('wl').checked; renderTable(); });
    $('sort').addEventListener('change', function () { state.sort = $('sort').value; renderTable(); });
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
    });
    renderStats(); renderTable(); renderDetail(); renderLive(); renderPeers(); renderMethod();
    applyHash();
    window.addEventListener('hashchange', applyHash);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
