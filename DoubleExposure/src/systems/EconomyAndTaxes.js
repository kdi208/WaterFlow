/* =====================================================================
   SYSTEM 4 — ECONOMY, BANKING, TAXES & GOLDEN HANDCUFFS
   ===================================================================== */

/* --- STATIC PATH METADATA (10 Paths) --- */
setup.pathData = {
	fineArt:      { name: "Fine Art Modeling",       basePerBlock: 85,  payout: "bank",  needsSTI: false, minGear: null },
	bottlePromo:  { name: "Bottle Girl / Promo",     basePerBlock: 115, payout: "split", needsSTI: false, minGear: null },
	glamour:      { name: "Glamour & Boudoir",       basePerBlock: 145, payout: "bank",  needsSTI: false, minGear: null },
	subscription: { name: "Subscription Creator",    basePerBlock: 65,  payout: "bank",  needsSTI: false, minGear: "ringLight" },
	studioCam:    { name: "Adult Studio / Cam",      basePerBlock: 165, payout: "bank",  needsSTI: true,  minGear: null },
	fetishAudio:  { name: "Fetish / Findom / Audio", basePerBlock: 120, payout: "bank",  needsSTI: false, minGear: null },
	dancing:      { name: "Exotic Dancing",          basePerBlock: 160, payout: "cash",  needsSTI: false, minGear: "pleaserHeels" },
	proDomme:     { name: "Pro-Domme Sessions",      basePerBlock: 225, payout: "cash",  needsSTI: false, minGear: "latexWardrobe" },
	escorting:    { name: "Escort / Companionship",  basePerBlock: 300, payout: "cash",  needsSTI: true,  minGear: "burnerPhone" },
	sugar:        { name: "Sugar Arrangement",       basePerBlock: 0,   payout: "cash",  needsSTI: false, minGear: null }
};

/* Paths that can't be worked (or shot for backlog) during surgical recovery */
setup.PHYSICAL_PATHS = ["fineArt", "bottlePromo", "glamour", "studioCam", "dancing", "proDomme", "escorting"];

setup.GEAR_LABELS = {
	wigOwned: "Work Wig", burnerPhone: "Burner Phone", ringLight: "Ring Light",
	dmcaService: "DMCA Service", pleaserHeels: "Pleaser Heels", latexWardrobe: "Latex Wardrobe"
};

/* --- PATH HELPERS --- */
setup.unlockPath = function (key) {
	const v = State.variables;
	v.paths[key].active = true;
	if (!v.player.activePath) { v.player.activePath = key; }
};
setup.activePathKeys = function () {
	const p = State.variables.paths;
	return Object.keys(p).filter(k => p[k].active);
};
/* { "Display Name": key } — for <<optionsfrom>> */
setup.activePathOptions = function () {
	const out = {};
	setup.activePathKeys().forEach(k => { out[setup.pathData[k].name] = k; });
	return out;
};
/* Keeps $player.activePath pointing at an unlocked path (or null) */
setup.ensureActivePath = function () {
	const v = State.variables;
	const keys = setup.activePathKeys();
	if (!keys.includes(v.player.activePath)) { v.player.activePath = keys[0] || null; }
};

/* --- INCOME HELPERS --- */
setup.bankTaxRate = function () {
	return State.variables.player.major === "business" ? 0.20 : 0.26; /* Business majors optimize deductions */
};
/* Reported (1099) income: lands in bank, counts toward YTD/FAFSA, accrues tax */
setup.earnToBank = function (amount, taxRate) {
	const f = State.variables.finances;
	const rate = taxRate === undefined ? setup.bankTaxRate() : taxRate;
	f.bank += amount;
	f.taxableIncomeYTD += amount;
	f.taxesOwed += Math.round(amount * rate);
};

