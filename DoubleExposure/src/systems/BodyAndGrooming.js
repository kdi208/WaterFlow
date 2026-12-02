/* =====================================================================
   SYSTEM 3 — BODY, GROOMING & MOD TIMERS
   ===================================================================== */

/* --- PAYMENT HELPER (Salons/Clinics accept Cash Stash first to save Bank!) --- */
/* Returns false (and charges nothing) if total funds are short. */
setup.payUpkeep = function (cost, useCashFirst) {
	const f = State.variables.finances;
	if (setup.getTotalMoney() < cost) { return false; }

	if (useCashFirst && f.cashStash >= cost) {
		f.cashStash -= cost;
	} else if (useCashFirst && f.cashStash > 0) {
		const rem = cost - f.cashStash;
		f.cashStash = 0;
		f.bank -= rem;
	} else if (f.bank >= cost) {
		f.bank -= cost;
	} else {
		const rem = cost - Math.max(0, f.bank);
		f.bank = Math.min(f.bank, 0);
		f.cashStash -= rem;
	}
	return true;
};

/* Unavoidable weekly costs (food, living): pay normally if possible,
   otherwise the bank account goes into overdraft. */
setup.charge = function (cost) {
	if (!setup.payUpkeep(cost, false)) {
		State.variables.finances.bank -= cost;
	}
};

/* --- WEEKLY BODY & GROOMING TICK (Called inside setup.resolveWeek) --- */
setup.tickBodyTimers = function (groomingBlocks, log) {
	const v = State.variables;
	const b = v.body;

	/* 1. BODY HAIR MAINTENANCE */
	const shaveWeek = function (blocksNeeded) {
		if (groomingBlocks >= blocksNeeded) {
			b.hair.status = "smooth";
			setup.updateStat("readiness", 5);
		} else if (groomingBlocks > 0) {
			/* Rushed shaving = razor burn risk! */
			b.hair.status = "smooth";
			if (random(1, 100) <= 45) {
				setup.updateStat("readiness", -10);
				log.push("Rushed shaving caused razor burn (-10 Readiness, extra editing needed).");
			}
		} else {
			b.hair.status = "stubble";
			log.push("Zero grooming blocks: body hair grew into stubble.");
		}
	};

	if (b.hair.method === "shaving") {
		shaveWeek(2);
	} else if (b.hair.method === "waxing") {
		b.hair.regrowthDays = Math.max(0, b.hair.regrowthDays - 7);
		if (b.hair.regrowthDays > 7) {
			b.hair.status = "smooth";
		} else if (b.hair.regrowthDays > 0) {
			b.hair.status = "stubble";
			log.push("Waxing regrowth phase: awkward length before next salon appointment.");
		} else {
			b.hair.status = "natural";
			log.push("Wax fully grew out—book another appointment or switch methods.");
		}
	} else if (b.hair.method === "laser") {
		/* Full course (6–9 sessions, see setup.laserSessionsNeeded) = permanently smooth.
		   Mid-course, hair is sparser: 1 block of shaving is enough. */
		if (setup.laserComplete()) {
			b.hair.status = "smooth";
		} else {
			shaveWeek(1);
		}
	} else {
		b.hair.status = "natural";
	}

	/* 1b. FRAME DRIFT (gym & diet → weight/waist/hips) */
	setup.tickFrame(v.currentPlan ? v.currentPlan.gym : 0, log);

	/* 2. NAILS & CAMPUS LAB FRICTION */
	if (b.nails.style !== "natural") {
		b.nails.daysLeft = Math.max(0, b.nails.daysLeft - 7);
		if (b.nails.style === "acrylic") {
			/* Acrylics tear lab gloves & slow typing for essays! */
			if (v.player.major === "arts" || v.player.major === "prelaw") {
				setup.updateStat("gpa", -0.03);
				log.push("Long acrylics slowed typing / tore lab gloves (-0.03 GPA).");
			}
			/* Campus spillover notice if budget doesn't match lifestyle */
			if (v.finances.lifestyleBaseline < 400 && random(1, 100) <= 25) {
				setup.updateStat("opsec", -3);
				log.push("Classmates noticed your expensive salon acrylics (-3 OpSec).");
				setup.tickClock("rumor", 1, log, "salon nails in the lab");
			}
		}
		if (b.nails.daysLeft === 0) {
			b.nails.style = "natural";
			log.push("Your salon manicure grew out and had to be soaked off.");
		}
	}

	/* 3. INTIMATE CARE & FILLER TIMERS */
	if (b.intimate.healingCooldown > 0) {
		b.intimate.healingCooldown = 0; /* Irritation clears by end of week */
	}
	if (b.intimate.bleached) {
		b.intimate.maintenanceDays = Math.max(0, b.intimate.maintenanceDays - 7);
		if (b.intimate.maintenanceDays === 0) {
			b.intimate.bleached = false;
			log.push("Intimate bleaching treatment faded; requires maintenance touch-up.");
		}
	}
	if (b.mods.fillerBruising > 0) {
		b.mods.fillerBruising = 0;
	}
	if (b.mods.fillersDays > 0) {
		b.mods.fillersDays = Math.max(0, b.mods.fillersDays - 7);
		if (b.mods.fillersDays === 0) {
			log.push("Lip/facial fillers dissolved—book a refill to keep the High-Glam look.");
		}
	}
};

