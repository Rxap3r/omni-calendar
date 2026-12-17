/* Reminders (1.10): the event dialog's Reminder field, the pop-up and system notifications, the Reminders settings tab.
   Loaded by tests/ui/run.cjs – see tests/README.md. Reminders don't run by themselves here: tests call
   plugin.reminders.check(now). Time is frozen at 2026-11-14 10:00. */
module.exports = ({ test, expect, eq, settle, shot, path, SHOTS }) => {

// A time on a day of November 2026, worked out in the page (its time zone is Europe/Zurich, the runner's may not be).
const at = (h, m = 0, d = 14) => [h, m, d];

test("desktop: new event gets the default reminder, all-day switches it, saved with the event", {}, async ({ page }) => {
	await page.evaluate(() => { plugin.settings.defaultReminder = 15; plugin.settings.defaultReminderAllDay = 1440; });
	await page.click(".ch-new-btn");
	await page.waitForTimeout(100);
	const sel = ".ch-reminder-row select";
	eq(await page.$eval(sel, (s) => s.value), "15", "default reminder for timed events");
	eq(await page.$eval(sel, (s) => s.options[0].text), "No reminder", "'No reminder' first in the list");
	// All day: the all-day default, and back.
	await page.locator(".setting-item", { hasText: "All day" }).locator("input[type=checkbox], .checkbox-container").first().click();
	eq(await page.$eval(sel, (s) => s.value), "1440", "all-day default");
	await page.locator(".setting-item", { hasText: "All day" }).locator("input[type=checkbox], .checkbox-container").first().click();
	eq(await page.$eval(sel, (s) => s.value), "15", "back to the timed default");
	// Chosen by hand: the switch no longer changes it.
	await page.selectOption(sel, "60");
	await page.locator(".setting-item", { hasText: "All day" }).locator("input[type=checkbox], .checkbox-container").first().click();
	eq(await page.$eval(sel, (s) => s.value), "60", "hand-picked reminder kept");
	await page.locator(".setting-item", { hasText: "All day" }).locator("input[type=checkbox], .checkbox-container").first().click();
	await page.fill(".ch-title-input", "Call with Anna");
	await shot(page, "reminder-field");
	await page.click(".ch-modal-buttons button.mod-cta");
	await settle(page);
	eq(await page.evaluate(() => plugin.store.events.find((e) => e.title === "Call with Anna")?.reminder), 60, "stored in the event");
	// Editing: "No reminder" removes it.
	await page.evaluate(() => { const e = plugin.store.events.find((x) => x.title === "Call with Anna"); new (window.__eventMod.EventModal)(plugin, { event: e }).open(); });
	await page.waitForTimeout(100);
	eq(await page.$eval(sel, (s) => s.value), "60", "edit dialog shows it");
	await page.selectOption(sel, "-1");
	await page.click(".ch-modal-buttons button.mod-cta");
	await settle(page);
	eq(await page.evaluate(() => plugin.store.events.find((e) => e.title === "Call with Anna").reminder), undefined, "removed");
});

test("desktop: Google event – unchanged reminder left alone, changed one sent", {}, async ({ page }) => {
	await page.evaluate(() => {
		window.updates = [];
		plugin.store.remote.get("gcal")[0].reminder = 30;
		plugin.store.updateRemote = async (o, i) => window.updates.push("reminder" in i ? i.reminder : "absent");
		view.goTo(new Date(2026, 10, 15), "day");
	});
	await settle(page);
	await page.locator(".ch-tg-event", { hasText: "Dentist" }).click();
	await page.waitForTimeout(100);
	eq(await page.$eval(".ch-reminder-row select", (s) => s.value), "30", "Google reminder shown");
	await page.click(".ch-modal-buttons button.mod-cta");
	await settle(page);
	await page.locator(".ch-tg-event", { hasText: "Dentist" }).click();
	await page.waitForTimeout(100);
	await page.selectOption(".ch-reminder-row select", "-1");
	await page.click(".ch-modal-buttons button.mod-cta");
	await settle(page);
	eq(await page.evaluate(() => window.updates), [undefined, null], "unchanged: not sent; removed: null");
});

test("desktop: system notification when due, only once; click opens the event", {}, async ({ page }) => {
	await page.evaluate(() => {
		window.__Platform.isDesktopApp = true;
		plugin.settings.reminderDisplay = "system";
		window.shown = [];
		window.Notification = class { constructor(t, o) { this.t = t; this.o = o; window.shown.push(this); } close() {} };
		window.Notification.permission = "granted";
		const e = plugin.store.events.find((x) => x.title === "Gym");
		e.reminder = 10;
	});
	// Gym is tomorrow 18:00: due at 17:50.
	eq(await page.evaluate((t) => { plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()); return window.shown.map((x) => x.t + " " + x.o.body); }, at(17, 49, 15)), [], "not yet");
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(17, 50, 15));
	await settle(page);
	const n = await page.evaluate(() => window.shown.map((x) => [x.t, x.o.body]));
	eq(n.length, 1, "one notification");
	eq(n[0][0], "Gym", "title");
	expect(n[0][1].startsWith("In 10 minutes · 18:00 – 19:30"), `body: ${n[0][1]}`);
	eq(await page.evaluate((t) => { plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()); return window.shown.length; }, at(17, 51, 15)), 1, "only once");
	eq(await page.locator(".notice-container .ch-reminder").count(), 0, "no pop-up with system notifications");
	await page.evaluate(() => window.shown[0].onclick());
	await settle(page);
	eq(await page.$eval(".ch-title-input", (i) => i.value), "Gym", "click opens the event");
});

