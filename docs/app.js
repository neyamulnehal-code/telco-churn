(function () {
  "use strict";
  var S = window.SITE || {};
  var missing = [];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function $(id) { return document.getElementById(id); }
  function num(n, d) { return Number(n).toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function tidy(s) { return String(s).replace(/^\d+\)\s*/, ""); }
  function internet(s) { return s === "No" ? "No internet" : String(s); }
  function fail(file, e) {
    missing.push(file + " (" + (e && e.message ? e.message : e) + ")");
    var box = $("err");
    box.hidden = false;
    box.textContent = "Could not load: " + missing.join("; ") + ". Copy the notebook output files into docs/data and open the page through a web server.";
  }
  function text(file) {
    return fetch("data/" + file).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).catch(function (e) { fail(file, e); return null; });
  }
  function csv(file) {
    return text(file).then(function (t) {
      if (t == null) return null;
      return Papa.parse(t, { header: true, dynamicTyping: true, skipEmptyLines: true }).data;
    });
  }

  // header links
  (function () {
    var links = $("links");
    if (S.name) $("brand").textContent = S.name + ", data analysis project";
    [["Notebook", S.notebook], ["GitHub", S.github]].forEach(function (p) {
      if (!p[1]) return;
      var a = el("a", "", p[0]); a.href = p[1]; links.append(a);
    });
  })();

  Promise.all([
    text("findings_1.txt"), csv("site_churn_customers.csv"), csv("site_churn_by_contract.csv"),
    csv("site_churn_by_tenure.csv"), csv("site_top_segments.csv")
  ]).then(function (r) {
    var findings = r[0], cust = r[1], byContract = r[2], byTenure = r[3], segs = r[4];

    var lines = findings ? findings.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean) : [];
    var numbered = lines.filter(function (l) { return /^\d+\.\s/.test(l); }).map(function (l) { return l.replace(/^\d+\.\s*/, ""); });
    function tagged(prefix) {
      var l = lines.filter(function (x) { return x.indexOf(prefix) === 0; })[0];
      return l ? l.slice(prefix.length).trim() : "";
    }
    var overall = null;
    if (numbered[0]) { var m = numbered[0].match(/([\d.]+)%/); if (m) overall = parseFloat(m[1]); }
    if (overall == null && cust) overall = cust.reduce(function (a, c) { return a + (c.churn_flag ? 1 : 0); }, 0) / cust.length * 100;

    // hero and call list
    if (cust) {
      var high = cust.filter(function (c) { return String(c.risk_band).indexOf("High") === 0; }).length;
      $("hero-title").textContent = num(high) + " customers are likely to leave.";
      $("hero-text").textContent = "Each has a predicted churn probability above 50%. The eight at the top of this list have the highest scores, so start there.";
      var top = cust.slice().sort(function (a, b) { return b.churn_prob - a.churn_prob; }).slice(0, 8);
      var tb = $("calllist");
      top.forEach(function (c) {
        var tr = el("tr");
        var th = el("th", "", String(c.customerID)); th.scope = "row"; tr.append(th);
        tr.append(el("td", "", c.Contract), el("td", "", internet(c.InternetService)));
        tr.append(el("td", "r", num(c.tenure) + " mo"), el("td", "r", num(c.MonthlyCharges, 2)));
        var td = el("td"), cell = el("div", "cell"), track = el("div", "tr"), fill = el("i");
        fill.style.width = Math.min(100, c.churn_prob * 100) + "%";
        track.append(fill);
        cell.append(track, el("b", "", Math.round(c.churn_prob * 100) + "%"));
        td.append(cell); tr.append(td); tb.append(tr);
      });

      // risk split
      var bands = [["Low", "var(--lo)"], ["Medium", "var(--mid)"], ["High", "var(--hot)"]];
      var strip = $("risk-strip"), legend = $("risk-legend");
      bands.forEach(function (b) {
        var rows = cust.filter(function (c) { return String(c.risk_band).indexOf(b[0]) === 0; });
        var label = rows.length ? String(rows[0].risk_band) : b[0];
        var seg = el("i"); seg.style.flex = Math.max(rows.length, 1) + " 1 0"; seg.style.background = b[1];
        strip.append(seg);
        var s = el("span"), sw = el("em"); sw.style.background = b[1];
        var t = el("span", "", " " + num(rows.length) + " customers, " + (rows.length / cust.length * 100).toFixed(1) + "%");
        var strong = el("strong", "", label);
        s.append(sw, strong, t); legend.append(s);
      });
    }

    // contract and tenure bars
    if (byContract && byTenure) {
      var all = byContract.concat(byTenure).map(function (x) { return x.churn_pct; });
      var max = Math.ceil(Math.max.apply(null, all.concat([overall || 0])) / 10) * 10;
      var draw = function (box, rows, key) {
        var hi = 0; rows.forEach(function (x, i) { if (x.churn_pct > rows[hi].churn_pct) hi = i; });
        rows.forEach(function (x, i) {
          var row = el("div", "brow");
          row.append(el("div", "blabel", tidy(x[key])));
          var track = el("div", "btrack"), fill = el("div", "bfill" + (i === hi ? " hi" : ""));
          fill.style.width = (x.churn_pct / max * 100) + "%"; track.append(fill);
          if (overall != null) { var ref = el("div", "bref"); ref.style.left = (overall / max * 100) + "%"; track.append(ref); }
          row.append(track, el("div", "bval", Number(x.churn_pct).toFixed(1)));
          box.append(row);
        });
      };
      draw($("bars-contract"), byContract, "Contract");
      draw($("bars-tenure"), byTenure, "tenure_band");
      $("bars-note").textContent = (overall != null ? "The dashed line marks " + overall.toFixed(1) + "%, the churn rate across all customers. " : "") + "Both charts use the same 0 to " + max + "% scale.";
    }
    $("sep-text").textContent = [numbered[1], numbered[2]].filter(Boolean).join(" ");

    // revenue table
    if (segs) {
      var maxLost = Math.max.apply(null, segs.slice(0, 8).map(function (s) { return s.monthly_revenue_lost; }));
      var sb = $("segments");
      segs.slice(0, 8).forEach(function (s) {
        var tr = el("tr");
        tr.append(el("td", "", s.Contract), el("td", "", internet(s.InternetService)), el("td", "", tidy(s.tenure_band)));
        tr.append(el("td", "r", num(s.customers)));
        tr.append(el("td", "r" + (s.churn_pct > 40 ? " hot" : ""), Number(s.churn_pct).toFixed(1)));
        var td = el("td"); td.style.paddingLeft = "16px";
        var cell = el("div", "cell money"), track = el("div", "tr"), fill = el("i");
        fill.style.width = (s.monthly_revenue_lost / maxLost * 100) + "%"; track.append(fill);
        cell.append(track, el("b", "", num(s.monthly_revenue_lost)));
        td.append(cell); tr.append(td); sb.append(tr);
      });
    }
    $("rev-text").textContent = [numbered[0], numbered[3]].filter(Boolean).join(" ");
    $("model-text").textContent = numbered[4] || "";
    var rec = tagged("Recommendation:").replace("the segment from point 4", "the largest-loss segment");
    $("rec-text").textContent = rec ? rec.charAt(0).toUpperCase() + rec.slice(1) : "";
    $("limit-text").textContent = tagged("Limit:") ? "Limit: " + tagged("Limit:") : "";
    if (!rec) $("rec-text").textContent = "See the notebook for the recommendation.";
  });

  // live scorer
  (function () {
    var box = $("scorer");
    if (!S.api) {
      box.append(el("p", "small", "The API address is not set yet. Deploy the api folder (see the README), then set api in config.js."));
      return;
    }
    var base = S.api.replace(/\/$/, "");
    var note = el("p", "small", "Contacting the API. A free server that has been idle can take up to a minute to wake up.");
    box.append(note);
    fetch(base + "/options").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (opt) {
      note.textContent = "The model uses these fields; every other customer field is set to a typical value.";
      var form = el("form", "form"), inputs = {};
      opt.key_cat.forEach(function (k) {
        var lab = el("label", "", k.replace(/([a-z])([A-Z])/g, "$1 $2")), sel = el("select");
        opt.cat_options[k].forEach(function (v) { var o = el("option", "", v); o.value = v; if (v === opt.defaults[k]) o.selected = true; sel.append(o); });
        lab.append(sel); form.append(lab); inputs[k] = sel;
      });
      opt.key_num.forEach(function (k) {
        var lab = el("label", "", k.replace(/([a-z])([A-Z])/g, "$1 $2")), inp = el("input");
        inp.type = "number"; inp.step = "any"; inp.min = "0"; inp.value = Math.round(opt.defaults[k] * 100) / 100;
        lab.append(inp); form.append(lab); inputs[k] = inp;
      });
      var btn = el("button", "go", "Score this customer"); btn.type = "submit";
      var out = el("div", "result");
      form.addEventListener("submit", function (ev) {
        ev.preventDefault(); btn.disabled = true;
        out.replaceChildren(el("p", "small", "Scoring..."));
        var features = {}; Object.keys(inputs).forEach(function (k) { features[k] = inputs[k].value; });
        fetch(base + "/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ features: features }) })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
          .then(function (r) {
            var pct = Math.round(r.churn_probability * 100), meter = el("div", "meter"), fill = el("i", String(r.risk_band).indexOf("High") === 0 ? "hi" : "");
            fill.style.width = pct + "%"; meter.append(fill);
            out.replaceChildren(el("div", "pct", pct + "% churn probability"), meter, el("p", "small", r.risk_band + " risk. Trained on a public sample of fictional customers, so this is a demo, not advice."));
          })
          .catch(function (e) { out.replaceChildren(el("p", "small", "Could not score: " + e.message)); })
          .then(function () { btn.disabled = false; });
      });
      box.append(form, btn, out);
    }).catch(function () { note.textContent = "The API did not answer. It may be asleep, or the address in config.js may be wrong."; });
  })();
})();
