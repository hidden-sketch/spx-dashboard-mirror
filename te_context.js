(function (g) {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  var ok = function (v) { return typeof v === "number" && isFinite(v); };
  function num(v) { return ok(v) ? v.toLocaleString("en-US", {maximumFractionDigits: 2}) : "—"; }
  function money(v) {
    if (!ok(v)) return "—";
    var a = Math.abs(v), sign = v < 0 ? "-" : "";
    return sign + (a >= 1e9 ? "$" + (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? "$" + (a / 1e6).toFixed(2) + "M" : a >= 1e3 ? "$" + (a / 1e3).toFixed(1) + "K" : "$" + a.toFixed(0));
  }
  function time(v) {
    if (!v) return "—";
    var d = new Date(v);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-GB", {timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}) + " IST";
  }
  function ctx(d) { return d && d.tradeecho_context && d.tradeecho_context.enabled ? d.tradeecho_context : null; }
  function feed(d, id) { var c = ctx(d); return c && c.feeds ? c.feeds[id] || null : null; }
  function val(d, id) { var f = feed(d, id); return f && f.value ? f.value : null; }
  function status(f) {
    if (!f) return '<div class="meta">Waiting for the first scheduled update.</div>';
    var h = "";
    if (f.status === "error") h += '<div class="meta te-ctx-warn">' + esc(f.error === "cme_agreement_required" ? "CME market data agreement required in Trade Echo. Retrying hourly." : "Update failed: " + f.error) + (f.value ? " · showing previous value" : "") + "</div>";
    if (f.status === "skipped") h += '<div class="meta te-ctx-warn">Skipped: ' + esc(f.skip_reason || "credit limit") + "</div>";
    if (f.updated_utc) h += '<div class="meta">Fetched ' + esc(time(f.updated_utc)) + (f.value && f.value.stale ? " · Trade Echo marked this data stale" : "") + "</div>";
    return h;
  }
  function dist(level, price) {
    if (!ok(level) || !ok(price) || !price) return "";
    var p = (level - price) / price * 100;
    return " (" + (p > 0 ? "+" : "") + p.toFixed(2) + "%)";
  }
  function levels(d, sym) {
    if (sym === "SPX" || sym === "NDX") return val(d, "dealer_" + sym);
    if (sym === "SPY" || sym === "QQQ") return val(d, "key_" + sym);
    return null;
  }
  function levelText(d, sym) {
    var v = levels(d, sym);
    if (!v) return "";
    var x = d.symbols && d.symbols[sym];
    var price = x && ok(x.price) ? x.price : v.spot;
    var parts = [];
    [["Gamma flip", v.gamma_flip], [v.walls_derived ? "Call wall (derived)" : "Call wall", v.call_wall], [v.walls_derived ? "Put wall (derived)" : "Put wall", v.put_wall]].forEach(function (p) {
      if (ok(p[1])) parts.push(esc(p[0]) + " " + num(p[1]) + dist(p[1], price));
    });
    if ((sym === "SPY" || sym === "QQQ") && Array.isArray(v.levels)) {
      var primary = ["flip", "call_wall", "put_wall"];
      var extra = v.levels.slice().sort(function (a, b) { return Math.abs(a.price - (price || a.price)) - Math.abs(b.price - (price || b.price)); });
      extra.filter(function (l) { return !(l.types || []).some(function (t) { return primary.indexOf(t) >= 0; }); }).slice(0, 2).forEach(function (l) {
        parts.push(esc((l.labels || []).join(" / ")) + " " + num(l.price) + dist(l.price, price));
      });
    }
    return parts.length ? parts.join(" · ") : "";
  }
  function compact(d, sym) {
    if (!ctx(d)) return "";
    var t = levelText(d, sym);
    return t ? '<div class="te-live"><b>TE key levels</b> <span class="muted">(research):</span> ' + t + "</div>" : "";
  }
  function gex(d) {
    var c = ctx(d);
    if (!c) return "";
    var h = '<div class="te-ctx-gex"><b>Live TE GEX</b> <span class="muted">research / context only · hourly from 10:00 ET</span><div class="te-ctx-grid">';
    ["SPX", "NDX"].forEach(function (s) {
      var f = feed(d, "dealer_" + s), v = f && f.value;
      h += '<div class="te-ctx-box"><b>' + s + "</b>";
      if (v) {
        h += '<div>Gamma flip ' + num(v.gamma_flip) + "</div><div>Call wall " + num(v.call_wall) + " · Put wall " + num(v.put_wall) +
          (v.walls_derived ? ' <span class="muted">(derived from dealer levels around spot)</span>' : "") + "</div>" +
          "<div>Net GEX " + num(v.net_gex) + ' <span class="muted">(' + esc(v.net_gex_basis || "") + ")</span></div>" +
          (ok(v.gex_rating) ? "<div>GEX rating " + num(v.gex_rating) + "</div>" : "");
      }
      h += status(f) + "</div>";
    });
    return h + "</div></div>";
  }
  function futures(d) {
    var f = feed(d, "futures"), v = f && f.value;
    if (!v || !v.rows || !v.rows.length) return "";
    return v.rows.map(function (r) {
      return '<b>' + esc(r.root) + "</b> " + num(r.last) + (ok(r.change) ? ' <span class="' + (r.change > 0 ? "up" : "down") + '">' + (r.change > 0 ? "+" : "") + num(r.change) +
        (ok(r.change_pct) ? " (" + (r.change_pct > 0 ? "+" : "") + r.change_pct.toFixed(2) + "%)" : "") + "</span>" : "") +
        (r.fidelity && r.fidelity !== "live" ? ' <span class="te-ctx-warn">[' + esc(r.fidelity) + "]</span>" : "");
    }).join(" · ");
  }
  function recent(r, now) {
    var t = Date.parse(r.time_utc || "");
    return isFinite(t) && now - t <= 15 * 60000 && t - now <= 60000;
  }
  function headline(r, now) {
    var fresh = recent(r, now);
    var title = r.url && /^https:\/\//i.test(r.url) ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.title) + "</a>" : esc(r.title);
    return '<li class="' + (fresh ? "te-ctx-new" : "") + '">' + (fresh ? '<b class="te-ctx-badge">NEW · last 15 min</b> ' : "") + title +
      ' <span class="muted">' + esc(time(r.time_utc)) + (r.tickers && r.tickers.length ? " · " + esc(r.tickers.join(", ")) : "") + "</span></li>";
  }
  function table(head, rows) {
    return '<div class="te-ctx-scroll"><table><thead><tr>' + head.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>";
  }
  function tr(cells) { return "<tr>" + cells.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }
  function box(title, body) { return '<div class="te-ctx-box"><h4>' + esc(title) + "</h4>" + body + "</div>"; }

  function compactFooter(d, now) {
    var c = ctx(d);
    if (!c) return "";
    var parts = [];
    var f = futures(d);
    if (d.mode === "premarket" && f) parts.push("<b>ES/NQ premarket:</b> " + f);
    var dark = ["SPY", "QQQ"].map(function (s) {
      var v = val(d, "dark_" + s);
      return v && v.levels && v.levels.length ? "<b>" + s + "</b> " + num(v.levels[0].price) + " (" + num(v.levels[0].size) + " sh)" : "";
    }).filter(Boolean);
    if (dark.length) parts.push("<b>Top dark pool:</b> " + dark.join(" · "));
    var a = val(d, "spx_0dte");
    if (a && a.rows && a.rows.length) {
      var r = a.rows[0];
      parts.push("<b>SPX 0DTE:</b> " + num(r.strike) + esc(r.side) + " " + money(r.premium) + " · " + esc(time(r.time_utc)));
    }
    var n = val(d, "news");
    if (n && n.rows && n.rows.length) {
      var count = n.rows.filter(function (x) { return recent(x, now || Date.now()); }).length;
      parts.push('<b class="' + (count ? "te-ctx-badge" : "") + '">News:</b> ' + esc(n.rows[0].title) + (count ? " (" + count + " in last 15 min)" : ""));
    }
    return parts.length ? '<div class="te-ctx-compact">' + parts.join(" &nbsp;|&nbsp; ") + ' <span class="muted">· Trade Echo research/context only</span></div>' : "";
  }

  function panel(d, now) {
    var c = ctx(d);
    if (!c) return "";
    now = now || Date.now();
    var h = '<div class="te-ctx-title"><b>Trade Echo context</b> <span class="badge">Research / context only</span> <span class="muted">no alerts · no effect on grades</span></div>';
    if (c.sample) h += '<div class="te-ctx-warn">' + esc(c.note || "Saved sample data") + "</div>";
    if (c.credits) h += '<div class="meta">Cloudflare credits, this hour: ' + num(c.credits.combined) + " (lean " + num(c.credits.lean) + " + context " + num(c.credits.context) + ") · context limit " + num(c.hour_cap) + "</div>";
    if (c.day) h += '<div class="meta">Session ' + esc(c.day) + "</div>";
    h += gex(d) + '<div class="te-ctx-grid">';

    var f = feed(d, "spx_0dte"), v = f && f.value, b = "";
    if (v) b += v.rows.length ? table(["Strike", "C/P", "Premium", "Size", "Time"], v.rows.map(function (r) { return tr([num(r.strike), r.side, money(r.premium), num(r.size), time(r.time_utc)]); })) : '<div class="meta">No SPX 0DTE alerts returned.</div>';
    if (v) b += '<div class="meta">' + esc(v.note || "") + (v.truncated ? " · latest 50 of possibly more" : "") + "</div>";
    h += box("SPX 0DTE alerts · every 15 min", b + status(f));

    b = "";
    ["SPY", "QQQ"].forEach(function (s) {
      var ff = feed(d, "dark_" + s), vv = ff && ff.value;
      b += "<div><b>" + s + "</b></div>";
      if (vv) b += vv.levels.length ? table(["Price", "Shares", "Notional", "Prints"], vv.levels.map(function (r) { return tr([num(r.price), num(r.size), money(r.notional), num(r.prints)]); })) : '<div class="meta">No regular-session dark pool prints returned.</div>';
      b += status(ff);
    });
    h += box("Dark pool top levels · every 30 min", b);

    b = "";
    ["SPY", "QQQ"].forEach(function (s) {
      var ff = feed(d, "key_" + s), vv = ff && ff.value;
      b += "<div><b>" + s + "</b></div>";
      if (vv) {
        var x = d.symbols && d.symbols[s], price = x && ok(x.price) ? x.price : vv.spot;
        b += vv.levels.length ? table(["Level", "Price", "Distance"], vv.levels.map(function (r) { return tr([r.labels.join(" / "), num(r.price), dist(r.price, price).replace(/[()]/g, "") || "—"]); })) : '<div class="meta">No key levels returned.</div>';
      }
      b += status(ff);
    });
    h += box("Morning key levels · once daily", b);

    f = feed(d, "futures");
    var ft = futures(d);
    h += box("ES / NQ futures · premarket every 15 min", (ft ? "<div>" + ft + "</div><div class=\"meta\">Change vs prior settlement</div>" : "") + status(f));

    f = feed(d, "news"); v = f && f.value;
    b = v ? (v.rows.length ? '<ul class="te-ctx-news">' + v.rows.map(function (r) { return headline(r, now); }).join("") + "</ul>" : '<div class="meta">No headlines returned.</div>') : "";
    h += '<div class="te-ctx-box te-ctx-wide"><h4>Breaking news · every 15 min</h4>' + b + status(f) + "</div>";
    return h + "</div>";
  }
  g.DashboardTEContext = {compact: compact, compactFooter: compactFooter, gex: gex, panel: panel, levelText: levelText};
})(typeof globalThis !== "undefined" ? globalThis : this);