test("desktop: default shows notification and pop-up; asks for permission once; blocked notification falls back to the pop-up", {}, async ({ page }) => {
	await page.evaluate(() => {
		window.__Platform.isDesktopApp = true;
		window.shown = []; window.asked = 0;
		window.Notification = class { constructor(t) { window.shown.push(t); setTimeout(() => this.onshow?.(), 0); } close() {} };
		window.Notification.permission = "default";
		window.Notification.requestPermission = async () => { window.asked++; window.Notification.permission = "granted"; return "granted"; };
		plugin.store.events.find((x) => x.title === "Gym").reminder = 10;
	});
	eq(await page.evaluate(() => plugin.settings.reminderDisplay), "both", "default: both");
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(17, 50, 15));
	await settle(page);
	eq(await page.evaluate(() => [window.asked, window.shown.length]), [1, 1], "asked once, notification shown");
	eq(await page.locator(".ch-reminder", { hasText: "Gym" }).count(), 1, "and the pop-up");
	// "System notification only" but the system reports an error: the pop-up after all.
	await page.evaluate(() => {
		document.querySelector(".notice-container")?.remove();
		plugin.settings.reminderDisplay = "system";
		window.Notification = class { constructor() { setTimeout(() => this.onerror?.(), 0); } close() {} };
		window.Notification.permission = "granted";
		plugin.store.events.find((x) => x.title === "Design review").reminder = 0;
	});
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(10, 0));
	await page.waitForTimeout(50);
	eq(await page.locator(".ch-reminder", { hasText: "Design review" }).count(), 1, "error → pop-up");
});

test("desktop: pop-up when system notifications are blocked; turned off on this device = nothing", {}, async ({ page }) => {
	await page.evaluate(() => {
		window.__Platform.isDesktopApp = true;
		plugin.settings.reminderDisplay = "system";
		window.Notification = class { constructor() { throw new Error("no"); } };
		window.Notification.permission = "denied";
		plugin.store.events.find((x) => x.title === "Gym").reminder = 10;
		plugin.reminders.onThisDevice = false;
	});
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(17, 50, 15));
	eq(await page.locator(".ch-reminder").count(), 0, "off on this device");
	await page.evaluate((t) => { plugin.reminders.onThisDevice = true; }, 0);
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(17, 52, 15));
	await settle(page);
	eq(await page.locator(".ch-reminder").count(), 1, "fallback pop-up");
});

test("mobile: pop-up with Open, Snooze and Dismiss; missed ones shown on start", { mobile: true }, async ({ page }) => {
	await page.evaluate((last) => {
		plugin.store.events.find((x) => x.title === "Gym").reminder = 10;
		plugin.store.events.find((x) => x.title === "Design review").reminder = 0;
		plugin.reminders.debugState.lastCheck = new Date(2026, 10, last[2], last[0], last[1]).getTime();
	}, at(9, 0));
	// Design review (today 10:00) came due while Obsidian was closed.
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(10, 5));
	await settle(page);
	const pop = page.locator(".ch-reminder");
	eq(await pop.count(), 1, "missed reminder shown");
	expect((await pop.textContent()).includes("Design review") && (await pop.textContent()).includes("Started 5 minutes ago"), await pop.textContent());
	await shot(page, "reminder-popup-mobile");
	// A tap on the text doesn't close it; only the buttons do.
	await pop.locator(".ch-reminder-title").click();
	eq(await pop.count(), 1, "tap on the text: still open");
	await pop.locator("button", { hasText: "Snooze" }).click();
	eq(await pop.locator("button").allTextContents(), ["5 min", "10 min", "15 min", "Back"], "snooze choices");
	await pop.locator("button", { hasText: "Back" }).click();
	eq(await pop.locator("button").allTextContents(), ["Open", "Snooze…", "Dismiss"], "back");
	await pop.locator("button", { hasText: "Snooze" }).click();
	await pop.locator("button", { hasText: /^5 min$/ }).click();
	eq(await pop.count(), 0, "snoozed: closed");
	// Snooze is counted from the clock (frozen at 10:00): back at 10:05.
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(10, 4));
	eq(await pop.count(), 0, "not back before 5 minutes");
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(10, 5));
	eq(await pop.count(), 1, "back after snoozing");
	await pop.locator("button", { hasText: "Dismiss" }).click();
	eq(await pop.count(), 0, "dismissed");
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(10, 20));
	eq(await pop.count(), 0, "dismissed for good");
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(17, 50, 15));
	await pop.locator("button", { hasText: "Open" }).click();
	await settle(page);
	eq(await page.$eval(".ch-title-input", (i) => i.value), "Gym", "Open opens the event");
});

