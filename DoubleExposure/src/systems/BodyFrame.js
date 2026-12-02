/* =====================================================================
   BODY FRAME PRESETS, SKIN TONE & HAIR COLOR
   Canon build is the default. Players may pick a preset behind the
   "Customize" toggle on the Start screen — never raw measurement sliders.
   Measurements are inches / lbs.
   ===================================================================== */

setup.FRAME_PRESETS = {
	canon: {
		label: "Canon — Tall & Athletic (5'9\")",
		blurb: "Ideal height for Glamour/Editorial & Bottle Service; strong natural stamina. Agencies push you to slim your waist, and cheap one-size club gear runs short.",
		measurements: { heightIn: 69, weightLb: 150.9, bust: 37.5, band: 33.5, waist: 30.5, highHip: 34.5, hips: 38.125, shoulders: 37, neck: 13.5, arms: 11.5, wrist: 6.125, upperThigh: 23.5, midThigh: 18, calves: 14.125, ankle: 9 },
		startStats: { stamina: 10 },
		pathMods: { glamour: 0.10, bottlePromo: 0.10 }
	},
	petite: {
		label: "Petite & Slim (5'2\")",
		blurb: "Fits standard sample sizes and thrives in Girl-Next-Door / Subscription niches. Too short for editorial; heavier pressure from studio and club patrons to get implants.",
		/* Non-canon presets: proportionally estimated from the canon card */
		measurements: { heightIn: 62, weightLb: 112, bust: 32, band: 29, waist: 24.5, highHip: 29.5, hips: 34, shoulders: 34, neck: 12, arms: 9.5, wrist: 5.5, upperThigh: 19.5, midThigh: 15.5, calves: 12.5, ankle: 8 },
		startStats: {},
		pathMods: { subscription: 0.10, glamour: -0.10, bottlePromo: -0.05 }
	},
	curvy: {
		label: "Soft & Curvy (5'5\")",
		blurb: "Massive built-in demand in Subscription, Camming and Fine Art—no surgery needed. Harsh gatekeeping in mainstream Bottle Service and Glamour; more troll-driven Self-Perception hits.",
		measurements: { heightIn: 65, weightLb: 174, bust: 41, band: 35, waist: 33, highHip: 38, hips: 43, shoulders: 38, neck: 13.75, arms: 13, wrist: 6.5, upperThigh: 27, midThigh: 21.5, calves: 15, ankle: 9.25 },
		startStats: {},
		pathMods: { subscription: 0.12, studioCam: 0.10, fineArt: 0.10, bottlePromo: -0.15, glamour: -0.10 },
		trollRisk: true
	}
};

setup.SKIN_TONES = { light: "Light", olive: "Olive / Tan", brown: "Brown", deep: "Deep" };
setup.HAIR_COLORS = { darkBrown: "Dark Brown", black: "Black", blonde: "Blonde", red: "Red" };

/* { label: key } maps for <<optionsfrom>> */
setup.optionsMap = function (table, labelOf) {
	const out = {};
	Object.keys(table).forEach(k => { out[labelOf ? labelOf(table[k]) : table[k]] = k; });
	return out;
};

/* Fills $body.frame from a preset and applies its one-time starting stat bonuses.
   Call once, when the player begins the semester. */
setup.applyFramePreset = function (key) {
	const v = State.variables;
	const preset = setup.FRAME_PRESETS[key] || setup.FRAME_PRESETS.canon;
	Object.assign(v.body.frame, clone(preset.measurements), { preset: key });
	Object.keys(preset.startStats).forEach(stat => setup.updateStat(stat, preset.startStats[stat]));
};

setup.getFramePathMod = function (pathKey) {
	const preset = setup.FRAME_PRESETS[State.variables.body.frame.preset];
	return (preset && preset.pathMods[pathKey]) || 0;
};

/* --- LASER EFFICIENCY (dermatology) --- */
/* Dark hair on light/olive skin clears in 6 sessions. Light hair is hard for
   lasers to target; deeper skin needs gentler Nd:YAG settings (more sessions + cost). */
setup.laserSessionsNeeded = function () {
	const b = State.variables.body;
	let n = 6;
	if (b.hairColor === "blonde" || b.hairColor === "red") n += 2;
	if (b.skinTone === "brown") n += 1;
	if (b.skinTone === "deep") n += 2;
	return Math.min(9, n);
};
setup.laserSessionCost = function () {
	const tone = State.variables.body.skinTone;
	return (tone === "brown" || tone === "deep") ? 300 : 250; /* Nd:YAG clinic */
};
setup.laserComplete = function () {
	return State.variables.body.hair.laserSessions >= setup.laserSessionsNeeded();
};

/* --- DISPLAY HELPERS --- */
setup.fmtHeight = function (inches) {
	return Math.floor(inches / 12) + "'" + Math.round(inches % 12) + "\"";
};
setup.fmtInches = function (n) {
	return (Math.round(n * 8) / 8) + "\""; /* nearest eighth */
};

/* --- WEEKLY FRAME DRIFT (called from setup.tickBodyTimers) --- */
/* Small, bounded changes from gym & diet. Measurements are character-sheet
   flavor only — they never feed payouts, so there's no reward for restricting. */
setup.tickFrame = function (gymBlocks, log) {
	const v = State.variables;
	const f = v.body.frame;
	const base = (setup.FRAME_PRESETS[f.preset] || setup.FRAME_PRESETS.canon).measurements;
	let dW = 0;
	if (v.body.diet === "overeating") dW += 0.8;
	if (v.body.diet === "restricting") dW -= 1.2;
	dW -= gymBlocks * 0.15;
	/* Bodies drift back toward their natural set point; never more than ±12 lbs from it */
	dW += (base.weightLb - f.weightLb) * 0.1;
	f.weightLb = Math.round(Math.clamp(f.weightLb + dW, base.weightLb - 12, base.weightLb + 12) * 10) / 10;
	f.waist = Math.round((base.waist + (f.weightLb - base.weightLb) * 0.12) * 8) / 8;
	f.hips = Math.round((base.hips + (f.weightLb - base.weightLb) * 0.10) * 8) / 8;

	if (setup.FRAME_PRESETS[f.preset] && setup.FRAME_PRESETS[f.preset].trollRisk
		&& v.paths.subscription.active && random(1, 100) <= 20) {
		setup.updateStat("selfPerception", -4);
		log.push("A pile-on of body-shaming comments got under your skin (-4 Self-Perception).");
	}
};
