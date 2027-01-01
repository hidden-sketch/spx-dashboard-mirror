/* SPX Flow Scanner dashboard — zero-build vanilla JS. Reads dashboard.json (schema_version 1). */
(function () {
  "use strict";
  var LS_FEED = "spx_dashboard_feed_url";
  var LS_AUTO = "spx_dashboard_autorefresh";
  var REFRESH_S = 60;
  var state = { data: null, feed: "", sample: false, tab: "all", pills: {}, q: "", left: REFRESH_S, timer: null };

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
    $("updated").textContent = "Last updated: " + (iso ? fmtTime(iso, "Asia/Kolkata", "IST") + " · " + fmtTime(iso, "America/New_York", "ET") : "—") + (state.sample ? " · sample" : "");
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
        '</h3><div class="txt">' + esc(g.text) + "</div></div>");
    });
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

  function allTabs() {
    var tabs = TABS.slice();
    var add = extraSections().filter(function (s) {
      return s.id !== "digest_other" || (s.items && s.items.length);
    }).map(function (s) { return ["extra:" + s.id, s.title]; });
    // Keep the trader sections the user looks for close to the existing tabs.
    var priority = ["extra:shabs", "extra:luk", "extra:x_scans", "extra:digest_plan"];
    priority.forEach(function (id) {
      var i = add.findIndex(function (t) { return t[0] === id; });
      if (i >= 0) tabs.push(add.splice(i, 1)[0]);
    });
    return tabs.concat(add);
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

  function extraRow(it, sec) {
    var labels = (it.labels || []).map(function (l) { return '<span class="badge research">' + esc(l) + "</span>"; }).join("");
    var lv = (Array.isArray(it.levels) ? it.levels : []).map(function (l) {
      return Array.isArray(l) ? "<span><b>" + esc(l[0]) + "</b>" + esc(l[1]) + "</span>" : "";
    }).join("");
    if (!it.ticker && !it.side) {
      return '<div class="line">' + (it.group ? '<div class="meta">' + esc(it.group) + "</div>" : "") + esc(it.text || "") + "</div>";
    }
    return '<div class="row ' + sideCls(it.side) + '"><div class="head"><span class="tk">' + esc(it.ticker || "") + "</span>" +
      (it.side ? '<span class="side ' + sideCls(it.side) + '">' + esc(it.side) + "</span>" : "") +
      (it.grade ? gradeBadge(it.grade) : "") +
      (it.stage ? '<span class="badge">' + esc(it.stage) + "</span>" : "") + alignBadge(it.alignment) + labels +
      chartBtn(/^https:\/\//i.test(String(it.chart_url || "")) ? it.chart_url : "", it.ticker) + "</div>" +
      (it.contract ? '<div class="meta">' + esc(it.contract) + "</div>" : "") +
      (lv ? '<div class="lv">' + lv + "</div>" : "") +
      (it.text ? '<div class="txt extra-text">' + esc(it.text) + "</div>" : "") +
      (it.detail ? '<div class="meta">' + esc(it.detail) + "</div>" : "") +
      (it.group ? '<div class="meta">' + esc(it.group) + "</div>" : "") +
      (sec && sec.id !== "trades" && (it.side || (Array.isArray(it.levels) && it.levels.length) || it.contract || sec.id !== "digest_market") ?
        edgeHTML(edgeInfo(it, sec)) : "") + "</div>";
  }

  function forwardTestsHTML() {
    var ft = state.data && state.data.forward_tests;
    if (!ft || !Array.isArray(ft.rows) || !ft.rows.length) return "";
    function pf(v) { return v === "inf" ? "∞" : typeof v === "number" && isFinite(v) ? v.toFixed(2) : "—"; }
    var h = '<section class="forward-tests"><h3>Forward tests <span class="badge research">Research only</span></h3>' +
      '<div class="meta">From ' + esc(ft.start || "") + ' · n scored cards · Eligible only at n ≥ 100 and PF &gt; 1.2 in both IS and OOS. No automatic promotion.</div>' +
      '<div class="forward-scroll"><table><thead><tr><th>Test</th><th>n</th><th>PF</th><th>IS / OOS</th><th>Status</th></tr></thead><tbody>';
    ft.rows.forEach(function (r) {
      if (!Array.isArray(r)) return;
      h += "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1] == null ? 0 : r[1]) + "</td><td>" + esc(pf(r[2])) +
        "</td><td>" + esc(pf(r[3]) + " / " + pf(r[4])) + "</td><td>" + esc(r[5] || "INCONCLUSIVE") + "</td></tr>";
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
    if (state.q) summary = summary.filter(function (x) {
      return (String(x) + " " + String(sec.title || "")).toLowerCase().indexOf(state.q) >= 0;
    });
    if (summary.length) h += lines(summary);
    if (sec.id === "edge") h += forwardTestsHTML();
    var chunks = "", cards = "";
    function flush() { if (cards) { chunks += '<div class="grid" style="margin-bottom:6px">' + cards + "</div>"; cards = ""; } }
    its.forEach(function (it) {
      if (!it.ticker && !it.side) { flush(); chunks += extraRow(it); }
      else cards += extraRow(it, sec);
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
    $("tabs").innerHTML = allTabs().map(function (t) { return '<button class="tab' + (state.tab === t[0] ? " active" : "") + '" data-tab="' + esc(t[0]) + '">' + esc(t[1]) + "</button>"; }).join("");
    $("pills").innerHTML = PILLS.map(function (p) { return '<button class="pill' + (state.pills[p[0]] ? " active" : "") + '" data-pill="' + p[0] + '">' + p[1] + "</button>"; }).join("");
  }

  function renderResults() {
    var d = state.data || {};
    var tab = state.tab, html = "", total = 0;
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
    extraSections().forEach(function (sec) {
      if (tab !== "all" && tab !== "extra:" + sec.id) return;
      var its = (Array.isArray(sec.items) ? sec.items : []).filter(function (it) { return it && extraPass(sec, it); });
      var summaryMatch = !!(state.q && (sec.summary || []).some(function (x) { return String(x).toLowerCase().indexOf(state.q) >= 0; }));
      var anyPills = Object.keys(state.pills).some(function (k) { return state.pills[k]; });
      if (anyPills) summaryMatch = false;
      total += its.length + (summaryMatch && !its.length ? 1 : 0);
      if (tab === "all") {
        if (sec.pending || (!its.length && !summaryMatch)) return;
        var inner = extraContent(sec, its);
        if (!state.q && !anyPills) {
          var labels = (sec.labels || []).map(function (l) { return ' <span class="badge research">' + esc(l) + "</span>"; }).join("");
          html += '<details class="group extra-fold"><summary><h3>' + esc(sec.title) + ' <span class="n">(' + its.length + ")</span>" + labels +
            "</h3></summary>" + inner + "</details>";
          return;
        }
      }
      html += group(sec.title, its.length, extraContent(sec, its));
      var links = (state.data && state.data.extra_telegraph) || [];
      if (tab !== "all" && Array.isArray(links)) {
        links = links.filter(function (u) { return typeof u === "string" && /^https:\/\/telegra\.ph\//.test(u); });
        if (links.length) html += '<div class="meta">Telegraph: ' + links.map(function (u, i) {
          return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">SPX Scanner Extras' + (links.length > 1 ? " " + (i + 1) : "") + "</a>";
        }).join(" · ") + "</div>";
      }
    });
    if (!total && state.q) html = '<div class="empty">Nothing matches “' + esc(state.q) + "”.</div>" + html;
    $("results").innerHTML = html;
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
    $("tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) { state.tab = b.getAttribute("data-tab"); renderFilters(); renderResults(); } });
    $("pills").addEventListener("click", function (e) {
      var b = e.target.closest("[data-pill]"); if (!b) return;
      var k = b.getAttribute("data-pill"); state.pills[k] = !state.pills[k];
      if (k === "calls" && state.pills.calls) state.pills.puts = false;
      if (k === "puts" && state.pills.puts) state.pills.calls = false;
      renderFilters(); renderResults();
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
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
