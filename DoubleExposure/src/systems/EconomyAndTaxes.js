/* =====================================================================
   SYSTEM 4 — ECONOMY, BANKING, TAXES & GOLDEN HANDCUFFS
   ===================================================================== */

/* --- STATIC PATH METADATA (10 Paths) --- */
setup.pathData = {
	fineArt:      { name: "Fine Art Modeling",       basePerBlock: 105,  payout: "bank",  needsSTI: false, minGear: null },
	bottlePromo:  { name: "Bottle Girl / Promo",     basePerBlock: 115, payout: "split", needsSTI: false, minGear: null },
	glamour:      { name: "Glamour & Boudoir",       basePerBlock: 90,  payout: "bank",  needsSTI: false, minGear: null },
	subscription: { name: "Subscription Creator",    basePerBlock: 85,  payout: "bank",  needsSTI: false, minGear: null, softGear: "ringLight" },
	studioCam:    { name: "Adult Studio / Cam",      basePerBlock: 135, payout: "bank",  needsSTI: true,  minGear: null },
	fetishAudio:  { name: "Fetish / Findom / Audio", basePerBlock: 120, payout: "bank",  needsSTI: false, minGear: null },
	dancing:      { name: "Exotic Dancing",          basePerBlock: 340, payout: "cash",  needsSTI: false, minGear: "pleaserHeels" },
	proDomme:     { name: "Pro-Domme Sessions",      basePerBlock: 150, payout: "cash",  needsSTI: false, minGear: "latexWardrobe" },
	escorting:    { name: "Escort / Companionship",  basePerBlock: 420, payout: "cash",  needsSTI: true,  minGear: "burnerPhone" },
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
/* Reported (1099) income: lands in bank, counts toward YTD/FAFSA, accrues tax.
   While taxes are overdue, the IRS garnishes 50% of every deposit. */
setup.earnToBank = function (amount, taxRate) {
	const f = State.variables.finances;
	const rate = taxRate === undefined ? setup.bankTaxRate() : taxRate;
	f.taxableIncomeYTD += amount;
	f.taxesOwed += Math.round(amount * rate);
	if (f.overdueTaxes > 0 && amount > 0 && State.variables.clocks.irs >= 3) {
		const seized = Math.min(f.overdueTaxes, Math.round(amount * 0.5));
		f.overdueTaxes -= seized;
		amount -= seized;
		State.variables.history.weeklyLog.push("IRS garnishment took " + setup.money(seized) + " of a deposit.");
	}
	f.bank += amount;
};

/* Unreported cash income (tips, cash sessions, gifts). Tracked for lifestyle audits. */
setup.earnCash = function (amount) {
	const f = State.variables.finances;
	f.cashStash += amount;
	if (amount > 0) { f.unreportedCash += amount; }
};

/* --- PAY TUNING --- */
setup.PAY_MULT_CAP = 1.75;
setup.DANCE_FULL_BLOCKS = 3;     /* Thu–Sat; later blocks are dead weeknights */
setup.DANCE_SLOW_RATE = 0.40;
setup.DANCE_TIPOUT = 0.15;       /* DJ, bouncer, house mom */
setup.DANCE_TOLL = { mental: 1, stamina: 2, readiness: 2 }; /* per block, on top of general wear */
setup.ESCORT_MAX_BOOKINGS = 2;   /* screened clients a college town can supply per week */
setup.ESCORT_HOTEL = 120;
setup.CAM_TOLL = 2;              /* extra MH per cam block (live chat, trolls) */
setup.SUB = { perSub: 2.5, gainPerBlock: 3.5, dmFloor: 30, dmPerMH: 13, churnActive: 0.10, churnIdle: 0.18 }; /* net $/sub/wk; new subs per promo block; DM drain = subs/dmPerMH once subs >= dmFloor */
setup.ESCORT_TOLL = { mental: 6, fatigue: 10 }; /* per paid booking */
setup.ESCORT_BAD_DATE = { chance: 7, mental: 20 }; /* % per booking; at most one bad date a week */

/* Additive bonuses: body + rep + season, capped */
setup.payMultiplier = function (pathKey, bodyMult, seasonMult) {
	const p = State.variables.paths;
	const upscale = pathKey === "dancing" && p.dancing.clubTier === "upscale" ? 0.15 : 0;
	return Math.clamp(1.0 + (bodyMult - 1.0) + p[pathKey].rep * 0.004 + (seasonMult - 1.0) + upscale, 0.5, setup.PAY_MULT_CAP);
};

/* How many work blocks actually earn (as full-rate block equivalents) */
setup.paidBlocks = function (pathKey, work) {
	if (pathKey === "escorting") { return Math.min(work, setup.ESCORT_MAX_BOOKINGS); }
	if (pathKey === "dancing") {
		const full = Math.min(work, setup.DANCE_FULL_BLOCKS);
		return full + (work - full) * setup.DANCE_SLOW_RATE;
	}
	return work;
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
		const lostSubs = Math.floor(sub.subs * (activelyPosting ? setup.SUB.churnActive : setup.SUB.churnIdle));
		sub.subs = Math.max(0, sub.subs - lostSubs);
		/* Net after the 20% platform cut: ~$2.25/wk per active sub */
		const passive = Math.round(sub.subs * setup.SUB.perSub * (sub.shadowbanned ? 0.45 : 1.0));
		if (passive > 0) {
			setup.earnToBank(passive);
			log.push("Subscriptions: " + sub.subs + " active (-" + lostSubs + " churned) paid +$" + passive + " net.");
		}
		/* DM / chatting emotional labor scales with audience size */
		if (sub.subs >= setup.SUB.dmFloor) {
			const chatDrain = Math.min(12, Math.floor(sub.subs / setup.SUB.dmPerMH));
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

	/* 2. SUGAR ALLOWANCE + EFFORT-BASED FRAGILITY */
	const sugar = v.paths.sugar;
	if (sugar.activePartner) {
		const maintaining = pathKey === "sugar" && plan.work >= 2;
		if (random(1, 100) <= (maintaining ? setup.SUGAR_RISK_MAINTAINED : setup.SUGAR_RISK_NEGLECTED)) {
			sugar.activePartner = false;
			sugar.allowance = 0;
			sugar.weeksActive = 0;
			sugar.searchProgress = 0;
			setup.updateStat("mentalHealth", -8);
			log.push((maintaining ? "Out of nowhere, your benefactor" : "You'd been too busy to call back. Your benefactor")
				+ " sent a polite goodbye. The arrangement is over (-8 Mental Health).");
		} else {
			setup.earnCash(sugar.allowance);
			sugar.weeksActive += 1;
			log.push("Sugar benefactor sent weekly allowance: +$" + sugar.allowance + " (Cash/Gifts).");
			if (sugar.weeksActive % 4 === 0) {
				setup.addLifestyleCreep(40);
				log.push("A month of luxury dinners raised your spending baseline (+$40/mo lifestyle).");
			}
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

	/* 3b. SUGAR: search funnel (with pity timer) or maintaining the arrangement */
	if (pathKey === "sugar") {
		plan.worked = true;
		setup.updateStat("energy", -(plan.work * 4));
		if (!sugar.activePartner) {
			sugar.searchProgress += plan.work;
			setup.earnCash(60);
			setup.updateStat("readiness", -3);
			log.push("Spent " + plan.work + " blocks on sugar apps and coffee meet-and-greets (+$60 in small gifts; search progress " + sugar.searchProgress + "/3).");
		} else {
			const ppm = plan.work * setup.SUGAR_PPM;
			setup.earnCash(ppm);
			/* Performing devotion for someone you don't love is work too */
			setup.updateStat("mentalHealth", -setup.SUGAR_TOLL * plan.work);
			log.push(plan.work >= 2 ? "Dinners and dates with your benefactor (+" + setup.money(ppm) + " in per-meet gifts)." : "Barely made time for your benefactor this week (+" + setup.money(ppm) + ").");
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

	/* 5. SEASONAL ECONOMY MODIFIER */
	let seasonMult = 1.0;
	if (["homecoming", "halloween", "valentines"].includes(v.calendar.seasonTag)) seasonMult = 1.35;
	if (v.calendar.seasonTag === "noSpendJan") seasonMult = 0.70;

	/* 6. CALCULATE EARNINGS — bonuses are ADDITIVE, capped at 1.75x */
	const bodyMult = setup.getBodyMultiplier(pathKey);
	const mult = setup.payMultiplier(pathKey, bodyMult, seasonMult);
	let earned = Math.round(setup.paidBlocks(pathKey, plan.work) * meta.basePerBlock * mult);
	if (meta.softGear && !v.body.gear[meta.softGear]) {
		earned = Math.round(earned * 0.6);
		log.push("Shooting without a " + setup.GEAR_LABELS[meta.softGear] + ": grainy, badly lit content earned 40% less.");
	}

	plan.worked = true; /* sessions & touch fatigue key off this */

	/* Reputation & Energy Drain (applies even on a losing night) */
	v.paths[pathKey].rep = Math.min(100, v.paths[pathKey].rep + plan.work);
	setup.updateStat("energy", -(plan.work * 6));

	/* Path-Specific Quirks & Friction */
	if (pathKey === "dancing") {
		let houseFee = 65 * Math.ceil(plan.work / 2);
		if (v.paths.dancing.waivedFirstFee) { houseFee = 0; v.paths.dancing.waivedFirstFee = false; log.push("First week's house fee waived."); }
		const variance = random(70, 140) / 100; /* Slow Tuesday vs. Packed Friday */
		const gross = earned * variance;
		const tipOut = gross * setup.DANCE_TIPOUT;
		earned = Math.round(gross - tipOut - houseFee);
		/* Floor toll on top of general work wear (tunable below) */
		setup.updateStat("mentalHealth", -setup.DANCE_TOLL.mental * plan.work);
		setup.updateStat("stamina", -setup.DANCE_TOLL.stamina * plan.work);
		setup.updateStat("readiness", -setup.DANCE_TOLL.readiness * plan.work);
		log.push("Club tip-out (" + Math.round(setup.DANCE_TIPOUT * 100) + "%) and house fees: -" + setup.money(tipOut + houseFee) + ". Heels and drunk VIPs took their toll.");
		if (earned < 0) {
			f.cashStash += earned; /* Can actually lose money on house fees! */
			log.push("Dead week at the club: house fees exceeded tips (" + setup.money(earned) + " Cash).");
			return;
		}
	}

	if (pathKey === "escorting") {
		const bookings = setup.paidBlocks("escorting", plan.work);
		const hotel = bookings * setup.ESCORT_HOTEL;
		earned -= hotel;
		setup.updateStat("mentalHealth", -setup.ESCORT_TOLL.mental * bookings); /* on top of general work wear */
		setup.updateStat("touchFatigue", setup.ESCORT_TOLL.fatigue * bookings);
		/* Tail risk: screening catches most bad clients, not all */
		for (let b = 0; b < bookings; b++) {
			if (random(1, 100) <= setup.ESCORT_BAD_DATE.chance) {
				setup.updateStat("mentalHealth", -setup.ESCORT_BAD_DATE.mental);
				setup.updateStat("touchFatigue", 15);
				log.push("One booking went bad: he pushed past every boundary you'd agreed on. You got out, but you're not okay (-" + setup.ESCORT_BAD_DATE.mental + " Mental Health).");
				break;
			}
		}
		log.push(bookings + " screened booking" + (bookings === 1 ? "" : "s") + " (hotel rooms -" + setup.money(hotel) + ")"
			+ (plan.work > bookings ? "; " + (plan.work - bookings) + " blocks went to unpaid screening, ads and travel." : "."));
	}

	if (pathKey === "studioCam") {
		/* Total −4 MH/block = general work wear (−2) + live chat & trolls (−2) */
		setup.updateStat("mentalHealth", -setup.CAM_TOLL * plan.work);
		const exposed = (v.body.gear.burnerPhone ? 0 : 1) + (v.body.gear.dmcaService ? 0 : 1);
		if (exposed) {
			setup.updateStat("opsec", -exposed);
			log.push("Stream clips and cappers chipped at your privacy (-" + exposed + " OpSec; burner phone and DMCA service help).");
		}
	}

	if (pathKey === "subscription") {
		/* Saturation: harder to net new subs past ~80 without collabs or seasonal booms */
		const saturation = Math.max(0.25, 1 - (v.paths.subscription.subs / 180));
		const newSubs = Math.max(1, Math.round(plan.work * setup.SUB.gainPerBlock * bodyMult * seasonMult * saturation));
		v.paths.subscription.subs += newSubs;
		log.push("Subscription promo gained +" + newSubs + " new subscribers (Total: " + v.paths.subscription.subs + ").");
	}

	/* Working a visible path without separation gear feeds the rumor mill */
	if (setup.PATH_TIERS[pathKey] >= 2 && !(v.body.gear.wigOwned && v.body.gear.burnerPhone) && random(1, 100) <= 35) {
		setup.tickClock("rumor", 1, log, "someone thinks they recognized you");
	}

	/* 7. ROUTE PAYOUT TO BANK VS. CASH STASH & APPLY TAXES */
	const where = setup.routePayout(pathKey, earned);
	log.push(meta.name + " paid +$" + earned + " " + where + (meta.payout === "bank" ? " (Est. taxes set aside)." : "."));
};

/* --- LIFESTYLE CREEP ("GOLDEN HANDCUFFS") --- */
setup.addLifestyleCreep = function (monthlyDelta) {
	State.variables.finances.lifestyleBaseline += monthlyDelta;
};

/* --- QUARTERLY TAXES, IRS ENFORCEMENT, CASH AUDITS & FAFSA --- */
setup.FAFSA_LIMIT = 14000;
setup.SUGAR_RISK_MAINTAINED = 5;  /* % weekly breakup chance with 2+ blocks of upkeep */
setup.SUGAR_RISK_NEGLECTED = 22;  /* % with 0–1 blocks */
setup.SUGAR_PPM = 240;            /* per-meet gift per maintenance block, on top of allowance */
setup.SUGAR_TOLL = 0.5;           /* extra MH per maintenance block (performed intimacy) */
setup.IRS_MIN_OVERDUE = 300;
setup.IRS_PENALTY = 0.15;
setup.AUDIT_CASH_THRESHOLD = 4000;
setup.AUDIT_BACKTAX = 0.40;  /* back tax + accuracy penalty + interest: worse than laundering at 25% */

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

	/* Quarter closes (Weeks 8, 16, 24, 32): unpaid tax becomes overdue */
	if (wk % 8 === 0 && f.taxesOwed > 0) {
		f.overdueTaxes += f.taxesOwed;
		f.taxesOwed = 0;
		log.push("QUARTER CLOSED: " + setup.money(f.overdueTaxes) + " in taxes is now OVERDUE. Pay it in the Banking Menu before you lock next week's schedule, or the IRS acts.");
	}

	/* IRS enforcement: one week after each quarter closes (9, 17, 25, 33),
	   then monthly letters (13, 21, 29) while anything stays overdue */
	if (wk > 1 && (wk - 1) % 4 === 0 && f.overdueTaxes > setup.IRS_MIN_OVERDUE) {
		const penalty = Math.round(f.overdueTaxes * setup.IRS_PENALTY);
		f.overdueTaxes += penalty;
		setup.tickClock("irs", 1, log, "another unpaid notice");
		setup.updateStat("mentalHealth", -8);
		setup.updateStat("opsec", -6); /* IRS mail goes to the parents' address */
		log.push("IRS LATE PENALTY: +" + setup.money(penalty) + " (15%). Letter mailed home (-6 OpSec, -8 Mental Health).");
		if (v.clocks.irs >= 3) {
			const seized = Math.min(Math.max(0, f.bank), f.overdueTaxes);
			if (seized > 0) {
				f.bank -= seized;
				f.overdueTaxes -= seized;
				log.push("IRS BANK LEVY: " + setup.money(seized) + " seized from checking.");
			}
			if (f.overdueTaxes > 0) { log.push("50% of future bank deposits will be garnished until the overdue balance is cleared."); }
		}
	}

	/* Lifestyle audit (monthly): living on far more cash than you report */
	if (wk % 4 === 0 && f.unreportedCash > setup.AUDIT_CASH_THRESHOLD && f.unreportedCash > f.taxableIncomeYTD) {
		const backTax = Math.round(f.unreportedCash * setup.AUDIT_BACKTAX);
		f.taxesOwed += backTax;
		f.taxableIncomeYTD += f.unreportedCash;
		f.unreportedCash = 0;
		setup.updateStat("opsec", -15);
		log.push("LIFESTYLE AUDIT: your spending doesn't match your reported income. Back-tax bill " + setup.money(backTax) + " (-15 OpSec). The cash now counts as reported income.");
	}
};

/* Total the player can pay right now in the Banking Menu */
setup.taxesDue = function () {
	const f = State.variables.finances;
	return f.taxesOwed + f.overdueTaxes;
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
		v.finances.unreportedCash = Math.max(0, v.finances.unreportedCash - 300);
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
	  label: v => "Pay Taxes (" + setup.money(setup.taxesDue()) + (v.finances.overdueTaxes > 0 ? ", " + setup.money(v.finances.overdueTaxes) + " OVERDUE" : "") + " from Bank)",
	  available: () => setup.taxesDue() > 0,
	  apply: v => {
		const f = v.finances;
		const pay = Math.min(Math.max(0, f.bank), setup.taxesDue());
		if (pay <= 0) { return { warn: "No money in the bank—deposit cash or earn digital payouts first!" }; }
		const overdue = Math.min(pay, f.overdueTaxes);
		f.overdueTaxes -= overdue;
		f.taxesOwed -= pay - overdue;
		f.bank -= pay;
		if (f.overdueTaxes <= 0 && v.clocks.irs > 0 && v.clocks.irs < 4) { v.clocks.irs = 0; }
		return setup.taxesDue() > 0 ? { warn: "Paid " + setup.money(pay) + " (overdue first). Still owe " + setup.money(setup.taxesDue()) + "." } : "Taxes paid in full!";
	  } },

	{ id: "payArrears", section: "cash", cost: 0,
	  label: v => "Pay Back Rent (" + setup.money(v.finances.rentArrears) + ") — calms your landlord",
	  available: v => v.finances.rentArrears > 0,
	  apply: v => {
		if (!setup.payUpkeep(v.finances.rentArrears, false)) { return { warn: "You don't have " + setup.money(v.finances.rentArrears) + " yet." }; }
		v.finances.rentArrears = 0;
		setup.tickClock("landlord", -1);
		return "Back rent paid. Your landlord's texts get noticeably friendlier.";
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
