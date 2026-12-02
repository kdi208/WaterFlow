/* =====================================================================
   DANGER CLOCKS (visible segmented threats) & BURNOUT SPIRALS
   Clocks replace invisible thresholds: the player watches dread build.
   Spirals: when Maya is fraying, she loses blocks to self-sabotage.
   ===================================================================== */

setup.CLOCKS = {
	breaking: { label: "Breaking Point",      segments: 3, hint: "Ticks each week that ends with Mental Health at 0 (weekend scenes can't save you). Unwinds after a week ending at 30+. Burnout at 3." },
	rumor:    { label: "Campus Rumor Mill",   segments: 5, hint: "Ticks on big OpSec losses, salon nails in lab, or working without wig + burner. Confrontation at 5." },
	irs:      { label: "IRS Delinquency",     segments: 4, hint: "Ticks each month taxes stay overdue. Bank levy & 50% garnishment from 3. Federal lien at 4." },
	landlord: { label: "Landlord Patience",   segments: 3, hint: "Ticks on each missed rent. Eviction notice at 3." }
};

setup.tickClock = function (key, n, log, why) {
	const v = State.variables;
	const max = setup.CLOCKS[key].segments;
	const before = v.clocks[key];
	v.clocks[key] = Math.clamp(before + (n === undefined ? 1 : n), 0, max);
	if (log && v.clocks[key] > before) {
		log.push("⏱ " + setup.CLOCKS[key].label + " " + v.clocks[key] + "/" + max + (why ? " — " + why : "") + ".");
	}
};
setup.clockFull = function (key) {
	return State.variables.clocks[key] >= setup.CLOCKS[key].segments;
};

/* --- END OF WEEK (SundaySummary & simulator): rent, rumor check --- */
/* Idempotent per week so a page reload can't double-charge. */
setup.endOfWeek = function () {
	const v = State.variables;
	const wk = v.calendar.week;
	if (v.history.endedWeek === wk) { return v.history.endReport; }
	const report = { rent: null };
	if (wk % 4 === 0) { report.rent = setup.payRent(); }

	/* Rumor mill: a week with heavy OpSec loss gets people talking */
	if (v.history.opsecMark - v.stats.opsec >= setup.RUMOR_OPSEC_DROP) {
		setup.tickClock("rumor", 1, v.history.weeklyLog, "people noticed this week's slips");
	}
	v.history.opsecMark = v.stats.opsec;

	/* Breaking point: touching zero is a tick; a genuinely okay week unwinds one */
	if (v.history.hitZero || v.stats.mentalHealth <= 0) {
		setup.tickClock("breaking", 1, v.history.weeklyLog, "you hit empty this week");
	} else if (v.stats.mentalHealth >= setup.BREAKING_RECOVER_MH && v.clocks.breaking > 0) {
		setup.tickClock("breaking", -1);
		v.history.weeklyLog.push("⏱ Breaking Point eased to " + v.clocks.breaking + "/3. You slept through the night for once.");
	}
	v.history.hitZero = false;
	v.history.endedWeek = wk;
	v.history.endReport = report;
	return report;
};
setup.RUMOR_OPSEC_DROP = 8;
setup.BREAKING_RECOVER_MH = 25;
setup.MISSED_RENT_MH = { first: 8, repeat: 20 }; /* one grace month to scramble, then it bites */  /* same line as the spiral threshold */

/* --- MONTHLY RENT with arrears & landlord clock --- */
setup.payRent = function () {
	const f = State.variables.finances;
	const due = f.rentMonthly + f.rentArrears;
	if (f.bank >= due) {
		f.bank -= due;
		f.rentArrears = 0;
		return { status: "bank", due: due };
	}
	if (setup.getTotalMoney() >= due) {
		const needed = due - Math.max(0, f.bank);
		f.bank = Math.max(0, f.bank) - (due - needed);
		f.cashStash -= needed;
		f.rentArrears = 0;
		setup.updateStat("opsec", -5);
		return { status: "cash", due: due, fromCash: needed };
	}
	const consecutive = f.rentArrears > 0;
	const hit = consecutive ? setup.MISSED_RENT_MH.repeat : setup.MISSED_RENT_MH.first;
	f.rentArrears += f.rentMonthly;
	setup.updateStat("mentalHealth", -hit);
	setup.tickClock("landlord", 1, null);
	return { status: "short", due: due, arrears: f.rentArrears, mh: hit, consecutive: consecutive };
};

