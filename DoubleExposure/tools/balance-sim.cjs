/* Balance simulator: plays full seasons headlessly with the real game code.
   Usage: node tools/balance-sim.cjs [runsPerStrategy]   (after ./build.sh)
   Scenes are skipped except interactive sessions, which auto-play a
   "professional, hard-stop, aftercare" line. Requires Playwright. */
const { chromium } = require('playwright');
const path = require('path');
const RUNS = Number(process.argv[2] || 25);
const FILE = 'file://' + path.resolve(__dirname, '../dist/index.html');

const STRATEGIES = {
  'fineArt safe':        { path: 'fineArt',      plan: [8, 2, 2, 5, 4] },
  'sub balanced':        { path: 'subscription', plan: [8, 2, 2, 5, 4], gear: ['ringLight', 'dmcaService'] },
  'sub grind':           { path: 'subscription', plan: [8, 0, 2, 9, 2], gear: ['ringLight', 'dmcaService'] },
  'sub tax-dodger':      { path: 'subscription', plan: [8, 2, 2, 5, 4], gear: ['ringLight', 'dmcaService'], noTax: true },
  'studioCam balanced':  { path: 'studioCam',    plan: [8, 2, 2, 5, 4], sti: true },
  'dancing balanced':    { path: 'dancing',      plan: [8, 2, 2, 5, 4], gear: ['pleaserHeels'] },
  'escort balanced':     { path: 'escorting',    plan: [8, 2, 2, 5, 4], gear: ['burnerPhone'], sti: true },
  'sugar':               { path: 'sugar',        plan: [8, 2, 2, 4, 5] }
};

function simulate(strat) {
  const v = SugarCube.State.variables, setup = SugarCube.setup;
  setup.unlockPath(strat.path); v.player.activePath = strat.path;
  (strat.gear || []).forEach(g => { v.body.gear[g] = true; });
  let minMH = 100, outcome = 'finished', weeks = 0;
  const [study, gym, grooming, work, rest] = strat.plan;
  for (let wk = 1; wk <= 33; wk++) {
    weeks = wk;
    setup.syncCalendar();
    if (strat.sti && v.body.stiPanelDays > 14) setup.runService('BODY_SERVICES', 'stiPrivate');
    const p = setup.newPlan();
    Object.assign(p, { study: Math.max(study, setup.studyRequirement()), gym: v.body.mods.recoveryWeeks ? 0 : gym, grooming, work });
    p.rest = Math.max(0, 21 - (p.study + p.gym + p.grooming + p.work));
    if (p.rest === 0) p.work = 21 - (p.study + p.gym + p.grooming);
    v.currentPlan = p;
    setup.resolveWeek(p);
    for (const ev of v.eventQueue) {
      if (ev === 'Session_Start') {
        setup.startSession(); setup.setPacing(true); setup.setStyle('pro');
        const opts = setup.curveballOptions(); setup.chooseCurveball(Math.min(1, opts.length - 1));
        setup.settleSession(); setup.decompress(true);
      }
      if (ev === 'Event_SugarFirstMatch') { v.paths.sugar.activePartner = true; v.paths.sugar.allowance = 400; }
    }
    v.eventQueue = [];
    if (wk % 4 === 0) setup.payRent();
    if (!strat.noTax && wk % 8 === 0 && v.finances.taxesOwed > 0) {
      if (v.finances.bank < v.finances.taxesOwed && v.finances.cashStash > 0) {   // clean deposit to cover
        const dep = Math.min(v.finances.cashStash, v.finances.taxesOwed - v.finances.bank);
        v.finances.cashStash -= dep; setup.earnToBank(dep, 0.25);
      }
      const pay = Math.min(v.finances.bank, v.finances.taxesOwed);
      if (pay > 0) { v.finances.bank -= pay; v.finances.taxesOwed -= pay; }
    }
    minMH = Math.min(minMH, v.stats.mentalHealth);
    if (v.stats.opsec <= 0) { outcome = 'outed'; break; }
    if (v.stats.mentalHealth <= 0) { outcome = 'burnout'; break; }
  }
  const f = v.finances;
  return { outcome, weeks, net: f.bank + f.cashStash - f.taxesOwed, gpa: v.stats.gpa, minMH, endMH: v.stats.mentalHealth,
           opsec: v.stats.opsec, subs: v.paths.subscription.subs, taxes: f.taxesOwed, goal: f.bank + f.cashStash >= v.player.goalAmount };
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  console.log(`runs/strategy: ${RUNS}\n`);
  console.log('strategy'.padEnd(20), 'finish%'.padStart(7), 'burnout%'.padStart(8), 'outed%'.padStart(7), 'goal%'.padStart(6),
              'net$ p10'.padStart(9), 'median'.padStart(8), 'p90'.padStart(8), 'GPA'.padStart(5), 'minMH'.padStart(6), 'subs'.padStart(5));
  for (const [name, strat] of Object.entries(STRATEGIES)) {
    const res = [];
    for (let i = 0; i < RUNS; i++) {
      await page.goto(FILE); await page.waitForFunction(() => window.SugarCube && SugarCube.State.variables.player);
      res.push(await page.evaluate(simulate, strat));
    }
    const pct = o => Math.round(100 * res.filter(r => r.outcome === o).length / RUNS);
    const nets = res.map(r => r.net).sort((x, y) => x - y);
    console.log(name.padEnd(20), String(pct('finished')).padStart(7), String(pct('burnout')).padStart(8), String(pct('outed')).padStart(7),
      String(Math.round(100 * res.filter(r => r.goal).length / RUNS)).padStart(6),
      String(nets[Math.floor(RUNS * 0.1)]).padStart(9), String(median(nets)).padStart(8), String(nets[Math.floor(RUNS * 0.9)]).padStart(8),
      median(res.map(r => r.gpa)).toFixed(2).padStart(5), String(median(res.map(r => r.minMH))).padStart(6), String(median(res.map(r => r.subs))).padStart(5));
  }
  await b.close();
})();
