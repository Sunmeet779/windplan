/* ==========================================================================
   WINDPLAN – Calendar + CPM scheduling engine + earned value
   --------------------------------------------------------------------------
   Duration convention (documented in the Data Dictionary):
   • Time is measured in working-day indices of the project calendar.
     Index 0 = first working day (Notice to Proceed, start of day).
   • ES is the index of the first working day of an activity (start of day).
   • EF = ES + Duration is exclusive (start of the day after the last working
     day). The displayed finish date is therefore the working day EF − 1.
   • LS = LF − Duration, Total Float = LS − ES (= LF − EF).
   • Relationship constraints with lag L (successor S, predecessor P):
       FS: S.ES ≥ P.EF + L      SS: S.ES ≥ P.ES + L
       FF: S.EF ≥ P.EF + L      SF: S.EF ≥ P.ES + L
   • Critical = Total Float ≤ 0 (P6 default "Total Float ≤ 0").
   • Progressed schedules use the data date (DD) as the earliest time
     remaining work can occur and "retained logic" for in-progress work:
     an in-progress activity's remaining duration starts at the DD and its
     finish still honours FF/SF links from predecessors.
   ========================================================================== */

(function () {
  const DAY = 864e5;

  function parseISO(s) { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); }
  function iso(d) { return d.toISOString().slice(0, 10); }

  /* ---------------------------------------------------------------- Calendar */
  function Calendar(startISO, cal) {
    this.start = parseISO(startISO);
    this.workweek = new Set(cal.workweek);
    this.holidays = new Map(cal.holidays.map(h => [h.date, h.name]));
    this.days = [];          // index -> ISO date
    this.lookup = new Map(); // ISO date -> index
    this.extend(600);
  }
  Calendar.prototype.isWorking = function (d) {
    return this.workweek.has(d.getUTCDay()) && !this.holidays.has(iso(d));
  };
  Calendar.prototype.extend = function (n) {
    let d = this.days.length ? new Date(parseISO(this.days[this.days.length - 1]).getTime() + DAY) : new Date(this.start);
    while (this.days.length < n) {
      if (this.isWorking(d)) { this.lookup.set(iso(d), this.days.length); this.days.push(iso(d)); }
      d = new Date(d.getTime() + DAY);
    }
  };
  /* Working day index -> ISO date */
  Calendar.prototype.date = function (i) {
    if (i >= this.days.length) this.extend(i + 50);
    return this.days[Math.max(0, i)];
  };
  /* ISO date -> working day index (next working day if non-working) */
  Calendar.prototype.index = function (s) {
    let d = parseISO(s);
    for (let k = 0; k < 14; k++) {
      const key = iso(d);
      if (this.lookup.has(key)) return this.lookup.get(key);
      d = new Date(d.getTime() + DAY);
    }
    throw new Error("Date outside calendar: " + s);
  };
  /* Start date of an activity at index es */
  Calendar.prototype.startDate = function (es) { return this.date(es); };
  /* Finish date of an activity with exclusive finish index ef */
  Calendar.prototype.finishDate = function (ef, dur) { return dur === 0 ? this.date(ef) : this.date(ef - 1); };
  /* Number of calendar days between two ISO dates */
  Calendar.prototype.calendarDays = function (a, b) { return Math.round((parseISO(b) - parseISO(a)) / DAY); };

  /* ------------------------------------------------------- Network building */
  function buildNetwork(acts) {
    const byId = new Map(acts.map(a => [a.id, a]));
    const succs = new Map(acts.map(a => [a.id, []]));
    acts.forEach(a => a.preds.forEach(p => {
      if (!byId.has(p.id)) throw new Error(`Unknown predecessor ${p.id} on ${a.id}`);
      succs.get(p.id).push({ id: a.id, type: p.type, lag: p.lag || 0 });
    }));
    // Kahn topological sort – detects accidental circular logic
    const indeg = new Map(acts.map(a => [a.id, new Set(a.preds.map(p => p.id)).size]));
    const queue = acts.filter(a => indeg.get(a.id) === 0).map(a => a.id);
    const order = [];
    while (queue.length) {
      const id = queue.shift();
      order.push(id);
      const seen = new Set();
      succs.get(id).forEach(s => {
        if (seen.has(s.id)) return; seen.add(s.id);
        indeg.set(s.id, indeg.get(s.id) - 1);
        if (indeg.get(s.id) === 0) queue.push(s.id);
      });
    }
    if (order.length !== acts.length) {
      const loop = acts.filter(a => !order.includes(a.id)).map(a => a.id);
      throw new Error("Circular relationship detected among: " + loop.join(", "));
    }
    return { byId, succs, order };
  }

  /* --------------------------------------------------------------- Schedule
     opts.dataDate  : working-day index of the data date (0 for the plan)
     opts.progress  : { id: { as, af, rem } } with ISO dates
     opts.durDelta  : { id: extra working days } (what-if simulation)
     opts.remOverride: { id: remaining duration } (progress simulation)        */
  function schedule(D, cal, opts = {}) {
    const acts = D.activities;
    const net = buildNetwork(acts);
    const dd = opts.dataDate || 0;
    const prog = opts.progress || {};
    const delta = opts.durDelta || {};
    const remOv = opts.remOverride || {};
    const R = new Map();

    // Initialise status & durations
    acts.forEach(a => {
      const dur = a.dur + (delta[a.id] || 0);
      const p = prog[a.id];
      const r = { id: a.id, act: a, dur, status: "Not Started", milestone: a.dur === 0 };
      if (p && p.af) {
        r.status = "Completed";
        r.es = cal.index(p.as);
        r.ef = a.dur === 0 ? (a.ms === "finish" ? cal.index(p.af) + 1 : cal.index(p.as)) : cal.index(p.af) + 1;
        if (a.dur === 0) r.es = r.ef;
        r.rem = 0;
        r.actualDur = r.ef - r.es;
      } else if (p && p.as) {
        r.status = "In Progress";
        r.es = cal.index(p.as);
        r.rem = (remOv[a.id] != null ? remOv[a.id] : p.rem) + (delta[a.id] || 0);
        r.actualDur = dd - r.es;
      } else {
        r.rem = dur;
        r.actualDur = 0;
      }
      r.started = r.status !== "Not Started";
      r.complete = r.status === "Completed";
      r.drivers = [];
      R.set(a.id, r);
    });

    // ---- Forward pass
    net.order.forEach(id => {
      const r = R.get(id);
      if (r.complete) return;
      let startC = r.started ? r.es : dd, finishC = -Infinity;
      const cons = [];
      r.act.preds.forEach(p => {
        const P = R.get(p.id), lag = p.lag || 0;
        if (p.type === "FS" && !r.started) cons.push({ p, kind: "s", v: P.ef + lag });
        if (p.type === "SS" && !r.started) cons.push({ p, kind: "s", v: P.es + lag });
        if (p.type === "FF") cons.push({ p, kind: "f", v: P.ef + lag });
        if (p.type === "SF") cons.push({ p, kind: "f", v: P.es + lag });
      });
      cons.forEach(c => { if (c.kind === "s") startC = Math.max(startC, c.v); else finishC = Math.max(finishC, c.v); });
      if (r.started) {
        r.ef = Math.max(dd + r.rem, finishC);
      } else {
        r.es = Math.max(startC, finishC - r.dur);
        r.ef = r.es + r.dur;
      }
      // driving relationships: those whose constraint equals the result
      r.drivers = cons.filter(c => (c.kind === "s" ? c.v === r.es : c.v === r.ef)).map(c => c.p.id);
    });

    const projectFinish = Math.max(...[...R.values()].map(r => r.ef));

    // ---- Backward pass
    [...net.order].reverse().forEach(id => {
      const r = R.get(id);
      if (r.complete) { r.lf = r.ef; r.ls = r.es; r.tf = null; r.ff = null; return; }
      let lf = projectFinish;
      net.succs.get(id).forEach(s => {
        const S = R.get(s.id);
        if (S.complete) return;
        const L = s.lag;
        if (s.type === "FS" && !S.started) lf = Math.min(lf, S.ls - L);
        if (s.type === "SS" && !S.started && !r.started) lf = Math.min(lf, S.ls - L + r.dur);
        if (s.type === "FF") lf = Math.min(lf, S.lf - L);
        if (s.type === "SF" && !r.started) lf = Math.min(lf, S.lf - L + r.dur);
      });
      r.lf = lf;
      r.ls = r.started ? lf - r.rem : lf - r.dur;
      r.tf = r.lf - r.ef;  // identical to LS − ES for not-started activities
    });

    // ---- Free float
    R.forEach(r => {
      if (r.complete) return;
      let ff = Infinity, any = false;
      net.succs.get(r.id).forEach(s => {
        const S = R.get(s.id);
        if (S.complete) return;
        const L = s.lag;
        let v = null;
        if (s.type === "FS" && !S.started) v = S.es - L - r.ef;
        if (s.type === "SS" && !S.started && !r.started) v = S.es - L - r.es;
        if (s.type === "FF") v = S.ef - L - r.ef;
        if (s.type === "SF" && !r.started) v = S.ef - L - r.es;
        if (v !== null) { ff = Math.min(ff, v); any = true; }
      });
      if (!any) ff = projectFinish - r.ef;
      r.ff = Math.min(ff, r.tf);
    });

    R.forEach(r => {
      r.critical = !r.complete && r.tf <= 0;
      r.startDate = cal.startDate(r.es);
      r.finishDate = cal.finishDate(r.ef, r.milestone ? 0 : 1);
      if (r.milestone) r.startDate = r.finishDate = r.act.ms === "finish" ? cal.date(r.ef - 1) : cal.date(r.es);
      r.lateStartDate = r.complete ? null : cal.startDate(r.ls);
      r.lateFinishDate = r.complete ? null : (r.milestone ? (r.act.ms === "finish" ? cal.date(r.lf - 1) : cal.date(r.ls)) : cal.date(r.lf - 1));
      r.pct = r.complete ? 1 : r.started ? (r.actualDur + r.rem > 0 ? r.actualDur / (r.actualDur + r.rem) : 0) : 0;
      r.remStart = r.complete ? null : (r.started ? dd : r.es); // remaining-work start
    });

    return {
      R, net, dataDate: dd, projectFinish,
      finishDate: cal.date(projectFinish - 1),
      criticalIds: [...R.values()].filter(r => r.critical).map(r => r.id),
      list: net.order.map(id => R.get(id))
    };
  }

  /* --------------------------------------------- Critical path chain (driving)
     Walk back from the finish activity through driving + critical links. */
  function criticalChains(S) {
    const crit = new Set(S.criticalIds);
    const edges = [];
    S.list.forEach(r => {
      if (!crit.has(r.id)) return;
      r.act.preds.forEach(p => {
        if (crit.has(p.id) && r.drivers.includes(p.id)) edges.push({ from: p.id, to: r.id, type: p.type, lag: p.lag || 0 });
      });
    });
    return edges;
  }

  /* ------------------------------------------------------- Earned value
     Weighting: budgeted cost (EUR k). Planned % per activity is linear over
     its BASELINE working days; actual % is duration-based percent complete
     (actual duration / (actual + remaining)). */
  function plannedPct(b, t) {
    if (b.dur === 0) return t >= b.es ? 1 : 0;
    return Math.min(1, Math.max(0, (t - b.es) / b.dur));
  }
  function actualPctAt(c, t, dd) {
    if (!c.started) return 0;
    if (c.complete) {
      const d = c.ef - c.es; if (d <= 0) return t >= c.es ? 1 : 0;
      return Math.min(1, Math.max(0, (t - c.es) / d));
    }
    if (t >= dd) return c.pct;
    const d = dd - c.es; if (d <= 0) return 0;
    return c.pct * Math.min(1, Math.max(0, (t - c.es) / d));
  }
  /* forecast % for t ≥ DD, remaining work spread linearly over remaining dates */
  function forecastPctAt(c, t, dd) {
    if (c.complete) return 1;
    const base = c.pct;
    const s = c.started ? dd : c.es, e = c.ef;
    if (e <= s) return t >= s ? 1 : base;
    return base + (1 - base) * Math.min(1, Math.max(0, (t - s) / (e - s)));
  }

  function earnedValue(D, base, cur) {
    const acts = D.activities;
    const BAC = acts.reduce((s, a) => s + a.budget, 0);
    const dd = cur.dataDate;
    const PVat = t => acts.reduce((s, a) => s + a.budget * plannedPct(base.R.get(a.id), t), 0);
    const EVat = t => acts.reduce((s, a) => s + a.budget * actualPctAt(cur.R.get(a.id), t, dd), 0);
    const FCat = t => acts.reduce((s, a) => s + a.budget * forecastPctAt(cur.R.get(a.id), t, dd), 0);
    const PV = PVat(dd), EV = EVat(dd);
    return { BAC, PV, EV, SV: EV - PV, SPI: PV ? EV / PV : 1, PVat, EVat, FCat, plannedPct: PV / BAC, actualPct: EV / BAC };
  }

  window.WP = { Calendar, schedule, criticalChains, earnedValue, buildNetwork, plannedPct, parseISO, iso };
})();
