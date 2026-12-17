import type { DropdownComponent } from "obsidian";
import { plural } from "../util";

/** Reminder choices offered in the event dialog and the settings (minutes before the start; -1 = none). */
export const REMINDER_CHOICES = [-1, 0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080];

/** "No reminder", "At the start", "10 minutes before", "1 hour before", "1 day before", "1 week before". */
export function reminderLabel(minutes: number | undefined): string {
	if (minutes === undefined || minutes < 0) return "No reminder";
	if (minutes === 0) return "At the start";
	return `${leadTime(minutes)} before`;
}

/** "10 minutes", "1 hour", "1 hour 30 minutes", "2 days", "1 week". */
export function leadTime(minutes: number): string {
	if (minutes % 10080 === 0) return plural(minutes / 10080, "week");
	if (minutes % 1440 === 0) return plural(minutes / 1440, "day");
	if (minutes >= 60) {
		const h = Math.floor(minutes / 60);
		const m = minutes % 60;
		return m ? `${plural(h, "hour")} ${plural(m, "minute")}` : plural(h, "hour");
	}
	return plural(minutes, "minute");
}

/**
 * The choices as [value, label] pairs in order ("No reminder" first), plus `current` when it isn't one of them (e.g. 20
 * minutes set in Google). A list, not an object: an object would put "-1" after the numbers ("No reminder" last).
 */
export function reminderOptions(current?: number): [string, string][] {
	const list = [...REMINDER_CHOICES];
	if (current !== undefined && current >= 0 && !list.includes(current)) list.push(current);
	list.sort((a, b) => a - b);
	return list.map((m) => [String(m), reminderLabel(m)]);
}

/** Fill a dropdown with the reminder choices and select `value` (-1 = none). */
export function reminderDropdown(d: DropdownComponent, value: number | undefined, onChange: (minutes: number) => void) {
	const v = value ?? -1;
	for (const [k, label] of reminderOptions(v)) d.addOption(k, label);
	d.setValue(String(v)).onChange((x) => onChange(Number(x)));
}
