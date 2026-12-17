import { Notice, Platform } from "obsidian";
import type OmniCalendarPlugin from "../main";
import { CalendarOccurrence } from "../types";
import { addDays, dayDiff, formatDate, formatTimeRange, MS_DAY, MS_MIN, startOfDay } from "../dateUtils";
import { openOccurrence } from "../views/shared";
import { DueReminder, dueReminders, MAX_MISSED_MS, pruneState, ReminderState, reminderTime, whenText } from "./due";
import { errorMessage } from "../util";
import { eventKey } from "../eventLinks";

/** Per-device storage keys (Obsidian's local storage, not data.json, which syncs between devices). */
const STATE_KEY = "omni-calendar-reminders";
const DEVICE_OFF_KEY = "omni-calendar-reminders-off";
/** How often reminders are checked. */
const TICK_MS = 20 * 1000;
/** Snooze lengths offered by the pop-up's "Snooze…" button (minutes); the first is the default. */
export const SNOOZE_CHOICES = [5, 10, 15];
export const SNOOZE_MINUTES = SNOOZE_CHOICES[0];
/** Reminders can be set up to 4 weeks ahead (Google's limit), so events that far ahead are looked at. */
const LOOK_AHEAD_MS = 28 * MS_DAY + MS_DAY;
/**
 * After starting, "missed while Obsidian was closed" keeps counting from the last check before the start for this long,
 * so Google / Outlook events (downloaded after the start) still find the reminders that were missed.
 */
const START_GRACE_MS = 2 * MS_MIN;

/**
 * Reminders (1.10): announces events shortly before they start – a system notification on the computer, a pop-up
 * inside Obsidian on phones (plugins can't send phone notifications). Works while Obsidian is running; reminders
 * that came due while it was closed (or the computer slept) are shown on the next check. Each one only once per device.
 */
export class ReminderService {
	private state: ReminderState;
	private timer: number | null = null;
	private stopped = false;
	private graceUntil = 0;
	/** For the status line in the settings: when the last check ran, and what went wrong in it. */
	lastRun: number | null = null;
	lastError: string | null = null;

	constructor(private plugin: OmniCalendarPlugin) {
		this.state = this.load();
	}

	/** Start checking (on layout ready). */
	start() {
		if (this.stopped || this.timer !== null) return;
		this.graceUntil = Date.now() + START_GRACE_MS;
		this.timer = window.setInterval(() => this.tick(), TICK_MS);
		this.plugin.registerInterval(this.timer);
		// Waking up from sleep: check right away instead of waiting for the next tick.
		this.plugin.registerDomEvent(window, "focus", () => this.tick());
		this.plugin.registerDomEvent(document, "visibilitychange", () => {
			if (document.visibilityState === "visible") this.tick();
		});
		this.tick();
	}

	/** Stop checking by itself (plugin unloaded; the UI tests call `check()` themselves). */
	stop() {
		this.stopped = true;
		if (this.timer !== null) window.clearInterval(this.timer);
		this.timer = null;
	}

	private tick() {
		if (!this.stopped) this.check();
	}

	/** Reminders announced on this device ("Remind me on this device" in the settings; on by default). */
	get onThisDevice(): boolean {
		try {
			return !this.plugin.app.loadLocalStorage(DEVICE_OFF_KEY);
		} catch {
			return true;
		}
	}

	set onThisDevice(on: boolean) {
		try {
			this.plugin.app.saveLocalStorage(DEVICE_OFF_KEY, on ? null : "1");
		} catch {
			/* not stored */
		}
		// Turned on again: don't bring up everything that came due while it was off.
		if (on) this.state.lastCheck = Date.now();
		this.save();
	}

	/** Look for due reminders and announce them. `now` can be given by tests. */
	check(now = Date.now()) {
		const s = this.plugin.settings;
		this.lastRun = now;
		// A problem in one check (e.g. a calendar that can't be read) must not stop the next ones.
		try {
			if (s.remindersEnabled && this.onThisDevice) {
				const due = dueReminders(this.candidates(now), this.state, now);
				for (const d of due) {
					this.state.fired[d.id] = d.at;
					delete this.state.snoozed[d.id];
				}
				if (due.length) this.announce(due, now);
			}
			this.lastError = null;
		} catch (e) {
			this.lastError = errorMessage(e);
			console.error("Omni Calendar: reminder check failed", e);
		}
		this.state = pruneState(this.state, now);
		if (now >= this.graceUntil) this.state.lastCheck = now;
		this.save();
	}

