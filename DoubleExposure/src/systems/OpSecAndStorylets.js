/* =====================================================================
   SYSTEM 5 — OPSEC, COLLABORATORS & STORYLET ENGINE
   ===================================================================== */

/* --- PASSIVE OPSEC BLEED (Called inside setup.resolveWeek) --- */
setup.tickOpSecRisks = function (plan, log) {
	const v = State.variables;

	/* 1. Scraper Leaks on Subscription Pages without DMCA protection */
	if (v.paths.subscription.active && v.paths.subscription.subs >= 35 && !v.body.gear.dmcaService) {
		setup.updateStat("opsec", -4);
		log.push("Content scraped onto public leak forums—subscribe to DMCA protection (-4 OpSec).");
	}

	/* 2. Homecoming / Local Club Campus Exposure */
	if (v.calendar.seasonTag === "homecoming" && ["dancing", "bottlePromo"].includes(v.player.activePath)
		&& v.paths.dancing.clubTier === "local" && plan.work > 0) {
		setup.updateStat("opsec", -10);
		log.push("Homecoming crowd packed the local club—classmates & alumni spotted you (-10 OpSec).");
	}

	/* 3. Burner Phone & Wig Protection Buffer (clamped by OpSec cap) */
	if (v.body.gear.burnerPhone && v.body.gear.wigOwned && plan.work > 0) {
		setup.updateStat("opsec", 2);
	}
};

/* --- SEED INITIAL COLLABORATORS (called from StoryInit) --- */
setup.seedNetwork = function () {
	if (State.variables.network.collaborators.length > 0) { return; }
	setup.addCollaborator("marcus", "Marcus Vance", "photographer", 65, 80, 75, 60);
	setup.addCollaborator("chloe", "ChloeVee", "creator", 85, 55, 45, 50);         /* High clout, sloppy OpSec! */
	setup.addCollaborator("devon", "Devon (Film Major)", "campusAlly", 25, 90, 85, 95);
	setup.addCollaborator("elena", "Elena Noir", "creator", 70, 95, 95, 95);       /* Reliable pro */
};

/* --- NETWORK MENU ACTIONS --- */
setup.COLLAB_FEE = 130;
setup.VET_ENERGY = 10;

setup.vetCollaborator = function (id) {
	const c = setup.getCollaborator(id);
	if (!c || c.vetted || c.blacklisted) { return; }
	if (State.variables.stats.energy < setup.VET_ENERGY) {
		setup.flash("warn", "Too exhausted to vet right now (Need " + setup.VET_ENERGY + " Energy).");
		return;
	}
	setup.updateStat("energy", -setup.VET_ENERGY);
	c.vetted = true;
	setup.flash("ok", "Asked around private group chats about " + c.name + ". Stats revealed!");
};

setup.bookCollab = function (id) {
	const v = State.variables;
	const c = setup.getCollaborator(id);
	if (!c || c.blacklisted) { return; }
	if (v.network.pendingCollabId) {
		setup.flash("warn", "You already have a collab booked this week.");
		return;
	}
	if (!setup.payUpkeep(setup.COLLAB_FEE, true)) {
		setup.flash("warn", "Need " + setup.money(setup.COLLAB_FEE) + " for the studio/Airbnb split.");
		return;
	}
	v.network.pendingCollabId = c.id;
	setup.flash("ok", "Booked " + c.name + " for this week! The shoot will happen during the week.");
};

/* --- STORYLET CATALOG --- */
/* priority: 100 = Crisis, 50 = Seasonal/Milestone, 20 = Path/Campus Pool, 5 = Fallback
   Add a scene = add an entry here + a passage in src/events/. Ends with [[Continue|EventRouter]]. */