/* --- PATH COMPATIBILITY MULTIPLIER (Used when calculating gig payouts!) --- */
setup.getBodyMultiplier = function (pathKey) {
	const v = State.variables;
	const b = v.body;
	let mult = 1.0;

	/* Base Physical Readiness & Bloat modifier */
	mult += (v.stats.readiness - 60) * 0.005;
	if (b.bloated && ["glamour", "dancing", "bottlePromo"].includes(pathKey)) {
		mult -= 0.12;
	}

	/* Body frame preset (Canon / Petite / Curvy) */
	mult += setup.getFramePathMod(pathKey);

	/* Path-Specific Aesthetic Rules */
	switch (pathKey) {
		case "fineArt":
			if (b.hair.status === "natural") mult += 0.20;
			if (!b.mods.implants) mult += 0.10;
			else mult -= 0.15; /* Traditional life-drawing prefers unaltered forms */
			mult += (v.stats.stamina - 50) * 0.004; /* Holding static poses */
			break;

		case "glamour":
		case "bottlePromo":
			if (b.hair.status === "smooth") mult += 0.10;
			if (b.nails.style === "acrylic" || b.nails.style === "gel") mult += 0.10;
			if (b.mods.fillersDays > 0) mult += 0.12;
			if (b.mods.implants) mult += 0.20;
			break;

		case "studioCam":
		case "dancing":
			if (b.hair.status === "smooth") mult += 0.15;
			if (b.nails.style === "acrylic") mult += 0.12;
			if (b.intimate.bleached && pathKey === "studioCam") mult += 0.15;
			if (b.mods.implants) mult += 0.30;
			if (pathKey === "dancing") mult += (v.stats.stamina - 50) * 0.006; /* Pole/heel endurance */
			break;

		case "subscription":
			/* Niche flexibility: Alt/Natural brands thrive if consistent! */
			if (b.brand === "alt" && b.mods.tattoos > 0) mult += 0.20;
			if (b.brand === "natural" && b.hair.status === "natural") mult += 0.15;
			if (b.intimate.bleached) mult += 0.08;
			if (b.mods.implants) mult += 0.18;
			break;

		case "fetishAudio":
			/* Ignores full-body surgery/hair, rewards hand/foot nail care! */
			if (b.nails.style === "gel" || b.nails.style === "acrylic") mult += 0.20;
			break;

		case "escorting":
		case "sugar":
			if (b.hair.status === "smooth") mult += 0.15;
			if (b.nails.style === "gel" || b.nails.style === "acrylic") mult += 0.10;
			if (b.mods.implants) mult += 0.15;
			if (b.mods.tattoos > 2) mult -= 0.10; /* Mainstream luxury GFE leans understated */
			break;

		case "proDomme":
			if (b.nails.style === "acrylic") mult += 0.10;
			if (b.mods.tattoos > 0 || b.mods.piercings > 0) mult += 0.15;
			mult += (v.stats.stamina - 50) * 0.005;
			break;
	}

	/* Ordinary tiredness can't crater pay; only real neglect (readiness < 20)
	   drops below the floor */
	const floor = v.stats.readiness < 20 ? setup.BODY_MULT_FLOOR.neglected : setup.BODY_MULT_FLOOR.normal;
	return Math.max(floor, Math.round(mult * 100) / 100);
};
setup.BODY_MULT_FLOOR = { normal: 0.85, neglected: 0.6 };

