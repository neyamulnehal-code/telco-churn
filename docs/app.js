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

  // accent colors the visitor can choose
  var ACCENTS = [["Magenta", "#C81E64", "#B31B5A"], ["Teal", "#0E7C6B", "#0B6153"], ["Violet", "#6B4FC8", "#5A3FB5"], ["Rust", "#C2410C", "#A63608"]];
  (function () {
    var box = $("sws"), btns = [];
    function set(i) {
      var c = ACCENTS[i];
      document.documentElement.style.setProperty("--hot", c[1]);
      document.documentElement.style.setProperty("--hot-text", c[2]);
      btns.forEach(function (b, j) { b.setAttribute("aria-pressed", j === i ? "true" : "false"); });
      try { localStorage.setItem("accent", String(i)); } catch (e) {}
    }
    ACCENTS.forEach(function (c, i) {
      var b = el("button"); b.type = "button"; b.style.background = c[1];
      b.setAttribute("aria-label", c[0] + " accent"); b.addEventListener("click", function () { set(i); });
      btns.push(b); box.append(b);
    });
    var start = 0;
    try { var s = parseInt(localStorage.getItem("accent"), 10); if (s >= 0 && s < ACCENTS.length) start = s; } catch (e) {}
    set(start);
  })();

  function csvq(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
  function download(rows) {
    var head = ["customerID", "Contract", "InternetService", "PaymentMethod", "tenure", "MonthlyCharges", "churn_probability", "risk_band"];
    var lines = [head.join(",")];
    rows.forEach(function (c) {
      lines.push([c.customerID, c.Contract, c.InternetService, c.PaymentMethod, c.tenure, c.MonthlyCharges, c.churn_prob.toFixed(3), c.risk_band].map(csvq).join(","));
    });
    var blob = new Blob([lines.join("\n")], { type: "text/csv" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "call-list.csv";
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  Promise.all([
    text("findings_1.txt"), csv("site_churn_customers.csv"), csv("site_top_segments.csv")
  ]).then(function (r) {
    var findings = r[0], cust = r[1], segs = r[2];

    var lines = findings ? findings.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean) : [];
    var numbered = lines.filter(function (l) { return /^\d+\.\s/.test(l); }).map(function (l) { return l.replace(/^\d+\.\s*/, ""); });
    function tagged(prefix) {
      var l = lines.filter(function (x) { return x.indexOf(prefix) === 0; })[0];
      return l ? l.slice(prefix.length).trim() : "";
    }

    // static sections from the notebook files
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
    $("sep-text").textContent = [numbered[1], numbered[2]].filter(Boolean).join(" ");
    $("rev-text").textContent = [numbered[0], numbered[3]].filter(Boolean).join(" ");
    $("model-text").textContent = numbered[4] || "";
    var rec = tagged("Recommendation:").replace("the segment from point 4", "the largest-loss segment");
    $("rec-text").textContent = rec ? rec.charAt(0).toUpperCase() + rec.slice(1) : "See the notebook for the recommendation.";
    $("limit-text").textContent = tagged("Limit:") ? "Limit: " + tagged("Limit:") : "";

    if (!cust) return;
    cust.forEach(function (c) { c.exp_loss = c.churn_prob * c.MonthlyCharges; });

    // controls
    var st = { contract: "All", internet: "All", payment: "All", thr: 50, sort: "risk", size: 8, group: "Contract", cap: 300 };
    function uniq(key) {
      var seen = {}; cust.forEach(function (c) { seen[c[key]] = 1; });
      return Object.keys(seen).sort();
    }
    function fill(id, values, label) {
      var sel = $(id);
      [["All", "All"]].concat(values.map(function (v) { return [v, label ? label(v) : v]; })).forEach(function (p) {
        var o = el("option", "", p[1]); o.value = p[0]; sel.append(o);
      });
      return sel;
    }
    var sc = fill("f-contract", uniq("Contract")), si = fill("f-internet", uniq("InternetService"), internet), sp = fill("f-payment", uniq("PaymentMethod"));
    var sThr = $("f-thr"), sCap = $("f-cap");

    function render() {
      var rows = cust.filter(function (c) {
        return (st.contract === "All" || c.Contract === st.contract) &&
               (st.internet === "All" || c.InternetService === st.internet) &&
               (st.payment === "All" || c.PaymentMethod === st.payment);
      });
      var flagged = rows.filter(function (c) { return c.churn_prob >= st.thr / 100; });
      var filtersOn = st.contract !== "All" || st.internet !== "All" || st.payment !== "All";
      var churners = rows.filter(function (c) { return c.churn_flag; });
      var rate = rows.length ? churners.length / rows.length * 100 : 0;
      var lostAll = churners.reduce(function (a, c) { return a + c.MonthlyCharges; }, 0);

      // summary
      var sum = $("summary"); sum.replaceChildren();
      [[num(rows.length), "of " + num(cust.length) + " customers shown"], [rate.toFixed(1) + "%", "churn rate"],
       [num(flagged.length), "flagged at " + st.thr + "% or more"],
       [num(flagged.reduce(function (a, c) { return a + c.MonthlyCharges; }, 0)), "monthly charges of flagged customers"]].forEach(function (p) {
        var d = el("div"); d.append(el("b", "", p[0]), document.createTextNode(" " + p[1])); sum.append(d);
      });
      $("o-thr").textContent = st.thr + "%";

      // hero
      if (!flagged.length) {
        $("hero-title").textContent = "No customers match.";
        $("hero-text").textContent = "Lower the risk threshold or clear a filter to see a call list.";
      } else {
        $("hero-title").textContent = num(flagged.length) + " customers are likely to leave.";
        $("hero-text").textContent = "Each has a predicted churn probability of at least " + st.thr + "%" + (filtersOn ? " and matches your filters" : "") + ". Change the filters above or the sort below to explore the list.";
      }

      // call list
      var key = { risk: "churn_prob", charge: "MonthlyCharges", loss: "exp_loss" }[st.sort];
      var sorted = flagged.slice().sort(function (a, b) { return b[key] - a[key]; });
      var top = sorted.slice(0, st.size), tb = $("calllist"); tb.replaceChildren();
      top.forEach(function (c) {
        var tr = el("tr");
        var th = el("th", "", String(c.customerID)); th.scope = "row"; tr.append(th);
        tr.append(el("td", "", c.Contract), el("td", "", internet(c.InternetService)));
        tr.append(el("td", "r", num(c.tenure) + " mo"), el("td", "r", num(c.MonthlyCharges, 2)));
        var td = el("td"), cell = el("div", "cell"), track = el("div", "tr"), f = el("i");
        f.style.width = Math.min(100, c.churn_prob * 100) + "%"; track.append(f);
        cell.append(track, el("b", "", Math.round(c.churn_prob * 100) + "%"));
        td.append(cell); tr.append(td); tb.append(tr);
      });
      var emp = $("call-empty"); emp.hidden = top.length > 0; emp.textContent = top.length ? "" : "No customers are flagged with these settings.";
      $("call-note").textContent = flagged.length > top.length ? "Showing " + top.length + " of " + num(flagged.length) + " flagged customers. The CSV download has all of them." : "";
      $("c-dl").disabled = !flagged.length;

      // grouped churn bars, driven by the filters
      var gkey = st.group, groups = {};
      rows.forEach(function (c) {
        var g = gkey === "InternetService" ? internet(c[gkey]) : String(c[gkey]);
        (groups[g] = groups[g] || { n: 0, k: 0 }); groups[g].n++; groups[g].k += c.churn_flag ? 1 : 0;
      });
      var names = Object.keys(groups);
      var data = names.map(function (n) { return { label: tidy(n), n: groups[n].n, v: groups[n].k / groups[n].n * 100, raw: n }; });
      if (gkey === "tenure_band") data.sort(function (a, b) { return a.raw < b.raw ? -1 : 1; }); else data.sort(function (a, b) { return b.v - a.v; });
      var titles = { Contract: "contract", tenure_band: "tenure", InternetService: "internet service", PaymentMethod: "payment method" };
      var gt = $("g-title"); gt.replaceChildren(document.createTextNode("Churn rate by " + titles[gkey] + " "), el("span", "", "(% of customers who left)"));
      var box = $("bars-group"); box.replaceChildren();
      var max = Math.max(10, Math.ceil(Math.max.apply(null, data.map(function (d) { return d.v; }).concat([rate])) / 10) * 10);
      var hi = 0; data.forEach(function (d, i) { if (d.v > data[hi].v) hi = i; });
      data.forEach(function (d, i) {
        var row = el("div", "brow"), lab = el("div", "blabel", d.label);
        lab.append(el("small", "", num(d.n) + " customers"));
        var track = el("div", "btrack"), f = el("div", "bfill" + (i === hi ? " hi" : ""));
        f.style.width = (d.v / max * 100) + "%"; track.append(f);
        if (rows.length) { var ref = el("div", "bref"); ref.style.left = (rate / max * 100) + "%"; track.append(ref); }
        row.append(lab, track, el("div", "bval", d.v.toFixed(1))); box.append(row);
      });
      $("bars-note").textContent = rows.length ? "The dashed line marks " + rate.toFixed(1) + "%, the churn rate for the customers you are looking at. The scale runs from 0 to " + max + "%." : "No customers match these filters.";

      // risk split
      var strip = $("risk-strip"), legend = $("risk-legend"); strip.replaceChildren(); legend.replaceChildren();
      [["Low", "var(--lo)"], ["Medium", "var(--mid)"], ["High", "var(--hot)"]].forEach(function (b) {
        var rs = rows.filter(function (c) { return String(c.risk_band).indexOf(b[0]) === 0; });
        var label = rs.length ? String(rs[0].risk_band) : b[0];
        var seg = el("i"); seg.style.flex = Math.max(rs.length, 0.0001) + " 1 0"; seg.style.background = b[1]; strip.append(seg);
        var s = el("span"), sw = el("em"); sw.style.background = b[1];
        s.append(sw, el("strong", "", label), el("span", "", " " + num(rs.length) + " customers, " + (rows.length ? (rs.length / rows.length * 100).toFixed(1) : "0.0") + "%")); legend.append(s);
      });

      // capacity planner
      sCap.max = String(Math.max(10, Math.min(1000, rows.length)));
      var capEff = Math.min(st.cap, Number(sCap.max));
      sCap.value = String(capEff); $("o-cap").textContent = num(capEff);
      var ct = $("cap-text");
      if (!rows.length) { ct.textContent = "No customers match these filters."; }
      else {
        var ranked = rows.slice().sort(function (a, b) { return b.churn_prob - a.churn_prob; }).slice(0, capEff);
        var caught = ranked.filter(function (c) { return c.churn_flag; });
        var money = caught.reduce(function (a, c) { return a + c.MonthlyCharges; }, 0);
        ct.textContent = "Calling the " + num(ranked.length) + " highest-risk customers reaches " + num(caught.length) + " of the " + num(churners.length) + " who actually left (" + (churners.length ? (caught.length / churners.length * 100).toFixed(0) : 0) + "%), and covers " + num(money) + " of the " + num(lostAll) + " in monthly charges that walked out. A list of the same size picked at random would reach about " + (Math.min(100, ranked.length / rows.length * 100)).toFixed(0) + "% of them.";
      }
    }

    sc.addEventListener("change", function () { st.contract = sc.value; render(); });
    si.addEventListener("change", function () { st.internet = si.value; render(); });
    sp.addEventListener("change", function () { st.payment = sp.value; render(); });
    sThr.addEventListener("input", function () { st.thr = Number(sThr.value); render(); });
    sCap.addEventListener("input", function () { st.cap = Number(sCap.value); render(); });
    $("c-sort").addEventListener("change", function (e) { st.sort = e.target.value; render(); });
    $("c-size").addEventListener("change", function (e) { st.size = Number(e.target.value); render(); });
    $("g-by").addEventListener("change", function (e) { st.group = e.target.value; render(); });
    $("f-reset").addEventListener("click", function () {
      st.contract = st.internet = st.payment = "All"; st.thr = 50;
      sc.value = si.value = sp.value = "All"; sThr.value = "50"; render();
    });
    $("c-dl").addEventListener("click", function () {
      var key = { risk: "churn_prob", charge: "MonthlyCharges", loss: "exp_loss" }[st.sort];
      var rows = cust.filter(function (c) {
        return (st.contract === "All" || c.Contract === st.contract) && (st.internet === "All" || c.InternetService === st.internet) &&
               (st.payment === "All" || c.PaymentMethod === st.payment) && c.churn_prob >= st.thr / 100;
      }).sort(function (a, b) { return b[key] - a[key]; });
      download(rows);
    });
    render();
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
