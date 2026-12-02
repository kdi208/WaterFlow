/* Balance simulator: plays full seasons headlessly with the real game code.
   Usage: node tools/balance-sim.cjs [runsPerStrategy]   (after ./build.sh)
   Scenes are skipped except interactive sessions, which auto-play a
   "professional, hard-stop, aftercare" line. Skipped scenes mostly offer
   small Mental Health/Energy recoveries, so real players run a bit healthier.
   The simulated player is adaptive: below 35 MH it moves 2 work blocks to rest
   (grinders: 3 blocks below 15), protects 3 rest blocks in exam weeks, skips
   study on breaks, and rests hard whenever Breaking Point reads 2/3.
   Usage: node tools/balance-sim.cjs [runs] [strategy-name-filter]; TRACE=1 for a weekly log.
   Requires Playwright. */
const { chromium } = require('playwright');
const path = require('path');
const RUNS = Number(process.argv[2] || 25);
const ONLY = process.argv[3];
const TRACE = !!process.env.TRACE;
const LEDGER = process.env.LEDGER || (process.env.MHLEDGER ? 'mentalHealth' : '');  // LEDGER=opsec (or MHLEDGER=1) prints where a stat went
/* OVERRIDE='{"pathData.fineArt.basePerBlock":120,"DANCE_TOLL.mental":0}' tweaks setup.* before each run */
const OVERRIDE = JSON.parse(process.env.OVERRIDE || '{}');
const FILE = 'file://' + path.resolve(__dirname, '../dist/index.html');

const STRATEGIES = {
  'fineArt safe':        { path: 'fineArt',      plan: [8, 2, 2, 5, 4] },
  'sub balanced':        { path: 'subscription', plan: [8, 2, 2, 5, 4], gear: ['ringLight', 'dmcaService'] },
  'sub grind':           { path: 'subscription', plan: [8, 0, 2, 9, 2], gear: ['ringLight', 'dmcaService'], noEase: true },
  'sub tax-dodger':      { path: 'subscription', plan: [8, 2, 2, 5, 4], gear: ['ringLight', 'dmcaService'], noTax: true },
  'studioCam balanced':  { path: 'studioCam',    plan: [8, 2, 2, 5, 4], gear: ['burnerPhone', 'wigOwned', 'dmcaService'], sti: true, confide: true },
  'dancing balanced':    { path: 'dancing',      plan: [8, 2, 2, 5, 4], gear: ['pleaserHeels', 'wigOwned', 'burnerPhone'], launder: true, confide: true },
  'dancing hoarder':     { path: 'dancing',      plan: [8, 2, 2, 5, 4], gear: ['pleaserHeels', 'wigOwned', 'burnerPhone'] },
  'escort balanced':     { path: 'escorting',    plan: [8, 2, 2, 3, 6], gear: ['burnerPhone', 'wigOwned'], sti: true, launder: true, confide: true },
  'escort hoarder':      { path: 'escorting',    plan: [8, 2, 2, 3, 6], gear: ['burnerPhone', 'wigOwned'], sti: true },
  'sugar':               { path: 'sugar',        plan: [8, 2, 2, 4, 5], launder: true },
  // untargeted paths, for reference
  'bottlePromo safe':    { path: 'bottlePromo',  plan: [8, 2, 2, 5, 4], launder: true },
  'fetishAudio safe':    { path: 'fetishAudio',  plan: [8, 2, 2, 5, 4], gear: ['burnerPhone'] },
  'glamour balanced':    { path: 'glamour',      plan: [8, 2, 2, 5, 4], gear: ['wigOwned', 'burnerPhone'], confide: true },
  'proDomme balanced':   { path: 'proDomme',     plan: [8, 2, 2, 4, 5], gear: ['latexWardrobe', 'wigOwned', 'burnerPhone'], launder: true, confide: true }
};
/* One-off gear prices, deducted from the final net (DMCA is billed monthly by the game) */
const GEAR_COST = { ringLight: 180, burnerPhone: 140, wigOwned: 120, pleaserHeels: 95, latexWardrobe: 600, dmcaService: 0 };