setup.storyletCatalog = [
	{ id: "crisis_icloud_scare", passage: "Event_iCloudSyncScare", priority: 100, once: true,
	  condition: (v, plan) => plan.work > 0 && !v.body.gear.burnerPhone && ["subscription", "glamour", "studioCam", "escorting"].includes(v.player.activePath) },
	{ id: "crisis_surgery_rumors", passage: "Event_SurgeryCampusRumors", priority: 100, once: true,
	  condition: v => v.body.mods.implants && v.body.mods.recoveryWeeks === 1 },
	/* Danger clocks filling up */
	{ id: "clock_rumor_full", passage: "Event_RumorConfrontation", priority: 110, once: false, condition: () => setup.clockFull("rumor") },
	{ id: "clock_landlord_full", passage: "Event_EvictionNotice", priority: 110, once: false, condition: () => setup.clockFull("landlord") },
	{ id: "clock_irs_full", passage: "Event_IRSLien", priority: 105, once: true, condition: () => setup.clockFull("irs") },
	{ id: "crisis_opsec_warning", passage: "Event_OpSecCloseCall", priority: 95, once: false,
	  condition: v => v.stats.opsec <= 30 },
	{ id: "season_midterm_crunch", passage: "Event_MidtermVsMoney", priority: 60, once: false,
	  condition: (v, plan) => v.calendar.seasonTag === "midterms" && plan.study < 10 },
	{ id: "path_club_slow_tuesday", passage: "Event_DancingSlowTuesday", priority: 30, once: false,
	  condition: (v, plan) => v.player.activePath === "dancing" && plan.work > 0 },
	{ id: "path_escort_redflag", passage: "Event_EscortRedFlag", priority: 30, once: false,
	  condition: (v, plan) => v.player.activePath === "escorting" && plan.work > 0 },
	{ id: "path_sugar_weekend_trip", passage: "Event_SugarTripConflict", priority: 35, once: true,
	  condition: v => v.paths.sugar.activePartner && v.calendar.semester !== "WinterBreak" },
	{ id: "social_roommate_ringlight", passage: "Event_RoommateRingLight", priority: 40, once: true,
	  condition: v => v.body.gear.ringLight && !v.network.roommateKnows },
	{ id: "campus_mirror_fatigue", passage: "Event_EditingMirrorFatigue", priority: 25, once: false,
	  condition: v => v.stats.selfPerception <= 45 && ["subscription", "glamour", "studioCam"].includes(v.player.activePath) },
	/* Intimacy layer: interactive 3-beat session for paths that have one */
	{ id: "session_work", passage: "Session_Start", priority: 32, once: false,
	  condition: (v, plan) => plan.worked && !plan.buildBacklog && !!setup.SESSION_PROFILES[v.player.activePath] },
	{ id: "personal_classmate", passage: "Event_ClassmateMoment", priority: 45, once: true,
	  condition: v => v.stats.touchFatigue >= 45 && v.personal.romance === 0 },
	{ id: "personal_night_alone", passage: "Event_NightForYourself", priority: 22, once: false,
	  condition: (v, plan) => v.stats.touchFatigue >= 30 && plan.rest >= 4 },
	/* Frame friction: industry pressure by preset (never changes earnings) */
	{ id: "frame_canon_slim_pressure", passage: "Event_FrameCanonSlim", priority: 45, once: true,
	  condition: v => v.body.frame.heightIn >= 68 && v.body.frame.waist >= 29 && ["glamour", "bottlePromo"].includes(v.player.activePath) },
	{ id: "frame_petite_implant_pressure", passage: "Event_FramePetiteImplants", priority: 45, once: true,
	  condition: v => v.body.frame.heightIn <= 64 && !v.body.mods.implants && ["dancing", "studioCam", "glamour"].includes(v.player.activePath) },
	/* Sugar: guaranteed match once search progress hits 3 (pity timer) */
	{ id: "sugar_first_match", passage: "Event_SugarFirstMatch", priority: 90, once: false,
	  condition: (v, plan) => v.player.activePath === "sugar" && !v.paths.sugar.activePartner && v.paths.sugar.searchProgress >= 3 },
	/* Poaching: high Visual Polish gets her scouted into higher tiers */
	{ id: "poach_bottle_to_dancing", passage: "Event_PoachedByClubManager", priority: 55, once: true,
	  condition: (v, plan) => v.player.activePath === "bottlePromo" && plan.worked && !v.paths.dancing.active && setup.getVisualPolish() >= 70 && v.paths.bottlePromo.rep >= 10 },
	{ id: "poach_to_glamour", passage: "Event_PoachedGlamourScout", priority: 52, once: true,
	  condition: (v, plan) => ["fineArt", "bottlePromo"].includes(v.player.activePath) && plan.worked && !v.paths.glamour.active && setup.getVisualPolish() >= 65 },
	{ id: "poach_to_sugar_vip", passage: "Event_PoachedBySugarVIP", priority: 55, once: true,
	  condition: (v, plan) => ["bottlePromo", "glamour", "dancing"].includes(v.player.activePath) && plan.worked && !v.paths.sugar.activePartner && setup.getVisualPolish() >= 75 && v.calendar.week >= 3 },
	{ id: "poach_sub_to_studio", passage: "Event_PoachedByStudioAgency", priority: 50, once: true,
	  condition: v => v.paths.subscription.active && !v.paths.studioCam.active && v.paths.subscription.subs >= 35 && setup.getVisualPolish() >= 70 },
	/* Fallback generic campus/reflection scenes so queue never runs dry */
	{ id: "gen_coffee_budget", passage: "Event_GenericCampusCoffee", priority: 5, once: false, condition: () => true },
	{ id: "gen_quiet_night", passage: "Event_GenericQuietStudy", priority: 5, once: false, condition: () => true }
];

setup.EVENTS_PER_WEEK = 2;
setup.PRIORITY_JITTER = 8;

/* --- SELECT WEEKLY EVENTS --- */
setup.selectWeeklyEvents = function (plan) {
	const v = State.variables;
	const chosen = [];

	/* A scheduled collab always plays first and counts toward the week's scenes */
	if (v.network.pendingCollabId) {
		chosen.push("Event_RunScheduledCollab");
	}

	/* Jitter each priority ONCE (a random comparator gives inconsistent sorts) */
	const eligible = setup.storyletCatalog
		.filter(s => !(s.once && setup.hasSeen(s.id)) && s.condition(v, plan))
		.map(s => ({ s: s, score: s.priority + random(-setup.PRIORITY_JITTER, setup.PRIORITY_JITTER) }))
		.sort((a, b) => b.score - a.score);

	for (const e of eligible) {
		if (chosen.length >= setup.EVENTS_PER_WEEK) { break; }
		chosen.push(e.s.passage);
		if (e.s.once) { setup.markSeen(e.s.id); }
	}
	return chosen;
};

/* Force a storylet onto the front of this week's queue (debug menu, chained scenes) */
setup.forceStorylet = function (passage) {
	State.variables.eventQueue.unshift(passage);
};
