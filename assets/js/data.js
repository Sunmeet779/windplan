/* ==========================================================================
   WINDPLAN – single source of project data
   --------------------------------------------------------------------------
   Every table, chart and KPI on the site is derived from this file through
   the scheduling engine in scheduler.js. Nothing in the UI is hard-coded.
   All values are ILLUSTRATIVE assumptions for an independent case study.
   ========================================================================== */

window.WINDPLAN_DATA = {
  project: {
    id: "WF-100",
    name: "100 MW Wind Farm Construction Project",
    location: "Northern Germany (illustrative onshore site)",
    eps: "WINDPLAN Portfolio › Onshore Europe › Germany North",
    capacityMW: 100,
    turbines: 20,
    turbineRating: "5.0 MW class",
    currency: "EUR k",
    projectStart: "2026-03-02",       // Notice to Proceed (Monday)
    dataDate: "2026-11-02",           // Status / data date of the progress update (Monday)
    calendarName: "WF-100 Site Calendar – 5d x 10h, DE holidays + winter shutdown",
    durationUnit: "working days (wd)"
  },

  /* Project calendar: Monday–Friday working week. Non-working days below are
     German public holidays (nationwide + Lower Saxony) and a planned site
     winter shutdown. Weekends are always non-working. */
  calendar: {
    workweek: [1, 2, 3, 4, 5],
    holidays: [
      { date: "2026-04-03", name: "Good Friday" },
      { date: "2026-04-06", name: "Easter Monday" },
      { date: "2026-05-01", name: "Labour Day" },
      { date: "2026-05-14", name: "Ascension Day" },
      { date: "2026-05-25", name: "Whit Monday" },
      { date: "2026-12-24", name: "Winter shutdown" },
      { date: "2026-12-25", name: "Christmas Day" },
      { date: "2026-12-28", name: "Winter shutdown" },
      { date: "2026-12-29", name: "Winter shutdown" },
      { date: "2026-12-30", name: "Winter shutdown" },
      { date: "2026-12-31", name: "Winter shutdown" },
      { date: "2027-01-01", name: "New Year's Day" },
      { date: "2027-03-26", name: "Good Friday" },
      { date: "2027-03-29", name: "Easter Monday" },
      { date: "2027-05-06", name: "Ascension Day" },
      { date: "2027-05-17", name: "Whit Monday" }
    ]
  },

  /* OBS – responsible departments */
  obs: [
    "Project Management",
    "Engineering",
    "Civil Construction",
    "Procurement & Logistics",
    "Installation",
    "Electrical BoP",
    "Commissioning"
  ],

  /* WBS hierarchy (P6: WBS nodes) */
  wbs: [
    { code: "1.0", name: "Project Management" },
    { code: "1.1", name: "Project Initiation", parent: "1.0" },
    { code: "1.2", name: "Planning & Controls", parent: "1.0" },
    { code: "2.0", name: "Engineering" },
    { code: "2.1", name: "Civil & Foundation Design", parent: "2.0" },
    { code: "2.2", name: "Electrical & Grid Design", parent: "2.0" },
    { code: "3.0", name: "Civil Works" },
    { code: "3.1", name: "Site Infrastructure", parent: "3.0" },
    { code: "3.2", name: "WTG Foundations", parent: "3.0" },
    { code: "4.0", name: "Procurement & Logistics" },
    { code: "4.1", name: "WTG Supply", parent: "4.0" },
    { code: "4.2", name: "WTG Transport & Logistics", parent: "4.0" },
    { code: "4.3", name: "BoP Electrical Procurement", parent: "4.0" },
    { code: "5.0", name: "Turbine Installation" },
    { code: "5.1", name: "Crane Operations", parent: "5.0" },
    { code: "5.2", name: "WTG Erection", parent: "5.0" },
    { code: "6.0", name: "Electrical Works" },
    { code: "6.1", name: "Collector System", parent: "6.0" },
    { code: "6.2", name: "Substation & Grid Connection", parent: "6.0" },
    { code: "7.0", name: "Commissioning & Handover" },
    { code: "7.1", name: "WTG Commissioning", parent: "7.0" },
    { code: "7.2", name: "Project Handover", parent: "7.0" }
  ],

  /* Activities (P6: Activities + Relationships)
     dur    = original duration in working days (0 = milestone)
     ms     = "start" | "finish" milestone type
     preds  = [{ id, type: FS|SS|FF|SF, lag (wd) }]
     budget = budgeted cost in EUR k (illustrative) – used for earned value weighting
     phase  = activity code "Lifecycle Phase" */
  activities: [
    // 1.0 Project Management
    { id: "A1000", name: "Notice to Proceed – Tender Handover Complete", wbs: "1.1", dur: 0, ms: "start", dept: "Project Management", phase: "Tender Handover", budget: 0, preds: [] },
    { id: "A1010", name: "Tender-to-Execution Handover & Kick-off", wbs: "1.1", dur: 10, dept: "Project Management", phase: "Tender Handover", budget: 150, preds: [{ id: "A1000", type: "FS", lag: 0 }] },
    { id: "A1020", name: "Project Execution Plan & Baseline Schedule", wbs: "1.2", dur: 15, dept: "Project Management", phase: "Tender Handover", budget: 120, preds: [{ id: "A1010", type: "SS", lag: 5 }] },

    // 2.0 Engineering
    { id: "A2000", name: "Geotechnical Investigation Review", wbs: "2.1", dur: 15, dept: "Engineering", phase: "Engineering", budget: 180, preds: [{ id: "A1010", type: "FS", lag: 0 }] },
    { id: "A2010", name: "Foundation Design (20 WTG)", wbs: "2.1", dur: 25, dept: "Engineering", phase: "Engineering", budget: 650, preds: [{ id: "A2000", type: "FS", lag: 0 }] },
    { id: "A2020", name: "Foundation Design Approval (Structural Check)", wbs: "2.1", dur: 10, dept: "Engineering", phase: "Engineering", budget: 120, preds: [{ id: "A2010", type: "FS", lag: 0 }] },
    { id: "MS200", name: "Foundation Design Approved", wbs: "2.1", dur: 0, ms: "finish", dept: "Engineering", phase: "Engineering", budget: 0, preds: [{ id: "A2020", type: "FS", lag: 0 }] },
    { id: "A2030", name: "Access Road & Crane Pad Design", wbs: "2.1", dur: 20, dept: "Engineering", phase: "Engineering", budget: 220, preds: [{ id: "A2000", type: "SS", lag: 5 }] },
    { id: "A2040", name: "Electrical Design – Collector System & Substation", wbs: "2.2", dur: 40, dept: "Engineering", phase: "Engineering", budget: 900, preds: [{ id: "A1010", type: "FS", lag: 0 }] },
    { id: "A2050", name: "Grid Connection Approval (Network Operator)", wbs: "2.2", dur: 30, dept: "Engineering", phase: "Engineering", budget: 150, preds: [{ id: "A2040", type: "FS", lag: 0 }] },

    // 3.0 Civil Works
    { id: "A3000", name: "Site Mobilisation & Site Setup", wbs: "3.1", dur: 10, dept: "Civil Construction", phase: "Civil Works", budget: 600, preds: [{ id: "A1020", type: "FS", lag: 0 }] },
    { id: "A3010", name: "Access Roads Construction", wbs: "3.1", dur: 40, dept: "Civil Construction", phase: "Civil Works", budget: 4200, preds: [{ id: "A2030", type: "FS", lag: 0 }, { id: "A3000", type: "FS", lag: 0 }] },
    { id: "A3020", name: "Crane Hardstands Construction", wbs: "3.1", dur: 35, dept: "Civil Construction", phase: "Civil Works", budget: 2400, preds: [{ id: "A3010", type: "SS", lag: 15 }] },
    { id: "A3030", name: "Foundation Excavation & Blinding", wbs: "3.2", dur: 40, dept: "Civil Construction", phase: "Civil Works", budget: 3100, preds: [{ id: "MS200", type: "FS", lag: 0 }, { id: "A3010", type: "SS", lag: 10 }] },
    { id: "A3040", name: "Foundation Rebar, Anchor Cage & Concrete Pour", wbs: "3.2", dur: 60, dept: "Civil Construction", phase: "Civil Works", budget: 9800, preds: [{ id: "A3030", type: "SS", lag: 10 }, { id: "A3030", type: "FF", lag: 10 }] },
    { id: "A3050", name: "Foundation Curing & Backfill", wbs: "3.2", dur: 25, dept: "Civil Construction", phase: "Civil Works", budget: 1500, preds: [{ id: "A3040", type: "SS", lag: 15 }, { id: "A3040", type: "FF", lag: 15 }] },
    { id: "MS300", name: "All WTG Foundations Complete", wbs: "3.2", dur: 0, ms: "finish", dept: "Civil Construction", phase: "Civil Works", budget: 0, preds: [{ id: "A3050", type: "FS", lag: 0 }] },

    // 4.0 Procurement & Logistics
    { id: "A4000", name: "WTG Supply Order Confirmation & Production Slot", wbs: "4.1", dur: 10, dept: "Procurement & Logistics", phase: "Procurement", budget: 50, preds: [{ id: "A1020", type: "FS", lag: 0 }] },
    { id: "A4010", name: "WTG Component Manufacturing (Nacelles, Blades, Towers)", wbs: "4.1", dur: 120, dept: "Procurement & Logistics", phase: "Procurement", budget: 52000, preds: [{ id: "A4000", type: "FS", lag: 0 }] },
    { id: "A4020", name: "Transport Route Survey & Heavy-Haul Permits", wbs: "4.2", dur: 25, dept: "Procurement & Logistics", phase: "Procurement", budget: 350, preds: [{ id: "A1020", type: "FS", lag: 0 }] },
    { id: "A4030", name: "WTG Component Delivery to Site (20 sets)", wbs: "4.2", dur: 60, dept: "Procurement & Logistics", phase: "Procurement", budget: 6800, preds: [{ id: "A4010", type: "SS", lag: 70 }, { id: "A4010", type: "FF", lag: 10 }, { id: "A4020", type: "FS", lag: 0 }] },
    { id: "MS400", name: "First WTG Components on Site", wbs: "4.2", dur: 0, ms: "start", dept: "Procurement & Logistics", phase: "Procurement", budget: 0, preds: [{ id: "A4030", type: "SS", lag: 0 }] },
    { id: "A4040", name: "Main Transformer, Switchgear & MV Cable Supply", wbs: "4.3", dur: 85, dept: "Procurement & Logistics", phase: "Procurement", budget: 7400, preds: [{ id: "A2040", type: "FS", lag: 0 }] },

    // 5.0 Turbine Installation
    { id: "A5000", name: "Main Crane Mobilisation & Assembly", wbs: "5.1", dur: 10, dept: "Installation", phase: "Installation", budget: 900, preds: [{ id: "A3020", type: "FS", lag: 0 }] },
    { id: "A5010", name: "Tower Section Erection (20 WTG)", wbs: "5.2", dur: 60, dept: "Installation", phase: "Installation", budget: 3600, preds: [{ id: "A5000", type: "FS", lag: 0 }, { id: "A3050", type: "SS", lag: 10 }, { id: "MS400", type: "FS", lag: 15 }, { id: "A4030", type: "FF", lag: 10 }] },
    { id: "A5020", name: "Nacelle, Hub & Rotor Installation (20 WTG)", wbs: "5.2", dur: 60, dept: "Installation", phase: "Installation", budget: 4800, preds: [{ id: "A5010", type: "SS", lag: 10 }, { id: "A5010", type: "FF", lag: 10 }, { id: "A4030", type: "FF", lag: 20 }] },
    { id: "A5030", name: "Mechanical Completion & Crane Demobilisation", wbs: "5.1", dur: 10, dept: "Installation", phase: "Installation", budget: 450, preds: [{ id: "A5020", type: "FS", lag: 0 }, { id: "MS300", type: "FS", lag: 0 }] },
    { id: "MS500", name: "Mechanical Completion – All WTG", wbs: "5.2", dur: 0, ms: "finish", dept: "Installation", phase: "Installation", budget: 0, preds: [{ id: "A5030", type: "FS", lag: 0 }] },

    // 6.0 Electrical Works
    { id: "A6000", name: "MV Cable Trenching & Cable Laying", wbs: "6.1", dur: 40, dept: "Electrical BoP", phase: "Electrical Works", budget: 5200, preds: [{ id: "A2040", type: "FS", lag: 0 }, { id: "A3010", type: "SS", lag: 30 }] },
    { id: "A6010", name: "Substation Civil Works & Control Building", wbs: "6.2", dur: 40, dept: "Electrical BoP", phase: "Electrical Works", budget: 2300, preds: [{ id: "A2050", type: "FS", lag: 0 }] },
    { id: "A6020", name: "Substation Electrical Installation (Transformer & Switchgear)", wbs: "6.2", dur: 35, dept: "Electrical BoP", phase: "Electrical Works", budget: 3900, preds: [{ id: "A6010", type: "FS", lag: 0 }, { id: "A4040", type: "FS", lag: 0 }] },
    { id: "A6030", name: "Grid Connection & Substation Energisation", wbs: "6.2", dur: 10, dept: "Electrical BoP", phase: "Electrical Works", budget: 600, preds: [{ id: "A6020", type: "FS", lag: 0 }, { id: "A2050", type: "FS", lag: 0 }] },
    { id: "MS600", name: "Substation Energised (Back-feed Available)", wbs: "6.2", dur: 0, ms: "finish", dept: "Electrical BoP", phase: "Electrical Works", budget: 0, preds: [{ id: "A6030", type: "FS", lag: 0 }] },
    { id: "A6040", name: "WTG Cable Termination & Electrical Testing", wbs: "6.1", dur: 40, dept: "Electrical BoP", phase: "Electrical Works", budget: 1400, preds: [{ id: "A5020", type: "SS", lag: 10 }, { id: "A5020", type: "FF", lag: 5 }, { id: "A6000", type: "FS", lag: 0 }] },

    // 7.0 Commissioning & Handover
    { id: "A7000", name: "WTG Commissioning (20 WTG)", wbs: "7.1", dur: 30, dept: "Commissioning", phase: "Commissioning & Handover", budget: 1600, preds: [{ id: "MS600", type: "FS", lag: 0 }, { id: "A6040", type: "SS", lag: 15 }, { id: "A6040", type: "FF", lag: 10 }] },
    { id: "A7010", name: "Reliability Run / Trial Operation", wbs: "7.1", dur: 10, dept: "Commissioning", phase: "Commissioning & Handover", budget: 400, preds: [{ id: "A7000", type: "FS", lag: 0 }] },
    { id: "A7020", name: "SCADA Integration & Performance Verification", wbs: "7.1", dur: 10, dept: "Commissioning", phase: "Commissioning & Handover", budget: 350, preds: [{ id: "A7010", type: "SS", lag: 0 }, { id: "MS500", type: "FS", lag: 0 }] },
    { id: "A7030", name: "Punch List Close-out & As-built Documentation", wbs: "7.2", dur: 10, dept: "Commissioning", phase: "Commissioning & Handover", budget: 300, preds: [{ id: "A7010", type: "FS", lag: 0 }] },
    { id: "MS700", name: "Take-Over Certificate – Project Handover", wbs: "7.2", dur: 0, ms: "finish", dept: "Project Management", phase: "Commissioning & Handover", budget: 0, preds: [{ id: "A7030", type: "FS", lag: 0 }, { id: "A7020", type: "FS", lag: 0 }] }
  ],

  /* Progress update as of the data date (P6: Actual Start / Actual Finish /
     Remaining Duration). Activities not listed have not started.
     Scenario: foundation works overran, WTG deliveries slowed by heavy-haul
     convoy restrictions, and the main transformer arrived late. */
  progress: {
    A1000: { as: "2026-03-02", af: "2026-03-02" },
    A1010: { as: "2026-03-02", af: "2026-03-13" },
    A1020: { as: "2026-03-09", af: "2026-03-31" },
    A2000: { as: "2026-03-16", af: "2026-04-07" },
    A2010: { as: "2026-04-08", af: "2026-05-18" },
    A2020: { as: "2026-05-19", af: "2026-06-04" },
    MS200: { as: "2026-06-04", af: "2026-06-04" },
    A2030: { as: "2026-03-23", af: "2026-04-21" },
    A2040: { as: "2026-03-16", af: "2026-05-18" },
    A2050: { as: "2026-05-19", af: "2026-07-03" },
    A3000: { as: "2026-04-01", af: "2026-04-16" },
    A3010: { as: "2026-04-22", af: "2026-06-22" },
    A3020: { as: "2026-05-19", af: "2026-07-08" },
    A3030: { as: "2026-06-05", af: "2026-08-11" },
    A3040: { as: "2026-06-23", af: "2026-10-02" },
    A3050: { as: "2026-09-03", af: "2026-10-26" },
    MS300: { as: "2026-10-26", af: "2026-10-26" },
    A4000: { as: "2026-04-01", af: "2026-04-16" },
    A4010: { as: "2026-04-17", af: "2026-10-02" },
    A4020: { as: "2026-04-01", af: "2026-05-08" },
    A4030: { as: "2026-08-06", rem: 12 },
    MS400: { as: "2026-08-06", af: "2026-08-06" },
    A4040: { as: "2026-05-19", af: "2026-10-16" },
    A5000: { as: "2026-07-09", af: "2026-07-22" },
    A5010: { as: "2026-09-21", rem: 32 },
    A5020: { as: "2026-10-07", rem: 43 },
    A6000: { as: "2026-06-09", af: "2026-08-05" },
    A6010: { as: "2026-07-06", af: "2026-09-01" },
    A6020: { as: "2026-10-21", rem: 28 }
  },

  /* Delay causes recorded with the update (used in variance narrative) */
  updateNotes: {
    A3030: "Groundwater ingress at 6 of 20 excavations required dewatering; excavation took 48 wd vs 40 wd planned.",
    A3040: "Rebar fixing crew shortage and two concrete pours postponed for frost/rain; finish moved from baseline to 2 Oct.",
    A3050: "Curing/backfill finished 26 Oct, late because concrete pours finished late (FF +15 wd retained).",
    A4030: "Heavy-haul convoy restrictions on a motorway bridge limited deliveries to night windows; 12 wd remaining.",
    A4040: "Main transformer factory acceptance test repeated; delivered 16 Oct instead of 28 Aug baseline.",
    A6020: "Transformer installation started 21 Oct immediately after delivery; 28 wd remaining.",
    A2050: "Grid connection approval issued 3 wd late after network-operator clarification round.",
    A5010: "Tower erection started 21 Sep, driven by late foundation backfill (SS +10 wd)."
  },

  /* Schedule risk register */
  risks: [
    { id: "R01", title: "WTG transportation delays", desc: "Heavy-haul convoy permits, bridge load restrictions or police escort availability limit component deliveries.", prob: "High", probPct: 60, impact: 10, activity: "A4030", owner: "Logistics Manager", mitigation: "Pre-book night convoy windows, stage components at a port lay-down area, sequence deliveries to match erection order.", status: "Open – active" },
    { id: "R02", title: "Foundation construction delays", desc: "Groundwater, rebar crew availability or concrete supply interruptions delay foundation completion.", prob: "Medium", probPct: 35, impact: 15, activity: "A3040", owner: "Civil Construction Manager", mitigation: "Second rebar crew on standby, dewatering plan per location, backup concrete batching plant.", status: "Realised – closed" },
    { id: "R03", title: "Main crane availability", desc: "Breakdown or late release of the main installation crane from a previous project.", prob: "Medium", probPct: 30, impact: 10, activity: "A5020", owner: "Installation Manager", mitigation: "Crane contract with breakdown replacement clause; weekly crane look-ahead with supplier.", status: "Open – monitored" },
    { id: "R04", title: "Weather-related installation interruptions", desc: "Wind speeds above lifting limits (blade/rotor lifts) during winter months interrupt erection.", prob: "High", probPct: 65, impact: 12, activity: "A5020", owner: "Site Manager", mitigation: "Weather-window planning with 10-day forecasts, prioritise tower lifts on high-wind days, extended shifts in calm windows.", status: "Open – active" },
    { id: "R05", title: "Grid connection / energisation delays", desc: "Network operator switching slot, protection settings approval or late transformer commissioning delays energisation.", prob: "Medium", probPct: 45, impact: 15, activity: "A6030", owner: "Electrical BoP Manager", mitigation: "Book switching slot early, pre-agree protection study, parallel transformer testing with FAT documentation.", status: "Open – escalated" },
    { id: "R06", title: "Engineering approval delays", desc: "Third-party structural check or authority comments require foundation redesign loop.", prob: "Low", probPct: 15, impact: 10, activity: "A2020", owner: "Engineering Manager", mitigation: "Early design reviews with checking engineer; submit design packages in batches.", status: "Closed" },
    { id: "R07", title: "Commissioning resource shortage", desc: "Service technicians not available in the planned numbers for parallel WTG commissioning.", prob: "Low", probPct: 20, impact: 8, activity: "A7000", owner: "Commissioning Manager", mitigation: "Confirm commissioning team 8 weeks in advance; cross-train installation technicians.", status: "Open – monitored" }
  ]
};