test("desktop: ICS calendar reminder, Google reminders can be left to Google, main switch", {}, async ({ page }) => {
	await page.evaluate(() => {
		window.__Platform.isDesktopApp = false; // pop-ups are easier to count
		plugin.store.remote.get("gcal")[0].reminder = 10; // Dentist tomorrow 14:00
		plugin.settings.remindRemote = false;
	});
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(13, 50, 15));
	eq(await page.locator(".ch-reminder").count(), 0, "Google reminder left to Google");
	await page.evaluate((t) => { plugin.settings.remindRemote = true; plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()); }, at(13, 51, 15));
	eq(await page.locator(".ch-reminder", { hasText: "Dentist" }).count(), 1, "Google reminder in Obsidian");
	// ICS: one reminder for the whole subscription.
	const next = await page.evaluate(() => {
		const o = plugin.store.getOccurrences(new Date(), new Date(Date.now() + 30 * 864e5)).find((x) => x.sourceId === "ics1" && !x.allDay && x.start > new Date());
		return o && { t: o.start.getTime(), title: o.title };
	});
	expect(!!next, "an ICS event ahead");
	await page.evaluate(() => { plugin.settings.sources.find((s) => s.id === "ics1").reminder = 30; });
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), next.t - 30 * 60000);
	eq(await page.locator(".ch-reminder", { hasText: next.title }).count(), 1, "ICS reminder");
	// Main switch off: nothing, and no field in the dialog.
	await page.evaluate(() => { plugin.settings.remindersEnabled = false; plugin.store.events.find((x) => x.title === "Gym").reminder = 10; });
	await page.evaluate((t) => plugin.reminders.check(typeof t === "number" ? t : new Date(2026, 10, t[2], t[0], t[1]).getTime()), at(17, 50, 15));
	eq(await page.locator(".ch-reminder", { hasText: "Gym" }).count(), 0, "switched off");
	await page.evaluate(() => document.querySelector(".notice-container")?.remove());
	await page.click(".ch-new-btn");
	await page.waitForTimeout(100);
	eq(await page.locator(".ch-reminder-row").count(), 0, "no field");
});

test("desktop: details view shows the reminder", {}, async ({ page }) => {
	await page.evaluate(() => {
		plugin.settings.clickOpens = "details";
		plugin.store.events.find((x) => x.title === "Gym").reminder = 60;
		view.goTo(new Date(2026, 10, 15), "day");
	});
	await settle(page);
	await page.locator(".ch-tg-event", { hasText: "Gym" }).click();
	await settle(page);
	eq(await page.locator(".ch-details-reminder").textContent(), "🔔 1 hour before", "reminder row");
});

test("desktop: reminders start with Obsidian even when another start-up step hangs; status line; 1.10.0 setting migrated", {}, async ({ page }) => {
	const r = await page.evaluate(async () => {
		// A fresh start where the sidebar step never finishes (1.10.0: reminders then never started).
		const P = plugin.constructor;
		const p2 = new P(plugin.app);
		p2._data = { settings: { ...plugin.settings, reminderStyle: "system", reminderDisplay: undefined }, events: plugin.data.events, tasks: plugin.data.tasks };
		delete p2._data.settings.reminderDisplay;
		const origApply = Object.getPrototypeOf(plugin.sidebar).apply;
		Object.getPrototypeOf(plugin.sidebar).apply = () => new Promise(() => {});
		await p2.onload();
		Object.getPrototypeOf(plugin.sidebar).apply = origApply;
		const out = { started: p2.reminders.lastRun !== null, display: p2.settings.reminderDisplay, old: "reminderStyle" in p2.settings };
		p2.reminders.stop();
		return out;
	});
	eq(r, { started: true, display: "both", old: false }, "started first; system → both");
	await page.evaluate(() => {
		plugin.store.events.find((x) => x.title === "Gym").reminder = 0;
		plugin.reminders.check();
		const m = document.getElementById("main"); m.innerHTML = ""; tab.constructor.tab = "reminders"; tab.display(); m.appendChild(tab.containerEl);
	});
	await settle(page);
	eq(await page.locator(".ch-reminder-status").textContent(), "Last check 10:00 · Next reminder: “Gym”, tomorrow 18:00", "status line");
});