/* --- WEEKLY WORK BLOCK ENGINE (Called inside setup.resolveWeek) --- */
setup.processWorkBlocks = function (plan, log) {
	const v = State.variables;
	const f = v.finances;
	const pathKey = v.player.activePath;
	const meta = setup.pathData[pathKey];

	/* 1. SUBSCRIPTION PASSIVE INCOME + CHURN + DM FATIGUE */
	if (v.paths.subscription.active) {
		const sub = v.paths.subscription;
		/* Weekly churn: ~10% if actively posting, ~18% if neglected */
		const activelyPosting = (pathKey === "subscription" && plan.work > 0) || plan.buildBacklog;
		const lostSubs = Math.floor(sub.subs * (activelyPosting ? 0.10 : 0.18));
		sub.subs = Math.max(0, sub.subs - lostSubs);
		/* Net after the 20% platform cut: ~$2.25/wk per active sub */
		const passive = Math.round(sub.subs * 2.25 * (sub.shadowbanned ? 0.45 : 1.0));
		if (passive > 0) {
			setup.earnToBank(passive);
			log.push("Subscriptions: " + sub.subs + " active (-" + lostSubs + " churned) paid +$" + passive + " net.");
		}
		/* DM / chatting emotional labor scales with audience size */
		if (sub.subs >= 50) {
			const chatDrain = Math.min(12, Math.floor(sub.subs / 25));
			setup.updateStat("mentalHealth", -chatDrain);
			setup.updateStat("energy", -chatDrain);
			log.push("Managing subscriber DMs drained -" + chatDrain + " Energy & Mental Health.");
		}
	}
	/* Monthly DMCA takedown fee (billed whenever the service is on) */
	if (v.body.gear.dmcaService && v.calendar.week % 4 === 0) {
		setup.charge(100);
		log.push("DMCA Scraper Protection billed -$100.");
	}

	/* 2. SUGAR ALLOWANCE + FRAGILITY (one benefactor = one point of failure) */
	const sugar = v.paths.sugar;
	if (sugar.activePartner) {
		if (random(1, 100) <= setup.SUGAR_FRAGILITY) {
			sugar.activePartner = false;
			sugar.allowance = 0;
			setup.updateStat("mentalHealth", -8);
			log.push("Your benefactor went quiet, then sent a polite goodbye. The arrangement is over (-8 Mental Health).");
		} else {
			f.cashStash += sugar.allowance;
			log.push("Sugar benefactor sent weekly allowance: +$" + sugar.allowance + " (Cash/Gifts).");
		}
	}

	if (plan.work <= 0) { return; }
	if (!pathKey) {
		log.push("You had " + plan.work + " work blocks but no active hustle—the time went to odd jobs and scrolling job boards.");
		return;
	}

	/* 3. CHECK GEAR, HEALTH & RECOVERY REQUIREMENTS */
	if (meta.minGear && !v.body.gear[meta.minGear]) {
		log.push("Couldn't work " + meta.name + " properly: missing required gear (" + setup.GEAR_LABELS[meta.minGear] + ")!");
		return;
	}
	if (meta.needsSTI && v.body.stiPanelDays > 14) {
		log.push("Blocked from " + meta.name + ": STI panel is expired (>14 days). Visit the clinic!");
		return;
	}
	if (v.body.intimate.healingCooldown > 0 && ["studioCam", "escorting"].includes(pathKey)) {
		log.push("Intimate healing cooldown forced you to cancel explicit work this week.");
		return;
	}
	if (v.body.mods.recoveryWeeks > 0 && setup.PHYSICAL_PATHS.includes(pathKey)) {
		log.push("Still in surgical recovery—" + meta.name + " is off the table this week. Lean on your backlog.");
		return;
	}

	/* 3b. SUGAR SEARCH: unpaid apps & coffee meet-and-greets until a match lands */
	if (pathKey === "sugar") {
		plan.worked = true;
		setup.updateStat("energy", -(plan.work * 4));
		if (!sugar.activePartner) {
			sugar.searchWeeks += 1;
			setup.updateStat("readiness", -5);
			log.push("Spent " + plan.work + " blocks on sugar apps and unpaid coffee meet-and-greets (search week " + sugar.searchWeeks + ").");
		}
		return;
	}

	/* 4. BACKLOG BUILDING MODE (Prepares emergency sets instead of immediate cash) */
	if (plan.buildBacklog) {
		f.backlogCount += plan.work;
		setup.updateStat("energy", -(plan.work * 5));
		log.push("Batch-shot " + plan.work + " new Content Backlog sets (Total saved: " + f.backlogCount + ").");
		return;
	}

	/* 5. SEASONAL ECONOMY MULTIPLIER */
	let seasonMult = 1.0;
	if (["homecoming", "halloween", "valentines"].includes(v.calendar.seasonTag)) seasonMult = 1.35;
	if (v.calendar.seasonTag === "noSpendJan") seasonMult = 0.70;

	/* 6. CALCULATE EARNINGS */
	const bodyMult = setup.getBodyMultiplier(pathKey);
	const repBonus = 1 + (v.paths[pathKey].rep * 0.005);
	let earned = Math.round(plan.work * meta.basePerBlock * bodyMult * seasonMult * repBonus);

	plan.worked = true; /* sessions & touch fatigue key off this */

	/* Reputation & Energy Drain (applies even on a losing night) */
	v.paths[pathKey].rep = Math.min(100, v.paths[pathKey].rep + plan.work);
	setup.updateStat("energy", -(plan.work * 6));

	/* Path-Specific Quirks */
	if (pathKey === "dancing") {
		const houseFee = 65 * Math.ceil(plan.work / 2);
		const variance = random(70, 140) / 100; /* Slow Tuesday vs. Packed Friday */
		earned = Math.round((earned * variance) - houseFee);
		if (earned < 0) {
			f.cashStash += earned; /* Can actually lose money on house fees! */
			log.push("Dead week at the club: house fees exceeded tips (" + setup.money(earned) + " Cash).");
			return;
		}
	}

	if (pathKey === "subscription") {
		/* Saturation: harder to net new subs past ~80 without collabs or seasonal booms */
		const saturation = Math.max(0.25, 1 - (v.paths.subscription.subs / 180));
		const newSubs = Math.max(1, Math.round(plan.work * 3.5 * bodyMult * seasonMult * saturation));
		v.paths.subscription.subs += newSubs;
		log.push("Subscription promo gained +" + newSubs + " new subscribers (Total: " + v.paths.subscription.subs + ").");
	}

	/* 7. ROUTE PAYOUT TO BANK VS. CASH STASH & APPLY TAXES */
	const where = setup.routePayout(pathKey, earned);
	log.push(meta.name + " paid +$" + earned + " " + where + (meta.payout === "bank" ? " (Est. taxes set aside)." : "."));
};

