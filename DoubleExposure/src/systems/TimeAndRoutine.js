/* =====================================================================
   SYSTEM 2 — WEEKLY CORE LOOP: planner math, auto-resolution, rent
   ===================================================================== */

setup.BASE_BLOCKS = 21;
setup.WEEK1_FEES = 150; /* leaves ~$210: scary, but a $180 ring light is still reachable */
setup.STRESS = { normal: 7, exams: 14, breakWeek: 2, workWear: 2 }; /* weekly MH loss; workWear is per work block */
setup.REST = { energyPerBlock: 3, energyCap: 18, mentalPerBlock: 4, mentalCap: 16 }; /* diminishing returns */
setup.ALLNIGHTER_BLOCKS = 3;

setup.PLAN_CATEGORIES = [
	{ key: "study",    label: "Academics (Class & Study)" },
	{ key: "gym",      label: "Gym & Conditioning" },
	{ key: "grooming", label: "Grooming & Aesthetic Prep" },
	{ key: "work",     label: "Hustle / Work Shifts" },
	{ key: "rest",     label: "Rest & Social Recovery" }
];
/* When blocks must be removed (e.g. all-nighters switched off), trim in this order */
setup.PLAN_TRIM_ORDER = ["rest", "work", "grooming", "gym", "study"];

setup.isBreakWeek = function () {
	const c = State.variables.calendar;
	return c.semester === "WinterBreak" || c.seasonTag === "springBreak";
};

setup.studyRequirement = function () {
	if (setup.isBreakWeek()) { return 0; }
	const tag = State.variables.calendar.seasonTag;
	return (tag === "midterms" || tag === "finals") ? 11 : 8;
};

/* --- PLAN OBJECT --- */
setup.newPlan = function () {
	const v = State.variables;
	const req = setup.studyRequirement();
	const recovering = v.body.mods.recoveryWeeks > 0;
	const spiral = setup.rollSpirals();
	const p = {
		week: v.calendar.week,
		spiral: spiral,               /* blocks Maya loses to burnout this week */
		maxBlocks: setup.BASE_BLOCKS - spiral.length,
		allNighters: false,
		buildBacklog: false,
		study: req,
		gym: recovering ? 0 : 2,
		grooming: 2,
		work: 4,
		rest: 0
	};
	p.rest = p.maxBlocks - (p.study + p.gym + p.grooming + p.work);
	if (p.rest < 0) { p.work = Math.max(0, p.work + p.rest); p.rest = 0; }
	return p;
};

setup.planUsed = function (p) {
	return setup.PLAN_CATEGORIES.reduce((sum, c) => sum + p[c.key], 0);
};
setup.planAvailable = function (p) {
	return p.maxBlocks - setup.planUsed(p);
};
setup.canAdjust = function (p, key, delta) {
	if (delta < 0) { return p[key] + delta >= 0; }
	if (setup.planAvailable(p) < delta) { return false; }
	if (key === "gym" && State.variables.body.mods.recoveryWeeks > 0) { return false; }
	return true;
};
setup.planAdjust = function (p, key, delta) {
	if (!setup.canAdjust(p, key, delta)) { return false; }
	p[key] += delta;
	return true;
};
setup.planSetAllNighters = function (p, on) {
	p.allNighters = on;
	p.maxBlocks = setup.BASE_BLOCKS + (on ? setup.ALLNIGHTER_BLOCKS : 0) - (p.spiral || []).length;
	let over = setup.planUsed(p) - p.maxBlocks;
	for (const key of setup.PLAN_TRIM_ORDER) {
		if (over <= 0) { break; }
		const cut = Math.min(over, p[key]);
		p[key] -= cut;
		over -= cut;
	}
};

/* --- MONEY FORMAT --- */
setup.money = function (n) {
	const abs = Math.abs(Math.round(n)).toLocaleString("en-US");
	return (n < 0 ? "-$" : "$") + abs;
};

/* --- WEEKLY AUTO-RESOLUTION --- */
setup.DIETS = {
	balanced:    { cost: 85,  label: "Balanced Fuel" },
	overeating:  { cost: 140, label: "Stress Takeout" },
	restricting: { cost: 25,  label: "Crash-Cut / Skip Meals" }
};

