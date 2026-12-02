/* =====================================================================
   PROGRESSION — path tiers, contact routes, poaching, Visual Polish,
   and the Veteran Mentor. High-tier paths can't be cold-unlocked.
   ===================================================================== */

setup.PATH_TIERS = {
	fineArt: 1, bottlePromo: 1, subscription: 1, fetishAudio: 1,
	glamour: 2, dancing: 2, studioCam: 2,
	sugar: 3, proDomme: 3, escorting: 3
};
setup.TIER_LABELS = { 1: "Tier 1 · Open", 2: "Tier 2 · Network or Poached", 3: "Tier 3 · Strictly Gated" };
setup.MENTOR_NAME = "Renata";

/* --- VISUAL POLISH (0–100): scout-readiness from grooming, rest & styling.
       Never from body measurements; restricting LOWERS it. --- */
setup.getVisualPolish = function () {
	const v = State.variables;
	const b = v.body;
	let score = v.stats.readiness * 0.55; /* Rested, clear skin, not bloated */
	if (b.hair.status === "smooth") score += 12;
	if (b.nails.style === "gel") score += 6;
	if (b.nails.style === "acrylic") score += 10;
	if (b.mods.fillersDays > 0) score += 8;
	if (b.mods.implants && b.mods.recoveryWeeks === 0) score += 12;
	if (["highGlam", "luxury"].includes(b.brand)) score += 8;
	if (b.diet === "restricting") score -= 15; /* Looking gaunt and exhausted hurts */
	return Math.clamp(Math.round(score), 0, 100);
};

setup.bestTier1Rep = function () {
	const p = State.variables.paths;
	return Math.max(...Object.keys(setup.PATH_TIERS).filter(k => setup.PATH_TIERS[k] === 1).map(k => p[k].rep));
};
setup.validSTI = function () { return State.variables.body.stiPanelDays <= 14; };
setup.vouchingCollaborator = function () {
	return State.variables.network.collaborators.find(c => c.vetted && !c.blacklisted && c.trust >= 80 && c.role === "creator");
};

/* --- UNLOCK ROUTES (shown in ExplorePaths). Each route: label, reqs [{text, ok}],
       optional cost {energy, money}, apply(v) → message. `poach` lines are info only. --- */
const req = (text, ok) => ({ text: text, ok: ok });
setup.PATH_ROUTES = {
	glamour: {
		routes: [{
			id: "glamourContact", label: "Hunt for a contact: portfolio coffee with photographer Marcus Vance",
			cost: { energy: 15, money: 40 },
			reqs: [req("Rep 15+ in any Tier 1 path", () => setup.bestTier1Rep() >= 15)],
			apply: () => "Marcus flips through your portfolio twice, then books you for a test shoot. Glamour & Boudoir unlocked."
		}],
		poach: "Or get scouted while working Fine Art or Bottle Promo with Visual Polish 65+."
	},
	dancing: {
		routes: [{
			id: "danceAudition", label: "Audition at the local club",
			cost: { energy: 15 },
			reqs: [req("Own Pleaser heels", v => v.body.gear.pleaserHeels)],
			apply: () => "Two songs on an empty stage at 4 PM, one nod from the manager. Exotic Dancing unlocked (local club)."
		}, {
			id: "danceInvite", label: "Call the sister-lounge manager who gave you his card",
			reqs: [req("Have his invitation", v => v.paths.dancing.invited)],
			apply: v => { v.paths.dancing.waivedFirstFee = true; return "He remembers you. No audition, and your first house fee is waived. Exotic Dancing unlocked."; }
		}],
		poach: "Or get poached from Bottle Promo with Visual Polish 70+.",
		upgrade: {
			id: "danceUpscale", label: "Ask " + setup.MENTOR_NAME + " for an introduction to the upscale club",
			reqs: [req("Dancing unlocked", v => v.paths.dancing.active), req("Visual Polish 80+", () => setup.getVisualPolish() >= 80),
			       req("Met " + setup.MENTOR_NAME, v => v.network.mentorUnlocked), req("Still at the local club", v => v.paths.dancing.clubTier === "local")],
			apply: v => { v.paths.dancing.clubTier = "upscale"; return "Upscale club: better clientele, +15% pay, and far fewer classmates at the bar."; }
		}
	},
	studioCam: {
		routes: [{
			id: "studioMentor", label: "Ask " + setup.MENTOR_NAME + " for a studio referral",
			reqs: [req(setup.MENTOR_NAME + "'s trust 30+", v => v.network.mentorTrust >= 30)],
			apply: () => "A one-line text from " + setup.MENTOR_NAME + " and the studio manager calls you within the hour. Adult Studio / Cam unlocked."
		}],
		poach: "Or get scouted by an agency once you have 35+ subscribers and Visual Polish 70+."
	},
	sugar: {
		routes: [{
			id: "sugarSearch", label: "Start searching: profiles, vetting calls, unpaid coffee meet-and-greets",
			reqs: [],
			apply: () => "Profile live. Expect a couple of weeks of coffee dates before anything real (set Sugar as your hustle and give it work blocks)."
		}],
		poach: "Or get approached by a wealthy VIP while working Bottle Promo, Glamour or Dancing with Visual Polish 75+."
	},
	proDomme: {
		routes: [{
			id: "dommeReferral", label: "Get a dungeon referral from " + setup.MENTOR_NAME,
			reqs: [req(setup.MENTOR_NAME + "'s trust 45+", v => v.network.mentorTrust >= 45), req("Own the latex wardrobe ($600)", v => v.body.gear.latexWardrobe)],
			apply: () => setup.MENTOR_NAME + " introduces you to a house mistress who agrees to train you. Pro-Domme unlocked."
		}]
	},
	escorting: {
		routes: [{
			id: "escortMentor", label: "Ask " + setup.MENTOR_NAME + " to vouch for you with a screened agency",
			reqs: [req(setup.MENTOR_NAME + "'s trust 65+", v => v.network.mentorTrust >= 65), req("Own a burner phone", v => v.body.gear.burnerPhone), req("Valid STI panel (≤14 days)", () => setup.validSTI())],
			apply: () => setup.MENTOR_NAME + " vouches for you personally. The agency's screening process is thorough—and it protects you too. Escorting unlocked."
		}, {
			id: "escortVouch", label: "Ask a trusted creator to vouch for you",
			reqs: [req("A vetted creator collaborator with trust 80+", () => !!setup.vouchingCollaborator()), req("Own a burner phone", v => v.body.gear.burnerPhone), req("Valid STI panel (≤14 days)", () => setup.validSTI())],
			apply: () => setup.vouchingCollaborator().name + " shares her screening contacts and her safety rules. Escorting unlocked."
		}]
	}
};

