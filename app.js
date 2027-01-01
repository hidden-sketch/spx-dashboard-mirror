/* SPX Flow Scanner dashboard — zero-build vanilla JS. Reads dashboard.json (schema_version 1). */
(function () {
  "use strict";
  var LS_FEED = "spx_dashboard_feed_url";
  var LS_AUTO = "spx_dashboard_autorefresh";
  var REFRESH_S = 60;
  var state = { data: null, feed: "", sample: false, tab: "g:ripster", pills: {}, q: "", left: REFRESH_S, timer: null };

  var SAMPLE = {
    schema_version: 1, generated_at_utc: "2026-12-22T22:39:00Z",
    header: { "A+": 0, "A": 1, "B": 14, "C": 39, "Watch": 0, status_line: "Sample · Confirmed A+ 0 · A 1 · B 14 · C 39 · Watch 0" },
    cockpit: {
      qqq_pullback: { raw: "NDX → QQQ Pullback: wait (CHOP)", status: "wait", bias: "NEUTRAL", chart_url: null },
      spy_pullback: { raw: "ES/SPX → SPY Pullback: wait (CHOP)", status: "wait", bias: "NEUTRAL", chart_url: null },
      vix: { raw: "VIX 17.63 (+3.7%) · > 5m 20EMA 17.52 · mixed (no clear tailwind) · regime <20", level: 17.63, regime: "<20", below_20: true, tailwind: false },
      indices_calls_puts: "Indices Calls/Puts: SPY NEUTRAL above 729.56 (730C) S3 · QQQ NEUTRAL above 670.36 (670C) S4 · IWM PUTS below 266.93 (267P) S3 · DIA NEUTRAL above 498.98 (499C) S3",
      index_gex: [
        { symbol: "SPX/SPY", text: "SPX 7,308.00 S3 CHOP · Stop (15m close < 7,300.06) · T1 7,311.37 / T2 7,324.38 · Flip 7,320 CW 7,375 PW 7,315 −γ", chart_url: null },
        { symbol: "NDX/QQQ", text: "NDX 27,460 S4 CHOP · Stop (15m close < 27,412) · T1 27,469 / T2 27,582 · Flip 27,529 CW 27,560 PW 27,490 −γ", chart_url: null },
        { symbol: "IWM", text: "IWM 265.51 S3 CHOP · Stop (15m close < 265.34) · Flip 265.90 CW 266.00 PW 262.00 −γ", chart_url: null }
      ]
    },
    setups: [
      { ticker: "AAPL", side: "CALL", grade: "B", confirmed: false, stage: "Stage 2", alignment: "ALIGNED", contract: "345C 2026-12-23", entry: "343.73", stop: "342.6", target: "344.87", source: "intraday_stocks", section: "Main Setups Gist", raw: "", chart_url: null },
      { ticker: "CHPT", side: "CALL", grade: "B", confirmed: true, stage: "Stage 2", alignment: "ALIGNED", contract: "20C 2028-01-21", entry: "12.34", stop: "9.4", target: "17.8", source: "top_setups", section: "Main Setups Gist", raw: "", chart_url: null },
      { ticker: "QQQ", side: "PUT", grade: "A", confirmed: true, stage: "Stage 4", alignment: "ALIGNED", contract: "667P 2027-01-15", entry: "13.84", stop: null, target: null, source: "swingflow:BUY_CHILL_SWING", section: "Main Setups Gist", raw: "", chart_url: null },
      { ticker: "AMZN", side: "CALL", grade: "C", confirmed: true, stage: "Stage 3", alignment: "CONFLICT", contract: "290C 2027-01-22", entry: "271.96", stop: "245.56", target: "304.44", source: "top_setups", section: "All setups", raw: "", chart_url: null }
    ],
    same_bet_groups: ["SPY/SPX calls: one bet (market up)."],
    coiling: [
      { ticker: "XLE", side: "CALL", status: "BREAKOUT", stage: "Stage 2", aligned: true, trigger: "60.35", pct_away: -1.8, chart_url: null },
      { ticker: "ABNB", side: "CALL", status: "COILING", stage: "Stage 2", aligned: true, trigger: "189.27", pct_away: 2.4, chart_url: null }
    ],
    movers: { day_cont: [], gainers: ["FLO +16.9% (rv 2.3x, S4)", "MP +14.0% (rv 4.9x, S4)"], losers: ["COHR -12.6% (rv 1.6x, S3)"], intraday_cards: ["AAPL CALL (B)", "IREN PUT (B)"] },
    swing_leaps: ["QQQ PUT 667P 2027-01-15 (A)", "CHPT CALL 20C 2028-01-21 (B)"],
    new_dropped: { new: [], dropped: [] },
    charts: {}
  };

  var TABS = [["all", "All"], ["main", "Main Setups"], ["coil", "Coiling & Breakouts"], ["movers", "Day 2–10 Movers"], ["swing", "Swing & LEAPS"], ["same", "Same-Bet Groups"]];
  var PILLS = [["calls", "Calls"], ["puts", "Puts"], ["top", "A+/A"], ["aligned", "Stage ALIGNED"], ["chart", "Has Chart"]];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } }

  function fmtTime(iso, tz, label) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "—";
      return new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(d) + " " + label;
    } catch (e) { return iso; }
  }

  function resolveFeed() {
    var q = new URLSearchParams(location.search).get("feed");
    if (q && /^https:\/\//i.test(q)) { lsSet(LS_FEED, q); return q; }
    return lsGet(LS_FEED) || "";
  }

  function bust(url) { return url + (url.indexOf("?") >= 0 ? "&" : "?") + "t=" + Date.now(); }

  function banner(msg, kind) {
    var b = $("banner");
    if (!msg) { b.classList.add("hidden"); return; }
    b.className = "banner" + (kind === "error" ? " error" : "");
    b.innerHTML = msg;
    var s = b.querySelector("[data-open-settings]");
    if (s) s.addEventListener("click", openSettings);
  }

  function load() {
    state.feed = resolveFeed();
    if (!state.feed) {
      state.sample = true; state.data = SAMPLE; render();
      banner('Sample Mode — click <button class="btn" data-open-settings>Feed Settings</button> to paste your secret Gist <code>dashboard.json</code> URL.');
      return Promise.resolve();
    }
    return fetch(bust(state.feed), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      state.sample = false; state.data = j; banner(""); render();
    }).catch(function (e) {
      if (!state.data) { state.sample = true; state.data = SAMPLE; render(); }
      banner("Could not load feed (" + esc(e.message) + "). Check the URL in Feed Settings or Gist availability.", "error");
    }).then(function () { state.left = REFRESH_S; });
  }

  // ---------------------------------------------------------------- rendering helpers
  function gradeBadge(g) { g = g || "WATCH"; return '<span class="badge g-' + esc(g.replace("+", "p")) + '">' + esc(g) + "</span>"; }
  function alignBadge(a) {
    if (a === "ALIGNED" || a === true) return '<span class="badge al">ALIGNED</span>';
    if (a === "CONFLICT" || a === false) return '<span class="badge cf">CONFLICT</span>';
    return "";
  }
  function chartBtn(url, title) {
    if (!url) return "";
    return '<button class="chartbtn" data-chart="' + esc(url) + '" data-title="' + esc(title || "Chart") + '">Chart</button>';
  }
  function sideCls(side) { return side === "CALL" ? "call" : side === "PUT" ? "put" : ""; }
  function hay(o) { return JSON.stringify(o).toLowerCase(); }
  function matchesQ(o) { return !state.q || hay(o).indexOf(state.q) >= 0; }

  function setupPass(s) {
    var p = state.pills;
    if (p.calls && s.side !== "CALL") return false;
    if (p.puts && s.side !== "PUT") return false;
    if (p.top && !(s.grade === "A+" || s.grade === "A")) return false;
    if (p.aligned && s.alignment !== "ALIGNED") return false;
    if (p.chart && !s.chart_url) return false;
    return matchesQ(s);
  }
  function coilPass(c) {
    var p = state.pills;
    if (p.calls && c.side !== "CALL") return false;
    if (p.puts && c.side !== "PUT") return false;
    if (p.top) return false;
    if (p.aligned && c.aligned !== true) return false;
    if (p.chart && !c.chart_url) return false;
    return matchesQ(c);
  }
  function textPass(t, side) {
    var p = state.pills;
    if (p.top || p.chart) return false;
    if (side === "CALL" && p.puts) return false;
    if (side === "PUT" && p.calls) return false;
    if (p.aligned && !/ALIGNED|✓/.test(t)) return false;
    return !state.q || String(t).toLowerCase().indexOf(state.q) >= 0;
  }
  function textSide(t) { return /\bPUTS?\b/.test(t) ? "PUT" : /\bCALLS?\b/.test(t) ? "CALL" : ""; }

  function edgeInfo(c, sec) {
    var api = typeof globalThis !== "undefined" && globalThis.DashboardEdge;
    if (api) return api.resolve(state.data || {}, c, sec);
    return { label: "INCONCLUSIVE", key: "", title: "", text: "INCONCLUSIVE · Size " +
      (c && (c.alignment === "CONFLICT" || c.aligned === false) ? "$90" : "$180") };
  }
  function edgeHTML(e, inline) {
    if (inline) return '<span class="edge-line edge-inline edge-' + esc(e.label) + '" title="' + esc(e.title) + '">' + esc(e.text) + "</span>";
    return '<div class="edge-line edge-' + esc(e.label) + '" title="' + esc(e.title) + '">' + esc(e.text) + "</div>";
  }
  function textEdge(t, kind) {
    var api = typeof globalThis !== "undefined" && globalThis.DashboardEdge;
    if (!api) return edgeHTML(edgeInfo({}, null), true);
    return edgeHTML(api.fromText(state.data || {}, t, kind), true);
  }
  function setupLines(arr, kind) {
    return arr.map(function (t) {
      var s = String(t == null ? "" : t);
      // Summary counts and continuation notes are not separate setup cards.
      var setup = /^(?:(?:NEW|DROPPED)\s*·\s*)?(?:(?:A\+|A-|A|B\+|B|C|WATCH)\s+)?[A-Z^$][A-Z0-9.=-]*\s+/i.test(s) &&
        (/\b(?:CALLS?|PUTS?)\b/i.test(s) || /\b\d+(?:\.\d+)?[CP]\b/.test(s));
      if (/^(?:New|Dropped)\s*\(/i.test(s)) setup = false;
      return '<div class="line">' + esc(t) + (setup ? textEdge(t, kind) : "") + "</div>";
    }).join("");
  }

  function setupRow(s) {
    var lv = [];
    if (s.entry) lv.push("<span><b>Entry</b>" + esc(s.entry) + "</span>");
    if (s.stop) lv.push("<span><b>Stop</b>" + esc(s.stop) + "</span>");
    if (s.target) lv.push("<span><b>Target</b>" + esc(s.target) + "</span>");
    return '<div class="row ' + sideCls(s.side) + '"><div class="head"><span class="tk">' + esc(s.ticker) + '</span>' +
      '<span class="side ' + sideCls(s.side) + '">' + esc(s.side) + "</span>" + (s.contract ? '<span class="meta">' + esc(s.contract) + "</span>" : "") +
      gradeBadge(s.grade) + (s.confirmed ? '<span class="badge">✓ confirmed</span>' : "") +
      '<span class="badge">' + esc(s.stage || "Stage ?") + "</span>" + alignBadge(s.alignment) +
      chartBtn(s.chart_url, s.ticker + " " + s.side) + "</div>" +
      (lv.length ? '<div class="lv">' + lv.join("") + "</div>" : "") +
      '<div class="meta">' + esc([s.source ? "via " + s.source : "", s.section || ""].filter(Boolean).join(" · ")) + "</div>" +
      (Array.isArray(s.unusual_notes) ? s.unusual_notes.map(function (n) { return '<div class="meta unusual-note">' + esc(n) + "</div>"; }).join("") : "") +
      (Array.isArray(s.context_tags) && s.context_tags.length ? '<div class="meta ctx-tags"><b>Context (research)</b> ' + s.context_tags.map(esc).join(" · ") + "</div>" : "") +
      liveCardHTML(s) +
      edgeHTML(edgeInfo(s, { id: "main" })) + "</div>";
  }
  function coilRow(c) {
    return '<div class="row ' + sideCls(c.side) + '"><div class="head"><span class="tk">' + esc(c.ticker) + '</span><span class="side ' + sideCls(c.side) + '">' +
      esc(c.side) + '</span><span class="badge">' + esc(c.status) + '</span><span class="badge">' + esc(c.stage) + "</span>" + alignBadge(c.aligned) +
      chartBtn(c.chart_url, c.ticker + " " + c.status) + '</div><div class="lv"><span><b>Trigger</b>' + esc(c.trigger) + "</span><span><b>Away</b>" +
      esc(c.pct_away > 0 ? "+" + c.pct_away : c.pct_away) + "%</span></div>" +
      (c.exit || c.exit_rule || c.exit_guidance || c.exit_plan ? '<div class="meta">' + esc("Exit: " + String(c.exit || c.exit_rule || c.exit_guidance || c.exit_plan).replace(/^Exit:\s*/i, "")) + "</div>" :
        state.data && state.data.exit_stats && state.data.exit_stats.coiling && state.data.exit_stats.coiling.C ?
        '<div class="meta">Exit: Half at 2R, trail 21d EMA</div>' : "") +
      edgeHTML(edgeInfo(c, { id: "coiling_cards" })) + "</div>";
  }
  function group(title, n, inner) { return '<div class="group"><h3>' + esc(title) + ' <span class="n">(' + n + ")</span></h3>" + inner + "</div>"; }
  function lines(arr, cls) { return arr.map(function (t) { return '<div class="line ' + (cls || "") + '">' + esc(t) + "</div>"; }).join(""); }

  function renderCounts() {
    var h = (state.data && state.data.header) || {};
    var out = ["A+", "A", "B", "C", "Watch"].map(function (g) { return gradeBadge(g === "Watch" ? "WATCH" : g).replace("</span>", " " + (h[g] == null ? 0 : h[g]) + "</span>"); });
    if (h.status_line) out.push('<span class="meta">' + esc(h.status_line) + "</span>");
    $("counts").innerHTML = out.join("");
    var iso = state.data && state.data.generated_at_utc;
    $("updated").textContent = "Last updated: " + (iso ? fmtTime(iso, "Asia/Kolkata", "IST") : "—") + (state.sample ? " · sample" : "");
  }

  function renderCockpit() {
    var c = (state.data && state.data.cockpit) || {};
    var cards = [];
    function pb(title, o) {
      o = o || {};
      var cls = o.bias === "CALL" ? "call" : o.bias === "PUT" ? "put" : "";
      var ticker = /QQQ/.test(title) ? "QQQ" : "SPY";
      cards.push('<div class="card ' + cls + '"><h3><span>' + esc(title) + '</span>' + chartBtn(o.chart_url, title) + '</h3><div class="txt">' +
        esc(o.raw || "n/a") + '</div><div class="meta">status: ' + esc(o.status || "n/a") + " · bias: " + esc(o.bias || "NEUTRAL") + "</div>" +
        ((o.bias === "CALL" || o.bias === "PUT") ? edgeHTML(edgeInfo({ ticker: ticker, side: o.bias, source: ticker.toLowerCase() + "_pullback" }, { id: "main" })) : "") + "</div>");
    }
    pb("NDX → QQQ Pullback", c.qqq_pullback);
    pb("ES/SPX → SPY Pullback", c.spy_pullback);
    var v = c.vix || {};
    var vb = v.below_20 === true ? '<span class="badge vixok">VIX < 20 tailwind zone</span>' : v.below_20 === false ? '<span class="badge vixbad">VIX ≥ 20</span>' : "";
    cards.push('<div class="card"><h3><span>VIX</span>' + vb + '</h3><div class="txt">' + esc(v.raw || "n/a") + "</div>" +
      (v.regime ? '<div class="meta">regime ' + esc(v.regime) + (v.tailwind ? " · tailwind" : "") + "</div>" : "") + "</div>");
    cards.push('<div class="card"><h3><span>Indices Calls/Puts</span></h3><div class="txt">' + esc(c.indices_calls_puts || "n/a") + "</div></div>");
    (c.index_gex || []).forEach(function (g) {
      cards.push('<div class="card"><h3><span>Index Chart &amp; GEX · ' + esc(g.symbol) + "</span>" + chartBtn(g.chart_url, g.symbol + " cockpit") +
        '</h3><div class="txt">' + esc(g.text) + '</div><div data-te-index-gex="' + esc(g.symbol) + '"></div></div>');
    });
    var cx = c.context;
    if (cx && cx.symbols) {
      var ctxLines = function (arr) {
        return (Array.isArray(arr) ? arr : []).map(function (t) { return '<div class="meta ctx-tags">' + esc(t) + "</div>"; }).join("");
      };
      ["SPY", "QQQ", "SPX", "NDX"].forEach(function (sym) {
        var o = cx.symbols[sym];
        if (!o || !Array.isArray(o.lines) || !o.lines.length) return;
        cards.push('<div class="card ctx-card"><h3><span>Index Context · ' + esc(sym) + '</span><span class="badge">Research</span></h3>' +
          ctxLines(o.lines) + '<div data-te-key="' + esc(sym) + '"></div></div>');
      });
      if (Array.isArray(cx.market_lines) && cx.market_lines.length) {
        cards.push('<div class="card ctx-card"><h3><span>Market Internals &amp; Sentiment</span><span class="badge">Research</span></h3>' +
          ctxLines(cx.market_lines) + '<div class="meta">Session ' + esc(cx.session || "") + " · context tags only, not signals</div></div>");
      }
    }
    $("cockpitGrid").innerHTML = cards.join("");
  }


  // ---------------------------------------------------------------- additional scanner sections
  var EXTRA_TABS = [["digest_plan", "Game Plan", []], ["digest_market", "Market Regime & Breadth", []], ["digest_top", "Top Chart Setups", []], ["digest_risk", "Risk Tags & Warnings", []], ["digest_x", "X Market View", ["Research"]], ["digest_changes", "New / Dropped", []], ["digest_other", "Other Digest Notes", []], ["shabs", "Shabs Levels", ["Research"]], ["luk", "Luk Picks", ["Research"]], ["luk_intraday", "Luk Intraday", ["Research", "Muted from email"]], ["luk_scans", "Luk Leadership & Breadth", ["Research"]], ["x_scans", "X Scans", ["Research"]], ["traders_x", "Trader Setups (X)", ["Research"]], ["scalps", "S8/S2 Scalps & Pullbacks", ["Research"]], ["intraday", "Intraday Stocks", ["Research"]], ["patterns", "Intraday Patterns", ["Research"]], ["patterns_daily", "Daily Patterns", ["Research"]], ["pattern_shorts", "Pattern Shorts", ["Research", "Muted from email"]], ["reversals", "Reversals", ["Research"]], ["drive", "Intraday Drive", ["Research"]], ["swingflow", "Swingflow", ["Research", "Muted from email"]], ["swing_intraday", "Tight Swing Entries", ["Research"]], ["tenet", "Tenet Daily", ["Research"]], ["watchlists", "Trader Watchlists", ["Research"]], ["ab", "AB Trades", ["RESEARCH"]], ["george", "George & Options Flow", ["Research"]], ["unusual", "Unusual", ["Research"]], ["gex", "Dealer GEX Nodes", []], ["convexity", "Convexity", ["Research"]], ["events", "Event Scanners", ["Research"]], ["sentiment", "Insiders, Officials & Crowding", ["Research"]], ["edge", "Edge Leaderboard", ["Research"]], ["trades", "Trade Log", []], ["vt", "VT (Varun Takkar)", ["Research"]], ["ripster_clouds", "Ripster Clouds", ["Research"]]];

  function extraSections() {
    var d = state.data || {};
    var arr = Array.isArray(d.extra_sections) ? d.extra_sections.filter(function (s) { return s && s.id; }) : [];
    var out = arr.slice();
    if (!arr.length) {
      EXTRA_TABS.forEach(function (t) {
        if (t[0] !== "digest_other") out.push({ id: t[0], title: t[1], labels: t[2], items: [], pending: true });
      });
    }
    return out;
  }

  var TAB_GROUPS = [
    ["g:ripster", "Ripster Clouds", ["ripster_clouds", "gex"]],
    ["g:plan", "Today's Plan", ["digest_plan", "digest_market", "digest_x", "events", "digest_risk", "core_main", "core_same", "digest_other"]],
    ["g:index", "Index 0DTE", ["ctx_index", "intraday", "drive", "reversals", "convexity", "core_movers"]],
    ["g:flow", "Options Flow", ["george", "swingflow", "unusual", "ctx_lean"]],
    ["g:swing", "Swing Setups", ["patterns", "patterns_daily", "pattern_shorts", "swing_intraday", "scalps", "digest_top", "digest_changes", "sentiment", "core_coil", "core_swing"]],
    ["g:traders", "Trader Picks", ["shabs", "luk", "luk_intraday", "luk_scans", "tenet", "watchlists", "traders_x", "x_scans", "ab", "vt"]],
    ["g:results", "Results", ["edge", "trades"]]
  ];
  var CORE = { core_main: ["main", "Main Setups"], core_same: ["same", "Same-Bet Groups"], core_movers: ["movers", "Day 2–10 Movers"],
               core_coil: ["coil", "Coiling & Breakouts"], core_swing: ["swing", "Swing & LEAPS"] };
  var foldMemory = {};

  function groupOf(id) {
    for (var i = 0; i < TAB_GROUPS.length; i++) {
      if (TAB_GROUPS[i][2].indexOf(String(id)) >= 0) return TAB_GROUPS[i][0];
    }
    var k = String(id).toLowerCase();
    if (/trade.?echo|te_lean|flow|sweep/.test(k)) return "g:flow";
    if (/context|0dte|index|intraday/.test(k)) return "g:index";
    if (/swing|pattern|leap/.test(k)) return "g:swing";
    if (/result|forward|edge|trade.?log/.test(k)) return "g:results";
    if (/trader|watchlist/.test(k)) return "g:traders";
    if (/ripster|gex/.test(k)) return "g:ripster";
    return "g:plan";
  }

  function resolveTab(id) {
    id = String(id || "");
    if (TAB_GROUPS.some(function (g) { return g[0] === id; })) return id;
    if (id.indexOf("extra:") === 0) return groupOf(id.slice(6));
    if (CORE["core_" + id]) return groupOf("core_" + id);
    return "g:ripster";
  }

  function allTabs() { return TAB_GROUPS.map(function (g) { return [g[0], g[1]]; }); }

  function contextSections(d, symbolsOnly) {
    var cx = ((d || {}).cockpit || {}).context;
    var indexItems = [], lean = [];
    if (cx) {
      var syms = cx.symbols || {};
      Object.keys(syms).forEach(function (sym) {
        var arr = syms[sym] && Array.isArray(syms[sym].lines) ? syms[sym].lines : [];
        arr.forEach(function (t) {
          indexItems.push({ group: sym, text: String(t) });
          if (/call\/put.*lean.*Trade Echo|Trade Echo.*lean/i.test(String(t))) lean.push({ group: sym, text: String(t) });
        });
      });
      (Array.isArray(cx.market_lines) ? cx.market_lines : []).forEach(function (t) {
        indexItems.push({ group: "Market internals & sentiment", text: String(t) });
      });
      if (!lean.length) {
        indexItems.forEach(function (x) {
          if (/call\/put volume lean/i.test(x.text)) lean.push({ group: x.group + " · Cboe fallback (Trade Echo lean unavailable)", text: x.text });
        });
      }
    }
    return [
      { id: "ctx_index", title: "Index Context · Expected Move, Key Levels, Internals & Sentiment", labels: ["Research"], items: indexItems },
      { id: "ctx_lean", title: "Trade Echo Call vs Put Lean", labels: ["Research"], items: lean }
    ];
  }

  function foldOpen(id, defaultOpen) {
    var v = Object.prototype.hasOwnProperty.call(foldMemory, id) ? foldMemory[id] : lsGet("spx_dashboard_fold_" + id);
    return v === "open" ? true : v === "closed" ? false : defaultOpen;
  }

  function toggleFold(el) {
    if (!el || el.getAttribute("data-searching") === "1") return;
    var id = el.getAttribute("data-fold");
    var v = el.open ? "closed" : "open";
    foldMemory[id] = v;
    lsSet("spx_dashboard_fold_" + id, v);
  }

  function extraPass(sec, it) {
    var p = state.pills;
    var sd = it.side || "";
    if (p.calls && sd !== "CALL") return false;
    if (p.puts && sd !== "PUT") return false;
    if (p.top && !(it.grade === "A+" || it.grade === "A")) return false;
    if (p.aligned && it.alignment !== "ALIGNED") return false;
    if (p.chart && !it.chart_url) return false;
    if (!state.q) return true;
    var visible = { ticker: it.ticker, side: it.side, grade: it.grade, stage: it.stage, alignment: it.alignment,
      levels: it.levels, contract: it.contract, text: it.text, detail: it.detail, group: it.group, labels: it.labels };
    return (hay(visible) + " " + String(sec.title || "") + " " + (sec.labels || []).join(" ")).toLowerCase().indexOf(state.q) >= 0;
  }

  function ndxCardContext(it, sec) {
    if (!it || (sec && sec.id === "trades")) return "";
    var t = String(it.ticker || "").toUpperCase().trim();
    if (["NDX", "^NDX", "NDXP", "NQ", "NQ=F"].indexOf(t) < 0) return "";
    var cx = state.data && state.data.cockpit && state.data.cockpit.context;
    var o = cx && cx.symbols && cx.symbols.NDX;
    if (!o || !Array.isArray(o.lines) || !o.lines.length) return "";
    return '<div class="meta ctx-tags"><b>Context (research)</b> ' + o.lines.map(esc).join(" · ") + "</div>";
  }

  function extraRow(it, sec) {
    var labels = (it.labels || []).map(function (l) { return '<span class="badge ' + (it.ripster_edge && l === "EDGE" ? "rc-edge-badge" : "research") + '">' + esc(l) + "</span>"; }).join("");
    var lv = (Array.isArray(it.levels) ? it.levels : []).map(function (l) {
      return Array.isArray(l) ? "<span><b>" + esc(l[0]) + "</b>" + esc(l[1]) + "</span>" : "";
    }).join("");
    if (!it.ticker && !it.side) {
      return '<div class="line">' + (it.group ? '<div class="meta">' + esc(it.group) + "</div>" : "") + esc(it.text || "") + "</div>";
    }
    return '<div class="row ' + sideCls(it.side) + (it.ripster_edge ? " rc-edge" : "") + '"><div class="head"><span class="tk">' + esc(it.ticker || "") + "</span>" +
      (it.side ? '<span class="side ' + sideCls(it.side) + '">' + esc(it.side) + "</span>" : "") +
      (it.grade ? gradeBadge(it.grade) : "") +
      (it.stage ? '<span class="badge">' + esc(it.stage) + "</span>" : "") + alignBadge(it.alignment) + labels +
      chartBtn(/^https:\/\//i.test(String(it.chart_url || "")) ? it.chart_url : "", it.ticker) + "</div>" +
      (it.contract ? '<div class="meta">' + esc(it.contract) + "</div>" : "") +
      (lv ? '<div class="lv">' + lv + "</div>" : "") +
      (it.text ? '<div class="txt extra-text">' + esc(it.text) + "</div>" : "") +
      (it.detail ? '<div class="meta">' + esc(it.detail) + "</div>" : "") +
      ndxCardContext(it, sec) +
      liveCardHTML(it) +
      (it.group ? '<div class="meta">' + esc(it.group) + "</div>" : "") +
      (sec && sec.id !== "trades" && (it.side || (Array.isArray(it.levels) && it.levels.length) || it.contract || sec.id !== "digest_market") ?
        edgeHTML(edgeInfo(it, sec)) : "") + "</div>";
  }

  function forwardTestsHTML() {
    var ft = state.data && state.data.forward_tests;
    if (!ft || !Array.isArray(ft.rows) || !ft.rows.length) return "";
    function valid(v) { return typeof v === "number" && isFinite(v); }
    function pf(v) { return v === "inf" ? "∞" : valid(v) ? v.toFixed(2) : "—"; }
    function rr(v) { return valid(v) ? (v > 0 ? "+" : "") + v.toFixed(2) + "R" : "—"; }
    function pc(v) { return valid(v) ? v.toFixed(1).replace(/[.]0$/, "") + "%" : "—"; }
    function pair(a, b, f) { return f(a) + " / " + f(b); }
    var h = '<section class="forward-tests"><h3>Forward tests <span class="badge research">Research only</span></h3>' +
      '<div class="meta">From ' + esc(ft.start || "") + ' · n scored cards · Eligible only at n ≥ 100 and PF &gt; 1.2 in both IS and OOS. No automatic promotion.</div>' +
      '<div class="meta">≥2R / ≥3R: share of trades with that scored R. Peak: share whose best favorable move reached that level.</div>' +
      '<div class="forward-scroll"><table><thead><tr><th>Test</th><th>n</th><th>PF</th><th>IS / OOS</th><th>Win %</th>' +
      '<th>Avg R</th><th>Median R</th><th>≥2R / ≥3R</th><th>Peak ≥2R / ≥3R</th><th>Status</th></tr></thead><tbody>';
    ft.rows.forEach(function (r) {
      if (!Array.isArray(r)) return;
      var status = r[5] || "INCONCLUSIVE";
      if (status === "ELIGIBLE") status += " · avg " + rr(r[7]);
      var cells = [esc(r[0]), esc(r[1] == null ? 0 : r[1]), pf(r[2]), pair(r[3], r[4], pf), pc(r[6]),
                   rr(r[7]), rr(r[8]), pair(r[9], r[10], pc), pair(r[11], r[12], pc), status];
      h += "<tr>" + cells.map(function (c, i) { return "<td>" + (i === 0 ? c : esc(c)) + "</td>"; }).join("") + "</tr>";
    });
    h += "</tbody></table></div>";
    if (ft.pt_stages && typeof ft.pt_stages === "object") {
      var stages = Object.keys(ft.pt_stages).map(function (k) {
        return (k === "unknown" ? "unknown" : "Stage " + k) + ": " + ft.pt_stages[k];
      });
      if (stages.length) h += '<div class="meta">PT-US Weinstein stages · ' + esc(stages.join(" · ")) + "</div>";
    }
    return h + "</section>";
  }

  function extraContent(sec, its) {
    var filtered = !!(state.q || Object.keys(state.pills).some(function (k) { return state.pills[k]; }));
    var h = sec.id === "digest_plan" && globalThis.DashboardTrader90 ? globalThis.DashboardTrader90.plan(state.data) : "";
    h += '<div class="meta extra-meta">';
    (sec.labels || []).forEach(function (l) { h += '<span class="badge research">' + esc(l) + "</span> "; });
    if (sec.asof) {
      var iso = /^\d{4}-\d{2}-\d{2}T/.test(sec.asof) && /(Z|[+-]\d{2}:?\d{2})$/.test(sec.asof);
      h += "As of " + esc(iso ? fmtTime(sec.asof, "Asia/Kolkata", "IST") : sec.asof);
    }
    if (sec.total && (sec.items || []).length < sec.total) h += " · showing top " + (sec.items || []).length + " of " + esc(sec.total);
    h += "</div>";
    var summary = Array.isArray(sec.summary) ? sec.summary : [];
    var ripsterPanel = "";
    if (sec.id === "ripster_clouds" && globalThis.DashboardRipster && (sec.ripster || !state.sample)) {
      ripsterPanel = globalThis.DashboardRipster.render(sec, state.data);
      if (state.q) {
        var panel = sec.ripster || (state.data || {}).gex_nodes || {};
        if (!(hay(panel) + " " + String(sec.title || "") + " " + plain(ripsterPanel)).toLowerCase().includes(state.q)) ripsterPanel = "";
      }
      if (sec.ripster) summary = Array.isArray(sec.base_summary) ? sec.base_summary : [];
    }
    if (sec.id === "edge" && state.q && state.data && state.data.forward_tests &&
        String(sec.title || "").toLowerCase().indexOf(state.q) < 0) {
      var ftq = filterForward(state.data.forward_tests);
      h += ftq.rows.length ? forwardWith(ftq) : "";
    }
    if (state.q) summary = summary.filter(function (x) {
      return (String(x) + " " + String(sec.title || "")).toLowerCase().indexOf(state.q) >= 0;
    });
    if (ripsterPanel) {
      var notice = sec.ripster && sec.base_summary ? sec.base_summary[0] : (sec.summary || [])[0];
      if (notice && String(notice).indexOf("RESEARCH ONLY") === 0) {
        h += lines([notice]);
        summary = summary.filter(function (x) { return x !== notice; });
      }
      h += ripsterPanel;
    }
    if (summary.length) h += lines(summary);
    if (sec.id === "edge" && (!state.q || String(sec.title || "").toLowerCase().indexOf(state.q) >= 0)) h += forwardTestsHTML();
    var chunks = "", cards = "";
    function flush() { if (cards) { chunks += '<div class="grid" style="margin-bottom:6px">' + cards + "</div>"; cards = ""; } }
    its.forEach(function (it) {
      if (!it.ticker && !it.side) { flush(); chunks += extraRow(it); }
      else {
        var flow = sec.id === "ripster_clouds" && globalThis.DashboardRipster ? globalThis.DashboardRipster.flowNote(it, state.data) : "";
        if (flow) {
          var copy = {};
          Object.keys(it).forEach(function (k) { copy[k] = it[k]; });
          copy.group = (it.group ? it.group + " · " : "") + flow;
          cards += extraRow(copy, sec);
        } else cards += extraRow(it, sec);
      }
    });
    flush();
    h += chunks;
    if (!its.length) {
      h += '<div class="empty">' + (sec.pending ? "This section will fill in when the next scanner run publishes the dashboard." :
        filtered ? "No matching items." : "No saved output for this scanner yet.") + "</div>";
    }
    return h;
  }

  function renderFilters() {
    $("tabs").innerHTML = allTabs().map(function (t) { return '<button class="tab' + (resolveTab(state.tab) === t[0] ? " active" : "") + '" data-tab="' + esc(t[0]) + '">' + esc(t[1]) + "</button>"; }).join("");
    $("pills").innerHTML = PILLS.map(function (p) { return '<button class="pill' + (state.pills[p[0]] ? " active" : "") + '" data-pill="' + p[0] + '">' + p[1] + "</button>"; }).join("");
  }

  function coreResults(tab) {
    var d = state.data || {};
    var html = "", total = 0;
    if (tab === "all" || tab === "main") {
      var st = (d.setups || []).filter(setupPass);
      var order = { "A+": 0, "A": 1, "B": 2, "C": 3, "WATCH": 4 };
      st.sort(function (a, b) { return (order[a.grade] == null ? 5 : order[a.grade]) - (order[b.grade] == null ? 5 : order[b.grade]); });
      total += st.length;
      html += group("Main Setups · all grades", st.length, st.length ? '<div class="grid">' + st.map(setupRow).join("") + "</div>" : '<div class="empty">No matching setups.</div>');
    }
    if (tab === "all" || tab === "coil") {
      var co = (d.coiling || []).filter(coilPass);
      total += co.length;
      html += group("Coiling & Breakouts", co.length, co.length ? '<div class="grid">' + co.map(coilRow).join("") + "</div>" : '<div class="empty">No matching coiling/breakout rows.</div>');
    }
    if (tab === "all" || tab === "movers") {
      var m = d.movers || {};
      var dc = (m.day_cont || []).filter(function (t) { return textPass(t, textSide(t)); });
      var ga = (m.gainers || []).filter(function (t) { return textPass(t, "CALL"); });
      var lo = (m.losers || []).filter(function (t) { return textPass(t, "PUT"); });
      var ic = (m.intraday_cards || []).filter(function (t) { return textPass(t, textSide(t)); });
      total += dc.length + ga.length + lo.length + ic.length;
      var inner = "";
      if (dc.length) inner += "<h3>Day 2–10 continuation</h3>" + setupLines(dc, "day_cont");
      if (ga.length) inner += '<div class="list">' + ga.map(function (t) { return '<span class="chip up">▲ ' + esc(t) + "</span>"; }).join("") + "</div>";
      if (lo.length) inner += '<div class="list" style="margin-top:6px">' + lo.map(function (t) { return '<span class="chip dn">▼ ' + esc(t) + "</span>"; }).join("") + "</div>";
      if (ic.length) inner += '<div class="meta" style="margin-top:6px">Intraday cards</div><div class="list">' + ic.map(function (t) { return '<span class="chip">' + esc(t) + textEdge(t, "intraday_line") + "</span>"; }).join("") + "</div>";
      html += group("Day 2–10 Movers / Intraday", dc.length + ga.length + lo.length + ic.length, inner || '<div class="empty">No matching movers.</div>');
    }
    if (tab === "all" || tab === "swing") {
      var sw = (d.swing_leaps || []).filter(function (t) { return textPass(t, textSide(t)); });
      total += sw.length;
      html += group("Swing & LEAPS", sw.length, sw.length ? setupLines(sw, "swing_leaps") : '<div class="empty">No matching swing/LEAPS rows.</div>');
      var nd = d.new_dropped || {};
      var nw = (nd.new || []).filter(function (t) { return textPass(t, textSide(t)); });
      var dr = (nd.dropped || []).filter(function (t) { return textPass(t, textSide(t)); });
      if (nw.length || dr.length) html += group("New / Dropped", nw.length + dr.length, setupLines(nw.map(function (t) { return "NEW · " + t; }), "digest_changes") + setupLines(dr.map(function (t) { return "DROPPED · " + t; }), "digest_changes"));
    }
    if (tab === "all" || tab === "same") {
      var sb = (d.same_bet_groups || []).filter(function (t) { return textPass(t, textSide(t)); });
      total += sb.length;
      html += group("Same-Bet Groups", sb.length, sb.length ? lines(sb) : '<div class="empty">No same-bet groups in this update.</div>');
    }
    return { html: html, total: total };
  }

  function plain(html) { return String(html || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }

  function filterForward(ft) {
    var out = {};
    Object.keys(ft).forEach(function (k) { out[k] = ft[k]; });
    out.rows = (Array.isArray(ft.rows) ? ft.rows : []).filter(function (r) {
      return ("forward tests " + hay(r)).toLowerCase().indexOf(state.q) >= 0;
    });
    return out;
  }

  function forwardWith(ft) {
    var original = state.data.forward_tests;
    state.data.forward_tests = ft;
    try { return forwardTestsHTML(); } finally { state.data.forward_tests = original; }
  }

  function sectionFold(id, title, count, inner, labels, defaultOpen) {
    var open = state.q ? true : foldOpen(id, defaultOpen);
    var tags = (labels || []).map(function (l) { return ' <span class="badge research">' + esc(l) + "</span>"; }).join("");
    return '<details class="group dash-fold" data-fold="' + esc(id) + '"' + (state.q ? ' data-searching="1"' : "") +
      (open ? " open" : "") + '><summary><h3>' + esc(title) + ' <span class="count-badge" title="Items">' + count + "</span>" + tags +
      '</h3></summary><div class="dash-fold-body">' + inner + "</div></details>";
  }

  function renderResults() {
    var d = state.data || {};
    var current = resolveTab(state.tab);
    var html = "", total = 0;
    var anyPills = Object.keys(state.pills).some(function (k) { return state.pills[k]; });
    var extras = extraSections().slice();
    if ((d.cockpit && d.cockpit.context) || extras.length) {
      extras = extras.concat(contextSections(d));
    }
    if (!extras.some(function (x) { return x.id === "ripster_clouds"; })) {
      extras.push({ id: "ripster_clouds", title: "Ripster Clouds", labels: ["Research"], items: [], pending: true });
    }
    if (!extras.some(function (x) { return x.id === "edge"; }) && d.forward_tests && Array.isArray(d.forward_tests.rows)) {
      extras.push({ id: "edge", title: "Edge Leaderboard", labels: ["Research"], items: [] });
    }
    var known = {};
    TAB_GROUPS.forEach(function (g) { g[2].forEach(function (id) { known[id] = true; }); });

    TAB_GROUPS.forEach(function (g) {
      if (!state.q && g[0] !== current) return;
      var ids = g[2].slice();
      extras.forEach(function (sec) {
        if (!Object.prototype.hasOwnProperty.call(known, sec.id) && groupOf(sec.id) === g[0] && ids.indexOf(sec.id) < 0) ids.push(sec.id);
      });
      var part = "";
      ids.forEach(function (id) {
        if (CORE[id]) {
          var q = state.q, titleMatch = !!(q && CORE[id][1].toLowerCase().indexOf(q) >= 0);
          var c;
          try {
            if (titleMatch) state.q = "";
            c = coreResults(CORE[id][0]);
            // Swing & LEAPS also contains its own New / Dropped rows, which are not included in its original count.
            if (q && id === "core_swing" && c.html.indexOf("<h3>New / Dropped ") >= 0 && !c.total) c.extraMatch = true;
            if (q && id === "core_swing") {
              var nd = d.new_dropped || {};
              c.total += (nd.new || []).concat(nd.dropped || []).filter(function (t) { return textPass(t, textSide(t)); }).length;
            }
          } finally { state.q = q; }
          if (q && !c.total && !c.extraMatch) return;
          total += c.total;
          part += sectionFold(id, CORE[id][1], c.total, c.html.replace(/<div class="group"><h3>[\s\S]*?<\/h3>/, function (m) {
            return '<div class="group">';
          }), [], false);
          return;
        }
        extras.filter(function (sec) { return sec.id === id; }).forEach(function (sec) {
          if (id === "digest_other" && !(sec.items && sec.items.length)) return;
          var its = (Array.isArray(sec.items) ? sec.items : []).filter(function (it) { return it && extraPass(sec, it); });
          var summaryMatch = !!(state.q && (sec.summary || []).some(function (x) { return String(x).toLowerCase().indexOf(state.q) >= 0; }));
          if (state.q && sec.id === "ripster_clouds" && sec.ripster &&
              hay(sec.ripster).indexOf(state.q) >= 0) summaryMatch = true;
          if (state.q && sec.id === "edge" && d.forward_tests && filterForward(d.forward_tests).rows.length) summaryMatch = true;
          if (anyPills) summaryMatch = false;
          if (state.q && !its.length && !summaryMatch) return;
          total += its.length + (summaryMatch && !its.length ? 1 : 0);
          var count = its.length;
          if (id === "edge" && d.forward_tests && Array.isArray(d.forward_tests.rows)) {
            var ft = state.q && String(sec.title || "").toLowerCase().indexOf(state.q) < 0 ? filterForward(d.forward_tests) : d.forward_tests;
            if (!anyPills) count += (ft.rows || []).length;
          }
          var defaultOpen = id === g[2][0] || id === "ctx_index";
          part += sectionFold(id, sec.title || id, count, extraContent(sec, its), sec.labels, defaultOpen);
        });
      });
      if (state.q && part) html += '<h2 class="search-group">' + esc(g[1]) + "</h2>" + part;
      else html += part;
    });

    if (state.q) {
      html = '<div class="meta search-status">Search results across all tabs for “' + esc(state.q) + '”</div>' +
        (total || html ? html : '<div class="empty">Nothing matches “' + esc(state.q) + "”.</div>");
    }
    var links = d.extra_telegraph || [];
    if (Array.isArray(links)) {
      var safe = [];
      links.forEach(function (u, i) {
        if (typeof u === "string" && /^https:\/\/telegra\.ph\//.test(u)) {
          var name = Array.isArray(d.extra_telegraph_titles) && d.extra_telegraph_titles[i] ? d.extra_telegraph_titles[i] :
            "SPX Scanner Extras" + (links.length > 1 ? " " + (i + 1) : "");
          safe.push('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(name) + "</a>");
        }
      });
      if (safe.length) html += '<div class="meta telegraph-links">Telegraph: ' + safe.join(" · ") + "</div>";
    }
    if (current === "g:index" || state.q) html = '<div id="liveIndexTab" class="live-strip" hidden></div><div id="liveTEContext" class="live-strip te-ctx-panel" hidden></div>' + html;
    $("results").innerHTML = html;
    renderLiveStrip();
  }

  // Feed-stale banner: same rule as the Cloudflare watcher's stale-feed alarm.
  // Shown 08:45-16:15 ET on trading days (early-close days until 13:15 ET) when the feed is
  // older than 45 minutes or is from a previous day. Normal gap between updates is ~30 minutes.
  var STALE_MINUTES = 45;
  var STALE_HOLIDAYS = { "2027-01-01":1,"2027-01-18":1,"2027-02-15":1,"2027-03-26":1,"2027-05-31":1,"2027-06-18":1,"2027-07-05":1,"2027-09-06":1,"2027-11-25":1,"2027-12-24":1,
    "2028-01-17":1,"2028-02-21":1,"2028-04-14":1,"2028-06-19":1,"2028-07-04":1,"2028-09-04":1,"2028-11-23":1,"2028-12-25":1 };
  var STALE_EARLY = { "2027-11-26":1,"2028-07-03":1,"2028-11-24":1 };
  function etParts(ms) {
    var p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { day: p.year + "-" + p.month + "-" + p.day, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
  }
  function staleWindowActive(now) {
    var t = etParts(now);
    if (["Mon","Tue","Wed","Thu","Fri"].indexOf(t.weekday) < 0 || STALE_HOLIDAYS[t.day]) return false;
    var end = Math.min(16 * 60 + 15, (STALE_EARLY[t.day] ? 13 * 60 : 16 * 60) + 15);
    return t.minutes >= 8 * 60 + 45 && t.minutes < end;
  }
  function renderStaleBanner() {
    var el = $("staleBanner");
    if (!el) return;
    var iso = state.data && state.data.generated_at_utc;
    var gen = iso ? Date.parse(iso) : NaN;
    var now = Date.now();
    var show = false, msg = "";
    if (!state.sample && isFinite(gen) && staleWindowActive(now)) {
      var age = Math.round((now - gen) / 60000);
      if (age > STALE_MINUTES || etParts(gen).day !== etParts(now).day) {
        show = true;
        msg = "⚠ Feed stale since " + fmtTime(iso, "Asia/Kolkata", "IST") + " (" + age + " min ago). The scanner may not be running — check GitHub Actions.";
      }
    }
    el.textContent = show ? msg : "";
    if (el.classList.toggle) el.classList.toggle("hidden", !show);
    else if (show) el.classList.remove("hidden");
    else el.classList.add("hidden");
  }


  // ---------------------------------------------------------------- live index strip (Cloudflare /live/index)
  var LIVE_BASE = "https://spx-flow-scanner.pcheppu0203.workers.dev";
  var live = { data: null, ok: false, timer: null };
  function liveNum(v, d) { return typeof v === "number" && isFinite(v) ? v.toFixed(d == null ? 2 : d) : "—"; }
  function liveSigned(v) { return typeof v === "number" && isFinite(v) ? (v > 0 ? "+" : "") + v.toFixed(2) : "—"; }

  function liveCardHTML(s) {
    if (!live.ok || !live.data || !live.data.cards || !Array.isArray(live.data.cards.cards) || !s) return "";
    var tk = String(s.ticker || "").toUpperCase().trim(), side = String(s.side || "").toUpperCase();
    var entry = parseFloat(String(s.entry == null ? "" : s.entry).replace(/[$,]/g, ""));
    var hit = null;
    live.data.cards.cards.forEach(function (c) {
      if (!hit && c.ticker === tk && c.side === side && isFinite(entry) && Math.abs(c.entry - entry) < 0.0051) hit = c;
    });
    if (!hit || !hit.status || hit.status === "no price") return "";
    var cls = hit.status === "triggered" ? "st-triggered" : hit.status === "target hit" ? "st-target" : hit.status === "stopped" ? "st-stopped" : hit.status === "near trigger" ? "st-near" : "";
    return '<div class="meta live-status">Live: <b class="' + cls + '">' + esc(hit.status) + "</b> · price " + liveNum(hit.price) +
      (hit.r_so_far != null ? " · " + liveSigned(hit.r_so_far) + "R so far" : "") + "</div>";
  }


  // ---------------------------------------------------------------- clock reminders (client-side only)
  var MACRO = { fomc: ["2027-01-27","2027-03-17","2027-04-28","2027-06-09","2027-07-28","2027-09-15","2027-10-27","2027-11-17"],
    cpi: ["2027-01-13","2027-02-11","2027-03-10","2027-04-13","2027-05-12","2027-06-10","2027-07-14","2027-08-11","2027-09-14","2027-10-14","2027-11-10","2027-12-10"],
    ppi: ["2027-01-14","2027-02-12","2027-03-12","2027-04-14","2027-05-13","2027-06-11","2027-07-15","2027-08-10","2027-09-10","2027-10-15","2027-11-12","2027-12-15"] };
  function etInfo(ms) {
    var p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { day: p.year + "-" + p.month + "-" + p.day, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday };
  }
  function istHM(ms) { return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms)); }
  function isTradingDay(day, weekday) { return ["Mon","Tue","Wed","Thu","Fri"].indexOf(weekday) >= 0 && !STALE_HOLIDAYS[day]; }
  // UTC ms for an ET wall-clock minute on a given ET date (DST-safe).
  function etWallToMs(day, minutes) {
    var guess = Date.parse(day + "T00:00:00Z") + minutes * 60000;
    for (var i = 0; i < 3; i++) {
      var e = etInfo(guess);
      var dayDiff = (Date.parse(day + "T00:00:00Z") - Date.parse(e.day + "T00:00:00Z")) / 60000;
      var diff = dayDiff + minutes - e.minutes;
      if (!diff) break;
      guess += diff * 60000;
    }
    return guess;
  }
  function nextOpen(now) {
    for (var i = 0; i < 8; i++) {
      var e = etInfo(now + i * 86400000);
      if (!isTradingDay(e.day, e.weekday)) continue;
      var t = etWallToMs(e.day, 9 * 60 + 30);
      if (t > now) return t;
    }
    return null;
  }
  function fmtDur(ms) {
    var m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d) return d + "d " + (h % 24) + "h " + (m % 60) + "m";
    return h + "h " + (m % 60) + "m";
  }
  function nextMacro(day) {
    var feedEv = state.data && Array.isArray(state.data.macro_events) ? state.data.macro_events : null;
    var list = [];
    if (feedEv) feedEv.forEach(function (e) { if (e && e.date) list.push({ date: e.date, name: e.name || "event", time_et: e.time_et || "" }); });
    else {
      MACRO.fomc.forEach(function (d) { list.push({ date: d, name: "FOMC decision", time_et: "14:00" }); });
      MACRO.cpi.forEach(function (d) { list.push({ date: d, name: "CPI", time_et: "08:30" }); });
      MACRO.ppi.forEach(function (d) { list.push({ date: d, name: "PPI", time_et: "08:30" }); });
    }
    list = list.filter(function (e) { return e.date >= day; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return list[0] || null;
  }
  function renderClock() {
    var el = $("clockBanner");
    if (!el) return;
    var now = Date.now(), e = etInfo(now);
    var parts = [], warn = false;
    var trading = isTradingDay(e.day, e.weekday);
    var early = !!STALE_EARLY[e.day];
    var flatMin = early ? 12 * 60 + 30 : 15 * 60 + 30;
    var closeMin = early ? 13 * 60 : 16 * 60;
    if (trading && e.minutes >= 9 * 60 + 30 && e.minutes < closeMin) {
      var flatMs = etWallToMs(e.day, flatMin);
      var hh = String(Math.floor(flatMin / 60)).padStart(2, "0") + ":" + String(flatMin % 60).padStart(2, "0");
      if (e.minutes >= flatMin) { parts.push("0DTE flat time passed (" + hh + " ET, " + istHM(flatMs) + " IST)"); warn = true; }
      else if (e.minutes >= flatMin - 30) { parts.push("⚠ Flat 0DTE by " + istHM(flatMs) + " IST (" + hh + " ET" + (early ? ", early close" : "") + ") · in " + fmtDur(flatMs - now)); warn = true; }
      else parts.push("Market open · 0DTE flat by " + istHM(flatMs) + " IST (" + hh + " ET)");
    } else {
      var op = nextOpen(now);
      if (op) parts.push("US open in " + fmtDur(op - now) + " · " + istHM(op) + " IST (9:30 ET)");
    }
    var ev = nextMacro(e.day);
    if (ev) parts.push("Next macro event: " + ev.name + " " + ev.date + (ev.time_et ? " " + ev.time_et + " ET" : ""));
    el.textContent = parts.join(" · ");
    el.className = "clock-banner" + (warn ? " warn" : "");
    if (parts.length) el.removeAttribute("hidden"); else el.setAttribute("hidden", "");
  }

  function liveMoney(v) {
    if (typeof v !== "number" || !isFinite(v)) return "—";
    if (Math.abs(v) >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
    if (Math.abs(v) >= 1e3) return "$" + (v / 1e3).toFixed(0) + "K";
    return "$" + v.toFixed(0);
  }

  function liveStripHTML() {
    var d = live.data;
    if (!live.ok || !d || !d.symbols) return "";
    var cells = [];
    ["SPX", "NDX", "SPY", "QQQ"].forEach(function (sym) {
      var x = d.symbols[sym];
      if (!x || x.error) return;
      var cls = x.change > 0 ? "up" : x.change < 0 ? "down" : "";
      var h = '<div class="live-sym"><b class="tk">' + sym + '</b> ' + liveNum(x.price) +
        ' <span class="' + cls + '">' + liveSigned(x.change) + " (" + liveSigned(x.change_pct) + "%)</span>" +
        (x.price_source === "premarket" ? ' <span class="muted">premarket</span>' : "") + "</div>";
      h += '<div>VWAP ' + (x.vwap == null ? "N/A" : liveNum(x.vwap)) + (x.vwap != null && x.vwap_dist != null ? ' <span class="muted">(' + liveSigned(x.vwap_dist) + ")</span>" : "") +
        ' · H ' + liveNum(x.day_high) + " · L " + liveNum(x.day_low) + "</div>";
      if (x.nearest) h += '<div>Nearest level: ' + esc(x.nearest.name) + " " + liveNum(x.nearest.level) + ' <span class="muted">(' + liveSigned(x.nearest.dist) + ", " + liveSigned(x.nearest.dist_pct) + "%)</span></div>";
      else h += '<div class="muted">Key levels: waiting for the GitHub feed anchors</div>';
      if (x.expected_move) h += "<div>Expected move " + liveNum(x.expected_move.lower) + "–" + liveNum(x.expected_move.upper) + " · " + esc(x.expected_move.position || "") + "</div>";
      if (globalThis.DashboardTEContext) h += globalThis.DashboardTEContext.compact(d, sym);
      var tel = d.tradeecho_lean && d.tradeecho_lean.enabled && d.tradeecho_lean.symbols ? d.tradeecho_lean.symbols[sym] : null;
      if (tel) {
        var tlCls = tel.lean === "bullish" ? "bull" : tel.lean === "bearish" ? "bear" : "inside";
        h += '<div class="te-live">Trade Echo' + (tel.proxy_of ? ' <b>(' + esc(tel.proxy_of + " proxy") + ')</b>' : "") + ": " +
          '<span class="' + tlCls + '">' + esc(tel.lean || "no directional lean") + "</span>" +
          (typeof tel.bullish_share === "number" ? " · " + (tel.bullish_share * 100).toFixed(1) + "% bullish" : "") +
          '<div class="muted">Bullish ' + liveMoney(tel.bullish_prem) + " / bearish " + liveMoney(tel.bearish_prem) +
          " · calls " + liveMoney(tel.call_prem) + " / puts " + liveMoney(tel.put_prem) + "</div>" +
          '<div class="muted">' + esc(tel.window || "") + (tel.truncated ? ' · <b class="inside">truncated</b>' : "") +
          (tel.stale ? " · stale" : "") + "</div></div>";
      }
      var c = x.cloud_10m;
      if (c) h += '<div>10m clouds: 5/12 <span class="' + esc(c.c512) + '">' + esc(c.c512) + '</span> · 34/50 <span class="' + esc(c.c3450) + '">' + esc(c.c3450) + "</span> · " + esc(c.golden_rule) + "</div>";
      cells.push('<div class="live-sym">' + h.replace('<div class="live-sym">', '<div>') + '</div>');
    });
    if (!cells.length) return "";
    var when = d.updated_ist || "";
    var extra = "";
    var m = d.mood;
    if (m && !m.error) {
      extra += '<div class="mood-grid">';
      [["VIX", m.vix], ["VIX9D", m.vix9d], ["VIX3M", m.vix3m]].forEach(function (v) {
        if (v[1] && v[1].price != null) extra += '<div class="mood-cell"><b>' + v[0] + "</b><br>" + liveNum(v[1].price) + ' <span class="' + (v[1].change_pct > 0 ? "up" : "down") + '">' + liveSigned(v[1].change_pct) + "%</span></div>";
      });
      (m.sectors || []).forEach(function (x) {
        var c = x.change_pct;
        var bg = c == null ? "" : ' style="background:' + (c >= 0 ? "rgba(34,197,94," : "rgba(239,68,68,") + Math.min(0.75, 0.15 + Math.abs(c) / 3).toFixed(2) + ')"';
        extra += '<div class="mood-cell"' + bg + "><b>" + esc(x.symbol) + "</b><br>" + liveSigned(c) + "%</div>";
      });
      extra += '</div><div class="muted">Mood: ' + esc(m.mood || "") + (m.term ? " · VIX term " + esc(m.term) : "") + " · " + esc(m.ad_proxy || "") + " · research</div>";
    }
    var rp = d.ripster;
    if (rp && Array.isArray(rp.rows) && rp.rows.length) {
      extra += '<div class="rip-live"><b>Live Ripster 10m clouds</b> <span class="muted">research · ' + esc(rp.summary ? (rp.summary.above_3450 + " above / " + rp.summary.below_3450 + " below / " + rp.summary.inside_3450 + " inside 34/50") : "") + "</span><br>";
      rp.rows.forEach(function (x) {
        if (x.error) return;
        extra += '<span class="chip"><b>' + esc(x.symbol) + '</b> <span class="' + esc(x.c3450) + '">' + (x.c3450 === "bull" ? "above 34/50" : x.c3450 === "bear" ? "below 34/50" : "inside 34/50") + "</span>" +
          (x.curl_5_12 ? " · fresh 5/12 curl " + esc(x.curl_5_12.side) : "") + "</span>";
      });
      extra += "</div>";
    }
    var ae = d.tradeecho_lean && d.tradeecho_lean.enabled ? d.tradeecho_lean.algo_edge : null;
    var algoHTML = "";
    if (d.tradeecho_lean && d.tradeecho_lean.enabled) {
      algoHTML = '<div class="live-head te-algo"><b>Trade Echo Algo Edge</b> · latest high-value 0DTE alerts, every 30 min · no sentiment, size only';
      if (ae && ae.symbols) {
        ["SPXW", "NDXP"].forEach(function (k) {
          var v = ae.symbols[k];
          if (v) algoHTML += " · <b>" + k + "</b> " + esc(String(v.count)) + " alerts: calls " + liveMoney(v.call_prem) + " / puts " + liveMoney(v.put_prem);
        });
        if (ae.updated_utc) algoHTML += " · " + esc(istHM(Date.parse(ae.updated_utc))) + " IST";
        if (ae.truncated) algoHTML += " · truncated (latest 50 market-wide alerts)";
        if (ae.stale) algoHTML += " · stale";
      } else algoHTML += " · waiting for first update";
      algoHTML += "</div>";
    }
    return extra + '<div class="live-head">Live · updated ' + esc(when) + " (Cloudflare, ~1–2 min delayed Yahoo)" +
      (d.mode === "premarket" ? " · premarket, every 15 min" : "") +
      (d.symbols.SPY && d.symbols.SPY.session && d.today_et && d.symbols.SPY.session !== d.today_et ? " · session " + esc(d.symbols.SPY.session) : "") +
      '</div><div class="live-grid">' + cells.join("") + '</div>' + algoHTML +
      (globalThis.DashboardTEContext ? globalThis.DashboardTEContext.compactFooter(d) : "") +
      '<div class="meta market-link-row"><a href="' + LIVE_BASE + '/market">Market Update → calls / puts and strikes</a> · research only</div>';
  }
  function renderLiveStrip() {
    var html = liveStripHTML();
    var top = $("liveCockpit");
    if (top) { top.innerHTML = html; if (html) top.removeAttribute("hidden"); else top.setAttribute("hidden", ""); }
    var tab = $("liveIndexTab");
    if (tab) { tab.innerHTML = html; if (html) tab.removeAttribute("hidden"); else tab.setAttribute("hidden", ""); }
    var te = globalThis.DashboardTEContext;
    var td = live.ok && live.data ? live.data : null;
    var panel = $("liveTEContext");
    if (panel) {
      var ph = te && td ? te.panel(td) : "";
      if (panel.innerHTML !== ph) panel.innerHTML = ph;
      if (ph) panel.removeAttribute("hidden"); else panel.setAttribute("hidden", "");
    }
    if (typeof document !== "undefined" && document.querySelectorAll) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-te-gex]"), function (el) {
        el.innerHTML = te && td ? te.gex(td) : "";
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-te-index-gex]"), function (el) {
        var sym = String(el.getAttribute("data-te-index-gex") || "").toUpperCase();
        var lt = te && td ? te.levelText(td, sym) : "";
        el.innerHTML = lt ? '<div class="meta"><b>Live TE GEX</b> · research / context only: ' + lt + "</div>" : "";
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-te-key]"), function (el) {
        var sym = el.getAttribute("data-te-key");
        var lt = te && td ? te.levelText(td, sym) : "";
        el.innerHTML = lt ? '<div class="meta ctx-tags"><b>TE key levels (research):</b> ' + lt + "</div>" : "";
      });
    }
  }
  function loadLive() {
    if (typeof fetch !== "function") return;
    var base = /\.workers\.dev$/.test(location.hostname || "") ? "" : LIVE_BASE;
    fetch(base + "/live/index?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || !j.symbols || !Object.keys(j.symbols).length) throw new Error("empty");
      live.data = j; live.ok = true; renderLiveStrip();
    }).catch(function () {
      // Silent fallback: hide the strip and keep the GitHub feed values.
      live.ok = false; renderLiveStrip();
    });
  }

  function render() {
    renderCounts(); renderCockpit(); renderFilters(); renderResults(); renderStaleBanner();
    if (globalThis.DashboardTrader90) globalThis.DashboardTrader90.update(state.data);
  }

  // ---------------------------------------------------------------- lightbox
  function openChart(url, title) {
    $("lbImg").src = url; $("lbRaw").href = url; $("lbTitle").textContent = title || "";
    $("lightbox").classList.remove("hidden");
  }
  function closeChart() { $("lightbox").classList.add("hidden"); $("lbImg").removeAttribute("src"); }

  // ---------------------------------------------------------------- settings
  function openSettings() {
    $("feedInput").value = lsGet(LS_FEED) || "";
    $("autoRefresh").checked = lsGet(LS_AUTO) !== "0";
    var dlg = $("settingsDlg");
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }

  function tick() {
    var auto = lsGet(LS_AUTO) !== "0";
    if (!auto) { $("countdown").textContent = "off"; return; }
    state.left -= 1;
    if (state.left <= 0) { state.left = REFRESH_S; if (state.feed) load(); }
    $("countdown").textContent = state.left + "s";
  }

  function init() {
    $("search").addEventListener("input", function (e) { state.q = e.target.value.trim().toLowerCase(); renderResults(); });
    $("clearSearch").addEventListener("click", function () { $("search").value = ""; state.q = ""; renderResults(); $("search").focus(); });
    $("refresh").addEventListener("click", function () { load(); });
    $("settings").addEventListener("click", openSettings);
    $("tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) {
      state.tab = resolveTab(b.getAttribute("data-tab"));
      if (state.q) { state.q = ""; $("search").value = ""; }
      renderFilters(); renderResults();
    } });
    $("pills").addEventListener("click", function (e) {
      var b = e.target.closest("[data-pill]"); if (!b) return;
      var k = b.getAttribute("data-pill"); state.pills[k] = !state.pills[k];
      if (k === "calls" && state.pills.calls) state.pills.puts = false;
      if (k === "puts" && state.pills.puts) state.pills.calls = false;
      renderFilters(); renderResults();
    });
    $("results").addEventListener("click", function (e) {
      var t = e.target;
      var sum = t && t.closest ? t.closest("summary") : null;
      if (sum && sum.parentNode && sum.parentNode.getAttribute && sum.parentNode.getAttribute("data-fold")) toggleFold(sum.parentNode);
    });
    document.addEventListener("click", function (e) {
      var c = e.target.closest("[data-chart]");
      if (c) { openChart(c.getAttribute("data-chart"), c.getAttribute("data-title")); return; }
      if (e.target === $("lightbox") ) closeChart();
    });
    $("lbClose").addEventListener("click", closeChart);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeChart();
      if (e.key === "/" && document.activeElement !== $("search") && !$("settingsDlg").open) { e.preventDefault(); $("search").focus(); }
    });
    $("settingsDlg").addEventListener("close", function (ev) {
      var v = $("settingsDlg").returnValue;
      lsSet(LS_AUTO, $("autoRefresh").checked ? "1" : "0");
      if (v === "save") {
        var url = $("feedInput").value.trim();
        if (/^https:\/\//i.test(url)) { lsSet(LS_FEED, url); history.replaceState(null, "", location.pathname); load(); }
      } else if (v === "clear") {
        lsSet(LS_FEED, null); history.replaceState(null, "", location.pathname); state.data = null; load();
      }
      state.left = REFRESH_S;
    });
    $("feedSave").addEventListener("click", function () { $("settingsDlg").returnValue = "save"; });
    $("feedClear").addEventListener("click", function () { $("settingsDlg").returnValue = "clear"; });
    state.timer = setInterval(tick, 1000);
    load();
    loadLive();
    live.timer = setInterval(loadLive, 60000);
    renderClock();
    setInterval(renderClock, 30000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
