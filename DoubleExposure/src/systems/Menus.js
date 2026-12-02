/* =====================================================================
   SHARED MENU ENGINE — runs any catalog of purchasable services
   (setup.BODY_SERVICES, setup.BANK_SERVICES, ...). Results are shown
   via $ui.flash on the next render, so purchases survive saves/reloads.
   ===================================================================== */

setup.serviceView = function (catalogName, section) {
	const v = State.variables;
	return setup[catalogName]
		.filter(s => s.section === section && (!s.available || s.available(v)))
		.map(s => ({ id: s.id, label: typeof s.label === "function" ? s.label(v) : s.label, note: s.note || "" }));
};

setup.flash = function (type, msg) {
	State.variables.ui.flash = { type: type, msg: msg };
};

setup.runService = function (catalogName, id) {
	const v = State.variables;
	const s = setup[catalogName].find(x => x.id === id);
	if (!s || (s.available && !s.available(v))) {
		setup.flash("warn", "That option isn't available right now.");
		return false;
	}
	const cost = typeof s.cost === "function" ? s.cost(v) : s.cost;
	if (cost > 0 && !setup.payUpkeep(cost, !!s.cashFirst)) {
		setup.flash("warn", "Not enough funds — need " + setup.money(cost) + ".");
		return false;
	}
	const r = s.apply(v);
	if (typeof r === "string") { setup.flash("ok", r); }
	else { setup.flash("warn", r.warn); }
	return true;
};
