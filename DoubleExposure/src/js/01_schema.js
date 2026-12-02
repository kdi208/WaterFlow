/* =====================================================================
   SYSTEM 1 — STATIC RULES & HELPER FUNCTIONS
   Nothing on `setup` is saved, so tables here can be rebalanced freely
   without breaking existing save files.
   ===================================================================== */

/* --- SAVE VERSIONING --- */
/* Bump this whenever the $variable schema changes, and add a migration
   step below so older saves upgrade instead of breaking. */
setup.SAVE_VERSION = 2;
Config.saves.version = setup.SAVE_VERSION;
Save.onLoad.add(function (save) {
	if (save.version < 2) {   /* v2: danger clocks, rent arrears, burnout spirals */
		save.state.history.forEach(m => {
			const v = m.variables;
			v.clocks = v.clocks || { rumor: 0, irs: 0, landlord: 0 };
			v.clocks.breaking = v.clocks.breaking || 0;
			v.finances.rentArrears = v.finances.rentArrears || 0;
			v.history.opsecMark = v.stats.opsec;
			v.history.endedWeek = 0;
			if (v.draftPlan && !v.draftPlan.spiral) { v.draftPlan.spiral = []; }
		});
	}
	save.version = setup.SAVE_VERSION;
});

/* Sim, not a gamebook: no Back/Forward through history (stops undo-scumming
   purchases and dice rolls). Save slots still work. */
Config.history.maxStates = 1;

/* --- CONSTANTS --- */
setup.MIN_AGE = 18;
setup.TOTAL_WEEKS = 33;

/* --- STAT CLAMPING HELPER --- */
/* Call <<run setup.updateStat("energy", -15)>> anywhere in your story.
   GPA clamps to 0.0–4.0, OpSec to 0–setup.getOpSecCap(), all else 0–100. */
setup.updateStat = function (statName, delta) {
	const s = State.variables.stats;
	if (statName === "gpa") {
		s.gpa = Math.clamp(Math.round((s.gpa + delta) * 100) / 100, 0, 4);
	} else if (Object.prototype.hasOwnProperty.call(s, statName)) {
		const max = statName === "opsec" ? setup.getOpSecCap() : 100;
		s[statName] = Math.clamp(Math.round(s[statName] + delta), 0, max);
	} else {
		console.warn("[updateStat] Unknown stat:", statName);
	}
	return s[statName];
};

/* --- TOTAL LIQUID MONEY HELPER --- */
setup.getTotalMoney = function () {
	const f = State.variables.finances;
	return f.bank + f.cashStash;
};

/* --- MAXIMUM OPSEC CEILING --- */
/* Permanent visible mods (like tattoos) lower your natural OpSec cap unless covered */
setup.getOpSecCap = function () {
	const tattoos = State.variables.body.mods.tattoos;
	return Math.max(40, 100 - (tattoos * 8));
};

/* --- SEASONAL CALENDAR LOOKUP (33-Week Academic Year) --- */
setup.WEEK_SCHEDULE = {
	1:  { semester: "Fall", tag: "normal", label: "Syllabus Week" },
	5:  { semester: "Fall", tag: "homecoming", label: "Homecoming Weekend (Boom + High Campus Risk)" },
	7:  { semester: "Fall", tag: "midterms", label: "Fall Midterms" },
	9:  { semester: "Fall", tag: "halloween", label: "Halloween Surge" },
	14: { semester: "Fall", tag: "finals", label: "Fall Finals Week" },
	15: { semester: "Fall", tag: "finals", label: "Fall Finals Week" },
	16: { semester: "WinterBreak", tag: "holidays", label: "Winter Break" },
	17: { semester: "WinterBreak", tag: "holidays", label: "Winter Break" },
	18: { semester: "Spring", tag: "noSpendJan", label: "Spring Start / 'No-Spend January'" },
	22: { semester: "Spring", tag: "valentines", label: "Valentine's & Tax-Refund Boom" },
	25: { semester: "Spring", tag: "midterms", label: "Spring Midterms" },
	26: { semester: "Spring", tag: "springBreak", label: "Spring Break (Surgery/Travel Window)" },
	32: { semester: "Spring", tag: "finals", label: "Spring Finals" },
	33: { semester: "Spring", tag: "finals", label: "Graduation / End of Year" }
};

setup.getWeekMeta = function (weekNum) {
	return setup.WEEK_SCHEDULE[weekNum] || {
		semester: weekNum <= 15 ? "Fall" : (weekNum <= 17 ? "WinterBreak" : "Spring"),
		tag: "normal",
		label: "Regular Week"
	};
};

/* Copies the current week's semester/seasonTag into $calendar.
   Call after changing $calendar.week so the two can never drift apart. */
setup.syncCalendar = function () {
	const c = State.variables.calendar;
	const meta = setup.getWeekMeta(c.week);
	c.semester = meta.semester;
	c.seasonTag = meta.tag;
	return meta;
};

/* --- COLLABORATOR FACTORY --- */
/* Spawn new co-stars/photographers into $network.collaborators */
setup.createCollaborator = function (id, name, role, clout, reliability, opsecHygiene, boundaryRespect) {
	return {
		id: id,
		name: name,
		role: role,             /* "creator", "photographer", "editor", "campusAlly" */
		clout: clout,           /* 1–100 */
		reliability: reliability,
		opsecHygiene: opsecHygiene,
		boundaryRespect: boundaryRespect,
		vetted: false,          /* True after spending time checking whisper networks */
		trust: 50,
		blacklisted: false
	};
};

/* Adds a collaborator unless one with that id already exists. Returns the record. */
setup.addCollaborator = function () {
	const list = State.variables.network.collaborators;
	const c = setup.createCollaborator.apply(null, arguments);
	const existing = list.find(x => x.id === c.id);
	if (existing) { return existing; }
	list.push(c);
	return c;
};

setup.getCollaborator = function (id) {
	return State.variables.network.collaborators.find(x => x.id === id);
};

/* --- EVENT HISTORY HELPERS --- */
setup.hasSeen = function (eventId) {
	return State.variables.history.seenEvents.includes(eventId);
};
setup.markSeen = function (eventId) {
	const seen = State.variables.history.seenEvents;
	if (!seen.includes(eventId)) { seen.push(eventId); }
};

/* --- STATE VALIDATION --- */
/* Hard rules the game must never violate. Runs at StoryInit and can be
   called after character creation or debug edits. */
setup.validateState = function () {
	const v = State.variables;
	if (typeof v.player.age !== "number" || v.player.age < setup.MIN_AGE) {
		console.warn("[validateState] Player age below minimum; clamping to", setup.MIN_AGE);
		v.player.age = setup.MIN_AGE;
	}
	setup.updateStat("opsec", 0); /* re-applies the OpSec cap */
};