/* --- BODY CARE MENU: DATA-DRIVEN SERVICE CATALOG --- */
/* Each service: section, label, cost, cashFirst, optional available(v), apply(v) → message.
   apply() may return { warn: "..." } for a bad outcome. Add services here, not in passages. */
setup.BODY_SERVICES = [
	/* 1. Body Hair & Laser */
	{ id: "shave", section: "hair", cost: 0, label: "Switch to Shaving ($0)",
	  note: "Requires 2 Grooming Blocks/wk to avoid razor burn",
	  available: v => v.body.hair.method !== "shaving",
	  apply: v => { v.body.hair.method = "shaving"; return "Switched to shaving. Budget 2 grooming blocks a week."; } },
	{ id: "natural", section: "hair", cost: 0, label: "Embrace Natural ($0)",
	  note: "0 Blocks; +Fine Art / Natural Niche, -Glamour/Clubs",
	  available: v => v.body.hair.method !== "natural",
	  apply: v => { v.body.hair.method = "natural"; v.body.hair.status = "natural"; return "Going natural. Fine Art and natural-niche audiences will love it."; } },
	{ id: "wax", section: "hair", cost: 95, cashFirst: true, label: "Full Body Wax ($95 — Lasts 3 Weeks)",
	  apply: v => { Object.assign(v.body.hair, { method: "waxing", status: "smooth", regrowthDays: 21 }); return "Booked full-body wax (-$95). Smooth for 2 weeks, regrowth on week 3."; } },
	{ id: "laser", section: "hair", cost: () => setup.laserSessionCost(), cashFirst: true,
	  label: v => "Laser Hair Removal Session (" + setup.money(setup.laserSessionCost()) + " — Session " + (v.body.hair.laserSessions + 1) + "/" + setup.laserSessionsNeeded() + ")",
	  note: "Sessions needed depend on skin tone & hair color",
	  available: v => !setup.laserComplete(),
	  apply: v => {
		v.body.hair.method = "laser";
		v.body.hair.laserSessions += 1;
		if (setup.laserComplete()) { v.body.hair.status = "smooth"; return "Final laser session complete—permanently smooth, no more prep blocks!"; }
		return "Completed laser session (" + v.body.hair.laserSessions + "/" + setup.laserSessionsNeeded() + ").";
	  } },

	/* 2. Nails & Detail Grooming */
	{ id: "gel", section: "nails", cost: 55, cashFirst: true, label: "Gel Manicure & Pedicure ($55 — Lasts 2 Weeks)",
	  apply: v => { v.body.nails.style = "gel"; v.body.nails.daysLeft = 14; return "Clean gel mani/pedi done (-$55). No lab penalties."; } },
	{ id: "acrylic", section: "nails", cost: 95, cashFirst: true, label: "Long Salon Acrylics ($95 — Lasts 3 Weeks)",
	  apply: v => { v.body.nails.style = "acrylic"; v.body.nails.daysLeft = 21; return "Statement acrylics installed (-$95). Huge boost for Dancing/Fetish—watch out in campus labs!"; } },
	{ id: "bleachSalon", section: "nails", cost: 180, cashFirst: true, label: "Salon Intimate Bleaching ($180 — Lasts 6 Weeks)",
	  apply: v => {
		Object.assign(v.body.intimate, { bleached: true, maintenanceDays: 42, healingCooldown: 2 });
		setup.updateStat("selfPerception", -4);
		return "Treatment complete (-$180). 48-hr sensitivity cooldown; boosts Studio/Cam payouts (-4 Self-Perception from hyper-scrutiny).";
	  } },
	{ id: "bleachDIY", section: "nails", cost: 45, cashFirst: true, label: "Cheap DIY Bleaching Kit ($45 — High Irritation Risk)",
	  apply: v => {
		if (random(1, 100) <= 45) {
			v.body.intimate.healingCooldown = 5;
			setup.updateStat("readiness", -20);
			return { warn: "Chemical irritation! Painful rash (-20 Readiness) blocks intimate work this week." };
		}
		Object.assign(v.body.intimate, { bleached: true, maintenanceDays: 28, healingCooldown: 2 });
		return "DIY treatment worked without burning (-$45). Lasts 4 weeks.";
	  } },

	/* 3. Medical Clinic & STI Testing */
	{ id: "stiCampus", section: "clinic", cost: 0, label: "Campus Health Center ($0 — Uses Parents' Insurance)",
	  apply: v => {
		v.body.stiPanelDays = 0;
		setup.updateStat("opsec", -12);
		return { warn: "Clean panel logged ($0). WARNING: An Explanation of Benefits was mailed to your parents' address (-12 OpSec)." };
	  } },
	{ id: "stiPrivate", section: "clinic", cost: 175, cashFirst: true, label: "Anonymous Private Testing Clinic ($175)",
	  apply: v => { v.body.stiPanelDays = 0; return "Private panel cleared (-$175). Valid 14 days. Zero paper trail."; } },

	/* 4. Body Modifications & Cosmetic Surgery */
	{ id: "tattoo", section: "mods", cost: 220, cashFirst: true, label: "Get Visible Tattoo ($220 — Alt Brand Boost, -8 Max OpSec)",
	  apply: v => {
		v.body.mods.tattoos += 1;
		setup.updateStat("selfPerception", 8);
		setup.updateStat("opsec", 0); /* re-clamps to the new ceiling */
		return "New ink healed! (+8 Self-Perception, Max OpSec now " + setup.getOpSecCap() + "%).";
	  } },
	{ id: "fillers", section: "mods", cost: 650, cashFirst: true, label: "Lip / Facial Fillers ($650 — Lasts 16 Weeks)",
	  apply: v => { v.body.mods.fillersDays = 112; v.body.mods.fillerBruising = 3; return "Fillers placed (-$650). Minor bruising for 3 days; boosts High-Glam & Bottle Service appeal."; } },
	{ id: "implants", section: "mods", cost: 5200, cashFirst: false, label: "Breast Augmentation Surgery ($5,200 — 3 Weeks Recovery)",
	  available: v => !v.body.mods.implants,
	  apply: v => {
		v.body.mods.implants = true;
		v.body.mods.recoveryWeeks = 3;
		v.body.frame.bust += 3;
		setup.updateStat("opsec", -10);
		return "Surgery booked (-$5,200). 3-week medical downtime starts now—rely on your Content Backlog (" + v.finances.backlogCount + " sets) and manage campus rumors (-10 OpSec).";
	  } }
];

setup.BODY_SECTIONS = [
	{ key: "hair",   title: "1. Body Hair & Laser" },
	{ key: "nails",  title: "2. Nails & Detail Grooming" },
	{ key: "clinic", title: "3. Medical Clinic & STI Testing" },
	{ key: "mods",   title: "4. Body Modifications & Cosmetic Surgery" }
];
