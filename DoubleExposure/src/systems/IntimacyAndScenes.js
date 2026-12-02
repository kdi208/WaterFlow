/* =====================================================================
   INTIMACY LAYER — heat setting, touch fatigue, 3-beat sessions
   Same choices, stats and payouts at every heat level; only prose changes.
   ===================================================================== */

/* --- HEAT LEVEL (a SugarCube Setting: global, survives restarts, editable
       any time from the Settings button in the sidebar) --- */
setup.HEAT_LABELS = { "Fade to black": "fade", "Sensual": "sensual", "Explicit": "explicit" };
setup.explicitAvailable = function () {
	return Object.keys(setup.EXPLICIT_PROSE || {}).length > 0;
};
Setting.addList("heatLevel", {
	label: "Intimate scene detail",
	desc: "Fade to black skips to the aftermath; Sensual describes mood and sensation. Choices and outcomes are identical.",
	list: Object.keys(setup.HEAT_LABELS).filter(l => setup.HEAT_LABELS[l] !== "explicit" || setup.explicitAvailable()),
	default: "Fade to black"
});
setup.heat = function () {
	return setup.HEAT_LABELS[settings.heatLevel] || "fade";
};

/* --- SESSION PROFILES: which paths get interactive sessions --- */
setup.SESSION_PROFILES = {
	subscription: { mode: "camera",   title: "Content Shoot", venue: "your bedroom set",       audience: "your subscribers" },
	studioCam:    { mode: "camera",   title: "Cam Stream",    venue: "the studio's cam room",  audience: "the chat" },
	glamour:      { mode: "camera",   title: "Boudoir Shoot", venue: "a rented loft",          audience: "the photographer" },
	dancing:      { mode: "inPerson", title: "VIP Room",      venue: "the VIP room",           audience: "the client" },
	escorting:    { mode: "inPerson", title: "Booking",       venue: "the hotel suite",        audience: "the client" },
	proDomme:     { mode: "inPerson", title: "Session",       venue: "the rented dungeon",     audience: "the client" }
};

setup.PERFORM_STYLES = {
	present:  { label: "Lean in — be fully present",              hint: "Best payout; +Self-Perception if your boundaries hold; −15 Energy",
	            quality: 1.30, energy: -15, mental: 0,  fatigue: 1 },
	pro:      { label: "Switch into Professional Performer mode", hint: "Reliable payout scaled by Rep & Stamina; builds Touch Fatigue",
	            quality: 1.15, energy: -8,  mental: 0,  fatigue: 4 },
	detached: { label: "Detach and rush through it",              hint: "Saves Energy; lower payout; −6 Mental Health",
	            quality: 0.85, energy: -4,  mental: -6, fatigue: 6 }
};

/* --- SESSION LIFECYCLE --- */
setup.startSession = function () {
	const v = State.variables;
	const path = v.player.activePath;
	v.scene = {
		path: path,
		mode: setup.SESSION_PROFILES[path].mode,
		style: null,
		quality: 1.0,
		tipBonus: 0,
		prepSafety: false,   /* scrubbed frame / terms confirmed in writing */
		prepQuality: false,  /* lighting dialed in / safety buddy check-in */
		rushed: false,
		compromised: false,
		curveball: null,
		notes: [],
		settled: null
	};
};

setup.setPacing = function (slow) {
	const s = State.variables.scene;
	if (s.prepSafety)  { setup.updateStat("energy", -3); }
	if (s.prepQuality) { setup.updateStat("energy", -3); s.quality += 0.10; }
	if (slow) {
		setup.updateStat("energy", -5);
		setup.updateStat("readiness", 3);
		s.quality += 0.10;
	} else {
		s.rushed = true;
	}
};

setup.setStyle = function (key) {
	const v = State.variables;
	const s = v.scene;
	const st = setup.PERFORM_STYLES[key];
	s.style = key;
	s.quality *= st.quality;
	if (key === "pro") { s.quality *= 1 + (v.paths[s.path].rep + v.stats.stamina - 100) * 0.002; }
	setup.updateStat("energy", st.energy);
	if (st.mental) { setup.updateStat("mentalHealth", st.mental); }
	setup.updateStat("touchFatigue", st.fatigue * (s.mode === "inPerson" ? 1.5 : 1));
	s.curveball = setup.pickCurveball();
};

/* --- BEAT 3: CURVEBALLS --- */
/* when(v, scene) gates it; options apply(v, scene) → note for the aftermath */
setup.boundaryRedirectChance = function () {
	const v = State.variables;
	const s = v.scene;
	return Math.clamp(Math.round(30 + v.stats.selfPerception * 0.4 + v.paths[s.path].rep * 0.2
		+ (v.player.major === "business" ? 10 : 0) + (s.prepSafety ? 15 : 0)), 5, 95);
};

