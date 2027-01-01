/* Client-side quote banner and display-only Trader 90. Reads only static dashboard/quotes.json. */
(function () {
  "use strict";
  var RULES = [
    { id: "sizing", text: "$180 normal, $90 CONFLICT, $360 only for EDGE." },
    { id: "daily", text: "Stop for the day after 2 losses or −5%." },
    { id: "time", text: "0DTE flat by 15:30 ET (2:00 AM IST)." },
    { id: "setup", text: "Only A+/A setups." },
    { id: "stage", text: "Always check the Weinstein stage; CONFLICT means half size." },
    { id: "journal", text: "Log every trade." },
    { id: "sample", text: "n<100 is inconclusive." }
  ];
  var THEME_RULE = {
    "sizing": "sizing", "cutting losses": "daily", "discipline": "time",
    "process": "journal", "patience": "setup", "humility": "sample"
  };
  var memory = {};
  function get(k) {
    try { var v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { /* use memory */ }
    return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null;
  }
  function set(k, v) {
    memory[k] = v;
    try { localStorage.setItem(k, v); } catch (e) { /* use memory */ }
  }
  function read(k, fallback) {
    try { var v = JSON.parse(get(k)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function pick(list, key, theme, random) {
    random = random || Math.random;
    if (!list || !list.length) return null;
    var saved = read(key, {});
    var seen = Array.isArray(saved.seen) ? saved.seen.slice() : [];
    var pool = theme ? list.filter(function (x) { return x.theme === theme; }) : list;
    if (!pool.length) pool = list;
    var remaining = pool.filter(function (x) { return seen.indexOf(x.id) < 0; });
    if (!remaining.length) {
      var ids = pool.map(function (x) { return x.id; });
      seen = seen.filter(function (id) { return ids.indexOf(id) < 0; });
      remaining = pool.slice();
    }
    var choices = remaining;
    if (choices.length > 1) choices = remaining.filter(function (x) { return x.id !== saved.last; });
    var chosen = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
    seen.push(chosen.id);
    set(key, JSON.stringify({ seen: seen, last: chosen.id }));
    return chosen;
  }

  function etDay(d) {
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(d || new Date());
    var o = {};
    parts.forEach(function (p) { o[p.type] = p.value; });
    return o.year + "-" + o.month + "-" + o.day;
  }
  function ordinal(day) {
    return Math.floor(Date.parse(day + "T00:00:00Z") / 86400000) + 719163;
  }
  function dailyIndex(day, n) {
    if (!n) return 0;
    function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
    var stride = [17, 13, 11, 7, 5, 3, 2, 1].filter(function (s) { return gcd(s, n) === 1; })[0];
    return (ordinal(day) * stride) % n;
  }

  var quotes = [], data = null, feedReady = false, shown = false, currentTheme = null;
  var refreshPending = false, timer = null;
  var KEY_Q = "spx_quote_banner_cycle_v1", KEY_R = "spx_rule_banner_cycle_v1", KEY_T = "spx_quote_banner_theme_v1";

  function themeOf(d) {
    var t = d && d.trader90;
    return t && t.theme ? String(t.theme) : null;
  }
  function show() {
    if (!quotes.length || typeof document === "undefined") return;
    var el = document.getElementById("quoteBanner");
    if (!el) return;
    var theme = feedReady ? themeOf(data) : (get(KEY_T) || null);
    var q = pick(quotes, KEY_Q, theme);
    if (!q) return;
    currentTheme = theme;
    shown = true;
    var rule = null;
    if (theme) {
      var id = THEME_RULE[theme] || "journal";
      var t = data && data.trader90;
      var vs = t && Array.isArray(t.violations) ? t.violations : [];
      var first = vs.filter(function (v) { return v.theme === theme; })[0];
      if (first && first.rule === "conflict") id = "stage";
      rule = RULES.filter(function (r) { return r.id === id; })[0];
    } else if (Math.random() < 0.75) {
      rule = pick(RULES, KEY_R, null);
    }
    el.innerHTML = '<p class="quote-text" data-theme="' + esc(q.theme) + '">“' + esc(q.quote) +
      '” <cite>— ' + esc(q.author) + "</cite></p>" +
      (rule ? '<div class="quote-rule"><strong>Your rule:</strong> ' + esc(rule.text) + "</div>" : "");
    el.hidden = false;
  }

  function update(d) {
    data = d || null;
    feedReady = true;
    var theme = themeOf(data);
    set(KEY_T, theme || "");
    if (!quotes.length) return;
    if (!shown || refreshPending || theme !== currentTheme) {
      refreshPending = false;
      show();
    }
  }

  function fallback(d) {
    var day = etDay();
    var q = quotes.length ? quotes[dailyIndex(day, quotes.length)] : null;
    var rule = RULES[ordinal(day) % RULES.length];
    var reg = d && d.regime;
    var name = String(typeof reg === "string" ? reg : (reg && reg.regime) || "").toUpperCase().replace(/ /g, "_");
    var vix = reg && typeof reg === "object" && reg.vix_px != null ? Number(reg.vix_px) :
      d && d.cockpit && d.cockpit.vix && d.cockpit.vix.level != null ? Number(d.cockpit.vix.level) : NaN;
    var challenge = "Wait for the regime to confirm; take only A+/A setups.";
    if (vix >= 20 || /CHOP|RANGE|SIDEWAYS/.test(name)) challenge = "Max 2 trades, A+/A only.";
    else if (name.indexOf("TREND") >= 0) challenge = "Let winners run to 2R before trimming.";
    else if (name === "PRE_MARKET") challenge = "Wait for the first 15 minutes, then take only A+/A setups.";
    else if (name === "AFTER_HOURS") challenge = "Log every trade from today and write down tomorrow's A+/A setups.";
    return {
      wisdom: (q ? "“" + q.quote + "” — " + q.author + ". " : "") + "Your rule: " + rule.text,
      confession: "Waiting for the next dashboard update to review the previous trading day's trades.",
      challenge: challenge
    };
  }

  function plan(d) {
    var b = d && d.trader90 && typeof d.trader90 === "object" ? d.trader90 : fallback(d);
    var when = b.previous_day ? ' <span class="muted">90-second reset · reviewing ' + esc(b.previous_day) + "</span>" :
      ' <span class="muted">90-second reset</span>';
    return '<section class="trader90" aria-label="Trader 90"><h3>Trader 90 · Trade less. Live more.' + when + "</h3>" +
      "<p><strong>Wisdom:</strong> " + esc(b.wisdom) + "</p>" +
      "<p><strong>Confession:</strong> " + esc(b.confession) + "</p>" +
      "<p><strong>Challenge:</strong> " + esc(b.challenge) + "</p></section>";
  }

  var api = { update: update, plan: plan, pick: pick, rules: RULES };
  globalThis.DashboardTrader90 = api;
  if (typeof document === "undefined") return;

  function start() {
    var refresh = document.getElementById("refresh");
    if (refresh) refresh.addEventListener("click", function () {
      refreshPending = true;
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (refreshPending) { refreshPending = false; show(); }
      }, 1500);
    });
    window.addEventListener("pageshow", function (e) { if (e.persisted) show(); });
    fetch("quotes.json", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("quotes unavailable");
      return r.json();
    }).then(function (list) {
      quotes = Array.isArray(list) ? list.filter(function (q) { return q && q.id && q.quote && q.author; }) : [];
      if (feedReady) show();
      else setTimeout(function () { if (!shown) show(); }, 1200);
    }).catch(function () { /* The dashboard remains usable without the banner. */ });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
