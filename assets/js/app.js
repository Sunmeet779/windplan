/* ==========================================================================
   WINDPLAN – application: state, rendering, interactions
   ========================================================================== */
(function () {
  const D = window.WINDPLAN_DATA, WP = window.WP, C = window.Charts;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cal = new WP.Calendar(D.project.projectStart, D.calendar);
  const DD = cal.index(D.project.dataDate);
  const actById = new Map(D.activities.map(a => [a.id, a]));
  const wbsByCode = new Map(D.wbs.map(w => [w.code, w]));
  const PHASES = ["Tender Handover", "Engineering", "Procurement", "Civil Works", "Installation", "Electrical Works", "Commissioning & Handover"];

  /* ------------------------------------------------------------ State */
  const state = { remOverride: {}, durDelta: {}, sim: null, page: "overview", dirty: new Set() };
  let base, cur, ev;
  function recompute() {
    base = WP.schedule(D, cal, {});
    cur = WP.schedule(D, cal, { dataDate: DD, progress: D.progress, remOverride: state.remOverride, durDelta: state.durDelta });
    ev = WP.earnedValue(D, base, cur);
    PAGES.forEach(p => state.dirty.add(p));
  }

  /* ------------------------------------------------------------ Formatting */
  const MON = C.MONTHS;
  function fd(isoStr) { if (!isoStr) return "–"; const [y, m, d] = isoStr.split("-"); return `${d}-${MON[+m - 1]}-${y.slice(2)}`; }
  function fdLong(isoStr) { const [y, m, d] = isoStr.split("-"); return `${+d} ${MON[+m - 1]} ${y}`; }
  const eur = v => Math.abs(v) >= 1000 ? `€${(v / 1000).toFixed(1)}M` : `€${v.toFixed(0)}k`;
  const eurK = v => `${Math.round(v).toLocaleString("en-GB")}`;
  const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
  const sgn = v => (v > 0 ? "+" : "") + v;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const predStr = a => a.preds.map(p => p.id + (p.type !== "FS" || p.lag ? ` ${p.type}${p.lag ? "+" + p.lag : ""}` : "")).join(", ") || "—";
  const relTypes = a => [...new Set(a.preds.map(p => p.type))].join(", ") || "—";
  function statusBadge(s) { return s === "Completed" ? `<span class="badge b-good">Completed</span>` : s === "In Progress" ? `<span class="badge b-info">In Progress</span>` : `<span class="badge b-neutral">Not Started</span>`; }
  function tfCell(tf) { if (tf === null || tf === undefined) return `<td class="num muted">—</td>`; return `<td class="num ${tf <= 0 ? "zero" : ""}">${tf}</td>`; }
  function varCell(v) { return `<td class="num ${v > 0 ? "neg" : v < 0 ? "pos" : ""}">${v === 0 ? "0" : sgn(v)}</td>`; }
  /* typed date: A = actual, F = forecast, plain = baseline */
  function curStart(r) { return r.started ? `<span class="dt-actual">${fd(r.startDate)}</span>` : `<span class="dt-forecast">${fd(r.startDate)}</span>`; }
  function curFinish(r) { return r.complete ? `<span class="dt-actual">${fd(r.finishDate)}</span>` : `<span class="dt-forecast">${fd(r.finishDate)}</span>`; }
  const wdToCal = (a, b) => cal.calendarDays(a, b);
  const nOf = i => C.d2n(cal.date(i));

  /* ------------------------------------------------------------ Milestone logic */
  function milestoneRows() {
    return D.activities.filter(a => a.dur === 0).map(a => {
      const b = base.R.get(a.id), c = cur.R.get(a.id);
      const v = c.ef - b.ef;
      let st, cls;
      if (c.complete) { st = v <= 0 ? "Achieved" : `Achieved late`; cls = v <= 0 ? "b-good" : "b-warn"; }
      else if (v <= 0) { st = "On track"; cls = "b-good"; }
      else if (v <= 5) { st = "At risk"; cls = "b-warn"; }
      else { st = "Delayed"; cls = "b-bad"; }
      return { a, b, c, v, st, cls, due: b.ef <= DD };
    });
  }
  function milestoneRate() {
    const ms = milestoneRows();
    const due = ms.filter(m => m.due), onTime = due.filter(m => m.c.complete && m.v <= 0), achieved = ms.filter(m => m.c.complete);
    return { due: due.length, onTime: onTime.length, achieved: achieved.length, total: ms.length, rate: due.length ? onTime.length / due.length : 1 };
  }
  function overallStatus() {
    const fv = cur.projectFinish - base.projectFinish;
    if (fv <= 0 && ev.SPI >= 0.95) return { label: "On schedule", cls: "b-good", txt: "On track" };
    if (fv <= 10 && ev.SPI >= 0.9) return { label: "Behind schedule – recoverable", cls: "b-warn", txt: "Amber" };
    return { label: "Behind schedule – recovery required", cls: "b-bad", txt: "Red" };
  }

  /* ------------------------------------------------------------ Top status strip */
  function renderStrip() {
    const fv = cur.projectFinish - base.projectFinish;
    $("#statusStrip").innerHTML = `
      <span>Data date <b>${fd(cal.date(DD))}</b></span>
      <span>Baseline finish <b>${fd(base.finishDate)}</b></span>
      <span>Forecast finish <b class="${fv > 0 ? "neg" : "pos"}">${fd(cur.finishDate)} (${sgn(fv)} wd)</b></span>
      <span>SPI <b>${ev.SPI.toFixed(2)}</b></span>`;
  }

  /* ======================================================================
     PAGE 1 – OVERVIEW
     ====================================================================== */
  function renderOverview() {
    const st = overallStatus();
    const fv = cur.projectFinish - base.projectFinish;
    const calDays = wdToCal(D.project.projectStart, base.finishDate) + 1;
    $("#ovSub").innerHTML = `${esc(D.project.location)} · Project ID <b>${D.project.id}</b> · ${D.project.turbines} × ${D.project.turbineRating} WTG · NTP ${fdLong(D.project.projectStart)} · Data date ${fdLong(cal.date(DD))}`;
    $("#ovKpis").innerHTML = [
      kpi("Project capacity", `${D.project.capacityMW}<small>MW</small>`, `${D.project.turbines} WTG × 5.0 MW`),
      kpi("Number of turbines", `${D.project.turbines}`, `${D.activities.length} activities incl. ${D.activities.filter(a => !a.dur).length} milestones`),
      kpi("Planned duration", `${base.projectFinish}<small>wd</small>`, `${(calDays / 30.44).toFixed(1)} months · ${fd(D.project.projectStart)} → ${fd(base.finishDate)}`),
      kpi("Planned progress", pct(ev.plannedPct), "Budget-weighted, baseline at data date", ev.plannedPct),
      kpi("Actual progress", pct(ev.actualPct), `Earned value at data date · SPI ${ev.SPI.toFixed(2)}`, ev.actualPct),
      kpi("Overall status", `<span class="badge ${st.cls}" style="font-size:13px">${st.txt}</span>`, `${st.label}. Forecast finish ${fd(cur.finishDate)} (${sgn(fv)} wd)`)
    ].join("");

    // Lifecycle
    $("#ovLifecycle").innerHTML = PHASES.map(ph => {
      const acts = D.activities.filter(a => a.phase === ph);
      const bs = Math.min(...acts.map(a => base.R.get(a.id).es)), bf = Math.max(...acts.map(a => base.R.get(a.id).ef));
      const bud = acts.reduce((s, a) => s + a.budget, 0);
      const earned = acts.reduce((s, a) => s + a.budget * cur.R.get(a.id).pct, 0);
      const p = bud ? earned / bud : (acts.every(a => cur.R.get(a.id).complete) ? 1 : 0);
      const cls = p >= 0.999 ? "done" : p > 0 ? "active" : "todo";
      return `<div class="phase ${cls}"><div class="bar">${ph}</div><div class="dates">${fd(cal.date(bs))} – ${fd(cal.date(bf - 1))}</div><div class="pc">${(p * 100).toFixed(0)}% complete</div></div>`;
    }).join("");

    // Timeline (phase-level baseline vs current)
    const rows = [];
    PHASES.forEach(ph => {
      const acts = D.activities.filter(a => a.phase === ph);
      const span = S => ({ s: Math.min(...acts.map(a => S.R.get(a.id).es)), f: Math.max(...acts.map(a => S.R.get(a.id).ef)) });
      const b = span(base), c = span(cur);
      rows.push({
        kind: "act", id: ph, code: "", label: ph,
        bars: [
          { start: cal.date(b.s), end: cal.date(b.f - 1), color: "#8fa3bf", h: 6, dy: 6 },
          { start: cal.date(c.s), end: cal.date(c.f - 1), color: "#257de0", h: 9, dy: -3 }
        ],
        tip: `<b>${ph}</b><div class="tt-row"><span>Baseline</span><span>${fd(cal.date(b.s))} – ${fd(cal.date(b.f - 1))}</span></div><div class="tt-row"><span>Current</span><span>${fd(cal.date(c.s))} – ${fd(cal.date(c.f - 1))}</span></div><div class="tt-row"><span>Finish variance</span><span>${sgn(c.f - b.f)} wd</span></div>`
      });
    });
    C.gantt($("#ovTimeline"), { rows, from: D.project.projectStart, to: cur.finishDate, labelW: 190, rowH: 30, pxPerDay: 0.6, vlines: [{ date: cal.date(DD), label: "Data date" }], aria: "Phase timeline baseline versus current", labelHeader: "Phase" });

    $("#ovMilestones").innerHTML = msTable(milestoneRows(), true);
  }
  function kpi(label, value, foot, meter) {
    return `<div class="kpi"><div class="label">${label}</div><div class="value">${value}</div>${meter != null ? `<div class="meter"><i style="width:${Math.min(100, meter * 100)}%"></i></div>` : ""}<div class="foot">${foot}</div></div>`;
  }
  function msTable(ms, compact) {
    if (compact) return `<table><thead><tr><th>Milestone</th><th>Baseline</th><th>Current</th><th>Status</th></tr></thead><tbody>` +
      ms.map(m => `<tr class="${m.c.critical ? "crit" : ""}"><td><span class="mono">${m.a.id}</span> ${esc(m.a.name)}</td><td class="nowrap dt-baseline">${fd(m.b.finishDate)}</td><td class="nowrap">${m.c.complete ? `<span class="dt-actual">${fd(m.c.finishDate)}</span>` : `<span class="dt-forecast">${fd(m.c.finishDate)}</span>`}</td><td><span class="badge ${m.cls}">${m.st}${m.v > 0 ? ` +${m.v} wd` : ""}</span></td></tr>`).join("") + `</tbody></table>`;
    return `<table><thead><tr><th>Milestone ID</th><th>Milestone description</th><th>Baseline date</th><th>Current date</th>${compact ? "" : "<th class='num'>Slippage (wd)</th><th class='num'>Calendar days</th>"}<th>Status</th></tr></thead><tbody>` +
      ms.map(m => `<tr class="${m.c.critical ? "crit" : ""}"><td class="mono">${m.a.id}</td><td>${esc(m.a.name)}</td><td class="nowrap dt-baseline">${fd(m.b.finishDate)}</td><td class="nowrap">${m.c.complete ? `<span class="dt-actual">${fd(m.c.finishDate)}</span>` : `<span class="dt-forecast">${fd(m.c.finishDate)}</span>`}</td>${compact ? "" : varCell(m.v) + `<td class="num">${sgn(wdToCal(m.b.finishDate, m.c.finishDate))}</td>`}<td><span class="badge ${m.cls}">${m.st}${m.v > 0 && compact ? ` (+${m.v} wd)` : ""}</span></td></tr>`).join("") + `</tbody></table>`;
  }

  /* ======================================================================
     PAGE 2 – WBS & SCHEDULE
     ====================================================================== */
  const gf = { wbs: "all", dept: "all", status: "all", crit: false, links: true };
  function renderSchedule() {
    // Tree
    const l1 = D.wbs.filter(w => !w.parent);
    const span = codes => {
      const acts = D.activities.filter(a => codes.some(c => a.wbs === c || a.wbs.startsWith(c.split(".")[0] + ".") && c.endsWith(".0")));
      const rs = acts.map(a => base.R.get(a.id));
      return { s: Math.min(...rs.map(r => r.es)), f: Math.max(...rs.map(r => r.ef)), n: acts.length };
    };
    const node = (w, lvl) => {
      const kids = D.wbs.filter(x => x.parent === w.code);
      const acts = D.activities.filter(a => a.wbs === w.code);
      const sp = span([w.code]);
      const meta = `${fd(cal.date(sp.s))} – ${fd(cal.date(sp.f - 1))} · ${sp.f - sp.s} wd`;
      return `<li class="lvl${lvl} ${lvl === 1 ? "open" : ""}"><div class="node"><span class="caret">▸</span><span class="code">${w.code}</span><span class="nm">${esc(w.name)}<span class="meta">${meta}</span></span></div><ul>` +
        kids.map(k => node(k, lvl + 1)).join("") +
        acts.map(a => { const r = base.R.get(a.id); return `<li class="act"><div class="node"><span class="caret"></span><span class="code">${a.id}</span><span class="nm" style="${r.critical ? "color:#b3261e" : ""}">${a.dur ? "" : "◆ "}${esc(a.name)}<span class="meta">${a.dur ? a.dur + " wd" : "MS"}</span></span></div></li>`; }).join("") +
        `</ul></li>`;
    };
    $("#wbsTree").innerHTML = `<ul><li class="lvl0 open"><div class="node"><span class="caret">▸</span><span class="code">WF-100</span><span class="nm"><b>${esc(D.project.name)}</b></span></div><ul>${l1.map(w => node(w, 1)).join("")}</ul></li></ul>`;

    // Filters
    const fsel = (id, label, opts, val) => `<label>${label}<select id="${id}"><option value="all">All</option>${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === val ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>`;
    $("#ganttFilters").innerHTML =
      fsel("fWbs", "WBS", l1.map(w => [w.code, `${w.code} ${w.name}`]), gf.wbs) +
      fsel("fDept", "Department", D.obs.map(o => [o, o]), gf.dept) +
      fsel("fStatus", "Status", ["Completed", "In Progress", "Not Started"].map(s => [s, s]), gf.status) +
      `<label class="check"><input type="checkbox" id="fCrit" ${gf.crit ? "checked" : ""}> Critical only</label>` +
      `<label class="check"><input type="checkbox" id="fLinks" ${gf.links ? "checked" : ""}> Show relationships</label>`;
    ["fWbs", "fDept", "fStatus"].forEach(id => $("#" + id).onchange = e => { gf[{ fWbs: "wbs", fDept: "dept", fStatus: "status" }[id]] = e.target.value; drawSchedGantt(); drawActTable(); });
    $("#fCrit").onchange = e => { gf.crit = e.target.checked; drawSchedGantt(); drawActTable(); };
    $("#fLinks").onchange = e => { gf.links = e.target.checked; drawSchedGantt(); };
    drawSchedGantt(); drawActTable();
  }
  function filteredActs() {
    return D.activities.filter(a =>
      (gf.wbs === "all" || a.wbs.split(".")[0] === gf.wbs.split(".")[0]) &&
      (gf.dept === "all" || a.dept === gf.dept) &&
      (gf.status === "all" || cur.R.get(a.id).status === gf.status) &&
      (!gf.crit || base.R.get(a.id).critical));
  }
  function actTip(a, S = base, title = "Baseline") {
    const r = S.R.get(a.id);
    return `<b>${a.id} – ${esc(a.name)}</b><div class="tt-row"><span>WBS · Dept</span><span>${a.wbs} · ${a.dept}</span></div>` +
      `<div class="tt-row"><span>${title} start</span><span>${fd(r.startDate)}</span></div><div class="tt-row"><span>${title} finish</span><span>${fd(r.finishDate)}</span></div>` +
      `<div class="tt-row"><span>Duration</span><span>${r.dur} wd</span></div><div class="tt-row"><span>Total / Free Float</span><span>${r.tf ?? "–"} / ${r.ff ?? "–"} wd</span></div>` +
      `<div class="tt-row"><span>Predecessors</span><span>${predStr(a)}</span></div>`;
  }
  function wbsGroupedRows(acts, mk) {
    const rows = [];
    const l1 = [...new Set(acts.map(a => a.wbs.split(".")[0] + ".0"))].sort((a, b) => parseFloat(a) - parseFloat(b));
    l1.forEach(c1 => {
      rows.push({ kind: "group", level: 1, label: `${c1}  ${wbsByCode.get(c1).name}` });
      const l2 = [...new Set(acts.filter(a => a.wbs.split(".")[0] + ".0" === c1).map(a => a.wbs))].sort();
      l2.forEach(c2 => {
        rows.push({ kind: "group", level: 2, label: `${c2}  ${wbsByCode.get(c2).name}` });
        acts.filter(a => a.wbs === c2).sort((x, y) => base.R.get(x.id).es - base.R.get(y.id).es || x.id.localeCompare(y.id)).forEach(a => rows.push(mk(a)));
      });
    });
    return rows;
  }
  function drawSchedGantt() {
    const acts = filteredActs();
    const ids = new Set(acts.map(a => a.id));
    const rows = wbsGroupedRows(acts, a => {
      const r = base.R.get(a.id);
      return r.milestone
        ? { kind: "act", id: a.id, code: a.id, label: a.name, critical: r.critical, ms: { date: r.finishDate, color: r.critical ? "#dc3c3d" : "#0b1f3a" }, tip: actTip(a) }
        : { kind: "act", id: a.id, code: a.id, label: a.name, critical: r.critical, bars: [{ start: r.startDate, end: r.finishDate, color: r.critical ? "#dc3c3d" : "#257de0", h: 12 }], tip: actTip(a) };
    });
    const links = [];
    if (gf.links) D.activities.forEach(a => a.preds.forEach(p => { if (ids.has(a.id) && ids.has(p.id)) links.push({ from: p.id, to: a.id, type: p.type, critical: base.R.get(a.id).critical && base.R.get(p.id).critical && base.R.get(a.id).drivers.includes(p.id) }); }));
    if (!acts.length) { $("#gantt").innerHTML = `<p class="muted" style="padding:20px">No activities match the filters.</p>`; return; }
    C.gantt($("#gantt"), { rows, links, from: D.project.projectStart, to: base.finishDate, labelW: 310, aria: "Baseline Gantt chart" });
  }
  function drawActTable() {
    const acts = filteredActs();
    $("#actTable").innerHTML = `<table><thead><tr><th>Activity ID</th><th>Activity name</th><th>WBS</th><th class="num">Orig. dur (wd)</th><th>Planned start</th><th>Planned finish</th><th>Predecessor(s)</th><th>Rel. type</th><th>Status</th><th>Responsible dept (OBS)</th></tr></thead><tbody>` +
      acts.map(a => { const r = base.R.get(a.id), c = cur.R.get(a.id); return `<tr class="${r.critical ? "crit" : ""}"><td class="mono">${a.id}</td><td class="name">${a.dur ? "" : "◆ "}${esc(a.name)}</td><td class="mono">${a.wbs}</td><td class="num">${a.dur}</td><td class="nowrap">${fd(r.startDate)}</td><td class="nowrap">${fd(r.finishDate)}</td><td class="mono small">${predStr(a)}</td><td class="mono small">${relTypes(a)}</td><td>${statusBadge(c.status)}</td><td>${a.dept}</td></tr>`; }).join("") +
      `</tbody></table>`;
  }

  /* ======================================================================
     PAGE 3 – CPM
     ====================================================================== */
  function renderCPM() {
    const crit = base.list.filter(r => r.critical);
    const near = base.list.filter(r => !r.critical && r.tf <= 10);
    $("#cpmKpis").innerHTML = [
      kpi("Project completion (baseline)", fdLong(base.finishDate), `EF of ${D.activities[D.activities.length - 1].id} = day ${base.projectFinish}`),
      kpi("Project duration", `${base.projectFinish}<small>wd</small>`, `${wdToCal(D.project.projectStart, base.finishDate) + 1} calendar days on site calendar`),
      kpi("Critical activities", `${crit.length}`, `of ${base.list.length} (incl. ${crit.filter(r => r.milestone).length} milestones), TF ≤ 0`),
      kpi("Near-critical", `${near.length}`, "Total Float 1–10 wd – watch list")
    ].join("");

    // simulation select
    const sel = $("#simAct");
    if (!sel.options.length) {
      sel.innerHTML = D.activities.filter(a => a.dur > 0).map(a => `<option value="${a.id}">${a.id} – ${esc(a.name)} (TF ${base.R.get(a.id).tf})</option>`).join("");
      sel.value = "A4040";
      sel.onchange = updateSimInfo;
      $$("#simDelta button").forEach(b => b.onclick = () => { $$("#simDelta button").forEach(x => x.classList.toggle("on", x === b)); });
      $("#simRun").onclick = runSim;
      $("#simReset").onclick = () => { state.sim = null; $("#simResult").innerHTML = `<div class="muted">Select an activity and press <b>Schedule (F9)</b>.</div>`; drawNetwork(); };
      $("#netCritOnly").onchange = drawNetwork;
    }
    updateSimInfo();
    drawNetwork();

    const row = r => `<tr class="${r.critical ? "crit" : ""}"><td class="mono">${r.id}</td><td>${r.milestone ? "◆ " : ""}${esc(r.act.name)}</td><td class="num">${r.dur}</td><td class="nowrap">${fd(r.startDate)}</td><td class="nowrap">${fd(r.finishDate)}</td>${tfCell(r.tf)}${tfCell(r.ff)}</tr>`;
    const head = `<table><thead><tr><th>ID</th><th>Activity</th><th class="num">Dur</th><th>Early start</th><th>Early finish</th><th class="num">TF</th><th class="num">FF</th></tr></thead><tbody>`;
    $("#critList").innerHTML = head + [...crit].sort((a, b) => a.es - b.es || a.ef - b.ef).map(row).join("") + "</tbody></table>";
    $("#nonCritList").innerHTML = head + base.list.filter(r => !r.critical).sort((a, b) => a.tf - b.tf || a.es - b.es).map(row).join("") + "</tbody></table>";

    $("#floatTable").innerHTML = `<table><thead><tr><th>ID</th><th>Activity</th><th>Rel. to predecessors</th><th class="num">Dur</th><th class="num">ES</th><th class="num">EF</th><th class="num">LS</th><th class="num">LF</th><th class="num">Total Float</th><th class="num">Free Float</th><th>Early start</th><th>Early finish</th><th>Late start</th><th>Late finish</th><th>Critical</th></tr></thead><tbody>` +
      [...base.list].sort((a, b) => a.es - b.es || a.id.localeCompare(b.id)).map(r => `<tr class="${r.critical ? "crit" : ""}"><td class="mono">${r.id}</td><td>${esc(r.act.name)}</td><td class="mono small">${predStr(r.act)}</td><td class="num">${r.dur}</td><td class="num">${r.es}</td><td class="num">${r.ef}</td><td class="num">${r.ls}</td><td class="num">${r.lf}</td>${tfCell(r.tf)}${tfCell(r.ff)}<td class="nowrap">${fd(r.startDate)}</td><td class="nowrap">${fd(r.finishDate)}</td><td class="nowrap">${fd(r.lateStartDate)}</td><td class="nowrap">${fd(r.lateFinishDate)}</td><td>${r.critical ? `<span class="badge b-crit">Critical</span>` : ""}</td></tr>`).join("") +
      `</tbody></table>`;
  }
  function netTip(r) {
    return `<b>${r.id} – ${esc(r.act.name)}</b><div class="tt-row"><span>ES / EF</span><span>${r.es} / ${r.ef}</span></div><div class="tt-row"><span>LS / LF</span><span>${r.ls} / ${r.lf}</span></div><div class="tt-row"><span>Total / Free Float</span><span>${r.tf} / ${r.ff} wd</span></div><div class="tt-row"><span>Dates</span><span>${fd(r.startDate)} – ${fd(r.finishDate)}</span></div><div class="tt-row"><span>Driving predecessor(s)</span><span>${r.drivers.join(", ") || "—"}</span></div>`;
  }
  function drawNetwork() {
    const S = state.sim ? state.sim.S2 : base;
    const only = $("#netCritOnly").checked ? new Set(S.criticalIds) : null;
    C.network($("#network"), S, { only, tip: netTip, highlight: state.sim ? new Set([state.sim.id]) : null });
  }
  function updateSimInfo() {
    const r = base.R.get($("#simAct").value);
    $("#simSelInfo").innerHTML = `Baseline: ${r.dur} wd, ${fd(r.startDate)} – ${fd(r.finishDate)}<br>Total Float <b>${r.tf} wd</b> · Free Float <b>${r.ff} wd</b> · ${r.critical ? `<span class="badge b-crit">Critical</span>` : "non-critical"}`;
  }
  function runSim() {
    const id = $("#simAct").value, d = +$("#simDelta button.on").dataset.d;
    const S2 = WP.schedule(D, cal, { durDelta: { [id]: d } });
    state.sim = { id, d, S2 };
    updateSimInfo();
    const r0 = base.R.get(id);
    const slip = S2.projectFinish - base.projectFinish;
    const newCrit = S2.criticalIds.filter(x => !base.R.get(x).critical);
    const lostCrit = base.criticalIds.filter(x => !S2.R.get(x).critical);
    const changed = base.list.filter(r => S2.R.get(r.id).tf !== r.tf || S2.R.get(r.id).ef !== r.ef);
    const cpChain = S2.list.filter(r => r.critical).sort((a, b) => a.es - b.es || a.ef - b.ef).map(r => r.id);
    let story;
    if (slip === 0) {
      story = `<div class="callout good"><h3>No impact on project completion</h3>${id} had <b>${r0.tf} wd Total Float</b>; the +${d} wd extension is absorbed by float. Completion stays at <b>${fdLong(S2.finishDate)}</b>. Remaining float on this path falls to <b>${S2.R.get(id).tf} wd</b>${d > r0.ff ? `, and because the delay exceeds its Free Float (${r0.ff} wd), ${changed.filter(r => r.id !== id && S2.R.get(r.id).es !== r.es).length} successor activities start later – they lose float and need watching` : " and successors are unaffected (delay ≤ Free Float)"}.${S2.R.get(id).tf === 0 ? " <b>The activity is now critical</b> – any further slip moves the finish date." : ""}</div>`;
    } else {
      story = `<div class="callout bad"><h3>Project completion delayed by ${slip} working days</h3>${id} had <b>${r0.tf} wd Total Float</b>, so ${r0.tf > 0 ? `${r0.tf} wd of the delay is absorbed and the remaining ${d - r0.tf} wd` : "the full delay"} pushes the finish from ${fdLong(base.finishDate)} to <b>${fdLong(S2.finishDate)}</b> (+${wdToCal(base.finishDate, S2.finishDate)} calendar days, including non-working days on the site calendar).${slip !== d - Math.max(0, r0.tf) ? ` The net slip (${slip} wd) differs from the simple estimate because overlapping SS/FF relationships and lags change how the delay propagates.` : ""} ${newCrit.length ? `The critical path has changed: <b>${newCrit.join(", ")}</b> became critical${lostCrit.length ? ` and ${lostCrit.join(", ")} dropped off` : ""}.` : "The critical path runs through the same activities; all downstream critical work moves 1:1."}<br><br><b>Management implication:</b> recovery would need ${slip} wd of time back on the critical path after ${id} – e.g. resource acceleration (crashing), overlapping downstream work (fast-tracking), or a contractual extension of time.</div>`;
    }
    $("#simResult").innerHTML = `
      <div class="grid g-3">
        <div><div class="small muted">New forecast completion</div><div class="big">${fd(S2.finishDate)}</div></div>
        <div><div class="small muted">Completion delay</div><div class="big ${slip > 0 ? "delta-up" : "delta-ok"}">${slip > 0 ? "+" + slip + " wd" : "0 wd"}</div></div>
        <div><div class="small muted">Critical activities</div><div class="big">${S2.criticalIds.length} <span class="small muted">(was ${base.criticalIds.length})</span></div></div>
      </div>
      <div class="mt">${story}</div>
      <div class="small muted mt"><b>New critical path:</b> <span class="mono">${cpChain.join(" → ")}</span></div>
      <div class="table-wrap mt" style="max-height:260px;overflow-y:auto"><table><thead><tr><th>Activity</th><th class="num">TF before</th><th class="num">TF after</th><th class="num">Δ TF</th><th>Early finish before</th><th>Early finish after</th></tr></thead><tbody>${changed.map(r => { const s = S2.R.get(r.id); return `<tr class="${s.critical ? "crit" : ""}"><td><span class="mono">${r.id}</span> ${esc(r.act.name)}</td>${tfCell(r.tf)}${tfCell(s.tf)}${varCell(s.tf - r.tf)}<td class="nowrap">${fd(r.finishDate)}</td><td class="nowrap">${fd(s.finishDate)}</td></tr>`; }).join("") || `<tr><td colspan="6" class="muted">No activity dates or floats changed.</td></tr>`}</tbody></table></div>`;
    drawNetwork();
  }

  /* ======================================================================
     PAGE 4 – PROGRESS CONTROL
     ====================================================================== */
  function renderProgress() {
    const fv = cur.projectFinish - base.projectFinish;
    const cnt = s => cur.list.filter(r => r.status === s).length;
    const ms = milestoneRows();
    $("#progSub").innerHTML = `Status update as of data date <b>${fdLong(cal.date(DD))}</b>. The baseline (BL1, approved ${fdLong(D.project.projectStart)}) is compared with the current schedule after entering actual dates and remaining durations and re-scheduling. Scenario: foundation works overran, WTG deliveries slowed by heavy-haul restrictions and the main transformer arrived late.`;
    $("#progKpis").innerHTML = [
      kpi("Baseline finish (BL1)", fd(base.finishDate), `Day ${base.projectFinish} · approved baseline`),
      kpi("Forecast finish", `<span class="${fv > 0 ? "neg" : "pos"}">${fd(cur.finishDate)}</span>`, `${sgn(fv)} wd / ${sgn(wdToCal(base.finishDate, cur.finishDate))} calendar days vs baseline`),
      kpi("Activity status", `${cnt("Completed")} / ${cnt("In Progress")} / ${cnt("Not Started")}`, "Completed / in progress / not started"),
      kpi("Milestone slippage", `${ms.filter(m => m.v > 0).length}<small>of ${ms.length}</small>`, `Max slip ${Math.max(...ms.map(m => m.v))} wd`)
    ].join("");

    drawSCurve($("#scurve"), "#scurveLegend");

    // BvC Gantt
    const rows = wbsGroupedRows(D.activities, a => {
      const b = base.R.get(a.id), c = cur.R.get(a.id);
      const tip = `<b>${a.id} – ${esc(a.name)}</b><div class="tt-row"><span>Baseline</span><span>${fd(b.startDate)} – ${fd(b.finishDate)}</span></div><div class="tt-row"><span>Current</span><span>${fd(c.startDate)} ${c.started ? "A" : "F"} – ${fd(c.finishDate)} ${c.complete ? "A" : "F"}</span></div><div class="tt-row"><span>Status</span><span>${c.status}${c.status === "In Progress" ? " · rem " + c.rem + " wd" : ""}</span></div><div class="tt-row"><span>Finish variance</span><span>${sgn(c.ef - b.ef)} wd</span></div><div class="tt-row"><span>Total Float (current)</span><span>${c.tf ?? "–"}</span></div>`;
      if (a.dur === 0) return { kind: "act", id: a.id, code: a.id, label: a.name, critical: c.critical, ms: { date: c.finishDate, ghost: b.finishDate, color: c.complete ? "#0e3d7e" : c.critical ? "#dc3c3d" : "#257de0" }, tip };
      const bars = [{ start: b.startDate, end: b.finishDate, color: "#8fa3bf", h: 5, dy: 7 }];
      const remColor = c.critical ? "#dc3c3d" : "#257de0";
      if (c.complete) bars.push({ start: c.startDate, end: c.finishDate, color: "#0e3d7e", h: 10, dy: -3 });
      else if (c.started) {
        if (DD > c.es) bars.push({ start: c.startDate, end: cal.date(DD - 1), color: "#0e3d7e", h: 10, dy: -3 });
        bars.push({ start: cal.date(DD), end: c.finishDate, color: remColor, h: 10, dy: -3 });
      } else bars.push({ start: c.startDate, end: c.finishDate, color: remColor, h: 10, dy: -3 });
      return { kind: "act", id: a.id, code: a.id, label: a.name, critical: c.critical, bars, tip };
    });
    C.gantt($("#bvcGantt"), { rows, from: D.project.projectStart, to: cur.finishDate, labelW: 310, rowH: 26, vlines: [{ date: cal.date(DD), label: "Data date " + fd(cal.date(DD)) }], aria: "Baseline versus current Gantt chart" });

    $("#msCompare").innerHTML = msTable(ms, false);

    // progress simulation
    const inprog = cur.list.filter(r => r.status === "In Progress");
    $("#progSimTable").innerHTML = `<table><thead><tr><th>Activity</th><th>Actual start</th><th class="num">Status rem.</th><th class="num">New rem. (wd)</th><th>Forecast finish</th></tr></thead><tbody>` +
      inprog.map(r => `<tr><td><span class="mono">${r.id}</span> ${esc(r.act.name)}</td><td class="nowrap"><span class="dt-actual">${fd(r.startDate)}</span></td><td class="num">${D.progress[r.id].rem}</td><td class="num"><input type="number" min="0" max="200" data-rem="${r.id}" value="${state.remOverride[r.id] ?? D.progress[r.id].rem}"></td><td class="nowrap"><span class="dt-forecast">${fd(r.finishDate)}</span></td></tr>`).join("") +
      `</tbody></table><div class="btn-row mt"><span class="small muted">Presets:</span><button class="btn sm" type="button" data-preset="worse">Transformer install +10 wd</button><button class="btn sm" type="button" data-preset="recovery">Recovery plan</button></div>
      <div class="small muted mt">Recovery plan = second shift on substation installation (A6020 remaining 28 → 20 wd) and cold pre-commissioning before energisation (A7000 duration 30 → 22 wd).</div>`;
    $$("[data-preset]").forEach(b => b.onclick = () => {
      if (b.dataset.preset === "worse") { state.remOverride = { A6020: D.progress.A6020.rem + 10 }; state.durDelta = {}; }
      else { state.remOverride = { A6020: 20 }; state.durDelta = { A7000: -8 }; }
      applyProgressSim(`Preset applied: ${b.textContent}.`);
    });
    $("#progRun").onclick = () => {
      $$("[data-rem]").forEach(i => { const v = Math.max(0, Math.round(+i.value || 0)); if (v !== D.progress[i.dataset.rem].rem) state.remOverride[i.dataset.rem] = v; else delete state.remOverride[i.dataset.rem]; });
      applyProgressSim("Remaining durations updated.");
    };
    $("#progReset").onclick = () => { state.remOverride = {}; state.durDelta = {}; applyProgressSim("Reset to the recorded status update."); };

    // status table
    $("#statusTable").innerHTML = `<table><thead><tr><th>ID</th><th>Activity</th><th>Status</th><th>BL start</th><th>BL finish</th><th>Start</th><th>Finish</th><th class="num">Orig. dur</th><th class="num">Actual dur</th><th class="num">Rem. dur</th><th class="num">% compl.</th><th class="num">Var. BL finish (wd)</th><th class="num">TF</th></tr></thead><tbody>` +
      [...cur.list].sort((a, b) => base.R.get(a.id).es - base.R.get(b.id).es || a.id.localeCompare(b.id)).map(c => { const b = base.R.get(c.id); return `<tr class="${c.critical ? "crit" : ""}"><td class="mono">${c.id}</td><td>${esc(c.act.name)}</td><td>${statusBadge(c.status)}</td><td class="nowrap dt-baseline">${fd(b.startDate)}</td><td class="nowrap dt-baseline">${fd(b.finishDate)}</td><td class="nowrap">${curStart(c)}</td><td class="nowrap">${curFinish(c)}</td><td class="num">${c.act.dur}</td><td class="num">${c.milestone ? "–" : c.complete ? c.ef - c.es : c.started ? c.actualDur : 0}</td><td class="num">${c.rem}</td><td class="num">${c.milestone ? (c.complete ? "100%" : "0%") : pct(c.pct, 0)}</td>${varCell(c.ef - b.ef)}${tfCell(c.tf)}</tr>`; }).join("") +
      `</tbody></table><p class="small muted" style="padding:8px 12px">Date key: <span class="dt-baseline">baseline</span> · <span class="dt-actual">actual</span> · <span class="dt-forecast">forecast</span>. Variance = current finish − baseline finish in working days (positive = late).</p>`;

    // variance notes
    const cpNow = cur.list.filter(r => r.critical).sort((a, b) => a.ef - b.ef).map(r => r.id);
    const cpBase = base.list.filter(r => r.critical && !cur.R.get(r.id).complete).map(r => r.id);
    const leftCP = cpBase.filter(id => !cur.R.get(id).critical);
    $("#varianceNotes").innerHTML = `<ul class="list">` + Object.entries(D.updateNotes).map(([id, n]) => { const b = base.R.get(id), c = cur.R.get(id); return `<li><span class="mono"><b>${id}</b></span> ${esc(actById.get(id).name)} – <span class="${c.ef - b.ef > 0 ? "neg" : ""}">${sgn(c.ef - b.ef)} wd</span> finish variance. ${esc(n)}</li>`; }).join("") + `</ul>
      <div class="callout bad mt"><h3>Critical path shift</h3>In the baseline the critical path ran through foundations → tower/nacelle erection → WTG electrical termination → commissioning. After the update it runs <span class="mono">${cpNow.join(" → ")}</span>. ${leftCP.length ? `Activities ${leftCP.join(", ")} now have positive float (${leftCP.map(id => id + " TF " + cur.R.get(id).tf).join(", ")}); ` : ""}the late transformer delivery (A4040) made substation installation and energisation the driving path to commissioning.</div>`;
  }
  function applyProgressSim(msg) {
    const before = cur.finishDate;
    recompute(); renderStrip();
    renderPage(state.page);
    $("#progSimMsg").innerHTML = `${msg} Re-scheduled: forecast finish <b>${fd(before)}</b> → <b class="${cur.projectFinish > base.projectFinish ? "neg" : "pos"}">${fd(cur.finishDate)}</b> (${sgn(cur.projectFinish - base.projectFinish)} wd vs baseline). All pages updated.`;
  }

  function sCurveData() {
    const pts = { pv: [], ev: [], fc: [] };
    const step = 5;
    for (let t = 0; t <= base.projectFinish; t += step) pts.pv.push({ n: nOf(t), y: ev.PVat(t) / ev.BAC * 100 });
    pts.pv.push({ n: nOf(base.projectFinish), y: 100 });
    for (let t = 0; t < DD; t += step) pts.ev.push({ n: nOf(t), y: ev.EVat(t) / ev.BAC * 100 });
    pts.ev.push({ n: nOf(DD), y: ev.EV / ev.BAC * 100 });
    for (let t = DD; t <= cur.projectFinish; t += step) pts.fc.push({ n: nOf(t), y: ev.FCat(t) / ev.BAC * 100 });
    pts.fc.push({ n: nOf(cur.projectFinish), y: 100 });
    return pts;
  }
  function drawSCurve(box, legendSel) {
    const p = sCurveData();
    $(legendSel).innerHTML = `<span><i class="sw line" style="background:#8fa3bf;height:3px"></i>Baseline plan (PV)</span><span><i class="sw line" style="background:#0e3d7e;height:3px"></i>Actual (EV)</span><span><i class="sw line" style="background:#257de0;height:3px"></i>Forecast</span>`;
    C.lineChart(box, {
      series: [
        { name: "Baseline plan (PV)", color: "#8fa3bf", points: p.pv },
        { name: "Actual (EV)", color: "#0e3d7e", points: p.ev },
        { name: "Forecast", color: "#257de0", dash: "6 4", points: p.fc }
      ],
      yMax: 100, yFmt: (v, tt) => v.toFixed(tt ? 1 : 0) + "%", height: 300,
      vlines: [{ n: nOf(DD), label: "Data date" }, { n: nOf(base.projectFinish), label: "BL finish", color: "#8fa3bf" }],
      xLabel: n => fd(C.n2d(n).toISOString().slice(0, 10)), snap: 6, aria: "Progress S-curve"
    });
  }

  /* ======================================================================
     PAGE 5 – KPI
     ====================================================================== */
  function monthEnds() {
    const out = [];
    let y = 2026, m = 2; // March 2026 (0-based month 2)
    const endN = nOf(cur.projectFinish);
    while (true) {
      const next = new Date(Date.UTC(y, m + 1, 1));
      const t = cal.index(next.toISOString().slice(0, 10)); // first working day of next month = completed through month end
      out.push({ label: MON[m], full: `${MON[m]} ${y}`, t, y, m });
      if (next.getTime() / 864e5 > endN) break;
      m++; if (m > 11) { m = 0; y++; }
    }
    return out;
  }
  function renderKPI() {
    const mr = milestoneRate();
    const critNow = cur.list.filter(r => r.critical);
    const fv = cur.projectFinish - base.projectFinish;
    const spiCls = ev.SPI >= 0.95 ? "b-good" : ev.SPI >= 0.9 ? "b-warn" : "b-bad";
    $("#kpiSub").innerHTML = `Reporting period ending data date <b>${fdLong(cal.date(DD))}</b>. Progress is weighted by budgeted cost (BAC ${eur(ev.BAC)}, illustrative). Earned value uses duration-based % complete from the progress update.`;
    $("#kpiTiles").innerHTML = [
      kpi("1 · Planned progress %", pct(ev.plannedPct), "PV / BAC at data date", ev.plannedPct),
      kpi("2 · Actual progress %", pct(ev.actualPct), "EV / BAC at data date", ev.actualPct),
      kpi("3 · SPI", `${ev.SPI.toFixed(3)} <span class="badge ${spiCls}" style="font-size:11px;vertical-align:middle">${ev.SPI >= 0.95 ? "Good" : ev.SPI >= 0.9 ? "Watch" : "Poor"}</span>`, "SPI = EV / PV"),
      kpi("4 · Earned Value (EV)", eur(ev.EV), `€${eurK(ev.EV)}k budgeted cost of work performed`),
      kpi("5 · Planned Value (PV)", eur(ev.PV), `€${eurK(ev.PV)}k budgeted cost of work scheduled`),
      kpi("6 · Schedule Variance (SV)", `<span class="${ev.SV < 0 ? "neg" : "pos"}">${ev.SV < 0 ? "−" : "+"}${eur(Math.abs(ev.SV))}</span>`, `SV = EV − PV = ${ev.SV < 0 ? "−" : ""}€${eurK(Math.abs(ev.SV))}k (value, not days)`),
      kpi("7 · Critical activities", `${critNow.length}`, `Remaining work with TF ≤ 0 (current schedule)`),
      kpi("8 · Milestone achievement", pct(mr.rate, 0), `${mr.onTime} of ${mr.due} milestones due by data date achieved on time`)
    ].join("");

    // monthly
    const me = monthEnds();
    let prevT = 0;
    const cats = me.map(x => {
      const pvInc = ev.PVat(x.t) - ev.PVat(prevT);
      const evInc = prevT < DD ? ev.EVat(Math.min(x.t, DD)) - ev.EVat(prevT) : null;
      const partial = x.t > DD && prevT < DD;
      prevT = x.t;
      return { label: x.label, full: x.full + (partial ? " (to data date)" : ""), values: [pvInc, evInc] };
    });
    $("#monthlyLegend").innerHTML = `<span><i class="sw" style="background:#8fa3bf"></i>PV (baseline)</span><span><i class="sw" style="background:#0e3d7e"></i>EV (earned)</span>`;
    C.barChart($("#monthlyChart"), { cats, series: [{ name: "PV", color: "#8fa3bf" }, { name: "EV", color: "#0e3d7e" }], yFmt: (v, tt) => tt ? `€${eurK(v)}k` : (v / 1000).toFixed(0) + "M", height: 260, aria: "Monthly planned versus earned value" });

    // SPI trend
    const spiPts = me.filter(x => x.t <= DD).map(x => ({ n: nOf(x.t - 1), y: ev.EVat(x.t) / ev.PVat(x.t) }));
    spiPts.push({ n: nOf(DD), y: ev.SPI });
    C.lineChart($("#spiChart"), {
      series: [{ name: "Cumulative SPI", color: "#257de0", points: spiPts, marker: true }],
      yMin: 0.8, yMax: 1.1, yTicks: 6, yFmt: v => v.toFixed(2), height: 260, snap: 20,
      refLines: [{ y: 1, label: "SPI 1.00 = on plan", color: "#0a8a1f" }, { y: 0.95, label: "0.95 watch threshold", color: "#e0a000" }],
      xLabel: n => fd(C.n2d(n).toISOString().slice(0, 10)), aria: "SPI trend"
    });

    // weekly
    const wk = [];
    for (let k = 7; k >= 0; k--) {
      const t1 = DD - 5 * k, t0 = t1 - 5;
      if (t0 < 0) continue;
      const pv1 = ev.PVat(t1), pv0 = ev.PVat(t0), ev1 = ev.EVat(t1), ev0 = ev.EVat(t0);
      wk.push({ end: cal.date(t1 - 1), pw: (pv1 - pv0) / ev.BAC, aw: (ev1 - ev0) / ev.BAC, pc: pv1 / ev.BAC, ac: ev1 / ev.BAC, spi: ev1 / pv1 });
    }
    $("#weeklyTable").innerHTML = `<table><thead><tr><th>Week ending</th><th class="num">Planned this wk</th><th class="num">Actual this wk</th><th class="num">Cum. planned</th><th class="num">Cum. actual</th><th class="num">Cum. SPI</th></tr></thead><tbody>` +
      wk.map(w => `<tr><td class="nowrap">${fd(w.end)}</td><td class="num">${pct(w.pw, 2)}</td><td class="num ${w.aw < w.pw ? "neg" : "pos"}">${pct(w.aw, 2)}</td><td class="num">${pct(w.pc)}</td><td class="num">${pct(w.ac)}</td><td class="num">${w.spi.toFixed(3)}</td></tr>`).join("") + `</tbody></table>`;

    $("#monthlyTable").innerHTML = `<table><thead><tr><th>Month</th><th class="num">PV cum. (€k)</th><th class="num">EV cum. (€k)</th><th class="num">SV (€k)</th><th class="num">SPI</th><th class="num">Planned %</th><th class="num">Actual %</th></tr></thead><tbody>` +
      me.filter(x => x.t <= DD + 25).map(x => { const t = Math.min(x.t, DD), pv = ev.PVat(t), e = ev.EVat(t); return `<tr><td class="nowrap">${x.full}${x.t > DD ? " *" : ""}</td><td class="num">${eurK(pv)}</td><td class="num">${eurK(e)}</td>${`<td class="num ${e - pv < 0 ? "neg" : ""}">${eurK(e - pv)}</td>`}<td class="num">${(e / pv).toFixed(3)}</td><td class="num">${pct(pv / ev.BAC)}</td><td class="num">${pct(e / ev.BAC)}</td></tr>`; }).join("") +
      `</tbody></table><p class="small muted" style="padding:8px 12px">* Month in progress – values to the data date.</p>`;

    // health
    const fsShare = (() => { const all = D.activities.flatMap(a => a.preds); return all.filter(p => p.type === "FS").length / all.length; })();
    const noSucc = D.activities.filter(a => base.net.succs.get(a.id).length === 0).map(a => a.id);
    const noPred = D.activities.filter(a => a.preds.length === 0).map(a => a.id);
    const highFloat = cur.list.filter(r => !r.complete && r.tf > 44);
    const nearCrit = cur.list.filter(r => !r.complete && r.tf > 0 && r.tf <= 10);
    const negFloat = cur.list.filter(r => !r.complete && r.tf < 0);
    const H = [
      ["SPI (cumulative)", ev.SPI.toFixed(3), ev.SPI >= 0.95 ? "good" : ev.SPI >= 0.9 ? "warn" : "bad", "≥ 0.95 good, 0.90–0.95 watch"],
      ["Finish variance vs BL1", `${sgn(fv)} wd`, fv <= 0 ? "good" : fv <= 10 ? "warn" : "bad", "≤ 0 good, ≤ 10 wd watch"],
      ["Critical remaining activities", `${critNow.length}`, "info", "Single driving path to Take-Over"],
      ["Near-critical (TF 1–10 wd)", `${nearCrit.length}`, nearCrit.length > 5 ? "warn" : "good", nearCrit.map(r => r.id).join(", ") || "none"],
      ["Negative float activities", `${negFloat.length}`, negFloat.length ? "bad" : "good", "No imposed finish constraint – none expected"],
      ["Missing logic (open ends)", `${noSucc.length + noPred.length - 2}`, noSucc.length + noPred.length - 2 ? "bad" : "good", `Only start (${noPred.join(",")}) and finish (${noSucc.join(",")}) milestones open`],
      ["Leads (negative lags)", `${D.activities.flatMap(a => a.preds).filter(p => p.lag < 0).length}`, "good", "DCMA check: 0"],
      ["FS relationship share", pct(fsShare, 0), fsShare >= 0.9 ? "good" : "warn", "DCMA guide ≥ 90%; SS/FF used deliberately for overlapping rolling works"],
      ["High float (> 44 wd)", `${highFloat.length}`, highFloat.length > 2 ? "warn" : "good", highFloat.map(r => r.id + " (" + r.tf + ")").join(", ") || "none"],
      ["Milestone achievement rate", pct(mr.rate, 0), mr.rate >= 0.9 ? "good" : mr.rate >= 0.6 ? "warn" : "bad", `${mr.onTime}/${mr.due} due milestones on time`]
    ];
    const bcls = { good: "b-good", warn: "b-warn", bad: "b-bad", info: "b-info" }, blab = { good: "OK", warn: "Watch", bad: "Action", info: "Info" };
    $("#healthTable").innerHTML = `<table><thead><tr><th>Indicator</th><th class="num">Value</th><th>Status</th><th>Threshold / note</th></tr></thead><tbody>` +
      H.map(h => `<tr><td>${h[0]}</td><td class="num"><b>${h[1]}</b></td><td><span class="badge ${bcls[h[2]]}">${blab[h[2]]}</span></td><td class="small muted">${esc(h[3])}</td></tr>`).join("") + `</tbody></table>`;

    $("#kpiMilestones").innerHTML = msTable(milestoneRows(), true);
    renderMgmtSummary();
  }

  function recoveryScenario() {
    return WP.schedule(D, cal, { dataDate: DD, progress: D.progress, remOverride: Object.assign({}, state.remOverride, { A6020: Math.min(20, cur.R.get("A6020").rem) }), durDelta: Object.assign({}, state.durDelta, { A7000: Math.min(-8, state.durDelta.A7000 || 0) }) });
  }
  function renderMgmtSummary() {
    const fv = cur.projectFinish - base.projectFinish;
    const st = overallStatus();
    const critNow = cur.list.filter(r => r.critical && !r.milestone).sort((a, b) => a.ef - b.ef);
    const rec = recoveryScenario();
    const recSlip = rec.projectFinish - base.projectFinish;
    const turbinePathTF = Math.min(...["A5020", "A6040"].map(id => cur.R.get(id).tf));
    $("#mgmtSummary").innerHTML = `
      <div class="card-head"><div><h2>Management summary</h2><div class="sub">WF-100 · period ending ${fdLong(cal.date(DD))} · prepared from the current schedule and earned-value data</div></div><span class="badge ${st.cls}">${st.label}</span></div>
      <div class="grid g-2">
        <div>
          <h3>Current project performance</h3>
          <p>Actual progress is <b>${pct(ev.actualPct)}</b> against <b>${pct(ev.plannedPct)}</b> planned (SPI ${ev.SPI.toFixed(2)}, SV ${ev.SV < 0 ? "−" : ""}€${eurK(Math.abs(ev.SV))}k). All civil works and WTG supply are complete; erection and electrical works are in progress. The forecast Take-Over date is <b>${fdLong(cur.finishDate)}</b>, ${fv > 0 ? `<b>${fv} working days (${wdToCal(base.finishDate, cur.finishDate)} calendar days) later</b> than` : "in line with"} the baseline ${fdLong(base.finishDate)}.</p>
          <h3 class="mt">Main schedule concerns</h3>
          <ul class="list">
            <li>Late main transformer delivery (A4040, ${sgn(cur.R.get("A4040").ef - base.R.get("A4040").ef)} wd) moved the critical path to substation installation and grid energisation.</li>
            <li>Foundation overrun (A3040/A3050) consumed the float of the erection sequence; tower and rotor installation now carry only <b>${turbinePathTF} wd</b> float, entering the winter wind season.</li>
            <li>Remaining WTG deliveries (A4030) are constrained by heavy-haul night windows (${cur.R.get("A4030").rem} wd remaining).</li>
          </ul>
        </div>
        <div>
          <h3>Critical activities (current schedule)</h3>
          <ul class="list">${critNow.map(r => `<li><span class="mono">${r.id}</span> ${esc(r.act.name)} – ${r.started ? "in progress, forecast finish " + fd(r.finishDate) : "forecast start " + fd(r.startDate)}</li>`).join("")}</ul>
          <h3 class="mt">Recommended corrective actions</h3>
          <ol class="list">
            <li><b>Accelerate A6020</b> substation installation with a second shift and parallel protection/SCADA testing (target 28 → 20 wd remaining). Owner: Electrical BoP Manager.</li>
            <li><b>Secure the energisation slot</b> (A6030) with the network operator now and pre-agree protection settings to avoid waiting time.</li>
            <li><b>Cold pre-commissioning</b> of WTGs before back-feed is available to shorten A7000 (30 → 22 wd). Owner: Commissioning Manager.</li>
            <li><b>Protect the erection path</b>: daily weather-window planning and crane look-ahead so it does not become co-critical.</li>
          </ol>
          <div class="callout ${recSlip <= 0 ? "good" : "warn"} mt">Modelled effect of actions 1 + 3 (CPM re-run): forecast finish <b>${fdLong(rec.finishDate)}</b> (${sgn(recSlip)} wd vs baseline, recovering ${cur.projectFinish - rec.projectFinish} wd). ${recSlip > 0 ? "A residual delay remains – escalate as a potential extension-of-time / further acceleration decision." : ""} Critical path after recovery: <span class="mono">${rec.list.filter(r => r.critical && !r.milestone).sort((a, b) => a.ef - b.ef).map(r => r.id).join(" → ")}</span>.</div>
        </div>
      </div>`;
  }

  /* ======================================================================
     RISK
     ====================================================================== */
  function riskRows() {
    return D.risks.map(r => {
      const c = cur.R.get(r.activity);
      const tf = c.complete ? null : c.tf;
      const exposure = c.complete ? 0 : Math.max(0, r.impact - tf);
      return Object.assign({}, r, { tf, exposure, expected: r.probPct / 100 * exposure, act: actById.get(r.activity), complete: c.complete });
    });
  }
  function renderRisk() {
    const rows = riskRows();
    const pc = { High: "b-bad", Medium: "b-warn", Low: "b-good" };
    $("#riskTable").innerHTML = `<table><thead><tr><th>Risk ID</th><th>Risk description</th><th>Probability</th><th class="num">Schedule impact (wd)</th><th>Linked activity</th><th class="num">Current TF (wd)</th><th class="num">Finish exposure (wd)</th><th class="num">Expected delay (wd)</th><th>Risk owner</th><th>Mitigation measure</th><th>Current status</th></tr></thead><tbody>` +
      rows.map(r => `<tr class="${r.exposure > 0 ? "crit" : ""}"><td class="mono">${r.id}</td><td class="wide"><b>${esc(r.title)}</b><div class="small muted">${esc(r.desc)}</div></td><td><span class="badge ${pc[r.prob]}">${r.prob} · ${r.probPct}%</span></td><td class="num">${r.impact}</td><td class="small name"><span class="mono">${r.activity}</span> ${esc(r.act.name)}</td>${r.complete ? `<td class="num muted">done</td>` : tfCell(r.tf)}<td class="num ${r.exposure > 0 ? "neg" : ""}">${r.complete ? "–" : r.exposure}</td><td class="num">${r.complete ? "–" : r.expected.toFixed(1)}</td><td>${esc(r.owner)}</td><td class="small wide">${esc(r.mitigation)}</td><td><span class="badge ${/Closed|closed/.test(r.status) ? "b-neutral" : /escalated/.test(r.status) ? "b-bad" : /active/.test(r.status) ? "b-warn" : "b-info"}">${esc(r.status)}</span></td></tr>`).join("") +
      `</tbody></table><p class="small muted" style="padding:8px 12px">Finish exposure = max(0, schedule impact − current Total Float of the linked activity). Expected delay = probability × exposure. Risks on completed activities are closed or realised and no longer carry schedule exposure.</p>`;
    const open = rows.filter(r => !r.complete);
    C.scatter($("#riskChart"), {
      yMax: Math.max(20, ...open.map(r => r.exposure)) , yTitle: "Exposure beyond float (wd)", height: 300,
      points: open.map(r => ({ x: r.probPct, y: r.exposure, label: r.id, color: r.exposure > 0 ? "#dc3c3d" : "#257de0", tip: `<b>${r.id} – ${esc(r.title)}</b><div class="tt-row"><span>Probability</span><span>${r.probPct}%</span></div><div class="tt-row"><span>Impact / TF</span><span>${r.impact} / ${r.tf} wd</span></div><div class="tt-row"><span>Exposure</span><span>${r.exposure} wd</span></div>` })),
      aria: "Risk probability versus exposure"
    });
  }

  /* ======================================================================
     P6 MAPPING
     ====================================================================== */
  function renderP6() {
    const map = [
      ["WBS hierarchy (tree, codes 1.0–7.2)", "WBS window – WBS nodes and codes"],
      ["Activity schedule table", "Activities window – Activity ID, Name, Original Duration"],
      ["Gantt chart", "Activities window – Gantt Chart view / layouts"],
      ["Dependencies (FS/SS/FF + lag)", "Activity Relationships (Predecessors / Successors tabs)"],
      ["Critical path & float", "Schedule (F9) – Total Float, Free Float, Critical flag"],
      ["Network diagram", "Activity Network view"],
      ["Baseline comparison", "Maintain / Assign Baselines (BL Project Start/Finish, variance columns)"],
      ["Progress update", "Activity Status – Actual Start/Finish, Remaining Duration, Data Date"],
      ["KPI reporting", "Reports and layouts (earned value columns, tracking views)"],
      ["Responsible department", "OBS / Responsible Manager"],
      ["Lifecycle phase", "Activity Codes"],
      ["Site calendar", "Calendars (work week + holiday exceptions)"],
      ["Project folder", "EPS"],
      ["Delay what-if", "Copy of project / what-if schedule, re-schedule F9"]
    ];
    $("#p6Map").innerHTML = `<table><thead><tr><th>Website feature</th><th>Corresponding Primavera P6 functionality</th></tr></thead><tbody>${map.map(m => `<tr><td>${m[0]}</td><td>${m[1]}</td></tr>`).join("")}</tbody></table>`;
    const fsN = D.activities.flatMap(a => a.preds).length;
    $("#p6Structure").innerHTML = [
      ["EPS", D.project.eps],
      ["Project", `${D.project.id} – ${D.project.name}`],
      ["OBS", D.obs.join(" · ")],
      ["WBS", `${D.wbs.filter(w => !w.parent).length} level-1, ${D.wbs.filter(w => w.parent).length} level-2 elements`],
      ["Activities", `${D.activities.filter(a => a.dur).length} task-dependent activities + ${D.activities.filter(a => !a.dur).length} milestones`],
      ["Relationships", `${fsN} (FS, SS, FF with lags; no leads)`],
      ["Activity codes", "Lifecycle Phase (7 values)"],
      ["Calendar", D.project.calendarName],
      ["Baseline", `BL1 – approved at NTP, finish ${fd(base.finishDate)}`],
      ["Data date", fdLong(cal.date(DD))],
      ["Scheduling options", "Retained logic · Critical = TF ≤ 0 · TF = finish float"]
    ].map(k => `<dt>${k[0]}</dt><dd>${esc(k[1])}</dd>`).join("");

    const dict = [
      ["Activity ID", "Text", "Unique key (A = activity, MS = milestone), grouped by WBS number."],
      ["WBS code", "Text", "Two-level hierarchy, e.g. 3.2 = Civil Works › WTG Foundations."],
      ["Original duration", "Working days", "Planned duration on the site calendar. 0 = milestone."],
      ["Relationship type & lag", "FS/SS/FF/SF, wd", "Lags are in working days. No negative lags (leads) are used."],
      ["ES / EF", "Working-day index", "Index 0 = NTP (2 Mar 2026, start of day). EF = ES + duration is exclusive; displayed finish date = working day EF − 1."],
      ["LS / LF", "Working-day index", "LS = LF − duration. Open-ended activities take LF = project early finish."],
      ["Total Float", "Working days", "LS − ES (= LF − EF). Critical when ≤ 0."],
      ["Free Float", "Working days", "Smallest slack to any successor per relationship type (FS: S.ES − lag − EF; SS: S.ES − lag − ES; FF: S.EF − lag − EF)."],
      ["Actual start / finish", "Date", "Recorded at the status update; actual dates are fixed and not recalculated."],
      ["Remaining duration", "Working days", "Remaining work from the data date for in-progress activities."],
      ["Data date", "Date", "Mon 2 Nov 2026. Remaining work cannot be scheduled before it."],
      ["Progress logic", "Option", "Retained logic: in-progress activities keep FF links from predecessors; FS/SS links to started activities are satisfied."],
      ["% complete", "Percent", "Duration % = actual duration / (actual + remaining)."],
      ["Budget (BAC)", "EUR k", "Illustrative budgeted cost per activity, used to weight progress (PV/EV)."],
      ["PV / EV", "EUR k", "PV = Σ budget × baseline planned % (linear over baseline dates). EV = Σ budget × actual %."],
      ["SPI / SV", "Ratio / EUR k", "SPI = EV / PV; SV = EV − PV. Performance indicators in value, not calendar days."],
      ["Finish variance", "Working days", "Current finish − baseline finish (positive = late). Calendar-day equivalent shown where relevant."],
      ["Calendar", "Mon–Fri", "Weekends, German public holidays and site winter shutdown 24 Dec – 1 Jan are non-working."]
    ];
    $("#dataDict").innerHTML = `<table><thead><tr><th>Field / concept</th><th>Unit</th><th>Definition and assumption</th></tr></thead><tbody>${dict.map(d => `<tr><td><b>${d[0]}</b></td><td class="nowrap">${d[1]}</td><td>${d[2]}</td></tr>`).join("")}</tbody></table>`;
    $("#calSub").textContent = `${D.project.calendarName}. Weekends are always non-working.`;
    $("#calTable").innerHTML = `<table><thead><tr><th>Date</th><th>Day</th><th>Description</th></tr></thead><tbody>${D.calendar.holidays.map(h => `<tr><td class="nowrap">${fd(h.date)}</td><td>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][WP.parseISO(h.date).getUTCDay()]}</td><td>${h.name}</td></tr>`).join("")}</tbody></table>`;
  }

  /* ======================================================================
     ABOUT
     ====================================================================== */
  function renderAbout() {
    $("#skillsTraining").innerHTML = `<div class="skill"><div class="ic">P6</div><div><b>Primavera P6 Professional</b><div class="small muted">Completed Coursera training – project setup, WBS, activities, relationships, calendars, scheduling (F9), baselines and progress updating.</div><div class="src"><span class="badge b-info">Formal training</span></div></div></div>`;
    const practised = [
      ["WBS", "Work Breakdown Structure"], ["SCH", "Integrated Project Scheduling"], ["CPM", "Critical Path Method"], ["TF", "Schedule Float Analysis"],
      ["BL", "Baseline Management"], ["PRG", "Project Progress Monitoring"], ["SPI", "Schedule Performance Analysis"], ["KPI", "Project KPI Reporting"],
      ["RSK", "Risk Identification and Mitigation"], ["XLS", "Microsoft Excel"], ["PPM", "Project Portfolio Coordination"]
    ];
    const where = { WBS: "Page 2", SCH: "Page 2", CPM: "Page 3", TF: "Page 3", BL: "Page 4", PRG: "Page 4", SPI: "Page 5", KPI: "Page 5", RSK: "Risk register", XLS: "CSV exports / data model", PPM: "EPS/OBS structure" };
    $("#skillsPractice").innerHTML = practised.map(s => `<div class="skill"><div class="ic">${s[0]}</div><div><b>${s[1]}</b><div class="src"><span class="badge b-neutral">Case-study practice</span> <span class="small muted">${where[s[0]]}</span></div></div></div>`).join("");
  }

  /* ======================================================================
     EXPORTS
     ====================================================================== */
  function csv(rows) { return rows.map(r => r.map(v => { const s = v == null ? "" : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n"); }
  function download(name, text) {
    const blob = new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportCSV(kind) {
    if (kind === "activities") {
      const rows = [["Activity ID", "Activity Name", "WBS", "Responsible Dept (OBS)", "Lifecycle Phase", "Original Duration (wd)", "Predecessors", "Relationship Types", "BL Start", "BL Finish", "Early Start idx", "Early Finish idx", "Late Start idx", "Late Finish idx", "BL Total Float", "BL Free Float", "BL Critical", "Status", "Start (current)", "Finish (current)", "Start type", "Finish type", "Remaining Duration", "Current Total Float", "Finish Variance (wd)", "Budget (EUR k)"]];
      base.list.slice().sort((a, b) => a.id.localeCompare(b.id)).forEach(b => { const c = cur.R.get(b.id), a = b.act; rows.push([a.id, a.name, a.wbs, a.dept, a.phase, a.dur, predStr(a), relTypes(a), b.startDate, b.finishDate, b.es, b.ef, b.ls, b.lf, b.tf, b.ff, b.critical ? "Yes" : "No", c.status, c.startDate, c.finishDate, c.started ? "Actual" : "Forecast", c.complete ? "Actual" : "Forecast", c.rem, c.tf ?? "", c.ef - b.ef, a.budget]); });
      download("WF-100_activity_schedule.csv", csv(rows));
    } else if (kind === "wbs") {
      const rows = [["WBS Code", "WBS Name", "Parent", "Level", "Activities", "BL Start", "BL Finish", "Budget (EUR k)"]];
      D.wbs.forEach(w => {
        const acts = D.activities.filter(a => w.parent ? a.wbs === w.code : a.wbs.split(".")[0] === w.code.split(".")[0]);
        const rs = acts.map(a => base.R.get(a.id));
        rows.push([w.code, w.name, w.parent || "WF-100", w.parent ? 2 : 1, acts.length, cal.date(Math.min(...rs.map(r => r.es))), cal.date(Math.max(...rs.map(r => r.ef)) - 1), acts.reduce((s, a) => s + a.budget, 0)]);
      });
      download("WF-100_WBS.csv", csv(rows));
    } else if (kind === "risks") {
      const rows = [["Risk ID", "Risk", "Description", "Probability", "Probability %", "Schedule Impact (wd)", "Linked Activity", "Current Total Float (wd)", "Finish Exposure (wd)", "Expected Delay (wd)", "Owner", "Mitigation", "Status"]];
      riskRows().forEach(r => rows.push([r.id, r.title, r.desc, r.prob, r.probPct, r.impact, r.activity, r.complete ? "complete" : r.tf, r.exposure, r.expected.toFixed(1), r.owner, r.mitigation, r.status]));
      download("WF-100_risk_register.csv", csv(rows));
    }
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-export]"); if (b) exportCSV(b.dataset.export); });
  $("#btnPdf").onclick = () => {
    $$(".page").forEach(p => p.classList.remove("print-target"));
    $("#page-kpi").classList.add("print-target");
    window.print();
  };

  /* ======================================================================
     ROUTING
     ====================================================================== */
  const PAGES = ["overview", "schedule", "cpm", "progress", "kpi", "risk", "p6", "about"];
  const RENDER = { overview: renderOverview, schedule: renderSchedule, cpm: renderCPM, progress: renderProgress, kpi: renderKPI, risk: renderRisk, p6: renderP6, about: renderAbout };
  function renderPage(p) { RENDER[p](); state.dirty.delete(p); }
  function go(p) {
    if (!PAGES.includes(p)) p = "overview";
    state.page = p;
    $$(".page").forEach(s => s.classList.toggle("active", s.id === "page-" + p));
    $$("#nav a").forEach(a => a.classList.toggle("active", a.dataset.page === p));
    $("#crumbPage").textContent = $(`#nav a[data-page="${p}"]`).lastChild.textContent.trim();
    if (state.dirty.has(p)) renderPage(p);
    $("#sidebar").classList.remove("open");
  }
  window.addEventListener("hashchange", () => { go(location.hash.slice(1)); window.scrollTo(0, 0); });
  $("#menuBtn").onclick = () => $("#sidebar").classList.toggle("open");
  // Tree interaction
  document.addEventListener("click", e => {
    const n = e.target.closest(".tree .node"); if (!n) return;
    const li = n.parentElement; if (li.querySelector("ul")) li.classList.toggle("open");
  });
  $("#treeExpand").onclick = () => $$("#wbsTree li").forEach(li => li.classList.add("open"));
  $("#treeCollapse").onclick = () => $$("#wbsTree li").forEach(li => li.classList.toggle("open", li.classList.contains("lvl0")));
  let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { PAGES.forEach(p => state.dirty.add(p)); renderPage(state.page); }, 200); });

  /* ======================================================================
     PRESENTATION MODE
     ====================================================================== */
  function slides() {
    const fv = cur.projectFinish - base.projectFinish;
    const critB = base.list.filter(r => r.critical && !r.milestone).sort((a, b) => a.es - b.es).map(r => r.id);
    const demo = { id: "A4040" }; demo.slip = WP.schedule(D, cal, { durDelta: { A4040: 10 } }).projectFinish - base.projectFinish;
    return [
      { page: "schedule", focus: "#wbsTree", min: "Minute 1", title: "Project scope and WBS", body: `<p>WF-100 is a simulated 100 MW onshore wind farm in Northern Germany: 20 turbines, from tender handover to Take-Over in a ${base.projectFinish}-working-day baseline.</p><ul><li>Scope is broken into 7 level-1 WBS elements – PM, Engineering, Civil, Procurement & Logistics, Turbine Installation, Electrical, Commissioning – and ${D.wbs.filter(w => w.parent).length} level-2 work packages.</li><li>Each activity has an owner from the OBS (department), so progress and accountability roll up cleanly.</li><li>The WBS matches how I would set it up in P6: EPS › project › WBS › activities.</li></ul>` },
      { page: "schedule", focus: "#gantt", min: "Minute 2", title: "Integrated schedule and dependencies", body: `<p>${D.activities.length} activities and milestones are linked with ${D.activities.flatMap(a => a.preds).length} relationships on a site calendar with German holidays and a winter shutdown.</p><ul><li>FS for hand-offs (design approval → excavation), SS/FF with lags for rolling works – e.g. concrete pours start 10 wd after excavation starts and finish 10 wd after it.</li><li>Procurement is integrated: turbine manufacturing and transformer supply drive installation and energisation.</li><li>Logic checks: no circular logic (topological sort), no leads, only the start and finish milestones are open-ended.</li></ul>` },
      { page: "cpm", focus: "#network", min: "Minute 3", title: "Critical path and float analysis", body: `<p>The forward and backward passes are calculated in the browser. Baseline finish: <b>${fdLong(base.finishDate)}</b>.</p><ul><li>Baseline critical path: ${critB.join(" → ")}.</li><li>Total Float shows how far an activity can slip before the finish moves; Free Float shows how far before the next activity moves.</li><li>What-if example, calculated live: delaying ${demo.id} by 10 wd uses its ${base.R.get(demo.id).tf} wd Total Float and moves completion by ${demo.slip} wd.</li></ul>` },
      { page: "progress", focus: "#bvcGantt", min: "Minute 4", title: "Baseline and progress deviations", body: `<p>Status at data date ${fdLong(cal.date(DD))}: foundations overran, deliveries slowed and the main transformer arrived late.</p><ul><li>Forecast Take-Over moved to <b>${fdLong(cur.finishDate)}</b> – ${sgn(fv)} wd vs baseline.</li><li>The critical path shifted from the foundations/erection chain to transformer → substation installation → energisation → commissioning.</li><li>Actual, baseline and forecast dates are kept separate; the baseline is never overwritten.</li></ul>` },
      { page: "kpi", focus: "#mgmtSummary", min: "Minute 5", title: "Project KPIs and corrective actions", body: `<p>SPI is <b>${ev.SPI.toFixed(2)}</b> (EV ${eur(ev.EV)} vs PV ${eur(ev.PV)}), planned ${pct(ev.plannedPct)} vs actual ${pct(ev.actualPct)}.</p><ul><li>SPI and SV are value-based indicators; the date impact comes from the CPM forecast – I report both.</li><li>Corrective actions target the critical path: second shift on the substation, early energisation slot, cold pre-commissioning; modelled recovery brings finish to ${fdLong(recoveryScenario().finishDate)}.</li><li>Risks are prioritised by exposure beyond float, which links the risk register directly to the schedule.</li></ul>` }
    ];
  }
  const pres = { i: 0, t0: 0, timer: null };
  function presShow() {
    const S = slides(), s = S[pres.i];
    location.hash = s.page;
    $("#presBody").innerHTML = `<div class="min">${s.min} of 5</div><h3>${s.title}</h3>${s.body}`;
    $("#presDots").innerHTML = S.map((_, k) => `<i class="${k <= pres.i ? "on" : ""}"></i>`).join("");
    $("#presPrev").disabled = pres.i === 0;
    $("#presNext").textContent = pres.i === S.length - 1 ? "Finish" : "Next →";
    $$(".spotlight").forEach(x => x.classList.remove("spotlight"));
    setTimeout(() => { const f = $(s.focus); if (f) { const card = f.closest(".card") || f; card.classList.add("spotlight"); card.scrollIntoView({ behavior: "smooth", block: "start" }); } }, 60);
  }
  $("#btnPresent").onclick = () => {
    pres.i = 0; pres.t0 = Date.now();
    $("#present").classList.add("on");
    clearInterval(pres.timer);
    pres.timer = setInterval(() => { const s = Math.floor((Date.now() - pres.t0) / 1000); $("#presTimer").textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")} / 05:00`; }, 500);
    presShow();
  };
  const presClose = () => { $("#present").classList.remove("on"); clearInterval(pres.timer); $$(".spotlight").forEach(x => x.classList.remove("spotlight")); };
  $("#presNext").onclick = () => { if (pres.i >= 4) presClose(); else { pres.i++; presShow(); } };
  $("#presPrev").onclick = () => { if (pres.i > 0) { pres.i--; presShow(); } };
  $("#presClose").onclick = presClose;
  document.addEventListener("keydown", e => { if (!$("#present").classList.contains("on")) return; if (e.key === "ArrowRight") $("#presNext").click(); if (e.key === "ArrowLeft") $("#presPrev").click(); if (e.key === "Escape") presClose(); });

  /* ------------------------------------------------------------ Boot */
  try {
    recompute();
    renderStrip();
    go(location.hash.slice(1) || "overview");
  } catch (err) {
    document.querySelector(".content").innerHTML = `<div class="callout bad"><h3>Schedule calculation error</h3>${esc(err.message)}</div>`;
    console.error(err);
  }
})();