	/** The next reminder to come (for the settings' status line), or null. */
	nextReminder(now = Date.now()): { occ: CalendarOccurrence; at: number } | null {
		let next: { occ: CalendarOccurrence; at: number } | null = null;
		for (const occ of this.candidates(now)) {
			const at = reminderTime(occ);
			if (at !== null && at > now && (!next || at < next.at)) next = { occ, at };
		}
		return next;
	}

	/** Announce `id` again in a few minutes. */
	snooze(id: string, minutes = SNOOZE_MINUTES) {
		this.state.snoozed[id] = Date.now() + minutes * MS_MIN;
		this.save();
	}

	/** Events whose reminder could be due now (the store only returns visible calendars). */
	private candidates(now: number): CalendarOccurrence[] {
		const remote = this.plugin.settings.remindRemote;
		return this.plugin.store.getOccurrences(new Date(now - MAX_MISSED_MS), new Date(now + LOOK_AHEAD_MS))
			.filter((o) => o.reminder !== undefined && (remote || !o.remote) && !this.tickedOff(o));
	}

	/** An event tracked as a task ("Track as task") that is already ticked off doesn't remind any more. */
	private tickedOff(occ: CalendarOccurrence): boolean {
		if (!this.plugin.settings.tasksEnabled || occ.recurring) return false;
		return !!this.plugin.tasks?.tracked(eventKey(occ))?.done;
	}

	private announce(due: DueReminder[], now: number) {
		const display = this.plugin.settings.reminderDisplay;
		// The pop-up inside Obsidian: always on phones; on the computer unless "system notification only" is chosen.
		const popup = !Platform.isDesktopApp || display !== "system";
		if (popup) for (const d of due) this.popup(d, now);
		if (!Platform.isDesktopApp || display === "popup") return;
		// "System notification only": when the computer refuses it, the pop-up is shown after all.
		for (const d of due) void this.systemNotification(d, now).then((shown) => {
			if (!shown && !popup) this.popup(d, now);
		});
	}

	/**
	 * One system notification (desktop). Resolves to false when it can't be shown: notifications not allowed (asked once
	 * when the permission isn't decided yet), not supported, or an error from the system.
	 */
	private async systemNotification(d: DueReminder, now: number): Promise<boolean> {
		const N = (window as unknown as { Notification?: typeof Notification }).Notification;
		if (!N) return false;
		try {
			if (N.permission === "default") await N.requestPermission();
			if (N.permission !== "granted") return false;
			const n = new N(d.occ.title, { body: this.bodyText(d.occ, now), tag: d.id, silent: false });
			return await new Promise<boolean>((resolve) => {
				n.onclick = () => {
					window.focus();
					openOccurrence(this.plugin, d.occ);
					n.close();
				};
				n.onerror = () => resolve(false);
				n.onshow = () => resolve(true);
				// Some systems never report "shown": no error within 3 s counts as shown.
				window.setTimeout(() => resolve(true), 3000);
			});
		} catch {
			return false;
		}
	}

	/** A pop-up inside Obsidian that stays until it's answered: Open, Snooze, Dismiss. */
	private popup(d: DueReminder, now: number) {
		const frag = document.createDocumentFragment();
		const box = frag.appendChild(document.createElement("div"));
		box.addClass("ch-reminder");
		box.style.setProperty("--ch-event-color", d.occ.color);
		const head = box.createDiv({ cls: "ch-reminder-head" });
		head.createSpan({ cls: "ch-reminder-bell", text: "🔔" });
		head.createSpan({ cls: "ch-reminder-title", text: d.occ.title });
		box.createDiv({ cls: "ch-reminder-when", text: this.bodyText(d.occ, now) });
		const buttons = box.createDiv({ cls: "ch-reminder-buttons" });
		const notice = new Notice(frag, 0);
		// Obsidian closes a notice wherever it's clicked; a reminder only closes through its buttons, so a slip of the
		// finger doesn't lose it.
		box.addEventListener("click", (e) => e.stopPropagation());
		const button = (text: string, cls: string, act: () => void, close = true) => {
			const b = buttons.createEl("button", { text, cls });
			b.addEventListener("click", (e) => {
				e.stopPropagation();
				act();
				if (close) notice.hide();
			});
		};
		const main = () => {
			buttons.empty();
			button("Open", "ch-reminder-open mod-cta", () => openOccurrence(this.plugin, d.occ));
			button("Snooze…", "ch-reminder-snooze", snoozeChoices, false);
			button("Dismiss", "ch-reminder-dismiss", () => undefined);
		};
		// "Snooze…" shows how long, in place of the buttons.
		const snoozeChoices = () => {
			buttons.empty();
			for (const m of SNOOZE_CHOICES) button(`${m} min`, "ch-reminder-snooze-choice", () => this.snooze(d.id, m));
			button("Back", "ch-reminder-back", main, false);
		};
		main();
	}

