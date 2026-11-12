import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { Button, Card } from "./ui";
import {
  useAddCalendarEvent,
  useCalendarEvents,
  useDeleteCalendarEvent,
  useUpdateCalendarEvent,
} from "../hooks/use-data";
import type { CalendarEvent } from "../types";
import {
  calendarDateKey,
  calendarDays,
  calendarMonthSelection,
  localDateTimeValue,
} from "../utils/calendar";
import "./calendar.css";

const fullDate = (day: Date) =>
  day.toLocaleDateString("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
const eventTime = (startsAt: string) =>
  new Date(startsAt).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
  });

type EventForm = {
  id?: string;
  title: string;
  kind: CalendarEvent["kind"];
  startsAt: string;
  notes: string;
  reminder: string;
};

export function DashboardCalendar({
  expanded = false,
}: {
  expanded?: boolean;
}) {
  const {
    data: events = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useCalendarEvents();
  const addEvent = useAddCalendarEvent();
  const updateEvent = useUpdateCalendarEvent();
  const deleteEvent = useDeleteCalendarEvent();
  const [today, setToday] = useState(() => new Date());
  const [selected, setSelected] = useState(() => new Date());
  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [form, setForm] = useState<EventForm | null>(null);
  const [detail, setDetail] = useState<CalendarEvent | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const keepEventButton = useRef<HTMLButtonElement>(null);
  const dayGrid = useRef<HTMLDivElement>(null);
  const focusDate = useRef(false);
  const id = useId();
  const busy =
    addEvent.isPending || updateEvent.isPending || deleteEvent.isPending;
  const modalOpen = Boolean(form || detail);
  const formOpen = Boolean(form);

  useEffect(() => {
    const timer = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (modalOpen && !element?.open) element?.showModal();
    if (!modalOpen && element?.open) element.close();
    if (modalOpen && formOpen) titleInput.current?.focus();
  }, [modalOpen, formOpen]);

  useEffect(() => {
    if (confirmDelete) keepEventButton.current?.focus();
  }, [confirmDelete]);

  useLayoutEffect(() => {
    if (focusDate.current) {
      dayGrid.current
        ?.querySelector<HTMLButtonElement>(
          `[data-day="${calendarDateKey(selected)}"]`,
        )
        ?.focus();
      focusDate.current = false;
    }
  }, [selected, month]);

  const byDate = useMemo(() => {
    const grouped = new Map<string, CalendarEvent[]>();
    for (const event of [...events].sort(
      (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
    )) {
      const key = calendarDateKey(new Date(event.startsAt));
      grouped.set(key, [...(grouped.get(key) || []), event]);
    }
    return grouped;
  }, [events]);
  const selectedEvents = byDate.get(calendarDateKey(selected)) || [];
  const cells = calendarDays(month);
  const monthName = month.toLocaleDateString("en-CA", {
    month: "long",
    year: "numeric",
  });
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  function selectDay(day: Date) {
    setSelected(day);
    setMonth(new Date(day.getFullYear(), day.getMonth(), 1));
  }
  function changeMonth(year: number, nextMonth: number) {
    selectDay(calendarMonthSelection(selected, year, nextMonth));
  }
  function navigateDay(event: KeyboardEvent<HTMLButtonElement>, day: Date) {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -day.getDay(),
      End: 6 - day.getDay(),
    };
    let next: Date;
    if (event.key in offsets) {
      next = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate() + offsets[event.key],
      );
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      next = calendarMonthSelection(
        day,
        day.getFullYear(),
        day.getMonth() + (event.key === "PageUp" ? -1 : 1),
      );
    } else return;
    event.preventDefault();
    focusDate.current = true;
    selectDay(next);
  }
  function openAdd() {
    const initial = new Date(selected);
    initial.setHours(9, 0, 0, 0);
    setForm({
      title: "",
      kind: "meeting",
      startsAt: localDateTimeValue(initial),
      notes: "",
      reminder: "15",
    });
    setDetail(null);
    setError("");
    setNotice("");
  }
  function openDetail(event: CalendarEvent) {
    setDetail(event);
    setConfirmDelete(false);
    setError("");
  }
  function closeModal() {
    if (busy) return;
    setForm(null);
    setDetail(null);
    setConfirmDelete(false);
    setError("");
  }
  function editDetail(event: CalendarEvent) {
    setForm({
      id: event.id,
      title: event.title,
      kind: event.kind,
      startsAt: localDateTimeValue(new Date(event.startsAt)),
      notes: event.notes,
      reminder:
        event.notifyMinutesBefore === null
          ? "none"
          : String(event.notifyMinutesBefore),
    });
    setDetail(null);
    setError("");
  }
  async function saveEvent() {
    if (!form || busy) return;
    if (!form.title.trim()) {
      setError("Enter a title for this event.");
      return;
    }
    const starts = new Date(form.startsAt);
    if (!Number.isFinite(starts.getTime())) {
      setError("Enter a valid date and time.");
      return;
    }
    setError("");
    try {
      const input = {
        title: form.title.trim(),
        kind: form.kind,
        startsAt: starts.toISOString(),
        notes: form.notes.trim(),
        notifyMinutesBefore:
          form.reminder === "none" ? null : Number(form.reminder),
      };
      if (form.id) await updateEvent.mutateAsync({ id: form.id, ...input });
      else await addEvent.mutateAsync(input);
      selectDay(starts);
      setNotice(form.id ? "Event updated." : "Event added.");
      setForm(null);
    } catch {
      setError(
        "Could not save this event. Your changes are still here; please try again.",
      );
    }
  }
  async function removeEvent() {
    if (!detail || busy) return;
    setError("");
    try {
      await deleteEvent.mutateAsync(detail.id);
      setNotice(`Deleted “${detail.title}”.`);
      setDetail(null);
      setConfirmDelete(false);
    } catch {
      setError("Could not delete this event. Please try again.");
    }
  }

  return (
    <>
      <Card
        className={`alerts-card calendar-card schedule ${expanded ? "schedule-expanded" : "schedule-compact"}`}
      >
        {!expanded && (
          <div className="card-head calendar-heading">
            <div>
              <h2>Calendar</h2>
              <p>Meetings and deadlines</p>
            </div>
          </div>
        )}
        <div className="schedule-toolbar">
          <div className="schedule-period">
            <h2 aria-live="polite">{monthName}</h2>
            <div className="schedule-navigation">
              <Button
                className="outline icon-button"
                aria-label="Previous month"
                onClick={() =>
                  changeMonth(month.getFullYear(), month.getMonth() - 1)
                }
              >
                <ChevronLeft />
              </Button>
              <Button className="outline" onClick={() => selectDay(new Date())}>
                Today
              </Button>
              <Button
                className="outline icon-button"
                aria-label="Next month"
                onClick={() =>
                  changeMonth(month.getFullYear(), month.getMonth() + 1)
                }
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
          <Button className="small" onClick={openAdd}>
            <Plus /> {expanded ? "Add event" : "Add"}
          </Button>
        </div>
        <div className="schedule-feedback" role="status">
          {notice}
        </div>
        {isPending ? (
          <div className="schedule-state" role="status">
            Loading calendar…
          </div>
        ) : isError ? (
          <div className="schedule-state" role="alert">
            <strong>Could not load the calendar.</strong>
            <p>Your schedule may be unavailable. Please try again.</p>
            <Button
              className="outline"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              {isFetching ? "Retrying…" : "Try again"}
            </Button>
          </div>
        ) : (
          <div className="schedule-body">
            <section className="schedule-month" aria-label={monthName}>
              <div className="schedule-weekdays" aria-hidden="true">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <span key={day}>{day}</span>
                  ),
                )}
              </div>
              <p className="sr-only" id={`${id}-keyboard`}>
                Use arrow keys to move between days, Home and End to move within
                a week, and Page Up and Page Down to change months. Press Enter
                to select a day.
              </p>
              <div
                className="schedule-days"
                ref={dayGrid}
                aria-describedby={`${id}-keyboard`}
              >
                {cells.map((day) => {
                  const key = calendarDateKey(day);
                  const dayEvents = byDate.get(key) || [];
                  const isSelected = key === calendarDateKey(selected);
                  const isToday = key === calendarDateKey(today);
                  const isPast = day < startOfToday;
                  return (
                    <button
                      type="button"
                      key={key}
                      data-day={key}
                      tabIndex={isSelected ? 0 : -1}
                      aria-pressed={isSelected}
                      aria-current={isToday ? "date" : undefined}
                      aria-label={`${fullDate(day)}${isToday ? ", today" : ""}, ${dayEvents.length} ${dayEvents.length === 1 ? "event" : "events"}`}
                      className={`schedule-day ${isPast ? "is-past" : ""} ${isSelected ? "is-selected" : ""} ${isToday ? "is-today" : ""} ${day.getMonth() !== month.getMonth() ? "is-outside" : ""}`}
                      onClick={() => selectDay(day)}
                      onKeyDown={(event) => navigateDay(event, day)}
                    >
                      <span className="schedule-day-number">
                        {day.getDate()}
                      </span>
                      {expanded ? (
                        <span className="schedule-previews" aria-hidden="true">
                          {dayEvents.slice(0, 2).map((event) => (
                            <span
                              className={`schedule-preview ${event.kind}`}
                              key={event.id}
                              title={`${eventTime(event.startsAt)} · ${event.title}`}
                            >
                              <span>
                                {event.kind === "deadline" ? "!" : "•"}
                              </span>{" "}
                              {eventTime(event.startsAt)} {event.title}
                            </span>
                          ))}
                          {dayEvents.length > 2 && (
                            <span className="schedule-more">
                              +{dayEvents.length - 2} more
                            </span>
                          )}
                        </span>
                      ) : (
                        dayEvents.length > 0 && (
                          <span className="schedule-dot" aria-hidden="true" />
                        )
                      )}
                      {expanded && dayEvents.length > 0 && (
                        <span
                          className="schedule-mobile-count"
                          aria-hidden="true"
                        >
                          {dayEvents.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {expanded && (
                <div className="schedule-legend">
                  <span>• Meeting</span>
                  <span>! Deadline</span>
                  <span>Times in {timeZone.replaceAll("_", " ")}</span>
                </div>
              )}
            </section>
            <aside className="schedule-agenda" aria-label="Selected day agenda">
              <div className="schedule-agenda-heading" aria-live="polite">
                <span>Daily agenda</span>
                <h3>
                  {selected.toLocaleDateString("en-CA", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })}
                </h3>
                <p>
                  {selectedEvents.length}{" "}
                  {selectedEvents.length === 1 ? "event" : "events"} scheduled
                </p>
              </div>
              {selectedEvents.length ? (
                <ul className="schedule-event-list">
                  {selectedEvents.map((event) => (
                    <li key={event.id}>
                      <button
                        type="button"
                        className={`schedule-event ${event.kind}`}
                        onClick={() => openDetail(event)}
                      >
                        <span className="schedule-event-meta">
                          {eventTime(event.startsAt)}{" "}
                          <span>
                            {event.kind === "deadline"
                              ? "! Deadline"
                              : "• Meeting"}
                          </span>
                        </span>
                        <strong>{event.title}</strong>
                        <span className="schedule-event-link">
                          View details <ChevronRight aria-hidden="true" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="schedule-empty">
                  <strong>No events scheduled</strong>
                  <p>Add a meeting or deadline for this day.</p>
                  <Button className="outline small" onClick={openAdd}>
                    <Plus /> Add event
                  </Button>
                </div>
              )}
            </aside>
          </div>
        )}
      </Card>
      <dialog
        ref={dialog}
        className="modal-card calendar-modal schedule-dialog"
        aria-labelledby={`${id}-dialog-title`}
        onCancel={(event) => {
          event.preventDefault();
          closeModal();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const rect = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < rect.left ||
              event.clientX > rect.right ||
              event.clientY < rect.top ||
              event.clientY > rect.bottom
            )
              closeModal();
          }
        }}
      >
        <div className="modal-head">
          <div>
            <h2 id={`${id}-dialog-title`}>
              {form
                ? form.id
                  ? "Edit event"
                  : "Add event"
                : confirmDelete
                  ? "Delete event?"
                  : "Event details"}
            </h2>
            <p>
              {form
                ? "Schedule a meeting or deadline and choose a reminder."
                : "Review this event and its reminder."}
            </p>
          </div>
          <Button
            type="button"
            className="icon-button"
            aria-label="Close event dialog"
            disabled={busy}
            onClick={closeModal}
          >
            <X />
          </Button>
        </div>
        {form ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveEvent();
            }}
          >
            <fieldset disabled={busy} className="schedule-fields">
              <div className="form-grid">
                <label className="calendar-title-field">
                  Title
                  <input
                    ref={titleInput}
                    required
                    value={form.title}
                    onChange={(event) =>
                      setForm({ ...form, title: event.target.value })
                    }
                    placeholder="e.g. Quarterly planning"
                  />
                </label>
                <label>
                  Type
                  <select
                    value={form.kind}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        kind: event.target.value as CalendarEvent["kind"],
                      })
                    }
                  >
                    <option value="meeting">Meeting</option>
                    <option value="deadline">Deadline</option>
                  </select>
                </label>
                <label>
                  Date and time
                  <input
                    required
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(event) =>
                      setForm({ ...form, startsAt: event.target.value })
                    }
                  />
                </label>
                <label>
                  Remind me
                  <select
                    value={form.reminder}
                    onChange={(event) =>
                      setForm({ ...form, reminder: event.target.value })
                    }
                  >
                    {!["none", "0", "15", "60", "1440"].includes(
                      form.reminder,
                    ) && (
                      <option value={form.reminder}>
                        {form.reminder} minutes before
                      </option>
                    )}
                    <option value="none">No reminder</option>
                    <option value="0">At event time</option>
                    <option value="15">15 minutes before</option>
                    <option value="60">1 hour before</option>
                    <option value="1440">1 day before</option>
                  </select>
                </label>
                <label className="calendar-title-field">
                  Notes
                  <textarea
                    value={form.notes}
                    onChange={(event) =>
                      setForm({ ...form, notes: event.target.value })
                    }
                    placeholder="Optional details"
                  />
                </label>
              </div>
            </fieldset>
            <p className="schedule-help">
              Times use {timeZone.replaceAll("_", " ")}. Reminders appear while
              the app is open.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              <Button
                type="button"
                className="outline"
                disabled={busy}
                onClick={closeModal}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : form.id ? "Save changes" : "Save event"}
              </Button>
            </div>
          </form>
        ) : (
          detail && (
            <>
              <div className="schedule-detail">
                <span className={`schedule-kind ${detail.kind}`}>
                  {detail.kind === "deadline" ? "! Deadline" : "• Meeting"}
                </span>
                <h3>{detail.title}</h3>
                <dl>
                  <div>
                    <dt>When</dt>
                    <dd>
                      {fullDate(new Date(detail.startsAt))}
                      <br />
                      {eventTime(detail.startsAt)} ·{" "}
                      {timeZone.replaceAll("_", " ")}
                    </dd>
                  </div>
                  <div>
                    <dt>Reminder</dt>
                    <dd>
                      {detail.notifyMinutesBefore === null
                        ? "No reminder"
                        : detail.notifyMinutesBefore === 0
                          ? "At event time"
                          : detail.notifyMinutesBefore === 1440
                            ? "1 day before"
                            : `${detail.notifyMinutesBefore} minutes before`}
                    </dd>
                  </div>
                  <div>
                    <dt>Notes</dt>
                    <dd className="schedule-notes">
                      {detail.notes || "No notes added."}
                    </dd>
                  </div>
                </dl>
              </div>
              {confirmDelete && (
                <p className="schedule-delete-warning">
                  Delete this event permanently? This also removes its reminder.
                </p>
              )}
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="form-actions">
                {confirmDelete ? (
                  <>
                    <button
                      ref={keepEventButton}
                      type="button"
                      className="button outline"
                      disabled={busy}
                      onClick={() => {
                        setConfirmDelete(false);
                        setError("");
                      }}
                    >
                      Keep event
                    </button>
                    <Button
                      type="button"
                      className="schedule-delete-button"
                      disabled={busy}
                      onClick={() => void removeEvent()}
                    >
                      {busy ? "Deleting…" : "Delete event"}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      className="outline schedule-delete-button"
                      onClick={() => setConfirmDelete(true)}
                    >
                      Delete
                    </Button>
                    <Button type="button" onClick={() => editDetail(detail)}>
                      Edit event
                    </Button>
                  </>
                )}
              </div>
            </>
          )
        )}
      </dialog>
    </>
  );
}