/* --- LIFESTYLE CREEP ("GOLDEN HANDCUFFS") --- */
setup.addLifestyleCreep = function (monthlyDelta) {
	State.variables.finances.lifestyleBaseline += monthlyDelta;
};

/* --- QUARTERLY TAXES, IRS ENFORCEMENT & FAFSA --- */
setup.FAFSA_LIMIT = 14000;
setup.SUGAR_FRAGILITY = 13; /* % chance per week an arrangement ends */
setup.checkQuarterlyFinances = function (log) {
	const v = State.variables;
	const f = v.finances;
	const wk = v.calendar.week;

	/* FAFSA Aid Check (Week 20 Spring Renewal) */
	if (wk === 20 && f.fafsaAidActive && f.taxableIncomeYTD > setup.FAFSA_LIMIT) {
		f.fafsaAidActive = false;
		f.rentMonthly += 350;
		log.push("FAFSA ALERT: 1099 income exceeded aid limits! Monthly costs jumped +$350.");
	}

	/* Quarterly due warning (Weeks 8, 16, 24, 32) */
	if (wk % 8 === 0 && f.taxesOwed > 0) {
		log.push("TAX DEADLINE THIS WEEK: Pay " + setup.money(f.taxesOwed) + " in the Banking Menu before next Sunday or face IRS penalties!");
	}

	/* Enforcement one week later (Weeks 9, 17, 25, 33) */
	if (wk > 1 && (wk - 1) % 8 === 0 && f.taxesOwed > 200) {
		const penalty = Math.round(f.taxesOwed * 0.12);
		f.taxesOwed += penalty;
		setup.updateStat("mentalHealth", -12);
		setup.updateStat("opsec", -8); /* IRS notices go to the permanent/parents' address */
		log.push("IRS LATE PENALTY: +" + setup.money(penalty) + " added to Taxes Owed; warning letter mailed home (-8 OpSec, -12 Mental Health).");

		/* Severe delinquency: bank levy */
		if (f.taxesOwed > 2500 && f.bank > 0) {
			const seized = Math.min(f.bank, Math.round(f.taxesOwed * 0.5));
			f.bank -= seized;
			f.taxesOwed -= seized;
			setup.updateStat("mentalHealth", -15);
			log.push("IRS BANK LEVY: " + setup.money(seized) + " automatically garnished from your checking account!");
		}
	}
};