	/** "In 10 minutes · 10:00 – 11:00 · Room 3", or "Tomorrow · All day" for all-day events. */
	bodyText(occ: CalendarOccurrence, now: number): string {
		const use24h = this.plugin.settings.use24h;
		const parts: string[] = [];
		if (occ.allDay) {
			const days = dayDiff(startOfDay(new Date(now)), occ.start);
			parts.push(days === 0 ? "Today" : days === 1 ? "Tomorrow" : days < 0 ? "Started" : formatDate(occ.start, { weekday: "long", day: "numeric", month: "long" }));
			parts.push(addDays(occ.start, 1) < occ.end ? `${formatDate(occ.start, { day: "numeric", month: "short" })} – ${formatDate(addDays(occ.end, -1), { day: "numeric", month: "short" })}` : "All day");
		} else {
			parts.push(whenText(occ, now));
			const day = dayDiff(startOfDay(new Date(now)), occ.start);
			const range = formatTimeRange(occ.start, occ.end, use24h);
			parts.push(day === 0 ? range : `${formatDate(occ.start, { weekday: "short", day: "numeric", month: "short" })}, ${range}`);
		}
		if (occ.location) parts.push(occ.location);
		return parts.join(" · ");
	}

	private load(): ReminderState {
		const fresh: ReminderState = { fired: {}, snoozed: {}, lastCheck: Date.now() };
		try {
			const raw = this.plugin.app.loadLocalStorage(STATE_KEY);
			const v = typeof raw === "string" ? JSON.parse(raw) : raw;
			if (!v || typeof v !== "object") return fresh;
			const map = (m: unknown) => (m && typeof m === "object" ? Object.fromEntries(Object.entries(m).filter(([, t]) => typeof t === "number")) : {});
			return { fired: map(v.fired), snoozed: map(v.snoozed), lastCheck: typeof v.lastCheck === "number" ? v.lastCheck : fresh.lastCheck };
		} catch {
			return fresh;
		}
	}

	private save() {
		try {
			this.plugin.app.saveLocalStorage(STATE_KEY, JSON.stringify(this.state));
		} catch {
			/* not stored: reminders may repeat after a restart */
		}
	}

	/** "Test" button in the settings: announce `occ` now, the way real reminders are announced. */
	async test(occ: CalendarOccurrence) {
		const now = Date.now();
		const d = { id: occ.key, occ, at: now };
		if (!Platform.isDesktopApp) {
			this.popup(d, now);
			return;
		}
		const display = this.plugin.settings.reminderDisplay;
		if (display !== "system") this.popup(d, now);
		if (display === "popup") return;
		const shown = await this.systemNotification(d, now);
		if (!shown && display === "system") this.popup(d, now);
		new Notice(shown
			? "A system notification was sent. If none appeared, notifications for Obsidian are turned off on this computer (Windows: Settings → System → Notifications; macOS: System Settings → Notifications → Obsidian), or “Do not disturb” is on."
			: "This computer doesn't allow notifications from Obsidian, so reminders appear as a pop-up in Obsidian. To get system notifications, allow them for Obsidian in the computer's settings (Windows: Settings → System → Notifications; macOS: System Settings → Notifications → Obsidian).", 15000);
	}

	/** For tests. */
	get debugState(): ReminderState {
		return this.state;
	}
}