setup.resolveWeek = function (plan) {
	const v = State.variables;
	const log = [];
	v.history.weeklyLog = [];

	/* 0a. BURNOUT SPIRALS rolled on Monday */
	setup.applySpirals(plan, log);

	/* 0b. WEEK 1: SYLLABUS & LAB FEES */
	if (v.calendar.week === 1) {
		setup.charge(setup.WEEK1_FEES);
		log.push("Syllabus week: textbooks, course software codes and a lab kit (-" + setup.money(setup.WEEK1_FEES) + ").");
	}

	/* 1. SLEEP & DIET EFFECTS */
	if (plan.allNighters) {
		setup.updateStat("energy", -20);
		setup.updateStat("readiness", -15);
		log.push("Pulled all-nighters for extra hours (-20 Energy, -15 Readiness).");
	}

	const diet = v.body.diet;
	setup.charge(setup.DIETS[diet].cost);
	if (diet === "balanced") {
		v.body.bloated = false;
		setup.updateStat("energy", 5);
		log.push("Balanced meal prep kept energy steady (-$85).");
	} else if (diet === "overeating") {
		v.body.bloated = true;
		setup.updateStat("mentalHealth", 10);
		setup.updateStat("readiness", -10);
		log.push("Stress takeout comforted you (+10 Mental Health) but left you bloated (-$140).");
	} else if (diet === "restricting") {
		v.body.bloated = false;
		setup.updateStat("energy", -20);
		setup.updateStat("selfPerception", -10);
		setup.updateStat("gpa", -0.1); /* Brain fog! */
		log.push("Restricting calories caused severe brain fog (-20 Energy, -0.1 GPA, -$25).");
	}

	/* 2. BASELINE COLLEGE STRESS (higher during midterms/finals) + work wear */
	const exams = v.calendar.seasonTag === "midterms" || v.calendar.seasonTag === "finals";
	setup.updateStat("mentalHealth", -(exams ? setup.STRESS.exams : setup.isBreakWeek() ? setup.STRESS.breakWeek : setup.STRESS.normal));
	setup.updateStat("mentalHealth", -(plan.work * setup.STRESS.workWear));

	/* 3. REALISTIC GPA CURVE (4.0 requires heavy studying + energy) */
	if (!setup.isBreakWeek()) {
		const diff = plan.study - setup.studyRequirement();
		if (diff >= 3 && v.stats.energy >= 45) {
			setup.updateStat("gpa", 0.08);
			log.push("Dedicated study hours pushed your grades up (+0.08 GPA).");
		} else if (diff >= 0) {
			/* Meeting the baseline holds ~3.2–3.4; drifts down from higher */
			if (v.stats.gpa > 3.4) { setup.updateStat("gpa", -0.02); }
		} else {
			setup.updateStat("gpa", diff * 0.09);
			log.push("Skipped classes/study blocks (" + (diff * 0.09).toFixed(2) + " GPA).");
		}
	}

	/* 3b. GYM & NERFED REST (diminishing returns) */
	if (plan.gym > 0) {
		setup.updateStat("stamina", plan.gym * 3);
		setup.updateStat("energy", -(plan.gym * 4));
		log.push("Hit the gym " + plan.gym + "x (+" + plan.gym * 3 + " Stamina).");
	}
	if (plan.rest > 0) {
		setup.updateStat("energy", Math.min(setup.REST.energyCap, plan.rest * setup.REST.energyPerBlock));
		setup.updateStat("mentalHealth", Math.min(setup.REST.mentalCap, plan.rest * setup.REST.mentalPerBlock));
	} else {
		setup.updateStat("mentalHealth", -12);
		log.push("Zero downtime scheduled—burnout creeping in (-12 Mental Health).");
	}

	/* 4. BODY & GROOMING TIMERS (System 3) */
	setup.tickBodyTimers(plan.grooming, log);

	/* 5. WORK BLOCKS & PATH PAYOUTS (System 4) — before recovery ticks down,
	      so the last recovery week still blocks physical work */
	setup.processWorkBlocks(plan, log);

	/* 5b. TOUCH FATIGUE (Intimacy layer) */
	setup.tickIntimacy(plan, log);

	/* 6. SURGICAL RECOVERY & CONTENT BACKLOG DRAIN */
	if (v.body.mods.recoveryWeeks > 0) {
		v.body.mods.recoveryWeeks -= 1;
		if (v.paths.subscription.active && v.finances.backlogCount > 0) {
			v.finances.backlogCount -= 1;
			const passive = 180 + (v.paths.subscription.subs * 4);
			setup.earnToBank(passive, 0.25);
			log.push("Published 1 backlog set during recovery (+$" + passive + " to bank).");
		}
	}

	/* 7. LIFESTYLE BASELINE WEEKLY DRAIN */
	const weeklyLiving = Math.round(v.finances.lifestyleBaseline / 4);
	setup.charge(weeklyLiving);
	log.push("Weekly living & lifestyle expenses: -$" + weeklyLiving + ".");

	/* 8. CYCLE & STI CLOCK */
	v.body.cycleWeek = (v.body.cycleWeek % 4) + 1;
	v.body.stiPanelDays += 7;
	if (v.body.cycleWeek === 4) {
		setup.updateStat("readiness", -12);
		log.push("Period week: cramps and fatigue lowered Physical Readiness.");
	}

	/* 9. QUARTERLY TAXES & FAFSA (System 4) */
	setup.checkQuarterlyFinances(log);

	/* 10. PASSIVE OPSEC BLEED (System 5) */
	setup.tickOpSecRisks(plan, log);

	v.history.weeklyLog = log;

	/* Ending the work week empty counts toward Breaking Point,
	   even if a weekend scene props you back up */
	if (v.stats.mentalHealth <= 0) { v.history.hitZero = true; }

	/* 11. BUILD THE FLASHPOINT EVENT QUEUE (System 5) */
	v.eventQueue = setup.selectWeeklyEvents(plan);
};

setup.advanceWeek = function () {
	const c = State.variables.calendar;
	c.week = Math.min(c.week + 1, setup.TOTAL_WEEKS);
	setup.syncCalendar();
};