/* --- BANKING & GEAR MENU CATALOG (same shape as setup.BODY_SERVICES) --- */
setup.gearService = function (id, flag, label, cost, writeOff, opsec, msg) {
	return {
		id: id, section: "gear", cost: cost, cashFirst: true, label: label,
		available: v => !v.body.gear[flag],
		apply: v => {
			v.body.gear[flag] = true;
			if (writeOff) { v.finances.taxesOwed = Math.max(0, v.finances.taxesOwed - writeOff); }
			if (opsec) { setup.updateStat("opsec", opsec); }
			return msg;
		}
	};
};

setup.BANK_SERVICES = [
	/* 1. Cash & Taxes */
	{ id: "depositClean", section: "cash", cost: 0, label: "Deposit $300 Cash into Bank (Clean / Reported)",
	  note: "+$75 tax liability, no OpSec risk",
	  apply: v => {
		if (v.finances.cashStash < 300) { return { warn: "Not enough Cash Stash." }; }
		v.finances.cashStash -= 300;
		setup.earnToBank(300, 0.25);
		return "Deposited $300 cleanly as freelance income (+$75 tax liability, zero OpSec risk).";
	  } },
	{ id: "depositDirty", section: "cash", cost: 0, label: "Deposit $800 Cash Unexplained (Fast Liquidity)",
	  note: "-10 OpSec, bank flags unusual cash",
	  apply: v => {
		if (v.finances.cashStash < 800) { return { warn: "Need $800 in Cash Stash." }; }
		v.finances.cashStash -= 800;
		v.finances.bank += 800;
		setup.updateStat("opsec", -10);
		return { warn: "Deposited $800 directly. Bank flagged unusual cash volume—risks audit & family questions (-10 OpSec)." };
	  } },
	{ id: "payTaxes", section: "cash", cost: 0,
	  label: v => "Pay Quarterly Taxes (" + setup.money(v.finances.taxesOwed) + " from Bank)",
	  available: v => v.finances.taxesOwed > 0,
	  apply: v => {
		if (v.finances.bank < v.finances.taxesOwed) { return { warn: "Not enough Bank balance—deposit cash or earn digital payouts first!" }; }
		v.finances.bank -= v.finances.taxesOwed;
		v.finances.taxesOwed = 0;
		return "Quarterly 1099 taxes paid in full!";
	  } },

	/* 2. Gear & OpSec Tech Stack (write-offs = 25% of cost) */
	setup.gearService("burner", "burnerPhone", "Buy Burner Phone & Separate SIM ($140)", 140, 35, 10,
		"Burner phone active! Unlocks safe Escorting & protects campus OpSec (+10 OpSec, -$35 tax write-off)."),
	setup.gearService("ringLight", "ringLight", "Buy Studio Ring Light, Tripod & Neutral Backdrop ($180)", 180, 45, 0,
		"Studio kit set up! Unlocks Subscription Creator work (-$45 tax write-off)."),
	setup.gearService("wig", "wigOwned", "Buy Quality Lace-Front Work Wig ($120)", 120, 30, 8,
		"Work wig acquired! Separates your hair identity from campus (+8 OpSec, -$30 tax write-off)."),
	setup.gearService("heels", "pleaserHeels", "Buy 7-Inch Pleaser Club Heels ($95)", 95, 24, 0,
		"Heels ready! Unlocks Exotic Dancing shifts (-$24 tax write-off)."),
	setup.gearService("latex", "latexWardrobe", "Buy Pro-Domme Latex & Boots Kit ($600)", 600, 150, 0,
		"Wardrobe complete! Unlocks Pro-Domme sessions (-$150 tax write-off)."),
	{ id: "dmca", section: "gear", cost: 0,
	  label: v => (v.body.gear.dmcaService ? "Cancel" : "Subscribe to") + " DMCA Leak Takedown Service ($100/mo)",
	  apply: v => {
		v.body.gear.dmcaService = !v.body.gear.dmcaService;
		return "DMCA Service is now " + (v.body.gear.dmcaService ? "ACTIVE" : "PAUSED") + ".";
	  } }
];

setup.BANK_SECTIONS = [
	{ key: "cash", title: "1. Manage Cash & Taxes" },
	{ key: "gear", title: "2. Gear & OpSec Tech Stack (Business Tax Write-Offs!)", note: "Gear purchases deduct 25% of the cost from your Taxes Owed." }
];
