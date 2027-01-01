/* Compact research-only Ripster Clouds context. Uses saved dashboard data only. */
(function (root) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function valid(v) { return v !== null && v !== undefined && v !== "" && isFinite(Number(v)); }
  function n(v) { return valid(v) ? String(Math.round(Number(v) * 100) / 100) : "n/a"; }
  function sg(v) { return valid(v) ? (Number(v) > 0 ? "+" : "") + Number(v).toFixed(1) : "n/a"; }
  function time(v) {
    if (!v) return "time n/a";
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
      var utc = new Date(s + "Z");
      var local = new Date(utc.toLocaleString("en-US", { timeZone: "America/New_York" }));
      var base = new Date(utc.toLocaleString("en-US", { timeZone: "UTC" }));
      utc = new Date(utc.getTime() - (local.getTime() - base.getTime()));
      s = utc.toISOString();
    }
    var d = new Date(s);
    if (isNaN(d.getTime())) return String(v);
    return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(d) + " IST";
  }
  var SYMS = ["SPY", "QQQ", "SPX"];
  var CLOUDS = [["m10_512", "10m 5/12"], ["m10_3450", "10m 34/50"], ["h1_3450", "1H 34/50"], ["d2021", "Daily 20/21"], ["d5055", "Daily 50/55"]];

  function fallback(d) {
    var src = (d && d.gex_nodes) || {};
    var gex = {};
    SYMS.forEach(function (s) {
      var g = (src.symbols || {})[s];
      if (!g) { gex[s] = {}; return; }
      var top = Object.keys(g.nodes || {}).map(function (k) {
        var v = g.nodes[k] || {};
        return { strike: Number(k), abs: Math.abs(Number(v.abs) || 0), net: v.net };
      }).sort(function (a, b) { return b.abs - a.abs; }).slice(0, 3);
      gex[s] = { spot: g.spot, call_wall: g.call_wall, put_wall: g.put_wall, flip: g.flip, regime: g.regime,
        expiry: g.expiry, top: top, asof: src.built_et, source: "Saved GEX nodes" };
    });
    return { gex: gex, mtf: {}, breadth: {}, limits: "Saved breadth universe is limited to the intraday list, not all NYSE/Nasdaq stocks. Live minute-by-minute and extended-hours cloud scans and linked chart grids are not available." };
  }

  function level(label, v, spot) {
    var dist = "";
    if (valid(v) && valid(spot) && Number(spot) > 0) {
      var p = (Number(v) - Number(spot)) / Number(spot) * 100;
      dist = ' <small>' + (p >= 0 ? "+" : "") + p.toFixed(2) + "%</small>";
    }
    return '<div><span>' + esc(label) + '</span><b>' + esc(n(v)) + dist + "</b></div>";
  }

  function spark(hist, series, name) {
    if (!hist || !hist.length) return "";
    var vals = [];
    hist.forEach(function (h) { series.forEach(function (s) { if (valid(h[s[0]])) vals.push(Number(h[s[0]])); }); });
    if (!hist.length || hist.length < 2 || !vals.length) return '<div class="meta">Trend line appears after two saved runs.</div>';
    var bound = Math.max.apply(null, vals.map(Math.abs).concat([1]));
    if (series[0][0] !== "ad") bound = 100;
    function y(v) { return 25 - Number(v) / bound * 21; }
    var out = '<svg class="rc-spark" viewBox="0 0 240 50" role="img" aria-label="' + esc(name) + '"><title>' +
      esc(hist.map(function (h) { return h.ist + ": " + series.map(function (s) { return s[1] + " " + sg(h[s[0]]); }).join(", "); }).join("; ")) +
      '</title><line x1="2" y1="25" x2="238" y2="25" stroke="#475569" stroke-dasharray="3 3"/>';
    series.forEach(function (s) {
      var pts = [], seg = [];
      hist.forEach(function (h, i) {
        if (valid(h[s[0]])) {
          var x = 3 + i * 234 / (hist.length - 1);
          var p = x.toFixed(1) + "," + y(h[s[0]]).toFixed(1);
          seg.push(p);
          pts.push('<circle cx="' + x.toFixed(1) + '" cy="' + y(h[s[0]]).toFixed(1) + '" r="2" fill="' + s[2] + '"/>');
        } else if (seg.length) {
          out += '<polyline points="' + seg.join(" ") + '" fill="none" stroke="' + s[2] + '" stroke-width="2"/>';
          seg = [];
        }
      });
      if (seg.length) out += '<polyline points="' + seg.join(" ") + '" fill="none" stroke="' + s[2] + '" stroke-width="2"/>';
      out += pts.join("");
    });
    return out + "</svg>";
  }

  function range(b, k) {
    var r = (b.ranges || {})[k] || {};
    return '<span class="meta">H ' + esc(sg(r.high)) + " / L " + esc(sg(r.low)) + "</span>";
  }

  function watchHTML(w) {
    var h = '<h4>Ripster Premarket Watchlist <span class="badge research">Research · INCONCLUSIVE · paper only</span></h4>';
    if (!w || !w.available) {
      h += '<div class="rc-box meta">' + esc((w && w.note) || "Ripster premarket watchlist and Day 2/3 lists appear after the 08:30 ET (7:00 PM IST) premarket run.") + "</div>";
    } else {
      h += '<div class="meta">Session ' + esc(w.session || "") + " · built " + esc(w.built_ist || "") +
        (w.daily_through ? " · daily bars through " + esc(w.daily_through) : "") + "</div>";
      var wl = w.watchlist || [];
      if (!wl.length) h += '<div class="rc-box meta">No watchlist names today.</div>';
      else {
        h += '<div class="rc-grid">' + wl.map(function (x) {
          return '<div class="rc-box"><div class="rc-title"><b>' + esc(x.ticker) + "</b><span>" + esc(x.source || "") + "</span>" +
            (x.day ? '<span class="rc-state inside">Day ' + esc(x.day) + "</span>" : "") + "</div>" +
            (x.plan ? '<div class="rc-kv"><span>Plan</span><span>' + esc(x.plan) + "</span></div>" : "") +
            (x.note && x.note !== x.plan ? '<div class="meta">' + esc(x.note) + "</div>" : "") +
            (x.clouds ? '<div class="meta">' + esc(x.clouds) + "</div>" : "") +
            (valid(x.premarket_gap_pct) ? '<div class="meta">Premarket gap ' + esc(sg(x.premarket_gap_pct)) + "%</div>" : "") + "</div>";
        }).join("") + "</div>";
      }
      h += '<h4>Day 2 / Day 3 continuation <span class="badge research">Research · INCONCLUSIVE · paper only</span></h4>';
      var d2 = w.day2 || [];
      if (!d2.length) h += '<div class="rc-box meta">No Day-1 runners (|move| ≥ 4%, RVol ≥ 1.5, close near the high/low, wide range) from the last two sessions.</div>';
      else {
        if (w.day2_total > d2.length) h += '<div class="meta">Showing ' + d2.length + " of " + esc(w.day2_total) + " candidates.</div>";
        h += '<div class="rc-grid">' + d2.map(function (r) {
          var c = r.continuation || {}, o = r.opposite || {}, t = r.tenet;
          return '<div class="rc-box"><div class="rc-title"><b>' + esc(r.ticker) + "</b><span>Day " + esc(r.day) + " · Day 1 " +
            esc(r.day1_side) + " " + esc(sg(r.day1_chg_pct)) + "% · RVol " + esc(n(r.day1_rvol)) + "</span></div>" +
            '<div class="rc-kv"><span>' + esc(String(c.side || "").toUpperCase()) + " trigger</span><b>" + esc(n(c.trigger)) + "</b></div>" +
            '<div class="rc-kv"><span>Stop (Day-1 mid)</span><b>' + esc(n(c.stop)) + "</b></div>" +
            '<div class="meta">' + esc(c.text || "") + "</div>" +
            '<div class="meta">' + esc(o.text || "") + "</div>" +
            '<div class="rc-kv"><span>Prior H / L / C</span><span>' + esc(n(r.prior_high)) + " / " + esc(n(r.prior_low)) + " / " + esc(n(r.prior_close)) + "</span></div>" +
            '<div class="meta">' + esc(r.clouds || "") + " · psych " + esc(n(r.psych)) + "</div>" +
            (t ? '<div class="meta">Tenet Rip list: long over ' + esc(n(t.resistance)) + " · short under " + esc(n(t.support)) +
              (t.note ? " · " + esc(t.note) : "") + "</div>" : "") +
            (valid(r.premarket_gap_pct) ? '<div class="meta">Premarket gap ' + esc(sg(r.premarket_gap_pct)) + "%</div>" : "") +
            "</div>";
        }).join("") + "</div>";
      }
    }
    var fw = (w && w.forward) || {};
    var rows = fw.rows || [];
    if (rows.length && fw.logged) {
      h += '<div class="meta">Forward test (daily-bar proxy): ' + rows.map(function (x) {
        return esc(String(x.setup).replace(/_/g, " ")) + " n=" + esc(x.n) + " PF " + esc(n(x.pf)) + " avg R " + esc(n(x.avg_r)) +
          " · ≥2R " + esc(n(x.p2r)) + "% · ≥3R " + esc(n(x.p3r)) + "% · " + esc(x.verdict);
      }).join(" | ") + "</div>";
    }
    if (w && w.backtest) h += '<div class="meta">' + esc(w.backtest) + "</div>";
    if (w && (w.rules || []).length) {
      h += '<details class="rc-more"><summary>Rip Day 2/3 rules</summary>' + w.rules.map(function (x) { return '<div class="meta">' + esc(x) + "</div>"; }).join("") + "</details>";
    }
    return h;
  }

  function render(sec, d) {
    var p = sec && sec.ripster ? sec.ripster : fallback(d || {});
    var h = '<div class="rc-panel"><h4>Index clouds &amp; golden rule</h4><div class="rc-grid">';
    SYMS.forEach(function (s) {
      var m = (p.mtf || {})[s] || {};
      var cl = m.clouds || {};
      var g = (cl.m10_3450 || {}).state;
      var cls = g === "bull" ? "bull" : g === "bear" ? "bear" : "inside";
      h += '<div class="rc-box"><div class="rc-title"><b>' + s + "</b> <span>" + (m.price != null ? esc(n(m.price)) : "") +
        '</span><span class="rc-state ' + cls + '">' + esc(m.golden || "Golden rule n/a") + "</span></div>";
      CLOUDS.forEach(function (c) {
        var v = cl[c[0]];
        h += '<div class="rc-kv"><span>' + c[1] + "</span>" +
          (v ? '<span class="rc-cloud"><small>' + esc(n(v.lo)) + "–" + esc(n(v.hi)) + '</small> <span class="rc-state ' +
            esc(["bull", "bear", "inside"].indexOf(v.state) >= 0 ? v.state : "inside") + '">' + esc(v.state) + "</span></span>" :
            '<span class="meta">n/a</span>') + "</div>";
      });
      h += '<div class="meta">' + (m.asof ? "Closed 10m bar · " + esc(time(m.asof)) : "Waiting for saved MTF cloud data.") + "</div></div>";
    });
    h += '</div><div class="meta">Golden rule: above 10m 34/50 → longs only; below → shorts only; inside → wait.</div>';

    h += watchHTML(p.watch);

    h += '<h4>GEX walls</h4><div data-te-gex></div><div class="rc-grid">';
    SYMS.forEach(function (s) {
      var g = (p.gex || {})[s] || {};
      h += '<div class="rc-box"><div class="rc-title"><b>' + s + "</b><span>" + (g.spot != null ? "GEX spot " + esc(n(g.spot)) : "") + "</span></div>";
      if (g.call_wall == null && g.put_wall == null && g.flip == null) {
        h += '<div class="meta">No saved GEX data.</div></div>';
        return;
      }
      h += '<div class="rc-gex">' + level("Call wall", g.call_wall, g.spot) + level("Put wall", g.put_wall, g.spot) +
        level("Zero-gamma / flip", g.flip, g.spot) + "</div>";
      h += '<div class="rc-kv"><span>Top gamma strikes</span><span>' +
        ((g.top || []).length ? g.top.map(function (t) { return esc(n(t.strike)); }).join(" · ") : "n/a") + "</span></div>";
      if (g.top_asof) h += '<div class="meta">Top strikes as of ' + esc(time(g.top_asof)) + "</div>";
      h += '<div class="meta">' + esc(String(g.regime || "regime n/a").replace(/_/g, " ")) +
        (g.expiry ? " · exp " + esc(g.expiry) : "") + "<br>" + esc(g.source || "Saved GEX") + " · " + esc(time(g.asof)) + "</div></div>";
    });
    h += "</div>";

    var b = p.breadth || {};
    h += '<h4>Cloud breadth</h4>';
    if (b.score == null) {
      h += '<div class="rc-box meta">No saved Ripster breadth yet.</div>';
    } else {
      var hist = b.history || [];
      var pos = Math.max(0, Math.min(100, (Number(b.score) + 100) / 2));
      h += '<div class="rc-grid"><div class="rc-box"><div class="rc-title"><b>Ripster score</b><strong class="rc-score">' + esc(sg(b.score)) +
        '</strong><span>' + esc(b.label || "") + '</span></div><div class="rc-gauge" aria-label="Ripster score from -100 to +100"><i style="left:' + pos.toFixed(1) +
        '%"></i></div><div class="rc-kv meta"><span>−100</span><span>0</span><span>+100</span></div>' + range(b, "score") +
        '<div class="meta">' + esc(time(b.asof)) + " · " + esc(b.universe_n) + " names (intraday universe, not all NYSE/Nasdaq)</div></div>";
      h += '<div class="rc-box"><div class="rc-kv"><span class="rc-c1">R 5/12 ' + esc(sg(b.r512)) + "</span>" + range(b, "r512") + "</div>" +
        '<div class="rc-kv"><span class="rc-c2">R 34/50 ' + esc(sg(b.r3450)) + "</span>" + range(b, "r3450") + "</div>" +
        spark(hist, [["r512", "R 5/12", "#38bdf8"], ["r3450", "R 34/50", "#a78bfa"]], "R 5/12 and R 34/50 trend") +
        '<div class="meta">Net = % bullish − % bearish. 5/12: ' + esc(n(b.bull_512)) + "% bull / " + esc(n(b.bear_512)) +
        "% bear · 34/50: " + esc(n(b.bull_3450)) + "% bull / " + esc(n(b.bear_3450)) + "% bear</div></div>";
      h += '<div class="rc-box"><div class="rc-kv"><b>Ripster A-D trend</b><span>' + esc(sg(b.ad_net)) + " · " + esc(b.ad_trend || "") + "</span></div>" +
        spark(hist, [["ad", "A-D", "#f59e0b"]], "Advance decline trend") +
        '<div class="rc-kv"><b>Adv / Dec</b><span><span class="call">' + esc(b.adv) + '</span> / <span class="put">' + esc(b.dec) + "</span></span></div>" +
        '<div class="meta">A-D = advancers − decliners' + (b.ratio != null ? " · ratio " + esc(n(b.ratio)) : "") +
        ((b.flips || []).length ? "<br>" + esc(b.flips.join(" · ")) : "") + "</div></div></div>";
      if (hist.length > 1) {
        h += '<div class="meta rc-axis"><span>' + esc(hist[0].ist) + "</span><span>" + hist.length + " saved runs</span><span>" + esc(hist[hist.length - 1].ist) + "</span></div>";
        h += '<details class="rc-more"><summary>Breadth history and daily score log</summary>' +
          hist.map(function (x) { return '<div class="meta">' + esc(x.ist) + " · score " + esc(sg(x.score)) + " · R 5/12 " + esc(sg(x.r512)) +
            " · R 34/50 " + esc(sg(x.r3450)) + " · A-D " + esc(sg(x.ad)) + "</div>"; }).join("");
      } else {
        h += '<details class="rc-more"><summary>Daily score log</summary>';
      }
      var daily = b.daily || [];
      h += daily.length ? daily.map(function (x) { return '<div class="meta">Session ' + esc(x.date) + " · last score " + esc(sg(x.score)) +
        " · R 5/12 " + esc(sg(x.r512)) + " · R 34/50 " + esc(sg(x.r3450)) + "</div>"; }).join("") :
        '<div class="meta">No earlier daily scores saved.</div>';
      h += "</details>";
    }
    h += '<details class="rc-more"><summary>Data coverage</summary><div class="meta">' + esc(p.limits || "") + "</div></details></div>";
    return h;
  }

  function flowNote(it, d) {
    var ticker = String(it.ticker || "").toUpperCase();
    if (!ticker || !d) return "";
    var found = [], calls = 0, puts = 0, dated = false;
    (d.extra_sections || []).forEach(function (s) {
      if (!s || ["george", "unusual", "swingflow"].indexOf(s.id) < 0) return;
      (s.items || []).forEach(function (x) {
        if (!x || String(x.ticker || "").toUpperCase() !== ticker) return;
        if (found.indexOf(s.title) < 0) found.push(s.title);
        if (x.side === "CALL") calls++;
        if (x.side === "PUT") puts++;
        dated = true;
      });
    });
    var rs = (d.repeat_sweeps || {}).repeat_sweeps || [];
    var sweeps = rs.filter(function (x) { return x && String(x.ticker || "").toUpperCase() === ticker; }).length;
    if (!dated && !sweeps) return "";
    return "Saved flow confirmation only: " + found.concat(sweeps ? [sweeps + " repeat sweep" + (sweeps > 1 ? "s" : "")] : []).join(", ") +
      (calls || puts ? " · " + calls + " CALL / " + puts + " PUT cards" : "");
  }

  root.DashboardRipster = { render: render, flowNote: flowNote };
})(typeof globalThis !== "undefined" ? globalThis : this);
