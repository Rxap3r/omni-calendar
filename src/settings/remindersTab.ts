import { Setting } from "obsidian";
import { SettingsContext } from "./controls";
import { reminderDropdown } from "../reminders/options";
import { CalendarOccurrence } from "../types";
import { dayDiff, formatDate, formatTime, MS_MIN, startOfDay } from "../dateUtils";

/** Tab "Reminders" (1.10): event reminders and how they are shown. */
export function remindersTab(ctx: SettingsContext, el: HTMLElement) {
	const s = ctx.plugin.settings;
	const reminders = ctx.plugin.reminders;
	new Setting(el)
		.setName("Reminders")
		.setDesc("Remind me before events start. Off hides the reminder field and nothing is announced; reminders already set are kept.")
		.addToggle((t) =>
			t.setValue(s.remindersEnabled).onChange(async (v) => {
				s.remindersEnabled = v;
				await ctx.save(true);
			})
		);
	if (!s.remindersEnabled) return;

	new Setting(el)
		.setName("Remind me on this device")
		.setDesc("Turn this off on a device that shouldn't remind you, e.g. a second computer, so you don't get every reminder twice. Only this device is changed.")
		.addToggle((t) => t.setValue(reminders.onThisDevice).onChange((v) => (reminders.onThisDevice = v)));
	if (reminders.onThisDevice) reminderStatus(ctx, el);

	new Setting(el)
		.setName("How to remind on the computer")
		.setDesc("“Both” (default): a system notification, and a pop-up in Obsidian that stays until you answer it – in case the computer hides the notification. Phones always show the pop-up: Obsidian can't send phone notifications. Reminders only appear while Obsidian is running; ones missed while it was closed are shown when it starts again (up to a day later). “Test” shows a test reminder and tells you if the computer blocks notifications.")
		.addDropdown((d) =>
			d
				.addOptions({ both: "Both", system: "System notification only", popup: "Pop-up in Obsidian only" })
				.setValue(s.reminderDisplay)
				.onChange(async (v) => {
					s.reminderDisplay = v === "popup" || v === "system" ? v : "both";
					await ctx.save();
				})
		)
		.addButton((b) =>
			b.setButtonText("Test").setTooltip("Show a test reminder now").onClick(() => {
				const start = new Date(Date.now() + 10 * MS_MIN);
				const occ: CalendarOccurrence = {
					key: `test:${Date.now()}`, sourceId: "", title: "Test reminder", start, end: new Date(start.getTime() + 30 * MS_MIN),
					allDay: false, color: "var(--interactive-accent)", readOnly: true, recurring: false, reminder: 10,
				};
				void reminders.test(occ);
			})
		);

	new Setting(el)
		.setName("Bell on events with a reminder")
		.setDesc("A small 🔔 after the title in the calendar (month, week, day, agenda), for events that haven't ended yet.")
		.addToggle((t) =>
			t.setValue(s.reminderBell).onChange(async (v) => {
				s.reminderBell = v;
				await ctx.save();
			})
		);

	new Setting(el).setName("New events").setHeading();
	new Setting(el)
		.setName("Default reminder")
		.setDesc("For new events with a time. Can be changed in each event.")
		.addDropdown((d) =>
			reminderDropdown(d, s.defaultReminder, async (v) => {
				s.defaultReminder = v;
				await ctx.save();
			})
		);
	new Setting(el)
		.setName("Default reminder for all-day events")
		.setDesc("Counted from midnight at the start of the day: “At the start” reminds at 00:00, “1 day before” at 00:00 the day before.")
		.addDropdown((d) =>
			reminderDropdown(d, s.defaultReminderAllDay, async (v) => {
				s.defaultReminderAllDay = v;
				await ctx.save();
			})
		);

	new Setting(el).setName("Other calendars").setHeading();
	new Setting(el)
		.setName("Google and Outlook events")
		.setDesc("The reminder of a Google or Outlook event is saved there too, so your phone's calendar app notifies you even when Obsidian is closed. Turn this off if you only want those notifications, not a second one from Obsidian.")
		.addToggle((t) =>
			t.setValue(s.remindRemote).onChange(async (v) => {
				s.remindRemote = v;
				await ctx.save();
			})
		);
	const icsSources = s.sources.filter((src) => src.type === "ics");
	for (const src of icsSources) {
		new Setting(el)
			.setName(src.name)
			.setDesc("Subscription (read-only): one reminder for all of its events.")
			.setClass("ch-ics-reminder")
			.addDropdown((d) =>
				reminderDropdown(d, src.reminder, async (n) => {
					if (n >= 0) src.reminder = n;
					else delete src.reminder;
					await ctx.save();
				})
			);
	}
	if (!icsSources.length) el.createDiv({ cls: "setting-item-description ch-muted", text: "Subscribed calendars (ICS) would be listed here, each with its own reminder." });
}

/**
 * "Last check 14:03 · Next: “Call with Anna”, today 14:05": shows that reminders are running and which one comes next,
 * or what went wrong (1.10.1).
 */
function reminderStatus(ctx: SettingsContext, el: HTMLElement) {
	const r = ctx.plugin.reminders;
	const use24h = ctx.plugin.settings.use24h;
	const line = el.createDiv({ cls: "ch-reminder-status setting-item-description" });
	if (r.lastRun === null) {
		line.setText("⚠ Reminders haven't started yet. If this stays, restart Obsidian.");
		line.addClass("mod-warning");
		return;
	}
	if (r.lastError) {
		line.setText(`⚠ The last reminder check failed: ${r.lastError}`);
		line.addClass("mod-warning");
		return;
	}
	const parts = [`Last check ${formatTime(new Date(r.lastRun), use24h)}`];
	try {
		const next = r.nextReminder();
		if (next) {
			const at = new Date(next.at);
			const days = dayDiff(startOfDay(new Date()), at);
			const day = days === 0 ? "today" : days === 1 ? "tomorrow" : formatDate(at, { weekday: "short", day: "numeric", month: "short" });
			parts.push(`Next reminder: “${next.occ.title}”, ${day} ${formatTime(at, use24h)}`);
		} else {
			parts.push("No reminders in the next 4 weeks");
		}
	} catch (e) {
		parts.push(`⚠ ${e instanceof Error ? e.message : String(e)}`);
	}
	line.setText(parts.join(" · "));
}
