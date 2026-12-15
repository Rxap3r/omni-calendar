import { CalendarOccurrence } from "../types";
import { MS_DAY, MS_MIN } from "../dateUtils";

/** Reminders that came due longer ago than this are dropped (e.g. after a week away from the computer). */
export const MAX_MISSED_MS = MS_DAY;

/** What this device remembers about reminders (kept per device, not in data.json). */
export interface ReminderState {
	/** Reminders already announced: reminder id → when it was due (ms). Old ones are pruned. */
	fired: Record<string, number>;
	/** Snoozed reminders: reminder id → when to announce again (ms). */
	snoozed: Record<string, number>;
	/** When reminders were last checked (ms): anything due after that and before now was missed meanwhile. */
	lastCheck: number;
}

export interface DueReminder {
	id: string;
	occ: CalendarOccurrence;
	/** When it was due (ms). */
	at: number;
}

/**
 * The id of one reminder. It contains the start and the lead time, so an event that is moved or gets another
 * reminder time reminds again.
 */
export function reminderId(occ: CalendarOccurrence, minutes: number): string {
	return `${occ.key}|${occ.start.getTime()}|${minutes}`;
}

/** When the reminder of `occ` is due (ms), or null without a reminder. */
export function reminderTime(occ: CalendarOccurrence): number | null {
	return occ.reminder === undefined || occ.reminder < 0 ? null : occ.start.getTime() - occ.reminder * MS_MIN;
}

/**
 * The reminders to announce now. A reminder is announced once, when its time has come, and:
 * - its event hasn't ended yet, or
 * - it came due while reminders weren't checked (Obsidian closed, computer asleep) – "missed", shown on the next start;
 * but never when it came due more than a day ago. A past event added afterwards doesn't remind (it was never "missed").
 * Snoozed reminders come back when their snooze time is over.
 */
export function dueReminders(occs: CalendarOccurrence[], state: ReminderState, now: number): DueReminder[] {
	const out: DueReminder[] = [];
	for (const occ of occs) {
		const at = reminderTime(occ);
		if (at === null || at > now || now - at > MAX_MISSED_MS) continue;
		const id = reminderId(occ, occ.reminder as number);
		const snoozed = state.snoozed[id];
		if (snoozed !== undefined) {
			if (snoozed <= now) out.push({ id, occ, at });
			continue;
		}
		if (id in state.fired) continue;
		if (now < occ.end.getTime() || at > state.lastCheck) out.push({ id, occ, at });
	}
	return out.sort((a, b) => a.at - b.at);
}

/** Forget announced and snoozed reminders that are long past, so the stored state stays small. */
export function pruneState(state: ReminderState, now: number): ReminderState {
	const keep = (map: Record<string, number>, limit: number) =>
		Object.fromEntries(Object.entries(map).filter(([, t]) => now - t < limit));
	return { fired: keep(state.fired, 2 * MAX_MISSED_MS), snoozed: keep(state.snoozed, MAX_MISSED_MS), lastCheck: state.lastCheck };
}

/** "Now", "In 10 minutes", "Started 5 minutes ago", "Ended" – for the notification text. */
export function whenText(occ: CalendarOccurrence, now: number): string {
	const start = occ.start.getTime();
	if (now >= occ.end.getTime()) return "Ended";
	const mins = Math.round((start - now) / MS_MIN);
	if (Math.abs(mins) < 1) return "Now";
	const span = (m: number) => (m >= 120 ? `${Math.round(m / 60)} hours` : m >= 60 ? "1 hour" : `${m} minute${m === 1 ? "" : "s"}`);
	if (mins > 0) return mins >= 1440 ? `In ${Math.round(mins / 1440)} day${Math.round(mins / 1440) === 1 ? "" : "s"}` : `In ${span(mins)}`;
	return `Started ${span(-mins)} ago`;
}