function simulate([strat, override, gearCost]) {
  const v = SugarCube.State.variables, setup = SugarCube.setup;
  for (const [k, val] of Object.entries(override)) {
    const isVar = k.startsWith('$');   // "$finances.rentMonthly" targets State.variables
    const parts = (isVar ? k.slice(1) : k).split('.'); let o = isVar ? v : setup;
    parts.slice(0, -1).forEach(q => { o = o[q]; }); o[parts[parts.length - 1]] = val;
  }
  // MH ledger: attribute every Mental Health change to the setup.* function that made it
  const mhLedger = {};
  if (strat.mhLedger) {
    const orig = setup.updateStat;
    setup.updateStat = function (stat, d) {
      if (stat === strat.mhLedger) {
        const before = v.stats[stat]; orig(stat, d);
        const line = (new Error().stack.split('\n')[2] || '').trim();
        const fn = (line.match(/at ([\w.]+)/) || [])[1] || '?'; const ln = (line.match(/:(\d+):\d+\)?$/) || [])[1] || '?';
        const key = fn.replace(/^(Object|setup)\./, '') + '@' + ln;
        mhLedger[key] = (mhLedger[key] || 0) + (v.stats[stat] - before);
        return;
      }
      return orig(stat, d);
    };
  }
  setup.unlockPath(strat.path); v.player.activePath = strat.path;
  // Gear is assumed bought before the season (paths are gated behind Tier 1 anyway);
  // its price comes off the final net so the comparison stays honest.
  let gearSpend = 0;
  (strat.gear || []).forEach(g => { v.body.gear[g] = true; gearSpend += gearCost[g] || 0; });
  let minMH = 100, outcome = 'finished', weeks = 0;
  const [study, gym, grooming, work, rest] = strat.plan;
  for (let wk = 1; wk <= 33; wk++) {
    weeks = wk;
    v.calendar.week = wk; setup.syncCalendar();
    if (strat.sti && v.body.stiPanelDays > 14) setup.runService('BODY_SERVICES', 'stiPrivate');
    const p = setup.newPlan();
    // Adaptive player: when fraying (MH < 35), move 2 work blocks to rest. 'grind' strategies never do.
    // Even a grinder rests hard when Breaking Point shows 2/3.
    // Grinders (noEase) push deeper: they only ease off below 15 MH instead of 35.
    // [ease below this MH, blocks moved to rest, blocks moved when Breaking Point is 2/3]
    const G = strat.noEase ? (strat.grindEase || [12, 2, 5]) : [35, 2, 5];
    // Grinders sometimes ignore the 2/3 warning ("one more week") — that's where their burnouts come from.
    const stubborn = strat.noEase && Math.random() < (strat.stubborn ?? 0.006);
    const ease = v.clocks.breaking >= 2 && !stubborn ? G[2] : (v.stats.mentalHealth < G[0] ? G[1] : 0);
    const req = setup.studyRequirement();
    Object.assign(p, { study: req === 0 ? 0 : Math.max(study, req), gym: v.body.mods.recoveryWeeks ? 0 : gym, grooming, work: Math.max(0, work - ease) });
    if (req === 0) p.work += 2;                  // break week: no classes, pick up two extra shifts
    if (!strat.noEase) {                          // sensible player protects 3 rest blocks (exam weeks)
      let over = p.study + p.gym + p.grooming + p.work + 3 - p.maxBlocks;
      while (over > 0 && p.gym > 0) { p.gym--; over--; }
      while (over > 0 && p.work > 1) { p.work--; over--; }
    }
    const cap = p.maxBlocks; // burnout spirals can eat blocks
    if (p.study + p.gym + p.grooming + p.work > cap) p.work = Math.max(0, cap - (p.study + p.gym + p.grooming));
    p.rest = Math.max(0, cap - (p.study + p.gym + p.grooming + p.work));
    v.currentPlan = p;
    setup.resolveWeek(p);
    for (const ev of v.eventQueue) {
      if (ev === 'Session_Start') {
        setup.startSession(); setup.setPacing(true); setup.setStyle('pro');
        const opts = setup.curveballOptions(); setup.chooseCurveball(Math.min(1, opts.length - 1));
        setup.settleSession(); setup.decompress(true);
      }
      if (ev === 'Event_RumorConfrontation') setup.resolveRumor(strat.confide ? 'confide' : 'deny');
      if (ev === 'Event_EvictionNotice') { if (!setup.resolveEviction('pay')) setup.resolveEviction('leave'); }
      if (ev === 'Event_IRSLien') setup.resolveIRSLien();
      if (ev === 'Event_SugarFirstMatch') { v.paths.sugar.activePartner = true; v.paths.sugar.allowance = 440; v.paths.sugar.searchProgress = 0; }
    }
    v.eventQueue = [];
    setup.endOfWeek();
    if (v.finances.rentArrears > 0 && setup.getTotalMoney() - v.finances.rentArrears > 300) setup.runService('BANK_SERVICES', 'payArrears');
    if (strat.launder && wk % 4 === 0) {   // careful cash worker: report cash cleanly in $300 chunks
      while (v.finances.unreportedCash > 2500 && v.finances.cashStash >= 300) setup.runService('BANK_SERVICES', 'depositClean');
    }
    if (!strat.noTax && wk % 8 === 0 && setup.taxesDue() > 0) {
      while (v.finances.bank < setup.taxesDue() && v.finances.cashStash >= 300) setup.runService('BANK_SERVICES', 'depositClean');
      if (v.finances.bank > 0) setup.runService('BANK_SERVICES', 'payTaxes');
    }
    if (strat.trace) console.log(wk, "work=" + p.work + " rest=" + p.rest + " max=" + p.maxBlocks + " brk=" + v.clocks.breaking, JSON.stringify({ bank: v.finances.bank, cash: v.finances.cashStash, owed: v.finances.taxesOwed, overdue: v.finances.overdueTaxes, unrep: v.finances.unreportedCash, mh: v.stats.mentalHealth, life: v.finances.lifestyleBaseline, sugar: v.paths.sugar.activePartner }), v.history.weeklyLog.filter(l => /AUDIT|IRS|goodbye|garnish|FAFSA/.test(l)).join(' | '));
    minMH = Math.min(minMH, v.stats.mentalHealth);
    if (v.stats.opsec <= 0) { outcome = 'outed'; break; }
    if (setup.clockFull('breaking')) { outcome = 'burnout'; break; }
  }
  const f = v.finances;
  return { outcome, weeks, net: f.bank + f.cashStash - f.taxesOwed - f.overdueTaxes - f.rentArrears - gearSpend, clocks: Object.assign({}, v.clocks), mhLedger, spirals: v.history.spiralWeeks || 0, gpa: v.stats.gpa, minMH, endMH: v.stats.mentalHealth,
           opsec: v.stats.opsec, subs: v.paths.subscription.subs, taxes: f.taxesOwed + f.overdueTaxes, goal: f.bank + f.cashStash >= v.player.goalAmount };
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  if (TRACE) page.on('console', m => console.log(m.text()));
  console.log(`runs/strategy: ${RUNS}\n`);
  console.log('strategy'.padEnd(20), 'finish%'.padStart(7), 'burnout%'.padStart(8), 'outed%'.padStart(7), 'goal%'.padStart(6),
              'net$ p10'.padStart(9), 'median'.padStart(8), 'p90'.padStart(8), 'GPA'.padStart(5), 'minMH'.padStart(6), 'subs'.padStart(5));
  for (const [name, strat] of Object.entries(STRATEGIES)) {
    if (ONLY && !name.includes(ONLY)) continue;
    strat.trace = TRACE; strat.mhLedger = LEDGER;
    if (process.env.GRIND_EASE) strat.grindEase = JSON.parse(process.env.GRIND_EASE);
    if (process.env.STUBBORN) strat.stubborn = Number(process.env.STUBBORN);
    const res = [];
    for (let i = 0; i < RUNS; i++) {
      await page.goto(FILE); await page.waitForFunction(() => window.SugarCube && SugarCube.State.variables.player);
      res.push(await page.evaluate(simulate, [strat, OVERRIDE, GEAR_COST]));
    }
    const pct = o => Math.round(100 * res.filter(r => r.outcome === o).length / RUNS);
    const nets = res.map(r => r.net).sort((x, y) => x - y);
    console.log(name.padEnd(20), String(pct('finished')).padStart(7), String(pct('burnout')).padStart(8), String(pct('outed')).padStart(7),
      String(Math.round(100 * res.filter(r => r.goal).length / RUNS)).padStart(6),
      String(nets[Math.floor(RUNS * 0.1)]).padStart(9), String(median(nets)).padStart(8), String(nets[Math.floor(RUNS * 0.9)]).padStart(8),
      median(res.map(r => r.gpa)).toFixed(2).padStart(5), String(median(res.map(r => r.minMH))).padStart(6), String(median(res.map(r => r.subs))).padStart(5));
    if (LEDGER) {
      const tot = {}; res.forEach(r => Object.entries(r.mhLedger).forEach(([k, d]) => { tot[k] = (tot[k] || 0) + d / RUNS; }));
      console.log('   ' + LEDGER + ' by source (avg/run):', Object.entries(tot).sort((a, b) => a[1] - b[1]).map(([k, d]) => k + ' ' + Math.round(d)).join(', '));
    }
  }
  await b.close();
})();