setup.SESSION_CURVEBALLS = [
	{ id: "heels", physical: true,
	  when: (v, s) => ["dancing", "proDomme"].includes(s.path) && v.stats.stamina < 50,
	  text: "Forty minutes in, your calves start trembling in the platform heels and your lower back locks up—low conditioning is catching up to you.",
	  options: [
		{ label: "Push through on willpower", hint: "−8 Readiness, keep full pay",
		  apply: () => { setup.updateStat("readiness", -8); return "Pushed through the cramps—you'll feel it tomorrow."; } },
		{ label: "Shift to a seated, slower routine", hint: "−10% payout, no strain",
		  apply: (v, s) => { s.quality *= 0.9; return "Slowed the pace to protect your legs."; } }
	  ] },
	{ id: "period", physical: true,
	  when: v => v.body.cycleWeek === 4,
	  text: "Cramps roll in right as things get going. It's period week, and your body is not interested in your schedule.",
	  options: [
		{ label: "Adjust angles and positions, keep going", hint: "−5 Energy",
		  apply: () => { setup.updateStat("energy", -5); return "Worked around period-week cramps."; } },
		{ label: "Cut it short and reschedule the rest", hint: "−40% payout, +5 Mental Health",
		  apply: (v, s) => { s.quality *= 0.6; setup.updateStat("mentalHealth", 5); return "Cut the session short to take care of yourself."; } }
	  ] },
	{ id: "skin", physical: true,
	  when: v => v.body.intimate.healingCooldown > 0 || (v.body.hair.method === "waxing" && v.body.hair.regrowthDays >= 14),
	  text: "Fabric drags across freshly treated skin and you flinch—the waxing and treatment sensitivity hasn't fully settled.",
	  options: [
		{ label: "Pause, soothe it, restart gently", hint: "−5% payout",
		  apply: (v, s) => { s.quality *= 0.95; return "Paused to soothe sensitive skin."; } },
		{ label: "Grit your teeth and hide it", hint: "−8 Readiness",
		  apply: () => { setup.updateStat("readiness", -8); return "Hid the sting and kept performing."; } }
	  ] },
	{ id: "boundary", physical: false,
	  when: () => true,
	  text: s => s.mode === "camera"
		? "A top tipper drops a huge token bomb with a private message: one request that sits squarely past your hard limits. +$180 if you do it."
		: "Midway through, " + setup.SESSION_PROFILES[s.path].audience + " tries to renegotiate—something you explicitly ruled out—with an extra $180 on the table.",
	  options: [
		{ label: "Redirect smoothly—keep the line and try to keep the tip", hint: s => "Charm check (" + setup.boundaryRedirectChance() + "% chance)",
		  apply: (v, s) => {
			setup.updateStat("boundaryIntegrity", 3);
			if (random(1, 100) <= setup.boundaryRedirectChance()) {
				s.tipBonus += 60;
				return "You turned the request into a joke and a tease—kept your limit AND a $60 tip.";
			}
			setup.updateStat("mentalHealth", -3);
			return "The redirect didn't land. They sulked, the tip vanished, but your limit held.";
		  } },
		{ label: "Hard stop", hint: "+6 Boundary Integrity, forfeit bonus cash",
		  apply: (v, s) => { setup.updateStat("boundaryIntegrity", 6); s.quality *= 0.9; return "You shut it down flatly. Less money, zero regrets."; } },
		{ label: "Accept the $180 upgrade", hint: "−12 Boundary Integrity, −6 Self-Perception",
		  apply: (v, s) => {
			s.tipBonus += 180;
			s.compromised = true;
			setup.updateStat("boundaryIntegrity", -12);
			setup.updateStat("selfPerception", -6);
			return "You took the $180. It's already deposited in your head; the feeling isn't.";
		  } }
	  ] }
];

setup.pickCurveball = function () {
	const v = State.variables;
	const s = v.scene;
	const eligible = setup.SESSION_CURVEBALLS.filter(c => c.when(v, s));
	const physical = eligible.filter(c => c.physical);
	/* Rushing in makes physical trouble likelier */
	if (physical.length && random(1, 100) <= (s.rushed ? 75 : 50)) { return physical.random().id; }
	return "boundary";
};
setup.getCurveball = function () {
	return setup.SESSION_CURVEBALLS.find(c => c.id === State.variables.scene.curveball);
};
setup.curveballText = function () {
	const c = setup.getCurveball();
	return typeof c.text === "function" ? c.text(State.variables.scene) : c.text;
};
setup.curveballOptions = function () {
	const s = State.variables.scene;
	return setup.getCurveball().options.map((o, i) => ({ i: i, label: o.label, hint: typeof o.hint === "function" ? o.hint(s) : o.hint }));
};
setup.chooseCurveball = function (i) {
	const v = State.variables;
	v.scene.notes.push(setup.getCurveball().options[i].apply(v, v.scene));
};

