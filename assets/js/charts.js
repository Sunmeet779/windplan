/* ==========================================================================
   WINDPLAN – lightweight SVG chart helpers (no external libraries)
   ========================================================================== */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const DAY = 864e5;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function el(tag, attrs = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, str, attrs = {}) {
    const t = el("text", Object.assign({ x, y, "font-size": 11, fill: "#4a5872" }, attrs), parent);
    t.textContent = str; return t;
  }
  const d2n = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  const n2d = n => new Date(n * DAY);
  function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); for (const k of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p; return 10 * p; }

  /* ------------------------------------------------------------ Tooltip */
  const tip = () => document.getElementById("tooltip");
  function showTip(evt, html) {
    const t = tip(); t.innerHTML = html; t.style.display = "block";
    const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
    t.style.left = x + "px"; t.style.top = y + "px";
  }
  function hideTip() { tip().style.display = "none"; }
  function bindTip(node, html) {
    node.addEventListener("mousemove", e => showTip(e, typeof html === "function" ? html() : html));
    node.addEventListener("mouseleave", hideTip);
    node.style.cursor = "default";
  }

  /* ------------------------------------------------------------ Month axis */
  function monthTicks(fromN, toN) {
    const out = [];
    let d = n2d(fromN); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    while (d.getTime() / DAY <= toN) {
      out.push({ n: d.getTime() / DAY, label: MONTHS[d.getUTCMonth()] + (d.getUTCMonth() === 0 || out.length === 0 ? " " + String(d.getUTCFullYear()).slice(2) : ""), year: d.getUTCFullYear(), m: d.getUTCMonth() });
      d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    }
    return out;
  }

  /* ======================================================================
     GANTT
     rows: {kind:"group", label, level} |
           {kind:"act", id, code, label, critical, bars:[{start,end,color,h,dy,opacity,tip}], ms:{date,color}, tip}
     links: [{from, to, type, critical}]
     ====================================================================== */
  function gantt(container, o) {
    container.innerHTML = "";
    const rowH = o.rowH || 24, headH = 38, labelW = o.labelW || 300;
    const fromN = d2n(o.from) - 7, toN = d2n(o.to) + 21;
    const minPx = o.pxPerDay || 2.4;
    const avail = Math.max(container.clientWidth - labelW - 10, 300);
    const ppd = Math.max(minPx, avail / (toN - fromN));
    const W = labelW + (toN - fromN) * ppd + 10;
    const H = headH + o.rows.length * rowH + 8;
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.aria || "Gantt chart" }, container);
    const X = n => labelW + (n - fromN) * ppd;

    // header + grid
    const ticks = monthTicks(fromN, toN);
    el("rect", { x: 0, y: 0, width: W, height: headH, fill: "#f2f5fa" }, svg);
    ticks.forEach(t => {
      const x = X(t.n);
      if (x < labelW) return;
      el("line", { x1: x, x2: x, y1: headH - 16, y2: H, stroke: "#e7ebf1" }, svg);
      text(svg, x + 4, headH - 10, t.label, { "font-size": 10.5, fill: "#4a5872" });
    });
    // year labels
    const years = [...new Set(ticks.map(t => t.year))];
    years.forEach(y => {
      const first = ticks.find(t => t.year === y);
      const x = Math.max(X(first.n), labelW);
      text(svg, x + 4, 14, String(y), { "font-size": 10.5, fill: "#12305a", "font-weight": 700 });
    });
    el("line", { x1: 0, x2: W, y1: headH, y2: headH, stroke: "#c5cedb" }, svg);
    text(svg, 10, headH - 10, o.labelHeader || "Activity", { "font-size": 10.5, fill: "#12305a", "font-weight": 700 });

    const yOf = {};
    const rowsG = el("g", {}, svg);
    o.rows.forEach((r, i) => {
      const y = headH + i * rowH;
      if (r.kind === "group") {
        el("rect", { x: 0, y, width: W, height: rowH, fill: r.level === 1 ? "#e9eef6" : "#f4f7fb" }, rowsG);
        text(rowsG, 8 + (r.level - 1) * 12, y + rowH / 2 + 4, r.label, { "font-size": 11.5, fill: "#0b1f3a", "font-weight": r.level === 1 ? 700 : 600 });
        return;
      }
      yOf[r.id] = y + rowH / 2;
      el("line", { x1: 0, x2: W, y1: y + rowH, y2: y + rowH, stroke: "#f0f2f6" }, rowsG);
      const lab = text(rowsG, r.code ? 20 : 12, y + rowH / 2 + 4, "", { "font-size": 11.5, fill: r.critical ? "#b3261e" : "#14213d" });
      const code = el("tspan", { "font-family": "ui-monospace, Menlo, monospace", "font-size": 10.5, fill: "#7a879c" }, lab); code.textContent = r.code + "  ";
      const nm = el("tspan", {}, lab);
      const maxChars = Math.floor((labelW - 26 - (r.code ? r.code.length * 6.5 + 12 : 0)) / 6.1);
      nm.textContent = r.label.length > maxChars ? r.label.slice(0, maxChars - 1) + "…" : r.label;
      const hit = el("rect", { x: 0, y, width: W, height: rowH, fill: "transparent" }, rowsG);
      if (r.tip) bindTip(hit, r.tip);
    });

    // label column divider
    el("line", { x1: labelW - 0.5, x2: labelW - 0.5, y1: 0, y2: H, stroke: "#c5cedb" }, svg);

    // links (drawn under bars)
    const linkG = el("g", { fill: "none" }, svg);
    const pos = {}; // id -> {s,e,y}
    o.rows.forEach(r => {
      if (r.kind !== "act") return;
      const main = r.linkBar || (r.bars && r.bars[r.bars.length - 1]);
      if (r.ms) pos[r.id] = { s: X(d2n(r.ms.date)) + (r.ms.finish ? ppd : 0), e: X(d2n(r.ms.date)) + (r.ms.finish ? ppd : 0), y: yOf[r.id] };
      else if (main) pos[r.id] = { s: X(d2n(main.start)), e: X(d2n(main.end) + 1), y: yOf[r.id] };
    });
    if (o.links) {
      o.links.forEach(l => {
        const a = pos[l.from], b = pos[l.to]; if (!a || !b) return;
        const fromX = (l.type === "SS" || l.type === "SF") ? a.s : a.e;
        const toX = (l.type === "FF" || l.type === "SF") ? b.e : b.s;
        const stroke = l.critical ? "#dc3c3d" : "#9aa6b8";
        let d;
        const toRight = l.type === "FF" || l.type === "SF";
        if (!toRight) {
          const mx = Math.max(fromX + 6, Math.min(toX - 6, fromX + 6));
          d = `M${fromX},${a.y} H${mx} V${b.y} H${toX - 1}`;
        } else {
          const mx = Math.max(fromX, toX) + 8;
          d = `M${fromX},${a.y} H${mx} V${b.y} H${toX + 1}`;
        }
        el("path", { d, stroke, "stroke-width": l.critical ? 1.4 : 1, opacity: l.critical ? 0.9 : 0.65 }, linkG);
        // arrow head
        const ax = toRight ? toX + 1 : toX - 1, dir = toRight ? -1 : 1;
        el("path", { d: `M${ax},${b.y} l${-4 * dir},-3 v6 z`, fill: stroke, stroke: "none" }, linkG);
      });
    }

    // bars
    const barG = el("g", {}, svg);
    o.rows.forEach(r => {
      if (r.kind !== "act") return;
      const yc = yOf[r.id];
      (r.bars || []).forEach(b => {
        const x1 = X(d2n(b.start)), x2 = X(d2n(b.end) + 1);
        const h = b.h || 12, y = yc - h / 2 + (b.dy || 0);
        const rect = el("rect", { x: x1, y, width: Math.max(2, x2 - x1 - 1), height: h, rx: Math.min(3, h / 3), fill: b.color, opacity: b.opacity || 1, stroke: b.stroke || null, "stroke-dasharray": b.dash || null }, barG);
        if (b.tip || r.tip) bindTip(rect, b.tip || r.tip);
      });
      if (r.ms) {
        const x = X(d2n(r.ms.date)) + (r.ms.finish ? ppd : 0), s = 6;
        const m = el("path", { d: `M${x},${yc - s} L${x + s},${yc} L${x},${yc + s} L${x - s},${yc} Z`, fill: r.ms.color || "#0b1f3a", stroke: "#fff", "stroke-width": 1.5 }, barG);
        if (r.ms.ghost) {
          const gx = X(d2n(r.ms.ghost)) + (r.ms.finish ? ppd : 0);
          el("path", { d: `M${gx},${yc - s + 1} L${gx + s - 1},${yc} L${gx},${yc + s - 1} L${gx - s + 1},${yc} Z`, fill: "none", stroke: "#8fa3bf", "stroke-width": 1.5 }, barG).parentNode.insertBefore(barG.lastChild, m);
        }
        if (r.tip) bindTip(m, r.tip);
      }
    });

    // data date & today lines
    (o.vlines || []).forEach(v => {
      const x = X(d2n(v.date));
      el("line", { x1: x, x2: x, y1: headH - 4, y2: H, stroke: v.color || "#0b1f3a", "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
      el("rect", { x: x - 1, y: 0, width: v.label.length * 6 + 10, height: 15, fill: v.color || "#0b1f3a", rx: 2 }, svg);
      text(svg, x + 4, 11, v.label, { fill: "#fff", "font-size": 10, "font-weight": 600 });
    });
    return svg;
  }

  /* ======================================================================
     NETWORK DIAGRAM (activity-on-node)
     ====================================================================== */
  function network(container, S, o = {}) {
    container.innerHTML = "";
    const list = S.list.filter(r => !o.only || o.only.has(r.id));
    const ids = new Set(list.map(r => r.id));
    const rank = {};
    S.net.order.forEach(id => {
      if (!ids.has(id)) return;
      const r = S.R.get(id);
      const pr = r.act.preds.filter(p => ids.has(p.id)).map(p => rank[p.id] + 1);
      rank[id] = pr.length ? Math.max(...pr) : 0;
    });
    const cols = {};
    list.forEach(r => (cols[rank[r.id]] = cols[rank[r.id]] || []).push(r));
    Object.values(cols).forEach(c => c.sort((a, b) => (b.critical - a.critical) || a.act.wbs.localeCompare(b.act.wbs) || a.es - b.es));
    const NW = 150, NH = 74, GX = 46, GY = 16, PAD = 16;
    const nCols = Math.max(...Object.keys(cols).map(Number)) + 1;
    const maxRows = Math.max(...Object.values(cols).map(c => c.length));
    const W = PAD * 2 + nCols * NW + (nCols - 1) * GX, H = PAD * 2 + maxRows * NH + (maxRows - 1) * GY;
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "CPM network diagram" }, container);
    const P = {};
    Object.entries(cols).forEach(([c, arr]) => arr.forEach((r, i) => { P[r.id] = { x: PAD + c * (NW + GX), y: PAD + i * (NH + GY) }; }));

    const crit = new Set(S.criticalIds);
    const edgeG = el("g", { fill: "none" }, svg);
    list.forEach(r => r.act.preds.forEach(p => {
      if (!ids.has(p.id)) return;
      const a = P[p.id], b = P[r.id];
      const driving = crit.has(p.id) && crit.has(r.id) && r.drivers.includes(p.id);
      const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2;
      const dx = Math.max(20, (x2 - x1) / 2);
      el("path", { d: `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2 - 4},${y2}`, stroke: driving ? "#dc3c3d" : "#b4bfcf", "stroke-width": driving ? 2 : 1.1 }, edgeG);
      el("path", { d: `M${x2},${y2} l-6,-3.5 v7 z`, fill: driving ? "#dc3c3d" : "#b4bfcf" }, edgeG);
      if (p.type !== "FS" || p.lag) {
        const lx = x2 - 30, ly = y2 - 4;
        const lbl = p.type + (p.lag ? "+" + p.lag : "");
        el("rect", { x: lx - 3, y: ly - 9, width: lbl.length * 6 + 6, height: 12, rx: 2, fill: "#fff", stroke: driving ? "#dc3c3d" : "#c5cedb" }, edgeG);
        text(edgeG, lx, ly, lbl, { "font-size": 9, fill: driving ? "#b3261e" : "#4a5872", "font-weight": 600 });
      }
    }));

    const nodeG = el("g", {}, svg);
    list.forEach(r => {
      const { x, y } = P[r.id], c = r.critical, hl = o.highlight && o.highlight.has(r.id);
      const g = el("g", { transform: `translate(${x},${y})` }, nodeG);
      el("rect", { width: NW, height: NH, rx: 5, fill: c ? "#fdecec" : "#fff", stroke: hl ? "#257de0" : c ? "#dc3c3d" : "#8fa3bf", "stroke-width": hl ? 2.5 : c ? 1.6 : 1 }, g);
      el("rect", { width: NW, height: 18, rx: 5, fill: c ? "#dc3c3d" : "#12305a" }, g);
      el("rect", { y: 12, width: NW, height: 6, fill: c ? "#dc3c3d" : "#12305a" }, g);
      text(g, 6, 13, r.id, { fill: "#fff", "font-size": 10.5, "font-weight": 700, "font-family": "ui-monospace, Menlo, monospace" });
      text(g, NW - 6, 13, r.milestone ? "◆ MS" : r.dur + " wd", { fill: "#fff", "font-size": 10, "text-anchor": "end" });
      const nm = r.act.name.length > 25 ? r.act.name.slice(0, 24) + "…" : r.act.name;
      text(g, 6, 31, nm, { "font-size": 10, fill: "#14213d" });
      const cell = (cx, cy, v, bold) => text(g, cx, cy, String(v), { "font-size": 10, fill: bold ? (c ? "#b3261e" : "#0b1f3a") : "#4a5872", "text-anchor": "middle", "font-weight": bold ? 700 : 400, "font-family": "ui-monospace, Menlo, monospace" });
      el("line", { x1: 0, x2: NW, y1: 38, y2: 38, stroke: "#e1e6ee" }, g);
      el("line", { x1: 0, x2: NW, y1: 56, y2: 56, stroke: "#e1e6ee" }, g);
      [50, 100].forEach(lx => el("line", { x1: lx, x2: lx, y1: 38, y2: NH, stroke: "#e1e6ee" }, g));
      cell(25, 51, r.es); cell(75, 51, r.dur); cell(125, 51, r.ef);
      cell(25, 69, r.ls); cell(75, 69, "TF " + r.tf, true); cell(125, 69, r.lf);
      bindTip(g, () => o.tip ? o.tip(r) : r.id);
    });
    return svg;
  }

  /* ======================================================================
     LINE CHART with crosshair tooltip
     series: [{name, color, dash, points:[{n (day number), y}]}]
     ====================================================================== */
  function lineChart(container, o) {
    container.innerHTML = "";
    const W = Math.max(container.clientWidth, 520), H = o.height || 300;
    const m = { l: 56, r: 18, t: 14, b: 30 };
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.aria || "Line chart" }, container);
    const all = o.series.flatMap(s => s.points);
    const xMin = o.xMin ?? Math.min(...all.map(p => p.n)), xMax = o.xMax ?? Math.max(...all.map(p => p.n));
    const yMin = o.yMin ?? 0, yMax = o.yMax ?? Math.max(...all.map(p => p.y)) * 1.05;
    const X = n => m.l + (n - xMin) / (xMax - xMin) * (W - m.l - m.r);
    const Y = v => H - m.b - (v - yMin) / (yMax - yMin) * (H - m.t - m.b);
    const yTicks = o.yTicks || 5;
    for (let i = 0; i <= yTicks; i++) {
      const v = yMin + (yMax - yMin) * i / yTicks, y = Y(v);
      el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: i === 0 ? "#c2c2c2" : "#e7e7e7" }, svg);
      text(svg, m.l - 8, y + 4, o.yFmt ? o.yFmt(v) : v.toFixed(0), { "text-anchor": "end", fill: "#666", "font-size": 10.5 });
    }
    monthTicks(xMin, xMax).forEach((t, i, arr) => {
      const x = X(t.n); if (x < m.l || x > W - m.r) return;
      if (arr.length > 14 && i % 2) return;
      el("line", { x1: x, x2: x, y1: H - m.b, y2: H - m.b + 4, stroke: "#c2c2c2" }, svg);
      text(svg, x, H - m.b + 16, t.label, { "text-anchor": "middle", fill: "#666", "font-size": 10.5 });
    });
    (o.refLines || []).forEach(r => {
      const y = Y(r.y);
      el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: r.color || "#999", "stroke-dasharray": "4 4" }, svg);
      text(svg, W - m.r - 4, y - 5, r.label, { "text-anchor": "end", fill: "#4a5872", "font-size": 10.5 });
    });
    (o.vlines || []).forEach(v => {
      const x = X(v.n);
      el("line", { x1: x, x2: x, y1: m.t, y2: H - m.b, stroke: v.color || "#0b1f3a", "stroke-dasharray": "5 4", "stroke-width": 1.2 }, svg);
      text(svg, x + 4, m.t + 10, v.label, { fill: v.color || "#0b1f3a", "font-size": 10.5, "font-weight": 600 });
    });
    o.series.forEach(s => {
      if (!s.points.length) return;
      const d = s.points.map((p, i) => (i ? "L" : "M") + X(p.n).toFixed(1) + "," + Y(p.y).toFixed(1)).join(" ");
      el("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-dasharray": s.dash || null, "stroke-linejoin": "round" }, svg);
      if (s.marker) s.points.forEach(p => el("circle", { cx: X(p.n), cy: Y(p.y), r: 4, fill: s.color, stroke: "#fff", "stroke-width": 2 }, svg));
      if (s.endLabel) {
        const p = s.points[s.points.length - 1];
        text(svg, X(p.n) - 6, Y(p.y) - 8, s.endLabel, { "text-anchor": "end", fill: "#14213d", "font-size": 11, "font-weight": 600 });
      }
    });
    // crosshair
    const cross = el("line", { y1: m.t, y2: H - m.b, stroke: "#14213d", "stroke-width": 1, opacity: 0 }, svg);
    const dots = o.series.map(s => el("circle", { r: 4.5, fill: s.color, stroke: "#fff", "stroke-width": 2, opacity: 0 }, svg));
    const hit = el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent" }, svg);
    hit.addEventListener("mousemove", e => {
      const rect = svg.getBoundingClientRect();
      const n = xMin + (e.clientX - rect.left - m.l) / (W - m.l - m.r) * (xMax - xMin);
      let rows = [], cx = null;
      o.series.forEach((s, i) => {
        if (!s.points.length) { dots[i].setAttribute("opacity", 0); return; }
        let best = null;
        s.points.forEach(p => { if (best === null || Math.abs(p.n - n) < Math.abs(best.n - n)) best = p; });
        if (Math.abs(best.n - n) > (o.snap || 10)) { dots[i].setAttribute("opacity", 0); return; }
        dots[i].setAttribute("cx", X(best.n)); dots[i].setAttribute("cy", Y(best.y)); dots[i].setAttribute("opacity", 1);
        cx = X(best.n);
        rows.push(`<div class="tt-row"><span>${s.name}</span><span>${o.yFmt ? o.yFmt(best.y, true) : best.y.toFixed(1)}</span></div>`);
      });
      if (cx === null) { hideTip(); cross.setAttribute("opacity", 0); return; }
      cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("opacity", .25);
      const dt = n2d(Math.round(n));
      showTip(e, `<b>${o.xLabel ? o.xLabel(Math.round(n)) : dt.toISOString().slice(0, 10)}</b>${rows.join("")}`);
    });
    hit.addEventListener("mouseleave", () => { hideTip(); cross.setAttribute("opacity", 0); dots.forEach(d => d.setAttribute("opacity", 0)); });
    return svg;
  }

  /* ======================================================================
     GROUPED BAR CHART
     cats: [{label, values:[v1,v2], tip}] ; series: [{name,color}]
     ====================================================================== */
  function barChart(container, o) {
    container.innerHTML = "";
    const W = Math.max(container.clientWidth, 480), H = o.height || 260;
    const m = { l: 56, r: 12, t: 12, b: 30 };
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.aria || "Bar chart" }, container);
    const yMax = niceMax((o.yMax || Math.max(...o.cats.flatMap(c => c.values))) * 1.04);
    const Y = v => H - m.b - v / yMax * (H - m.t - m.b);
    for (let i = 0; i <= 4; i++) {
      const v = yMax * i / 4, y = Y(v);
      el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: i ? "#e7e7e7" : "#c2c2c2" }, svg);
      text(svg, m.l - 8, y + 4, o.yFmt ? o.yFmt(v) : v.toFixed(0), { "text-anchor": "end", fill: "#666", "font-size": 10.5 });
    }
    const band = (W - m.l - m.r) / o.cats.length, ns = o.series.length;
    const bw = Math.min(18, (band - 10) / ns - 2);
    o.cats.forEach((c, i) => {
      const cx = m.l + band * i + band / 2;
      text(svg, cx, H - m.b + 16, c.label, { "text-anchor": "middle", fill: "#666", "font-size": 10.5 });
      c.values.forEach((v, j) => {
        if (v == null) return;
        const x = cx - (ns * (bw + 2)) / 2 + j * (bw + 2);
        const y = Y(Math.max(0, v)), h = H - m.b - y;
        const p = el("path", { d: `M${x},${H - m.b} V${y + Math.min(4, h)} q0,-4 4,-4 H${x + bw - 4} q4,0 4,4 V${H - m.b} Z`, fill: o.series[j].color }, svg);
        if (h < 4) p.setAttribute("d", `M${x},${H - m.b} V${y} H${x + bw} V${H - m.b} Z`);
      });
      const hit = el("rect", { x: m.l + band * i, y: m.t, width: band, height: H - m.t - m.b, fill: "transparent" }, svg);
      bindTip(hit, `<b>${c.full || c.label}</b>` + o.series.map((s, j) => `<div class="tt-row"><span>${s.name}</span><span>${c.values[j] == null ? "–" : (o.yFmt ? o.yFmt(c.values[j], true) : c.values[j])}</span></div>`).join("") + (c.extra || ""));
    });
    return svg;
  }

  /* ======================================================================
     SCATTER (risk exposure)
     ====================================================================== */
  function scatter(container, o) {
    container.innerHTML = "";
    const W = Math.max(container.clientWidth, 420), H = o.height || 300;
    const m = { l: 48, r: 20, t: 30, b: 40 };
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.aria || "Scatter chart" }, container);
    const X = v => m.l + v / 100 * (W - m.l - m.r);
    const yMax = o.yMax;
    const Y = v => H - m.b - v / yMax * (H - m.t - m.b);
    // quadrant shading
    for (let i = 0; i <= 4; i++) {
      const v = yMax * i / 4, y = Y(v);
      el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: i ? "#e7e7e7" : "#c2c2c2" }, svg);
      text(svg, m.l - 8, y + 4, v.toFixed(0), { "text-anchor": "end", fill: "#666", "font-size": 10.5 });
    }
    [0, 25, 50, 75, 100].forEach(v => text(svg, X(v), H - m.b + 16, v + "%", { "text-anchor": "middle", fill: "#666", "font-size": 10.5 }));
    text(svg, (W + m.l) / 2, H - 6, "Probability", { "text-anchor": "middle", fill: "#4a5872", "font-size": 11 });
    text(svg, 8, 14, o.yTitle || "", { fill: "#4a5872", "font-size": 11 });
    o.points.forEach(p => {
      const cx = X(p.x), cy = Y(p.y);
      el("circle", { cx, cy, r: 9, fill: p.color, stroke: "#fff", "stroke-width": 2 }, svg);
      text(svg, cx + 12, cy + 4, p.label, { fill: "#14213d", "font-size": 11, "font-weight": 600 });
      const hit = el("circle", { cx, cy, r: 16, fill: "transparent" }, svg);
      bindTip(hit, p.tip);
    });
    return svg;
  }

  window.Charts = { gantt, network, lineChart, barChart, scatter, d2n, n2d, showTip, hideTip, bindTip, MONTHS };
})();
