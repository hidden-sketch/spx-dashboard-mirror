/* Shared display-only edge labels and January sizing for the dashboard and trigger watcher. */
(function () {
  "use strict";
  var LABELS = { E: "EDGE", C: "CANDIDATE", I: "INCONCLUSIVE", L: "LOSER" };
  var SECTIONS = {
    shabs: "shabs", luk: "luk", luk_intraday: "luk_intraday", luk_scans: "luk_scans",
    x_scans: "x_scans", traders_x: "traders", intraday: "intraday_stocks",
    patterns: "pattern_scan", patterns_daily: "pattern_scan", pattern_shorts: "pattern_scan",
    reversals: "reversal", drive: "intraday_drive", swingflow: "swingflow",
    swing_intraday: "swing_intraday", tenet: "tenet", watchlists: "traders", ab: "ab",
    george: "george", gex: "gex", convexity: "convexity", events: "events",
    sentiment: "sentiment", digest_x: "x_scans", edge: "", trades: ""
  };
  var ALIASES = {
    x: "x_scans", x_scan: "x_scans", xscan: "x_scans", xscans: "x_scans",
    pattern: "pattern_scan", patterns: "pattern_scan", pattern_scan_daily: "pattern_scan",
    trader: "traders", reversals: "reversal", intraday: "intraday_stocks",
    gappers: "event_gappers", pead: "event_pead", squeeze: "event_squeeze",
    day2_cont: "day_cont", day3_cont: "day_cont", day4_cont: "day_cont", day5_cont: "day_cont",
    day6_cont: "day_cont", day7_cont: "day_cont", day8_cont: "day_cont", day9_cont: "day_cont",
    day10_cont: "day_cont", martin_luk: "luk", luk_research: "luk", ab_alerts: "ab",
    s8: "s8", s2: "s2", coil: "coiling", breakout: "coiling_breakout"
  };

  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function normalize(source) {
    var s = String(source || "").trim().toLowerCase();
    if (!s) return "";
    s = s.replace(/^via\s+/, "");
    if (s === "x" || /^x[\s(@:]/.test(s)) return "x_scans";
    s = s.split(":")[0].replace(/[\s-]+/g, "_");
    return own(ALIASES, s) ? ALIASES[s] : s;
  }
  function lookup(feed, key) {
    if (feed && feed.edge_stats && typeof feed.edge_stats === "object") {
      return key && own(feed.edge_stats, key) && Array.isArray(feed.edge_stats[key]) ? feed.edge_stats[key] : null;
    }
    // Older feeds already contain the leaderboard, but not its IS/OOS split.
    var rows = feed && feed.edge_leaderboard && Array.isArray(feed.edge_leaderboard.rows) ? feed.edge_leaderboard.rows : [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || r.category !== "core") continue;
      var name = String(r.name || ""), k = "";
      if (name === "Coiling (all)") k = "coiling";
      else if (name.indexOf("Coiling · ") === 0) k = "coiling_" + name.substring(10).toLowerCase().replace(/ /g, "_");
      else if (name === "S2 (2R)") k = "s2";
      else if (name === "S8 (2R)") k = "s8";
      else if (name === "Shabs (-1R capped)") k = "shabs";
      if (k && k === key && typeof r.n === "number") {
        var pf = typeof r.profit_factor === "number" ? r.profit_factor : null;
        return [r.n, pf, r.n > 0 && pf !== null && pf < 1 ? "L" : "I"];
      }
    }
    return null;
  }
  function via(text) {
    var m = String(text || "").match(/\bvia\s+([^\s·,;]+(?:\s+\(from[^)]*\))?)/i);
    return m ? m[1] : "";
  }
  function normalizeSourceList(source) {
    return String(source || "").split(/\s*[+,]\s*/).map(normalize).filter(Boolean);
  }
  function matched(feed, c) {
    if (!feed || !c || !c.ticker) return null;
    var list = Array.isArray(feed.setups) ? feed.setups : [];
    var candidates = list.filter(function (s) { return s && s.ticker === c.ticker && (!c.side || s.side === c.side); });
    if (c.contract) {
      var exact = candidates.find(function (s) { return s.contract === c.contract; });
      if (exact) return exact;
    }

    // Avoid assigning one source to another when the same ticker appears through several scanners.
    var sources = [];
    candidates.forEach(function (s) { var k = normalize(s.source || via(s.raw)); if (sources.indexOf(k) < 0) sources.push(k); });
    return candidates.length && sources.length === 1 ? candidates[0] : null;
  }

  var EXIT_NAMES = {
    A: "default exit", B: "1/3@2R, trail 10d SMA", C: "half@2R", D: "trail 10d SMA",
    CLOSE: "close invalidation", TRAIL21: "card 21E/9E trail"
  };
  function exitRule(value, explicit) {
    var t = String(value || "");
    if (!t) return "";
    if (/(?:half|1\/2|50\s*%)\s*(?:off\s*)?(?:at|@)\s*\+?2\s*R/i.test(t)) return "C";
    if (/(?:1\/3|third)\s*(?:off\s*)?(?:at|@)\s*\+?2\s*R/i.test(t)) return "B";
    if (/trail(?:ing)?[^·|;]{0,25}10\s*[- ]?\s*(?:d|day)?\s*[- ]?\s*SMA/i.test(t)) return "D";
    if (/stop\s*:?\s*D\s*21\s*E/i.test(t)) return "TRAIL21";
    if (/(?:invalidation|inv|exit|stop)\s*:?\s*(?:on\s+)?daily close\s+(?:above|below)/i.test(t) ||
        /\bdaily close (?:above|below)\b/i.test(t)) return "CLOSE";
    if (/\b(?:default exit|recorded exit|current recorded|exit\s*:?\s*(?:default|5\s*d(?:ays?)?|5[- ]day))\b/i.test(t)) return "A";
    if (explicit) {
      if (/^\s*(?:A|default|recorded)\s*$/i.test(t)) return "A";
      return "UNKNOWN";
    }
    var named = t.match(/\bexit\s*:\s*([^·|;]+)/i);
    if (named) {
      if (/^\s*default\b/i.test(named[1])) return "A";
      return "UNKNOWN";
    }
    return "";
  }
  function cardExit(c, section) {
    if (!c) return "";
    var fields = [c.exit, c.exit_rule, c.exit_guidance, c.exit_plan];
    for (var i = 0; i < fields.length; i++) {
      if (typeof fields[i] === "string" && fields[i].trim()) return exitRule(fields[i], true);
    }
    var levels = Array.isArray(c.levels) ? c.levels : [];
    for (var j = 0; j < levels.length; j++) {
      var l = levels[j];
      if (Array.isArray(l) && /^exit$/i.test(String(l[0] || "").trim()) && l[1]) return exitRule(l[1], true);
    }
    var ownText = [c.text, c.detail, c.raw].filter(Boolean).join(" · ");
    var rule = exitRule(c.invalidation_rule && /daily close/i.test(String(c.invalidation_rule)) ?
      "invalidation: " + c.invalidation_rule : "", false);
    return rule || exitRule(ownText, false) || exitRule(section && section.exit_rule, false);
  }
  var RANK = { LOSER: 0, INCONCLUSIVE: 1, CANDIDATE: 2, EDGE: 3 };

  function resolve(feed, original, section) {
    var c = original || {};
    var sid = section ? String(section.id || "") : "";
    var text = [c.text, c.detail, c.raw, c.group].filter(Boolean).join(" · ");
    var side = String(c.side || "").toUpperCase();
    if (side === "SHORT" || side === "LONG") side = side === "SHORT" ? "PUT" : "CALL";
    var key = "", sources = [];
    var related = null;

    if (sid === "coiling_cards") {
      var status = String(c.status || "").toUpperCase();
      key = status === "BREAKOUT" ? "coiling_breakout" : status === "COILING" ? "coiling_coiling" :
        status === "COIL BREAKOUT" ? "coiling_coil_breakout" : "coiling";
      if (!lookup(feed, key) && lookup(feed, "coiling")) key = "coiling";
    } else if (sid === "scalps") {
      var scalp = String(c.text || "").match(/^\s*(S2|S8)\b/i) || String(c.text || "").match(/\b(S2|S8)\b/);
      if (/pullback/i.test(String(c.group || ""))) key = String(c.ticker || "").toUpperCase() === "QQQ" ? "qqq_pullback" : "spy_pullback";
      else key = scalp ? scalp[1].toLowerCase() : "";
    } else if (sid === "events") {
      var ev = String(c.text || "").toLowerCase();
      key = /^gappers?\b/.test(ev) ? "event_gappers" : /^(pead|post.earnings)\b/.test(ev) ? "event_pead" :
        /^(squeeze|short.squeeze)\b/.test(ev) ? "event_squeeze" : normalize(c.source || "");
    } else if (sid === "watchlists") {
      key = "";
    } else if (own(SECTIONS, sid)) {
      key = SECTIONS[sid];
    } else if (sid === "intraday_line") {
      related = matched(feed, c);
      key = related ? normalize(related.source || via(related.raw)) : "intraday_stocks";
    } else if (sid === "day_cont") {
      key = "day_cont";
    } else {
      sources = normalizeSourceList(c.source || via(text));
      if (sources.length) key = sources.find(function (k) { return !!lookup(feed, k); }) || sources[0];
      else if (sid && sid !== "main") {
        if (/\bcoiling\b/i.test(String(c.text || "")) && sid === "digest_top") key = "coiling";
        else {
          related = matched(feed, c);
          if (related) key = normalize(related.source || via(related.raw));
          if (!key && sid === "swing_leaps") key = /LEAPS/i.test(text) ? "bucket_leaps" : "bucket_swing";
        }
      } else if (sid === "main" && /\bLEAPS\b/.test(text)) {
        key = "bucket_leaps";
      }
    }

    if (key === "pattern_scan" && (side === "PUT" || sid === "pattern_shorts")) key = "pattern_scan|PUT";
    // A merged card with another non-losing source should not be treated as a losing-only setup.
    if (sources.length > 1) {
      var active = sources.map(function (k) { return k === "pattern_scan" && side === "PUT" ? "pattern_scan|PUT" : k; });
      var better = active.find(function (k) { var v = lookup(feed, k); return v && v[2] !== "L" && !researchSource(k); });
      if (better) key = better;
    }
    var stats = lookup(feed, key);
    var label = stats && own(LABELS, stats[2]) ? LABELS[stats[2]] : "INCONCLUSIVE";
    var exitNote = "", exitDetail = "", exitUsed = "";
    var exitTable = feed && feed.exit_stats && typeof feed.exit_stats === "object" ? feed.exit_stats : {};
    var coil = key === "coiling" || key.indexOf("coiling_") === 0;
    var exitGroup = coil ? "coiling" : key;
    var variants = own(exitTable, exitGroup) && exitTable[exitGroup] ? exitTable[exitGroup] : {};
    var rule = cardExit(c, section);
    if (!rule && related) rule = cardExit(related, null);
    // The live coiling email gives every coiling card the half@2R exit in its header.
    var implied = false;
    if (!rule && coil && own(variants, "C")) { rule = "C"; implied = true; }

    function fmtPF(v) {
      if (v === "inf") return "∞";
      return typeof v === "number" && isFinite(v) ? v.toFixed(2) : "n/a";
    }
    function numericPF(v) { return v === "inf" ? Infinity : typeof v === "number" ? v : null; }
    if (rule && rule !== "A") {
      exitUsed = rule;
      var alt = own(variants, rule) && Array.isArray(variants[rule]) ? variants[rule] : null;
      if (alt) {
        var altLabel = alt[5] && own(LABELS, alt[5]) ? LABELS[alt[5]] : "INCONCLUSIVE";
        if (altLabel === "EDGE") altLabel = "CANDIDATE";
        var limited = alt[4] != null && alt[4] < 10;
        var basePF = stats ? numericPF(stats[1]) : null;
        var aPF = numericPF(alt[1]);
        var chooseAlt = true;
        if (stats) {
          if (RANK[altLabel] > RANK[label]) chooseAlt = !limited && alt[0] >= 100;
          else if (RANK[altLabel] === RANK[label] && basePF !== null && aPF !== null && aPF > basePF) chooseAlt = !limited && alt[0] >= 100;
        } else if (limited) {
          altLabel = "INCONCLUSIVE";
        }
        var name = EXIT_NAMES[rule] || rule;
        var days = alt[4] != null ? ", " + alt[4] + " signal days" : "";
        if (chooseAlt) {
          if (stats && (numericPF(stats[1]) !== aPF || label !== altLabel)) {
            exitNote = "PF " + fmtPF(alt[1]) + " with " + name + days + " n" + alt[0] + " · " + fmtPF(stats[1]) + " default exit";
          }
          stats = [alt[0], alt[1], altLabel.charAt(0) === "I" ? "I" : altLabel.charAt(0), alt[2], alt[3]];
          label = altLabel;
        } else {
          exitNote = "PF " + fmtPF(stats[1]) + " default exit n" + stats[0] + " · " + fmtPF(alt[1]) + " with " + name + days;
        }
        exitDetail = "Card exit: " + name + (implied ? " (coiling email header)" : "") +
          " · n" + alt[0] + " · PF " + fmtPF(alt[1]) + " · IS PF " + fmtPF(alt[2]) + " · OOS PF " + fmtPF(alt[3]) +
          (limited ? " · limited independent signal days" : "");
      } else if (Object.keys(exitTable).length && ((coil && rule !== "UNKNOWN") ||
                 c.exit || c.exit_rule || c.exit_guidance || c.exit_plan)) {
        exitNote = (stats ? "PF " + fmtPF(stats[1]) + " default exit n" + stats[0] + " · " : "") + "no stats for card exit";
        if (label !== "LOSER") label = "INCONCLUSIVE";
        exitDetail = "No saved stats match the exit stated on this card";
      }
    } else if (rule === "A") {
      exitUsed = "A";
      if (coil && own(variants, "C") && stats) {
        var comparison = variants["C"];
        if (fmtPF(stats[1]) !== fmtPF(comparison[1])) {
          exitNote = "PF " + fmtPF(stats[1]) + " default exit n" + stats[0] + " · " + fmtPF(comparison[1]) + " with half@2R" +
            (comparison[4] != null ? ", " + comparison[4] + " signal days" : "");
        }
      }
      exitDetail = "Card exit: default";
    }
    var labels = [].concat((section && section.labels) || [], Array.isArray(c.labels) ? c.labels : []);
    var research = c.research_only === true || labels.some(function (l) {
      return /^research(?:[\s-]*only)?$/i.test(String(l).trim());
    }) || researchSource(key) ||
      /\bresearch[\s-]*only\b|\bresearch paper log\b/i.test(text);
    if (!research && related) research = related.research_only === true || researchSource(normalize(related.source || via(related.raw)));
    if (sid === "ab") research = true;

    var stageText = String(c.stage || "");
    var sm = stageText.match(/(?:Stage\s*|S)?([1-4])/i);
    var nstage = sm ? Number(sm[1]) : 0;
    var conflict = String(c.alignment || "").toUpperCase() === "CONFLICT" || c.aligned === false ||
      (nstage === 4 && side === "CALL") || (nstage === 2 && side === "PUT");
    var size = label === "LOSER" || research ? "paper only" : conflict ? 90 : label === "EDGE" ? 360 : 180;
    var sizeText = size === "paper only" ? "paper only" : "$" + size;
    var parts = [label];
    if (exitNote && stats) {
      parts.push(exitNote);
    } else if (stats) {
      var pf = stats[1], n = stats[0];
      var metrics = [];
      if (pf === "inf") metrics.push("PF ∞");
      else if (typeof pf === "number" && isFinite(pf)) metrics.push("PF " + pf.toFixed(2));
      if (typeof n === "number" && isFinite(n)) metrics.push("n" + n);
      if (metrics.length) parts.push(metrics.join(" "));
    }
    var detail = [key ? "Stats: " + key : "No outcome stats for this source"];
    if (exitNote && !stats) parts.push(exitNote);
    function show(v) { return v === "inf" ? "∞" : typeof v === "number" ? v.toFixed(2) : "n/a"; }
    if (stats && (stats[3] != null || stats[4] != null)) detail.push("IS PF " + show(stats[3]) + " · OOS PF " + show(stats[4]));
    if (stats && !statsUsesFeed(feed)) detail.push("Existing Edge Leaderboard");
    if (exitDetail) detail.push(exitDetail);
    parts.push("Size " + sizeText);
    return { key: key, label: label, size: size, sizeText: sizeText, exit: exitUsed, text: parts.join(" · "), title: detail.join(" · ") };
  }
  function statsUsesFeed(feed) { return !!(feed && feed.edge_stats && typeof feed.edge_stats === "object"); }
  function researchSource(key) {
    return ["swingflow", "ab", "luk", "luk_intraday", "luk_scans", "pattern_scan|PUT"].indexOf(key) >= 0;
  }

  function fromText(feed, value, kind) {
    var text = String(value || "");
    var m = text.match(/^(?:NEW|DROPPED)\s*·\s*(.*)$/);
    var body = m ? m[1] : text;
    body = body.replace(/^(?:A\+|A-|A|B\+|B|C|WATCH)\s+(?=[A-Z^$])/i, function (prefix) {
      return /^(?:A\+|A|B|C|WATCH)\s+[A-Z][A-Z0-9.=-]*\s+(?:CALL|PUT)\b/i.test(body) ? "" : prefix;
    });
    var tm = body.match(/^([A-Z^$][A-Z0-9.=/-]*)\b/i);
    var side = /\bPUTS?\b/i.test(body) ? "PUT" : /\bCALLS?\b/i.test(body) ? "CALL" :
      /\b\d+(?:\.\d+)?P\b/.test(body) ? "PUT" : /\b\d+(?:\.\d+)?C\b/.test(body) ? "CALL" : "";
    var st = body.match(/\b(?:Stage\s*|S)([1-4])\b/i);
    var contract = body.match(/\b\d+(?:\.\d+)?[CP]\s+\d{4}-\d{2}-\d{2}/);
    var c = { ticker: tm ? tm[1].toUpperCase() : "", side: side, stage: st ? "Stage " + st[1] : "",
      alignment: /\bCONFLICT\b/i.test(body) ? "CONFLICT" : "", source: via(body), text: body,
      contract: contract ? contract[0] : "" };
    if (!c.stage && !c.alignment) {
      var rel = matched(feed, c);
      if (rel) { c.stage = rel.stage; c.alignment = rel.alignment; }
    }
    return resolve(feed, c, { id: kind, labels: [] });
  }

  var api = { resolve: resolve, fromText: fromText, normalize: normalize };
  globalThis.DashboardEdge = api;
})();
