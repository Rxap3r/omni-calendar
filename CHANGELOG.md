# Changelog

Fixes and small changes are made on `dev-branch` right away and listed under **Not released yet**.
They are released together when the maintainer asks for a release. At that point the section becomes the new version.
Bugs that are known but not fixed yet are listed under **Known bugs**, so nothing gets lost between sessions.

## Not released yet (1.10.1)

- **Fixed: reminders of real events didn't appear** (only the *Test* button worked). The reminder check started only
  after the rest of Obsidian's start-up had finished; when one of those steps got stuck, it never started. It now starts
  first, and a problem in one check can't stop the next ones.
- *Settings → Reminders* now shows whether reminders are running: the time of the last check and the next reminder
  (or what went wrong).
- On the computer, reminders now show **both** a system notification and a pop-up in Obsidian by default, in case the
  computer hides the notification (e.g. *Do not disturb*). *Test* tells you if the computer blocks notifications from
  Obsidian. You can still choose *System notification only* or *Pop-up in Obsidian only*.
- The reminder pop-up only closes with its buttons, so a tap on its text doesn't lose the reminder.
- **Snooze…** in the pop-up offers 5, 10 or 15 minutes.
- An event tracked as a task that you've already ticked off no longer reminds you.
- In the Reminder list, *No reminder* is now at the top (it was at the bottom).
- A small 🔔 after the title shows which events have a reminder (month, week, day and agenda; not on past events).
  Turn it off in *Settings → Reminders → Bell on events with a reminder*.

## Known bugs

- *(none right now)*

## Released

Details of earlier versions are in the GitHub releases and pull requests. Recent highlights:

- **1.10.0** – **Reminders for events:** a *Reminder* field in the event dialog; a system notification on the computer
  (click opens the event), a pop-up in Obsidian on the phone (*Open*, *Snooze 5 min*, *Dismiss*); missed reminders shown
  on the next start. Google / Outlook reminders are saved there too, so the phone's calendar app notifies even when
  Obsidian is closed. New settings tab *Reminders* (per-device switch, notification or pop-up, *Test*, default reminders,
  one reminder per ICS subscription).
- **1.9.5** – Unlocking the calendar always asks first (lock icon, ribbon menu and command).
- **1.9.4** – More things you can turn off: *Create note for tasks* and *Notes and descriptions on subtasks* (separate,
  the subtask part off by default), *Tasks on events*, and *Customize automatic lists* (own order by dragging, hide with
  the eye). **Lock the calendar** against accidental dragging and creating (icon right of the title, ribbon menu, command;
  per device).
- **1.9.3** – *Create note* for tasks and subtasks (right-click menu, task dialog, details view), with its own task note
  template; short descriptions and linked notes for subtasks (≡ button in the dialog, grey text and chips in the details
  view, small icons in the lists). New switch *Tasks → Create note and subtask details* hides all of it (deletes nothing).
- **1.9.2** – Progress log for tasks: dated updates in a task's details view (Enter or the send button), added at the
  bottom, can be corrected (original time kept) or deleted; "📝 3" in the lists. New setting *Tasks → Progress log* hides it
  (deletes nothing).
- **1.9.1** – Setting *Language of dates* (follows Obsidian's language by default); the Microsoft sign-in dialog says
  which sign-in page opens; a cleaner sign-in guide with a troubleshooting section, incl. company accounts that need
  an admin's approval.
- **1.9.0** – Details view for events and tasks: clicking opens a read-only view with quick actions and *Edit notes*;
  *Edit* opens the dialog. New setting *Clicking an event or task opens* (details or edit dialog).
- **1.8.5** – Tracked events show their tasks' progress and ask about open tasks when ticked off; the Tasks list bar
  in the sidebar and the settings tab bar scroll with a thin scrollbar and the mouse wheel on desktop.
- **1.8.4** – Change how long an event lasts by dragging its top or bottom edge in the week and day views (also into
  another day, and with the finger). New *Track as task* switch for events: the event shows up in your task lists to
  tick it off, gets a tick circle in the calendar and is struck through when done (off by default; not yet for repeats).
- **1.8.3** – Timed events over several days stay in the hour grid (one block per day) instead of the all-day row;
  new setting *Events over several days* to show them in the all-day row with their whole span.
- **1.8.2** – An event's tasks move with the event when it moves to another day; drag to create can continue into the
  next days in the week view.
- **1.8.1** – Subtasks of event tasks shown in the event dialog; deleting an event deletes its tasks (after asking);
  moving an event to another calendar keeps its tasks and notes; tasks and notes can be added while creating an event;
  tasks whose event is gone are marked and can be kept or deleted.
- **1.8.0** – Tasks on events (with *2/5* progress on the event), several linked notes per event (also Google,
  Outlook and ICS, kept only in Obsidian), tasks in the calendar (light time blocks you can drag, one counter per
  day), *Tasks today* in the mini calendar, three new task settings for the calendar.
- **1.7.7** – Month view shows start and end times; dragged events in the week/day view land where the preview
  shows; old repeating events no longer disappear; settings tab arrows only when needed; internal clean-up
  (smaller files, tests on GitHub).
- **1.7.6** – All-day events created late in the evening no longer cover two days.
- **1.7.5** – Completed tasks: recent only, *Show older*, *Clear completed*, optional automatic clean-up;
  *Custom…* periods; the same standard choices in every period setting.
- **1.7.4** – The keyboard closes when tapping buttons after typing; *Upcoming* range setting for tasks.
- **1.7.3** – Date/time pickers no longer jump to the title field.
- **1.7.2** – Own date and time pickers, the same on every device.
- **1.7.1** – Task dialog fixes for phones, round checkboxes, open the Tasks page from the sidebar.
- **1.7.0** – Tasks: Tasks page, lists, priorities, time ranges, subtasks, linked notes.