/* --- BURNOUT SPIRALS (rolled when the Monday plan is created) --- */
setup.SPIRALS = [
	{ id: "oversleep", text: "Overslept your Tuesday lab (-0.06 GPA)",
	  when: () => !setup.isBreakWeek(), apply: () => setup.updateStat("gpa", -0.06) },
	{ id: "deletePost", text: "Deleted your promo post in an anxiety spike (-8 subs)",
	  when: v => v.paths.subscription.active && v.paths.subscription.subs >= 8,
	  apply: v => { v.paths.subscription.subs -= 8; } },
	{ id: "comfortFood", text: "Panic-ordered comfort food three nights running (-$45, bloated)",
	  when: () => true, apply: v => { setup.charge(45); v.body.bloated = true; } },
	{ id: "ghostShift", text: "Couldn't make yourself leave the apartment for a booked shift (-5 Rep)",
	  when: v => !!v.player.activePath, apply: v => { const p = v.paths[v.player.activePath]; p.rep = Math.max(0, p.rep - 5); } },
	{ id: "doomscroll", text: "Lost a whole evening doomscrolling instead of sleeping (-10 Energy)",
	  when: () => true, apply: () => setup.updateStat("energy", -10) }
];

setup.spiralCount = function () {
	const s = State.variables.stats;
	if (s.mentalHealth < 15 || s.touchFatigue > 85) return 2;
	if (s.mentalHealth < 25 || s.touchFatigue > 75) return 1;
	return 0;
};
setup.rollSpirals = function () {
	const v = State.variables;
	const pool = setup.SPIRALS.filter(s => s.when(v)).map(s => s.id);
	const out = [];
	for (let i = 0; i < setup.spiralCount() && pool.length; i++) {
		out.push(pool.splice(random(0, pool.length - 1), 1)[0]);
	}
	return out;
};
setup.applySpirals = function (plan, log) {
	const v = State.variables;
	if ((plan.spiral || []).length) { v.history.spiralWeeks = (v.history.spiralWeeks || 0) + 1; }
	(plan.spiral || []).forEach(id => {
		const s = setup.SPIRALS.find(x => x.id === id);
		s.apply(v);
		log.push("Burnout spiral: " + s.text + ".");
	});
};
setup.spiralText = function (id) {
	return setup.SPIRALS.find(x => x.id === id).text;
};

/* --- CLOCK RESOLUTIONS (shared by passages & the balance simulator) --- */
setup.EVICTION_FEE = 250;      /* landlord's legal/late fee */
setup.SUBLET_DEPOSIT = 500;    /* forfeited when you break the lease */

setup.resolveRumor = function (choice) {
	const v = State.variables;
	const log = v.history.weeklyLog;
	if (choice === "confide") {
		v.network.roommateKnows = true;
		v.network.roommateTrust = Math.clamp(v.network.roommateTrust + 15, 0, 100);
		setup.updateStat("mentalHealth", -8);
		v.clocks.rumor = 1;
		log.push("Told your roommate the truth before the rumor could. She's handling the group chat now (-8 Mental Health).");
	} else {
		setup.updateStat("mentalHealth", -14);
		v.clocks.rumor = 3;
		if (random(1, 100) <= 40) {
			setup.updateStat("opsec", -20);
			log.push("Denied everything. Nobody believed you (-14 Mental Health, -20 OpSec).");
		} else {
			log.push("Denied everything. It mostly worked—for now (-14 Mental Health).");
		}
	}
};

setup.resolveEviction = function (choice) {
	const v = State.variables;
	const f = v.finances;
	const log = v.history.weeklyLog;
	const bill = f.rentArrears + setup.EVICTION_FEE;
	if (choice === "pay") {
		if (!setup.payUpkeep(bill, false)) { return false; }
		f.rentArrears = 0;
		v.clocks.landlord = 1;
		setup.updateStat("mentalHealth", -6);
		log.push("Paid " + setup.money(bill) + " in back rent and legal fees. The notice comes off the door.");
		return true;
	}
	/* Break the lease: lose the deposit, move into a cramped sublet */
	f.rentArrears = 0;
	f.rentMonthly += 100;
	setup.charge(setup.SUBLET_DEPOSIT);
	setup.updateStat("mentalHealth", -18);
	setup.updateStat("opsec", -8);
	setup.updateStat("gpa", -0.1);
	v.clocks.landlord = 0;
	log.push("Evicted. Lost your deposit, moved into a sublet with three strangers (+$100/mo rent, -18 Mental Health, -8 OpSec).");
	return true;
};

setup.resolveIRSLien = function () {
	const v = State.variables;
	v.finances.fafsaAidActive = false;
	setup.updateStat("mentalHealth", -15);
	setup.updateStat("opsec", -10);
	v.history.weeklyLog.push("FEDERAL TAX LIEN filed. Financial aid office flagged your file; FAFSA aid revoked (-15 Mental Health, -10 OpSec).");
};
