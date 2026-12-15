import { Setting } from "obsidian";
import { SettingsContext } from "./controls";
import { reminderOptions } from "../reminders/options";
import { CalendarOccurrence } from "../types";
import { MS_MIN } from "../dateUtils";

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

	new Setting(el)
		.setName("How to remind on the computer")
		.setDesc("Phones always show a pop-up inside Obsidian: Obsidian can't send phone notifications. Reminders only appear while Obsidian is running; ones missed while it was closed are shown when it starts again (up to a day later).")
		.addDropdown((d) =>
			d
				.addOptions({ system: "System notification", popup: "Pop-up in Obsidian", both: "Both" })
				.setValue(s.reminderStyle)
				.onChange(async (v) => {
					s.reminderStyle = v === "popup" || v === "both" ? v : "system";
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
				reminders.test(occ);
			})
		);

	new Setting(el).setName("New events").setHeading();
	new Setting(el)
		.setName("Default reminder")
		.setDesc("For new events with a time. Can be changed in each event.")
		.addDropdown((d) =>
			d.addOptions(reminderOptions(s.defaultReminder)).setValue(String(s.defaultReminder)).onChange(async (v) => {
				s.defaultReminder = Number(v);
				await ctx.save();
			})
		);
	new Setting(el)
		.setName("Default reminder for all-day events")
		.setDesc("Counted from midnight at the start of the day: “At the start” reminds at 00:00, “1 day before” at 00:00 the day before.")
		.addDropdown((d) =>
			d.addOptions(reminderOptions(s.defaultReminderAllDay)).setValue(String(s.defaultReminderAllDay)).onChange(async (v) => {
				s.defaultReminderAllDay = Number(v);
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
				d.addOptions(reminderOptions(src.reminder)).setValue(String(src.reminder ?? -1)).onChange(async (v) => {
					const n = Number(v);
					if (n >= 0) src.reminder = n;
					else delete src.reminder;
					await ctx.save();
				})
			);
	}
	if (!icsSources.length) el.createDiv({ cls: "setting-item-description ch-muted", text: "Subscribed calendars (ICS) would be listed here, each with its own reminder." });
}