/* --- PAYOUT ROUTING (shared with weekly work blocks) --- */
setup.routePayout = function (pathKey, amount) {
	const meta = setup.pathData[pathKey];
	const f = State.variables.finances;
	if (meta.payout === "bank") { setup.earnToBank(amount); return "to Bank"; }
	if (meta.payout === "cash") { setup.earnCash(amount); return "in Cash"; }
	const hourly = Math.round(amount * 0.35);
	setup.earnToBank(hourly);
	setup.earnCash(amount - hourly);
	return "split Bank/Cash";
};

/* Computes and pays out once; safe to call on every render */
setup.settleSession = function () {
	const v = State.variables;
	const s = v.scene;
	if (s.settled) { return s.settled; }
	const base = setup.pathData[s.path].basePerBlock * 1.5;
	const earned = Math.max(0, Math.round(base * s.quality * setup.getBodyMultiplier(s.path)) + s.tipBonus);
	const where = setup.routePayout(s.path, earned);
	v.paths[s.path].rep = Math.min(100, v.paths[s.path].rep + 1);
	if (s.style === "present" && !s.compromised) {
		setup.updateStat("selfPerception", 5);
		s.notes.push("Being fully present, on your own terms, left you feeling good in your skin (+5 Self-Perception).");
	}
	s.settled = { earned: earned, where: where };
	v.history.weeklyLog.push(setup.SESSION_PROFILES[s.path].title + ": +" + setup.money(earned) + " " + where + ".");
	return s.settled;
};

setup.AFTERCARE = { mental: 7, fatigue: 6 }; /* rewards not rushing past decompression */
setup.decompress = function (aftercare) {
	const v = State.variables;
	const s = v.scene;
	if (aftercare) {
		setup.updateStat("mentalHealth", setup.AFTERCARE.mental);
		setup.updateStat("energy", 3);
		setup.updateStat("touchFatigue", -setup.AFTERCARE.fatigue);
	} else if (s.mode === "camera") {
		v.finances.backlogCount += 1;
		setup.updateStat("energy", -8);
		setup.updateStat("mentalHealth", -3);
		v.history.weeklyLog.push("Edited straight through the night (+1 backlog set).");
	} else {
		setup.updateStat("gpa", 0.02);
		setup.updateStat("mentalHealth", -5);
		setup.updateStat("touchFatigue", 3);
	}
	v.scene = null;
};

/* --- PROSE LOOKUP (heat-aware with fallback explicit → sensual → fade) --- */
setup.sceneProse = function (key) {
	const heat = setup.heat();
	const table = setup.SESSION_PROSE[key] || {};
	if (heat === "explicit" && setup.EXPLICIT_PROSE[key]) { return setup.EXPLICIT_PROSE[key]; }
	if (heat !== "fade" && table.sensual) { return table.sensual; }
	return table.fade || "";
};

/* --- WEEKLY TOUCH FATIGUE (called from resolveWeek) --- */
setup.IN_PERSON_PATHS = ["dancing", "escorting", "proDomme"];
setup.tickIntimacy = function (plan, log) {
	const v = State.variables;
	const path = v.player.activePath;
	let delta = -plan.rest * 2;
	if (plan.worked) {
		if (path === "escorting") { /* charged per booking in processWorkBlocks */ }
		else if (setup.IN_PERSON_PATHS.includes(path)) delta += plan.work * 3;
		else if (path === "studioCam") delta += plan.work * 2;
	}
	if (!plan.worked) delta -= 5;
	setup.updateStat("touchFatigue", delta);
	if (v.stats.touchFatigue >= 70) {
		setup.updateStat("mentalHealth", -5);
		log.push("Touch fatigue: everything feels a little numb lately, even the good things (-5 Mental Health).");
	}
};

/* Option list for the Start screen: current setting first */
setup.heatOptions = function () {
	const labels = Setting.get("heatLevel").list.slice();
	labels.sort((a, b) => (b === settings.heatLevel) - (a === settings.heatLevel));
	const out = {};
	labels.forEach(l => { out[l] = l; });
	return out;
};