test("desktop: 15-minute snooze; a ticked-off tracked event doesn't remind", {}, async ({ page }) => {
	await page.evaluate(() => {
		window.__Platform.isDesktopApp = false;
		plugin.store.events.find((x) => x.title === "Gym").reminder = 10;
		plugin.store.events.find((x) => x.title === "Design review").reminder = 0;
	});
	const check = (t) => page.evaluate((t) => plugin.reminders.check(new Date(2026, 10, t[2], t[0], t[1]).getTime()), t);
	await check(at(10, 0));
	const pop = page.locator(".ch-reminder", { hasText: "Design review" });
	await pop.locator("button", { hasText: "Snooze" }).click();
	await pop.locator("button", { hasText: "15 min" }).click();
	await check(at(10, 14));
	eq(await pop.count(), 0, "not before 15 minutes");
	await check(at(10, 15));
	eq(await pop.count(), 1, "back after 15 minutes");
	// Gym tracked as a task and ticked off: no reminder.
	await page.evaluate(async () => {
		const e = plugin.store.events.find((x) => x.title === "Gym");
		await plugin.tasks.setTracked(`local:${e.id}`, { title: "Gym", day: "2026-11-15", start: "18:00", end: "19:30" }, true);
		const t = plugin.tasks.tracked(`local:${e.id}`); t.done = true;
	});
	await check(at(17, 50, 15));
	eq(await page.locator(".ch-reminder", { hasText: "Gym" }).count(), 0, "ticked off: quiet");
});

test("desktop: bell on events with a reminder; setting hides it; none on past events", {}, async ({ page }) => {
	await page.evaluate(() => {
		plugin.store.events.find((x) => x.title === "Gym").reminder = 10;
		plugin.store.events.find((x) => x.title === "Standup").reminder = 5; // repeats; today's 09:00 is past
		view.goTo(new Date(2026, 10, 14), "week");
	});
	await settle(page);
	eq(await page.locator(".ch-tg-event", { hasText: "Gym" }).locator(".ch-reminder-mark").count(), 1, "bell on Gym");
	eq(await page.locator(".ch-tg-event", { hasText: "Overlapping call" }).locator(".ch-reminder-mark").count(), 0, "no reminder, no bell");
	const standups = await page.locator(".ch-tg-event", { hasText: "Standup" }).evaluateAll((els) => els.map((e) => !!e.querySelector(".ch-reminder-mark")));
	eq(standups[0], false, "no bell on today's 09:00 repeat (already over)");
	expect(standups.includes(true), "bell on future repeats");
	await shot(page, "reminder-bell-week");
	await page.evaluate(() => { view.goTo(new Date(2026, 10, 14), "month"); });
	await settle(page);
	eq(await page.locator(".ch-chip", { hasText: "Gym" }).locator(".ch-reminder-mark").count(), 1, "bell in month view");
	await page.evaluate(() => { plugin.settings.reminderBell = false; plugin.store.notify(); });
	await settle(page);
	eq(await page.locator(".ch-reminder-mark").count(), 0, "setting off: no bells");
});

test("desktop: Reminders settings tab", {}, async ({ page }) => {
	await page.evaluate(() => { const m = document.getElementById("main"); m.innerHTML = ""; tab.constructor.tab = "reminders"; tab.display(); m.appendChild(tab.containerEl); });
	await settle(page);
	await shot(page, "settings-reminders");
	const names = await page.$$eval(".ch-settings-body .setting-item-name", (els) => els.map((e) => e.textContent));
	for (const n of ["Reminders", "Remind me on this device", "How to remind on the computer", "Default reminder", "Google and Outlook events", "Subscribed (ICS)"]) {
		expect(names.includes(n), `setting ${n} (${names.join(" | ")})`);
	}
	await page.locator(".setting-item", { hasText: "Subscribed (ICS)" }).locator("select").selectOption("15");
	eq(await page.evaluate(() => plugin.settings.sources.find((s) => s.id === "ics1").reminder), 15, "ICS reminder saved");
	await page.locator(".setting-item", { hasText: "Remind me on this device" }).locator("input[type=checkbox], .checkbox-container").first().click();
	eq(await page.evaluate(() => window.deviceStorage["omni-calendar-reminders-off"]), "1", "per device, not in data.json");
	eq(await page.evaluate(() => JSON.stringify(plugin.data).includes("reminders-off")), false, "not in data.json");
	await page.locator("button", { hasText: "Test" }).click();
	eq(await page.locator(".ch-reminder", { hasText: "Test reminder" }).count(), 1, "test reminder");
});

};