setup.routeView = function (route) {
	const v = State.variables;
	const reqs = route.reqs.map(r => ({ text: r.text, ok: !!r.ok(v) }));
	const c = route.cost || {};
	const affordable = (!c.energy || v.stats.energy >= c.energy) && (!c.money || setup.getTotalMoney() >= c.money);
	if (c.energy) reqs.push({ text: c.energy + " Energy", ok: v.stats.energy >= c.energy });
	if (c.money) reqs.push({ text: setup.money(c.money), ok: setup.getTotalMoney() >= c.money });
	return { id: route.id, label: route.label, reqs: reqs, ready: reqs.every(r => r.ok) && affordable };
};

setup.findRoute = function (id) {
	for (const key of Object.keys(setup.PATH_ROUTES)) {
		const def = setup.PATH_ROUTES[key];
		const r = def.routes.find(x => x.id === id);
		if (r) return { key: key, route: r, upgrade: false };
		if (def.upgrade && def.upgrade.id === id) return { key: key, route: def.upgrade, upgrade: true };
	}
	return null;
};

setup.takeRoute = function (id) {
	const v = State.variables;
	const found = setup.findRoute(id);
	if (!found || !setup.routeView(found.route).ready) { setup.flash("warn", "You don't meet the requirements yet."); return; }
	const c = found.route.cost || {};
	if (c.energy) setup.updateStat("energy", -c.energy);
	if (c.money) setup.payUpkeep(c.money, true);
	const msg = found.route.apply(v);
	if (!found.upgrade) { setup.unlockPath(found.key); v.player.activePath = found.key; }
	setup.flash("ok", msg);
};

setup.isUnlockable = function (key) {
	return setup.PATH_TIERS[key] === 1;
};

/* --- VETERAN MENTOR --- */
setup.MENTOR_COFFEE = { energy: 10, money: 25, trust: 8 };
setup.meetMentorViaForums = function () {
	const v = State.variables;
	if (v.network.mentorUnlocked) return;
	if (setup.bestTier1Rep() < 20 && !Object.keys(v.paths).some(k => v.paths[k].active && setup.PATH_TIERS[k] > 1)) {
		setup.flash("warn", "Veteran workers don't answer cold DMs from nobodies. Build 20+ rep in any path first.");
		return;
	}
	if (v.stats.energy < 10) { setup.flash("warn", "Too exhausted to put yourself out there (need 10 Energy)."); return; }
	setup.updateStat("energy", -10);
	v.network.mentorUnlocked = true;
	v.network.mentorTrust = Math.max(v.network.mentorTrust, 10);
	setup.flash("ok", "After weeks lurking in a private worker forum, you finally DM " + setup.MENTOR_NAME + ", a 10-year veteran. She agrees to coffee. (Mentor trust 10)");
};
setup.coffeeWithMentor = function () {
	const v = State.variables;
	const c = setup.MENTOR_COFFEE;
	if (!v.network.mentorUnlocked || v.network.mentorLastCoffee === v.calendar.week) return;
	if (v.stats.energy < c.energy || !setup.payUpkeep(c.money, true)) {
		setup.flash("warn", "You need " + c.energy + " Energy and " + setup.money(c.money) + " for coffee.");
		return;
	}
	setup.updateStat("energy", -c.energy);
	setup.updateStat("mentalHealth", 3);
	v.network.mentorTrust = Math.min(100, v.network.mentorTrust + c.trust);
	v.network.mentorLastCoffee = v.calendar.week;
	setup.flash("ok", setup.MENTOR_NAME + " listens, laughs, and tells you three things nobody else would. (+" + c.trust + " trust, now " + v.network.mentorTrust + "; +3 Mental Health)");
};
