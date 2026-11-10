import { useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarDays,
  Calculator,
  CircleDollarSign,
  Command,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackageSearch,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  Tags,
  Users,
  X,
} from "lucide-react";
import demoLogo from "../assets/demo-logo.svg";
import { Button } from "../components/ui";
import { useAuth, type UserRole } from "../auth";
import { useCalendarEvents, useCustomers, useOrders } from "../hooks/use-data";

type ExchangeRate = {
  date: string;
  value: number;
};

const EXCHANGE_RATE_CACHE_KEY = "bank-of-canada-usd-cad-rate";

function UsExchangeRate() {
  const [rate, setRate] = useState<ExchangeRate | null>(() => {
    try {
      const cached = JSON.parse(
        localStorage.getItem(EXCHANGE_RATE_CACHE_KEY) || "null",
      ) as { fetchedOn?: string; rate?: ExchangeRate } | null;
      return cached?.rate ?? null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(!rate);

  useEffect(() => {
    const getTorontoClock = () => {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Toronto",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(new Date());
      const part = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((item) => item.type === type)?.value ?? "";
      return {
        date: `${part("year")}-${part("month")}-${part("day")}`,
        minutes: Number(part("hour")) * 60 + Number(part("minute")),
      };
    };

    let cachedRate: ExchangeRate | undefined;
    let lastFetchedOn: string | undefined;
    let lastUpdatedOn: string | undefined;
    let nextAttemptAt = 0;
    let requestInFlight = false;
    try {
      const cached = JSON.parse(
        localStorage.getItem(EXCHANGE_RATE_CACHE_KEY) || "null",
      ) as {
        checkedOn?: string;
        fetchedOn?: string;
        rate?: ExchangeRate;
      } | null;
      cachedRate = cached?.rate;
      lastFetchedOn = cached?.checkedOn ?? cached?.fetchedOn;
      // Older clients recorded the attempt date even when Valet still returned
      // the previous day's rate. Trust the marker only when the dates agree.
      lastUpdatedOn =
        lastFetchedOn === cached?.rate?.date ? lastFetchedOn : undefined;
    } catch {
      // A malformed cache should not prevent a fresh request.
    }

    const controller = new AbortController();
    const fetchRate = (checkedOn?: string) => {
      if (requestInFlight) return;
      requestInFlight = true;
      // Valet can publish shortly after 16:30. Back off if the request fails or
      // still returns the previous business day's observation.
      nextAttemptAt = Date.now() + 5 * 60_000;
      void fetch(
        "https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=1",
        { signal: controller.signal },
      )
        .then((response) => {
          if (!response.ok) throw new Error("Exchange-rate request failed");
          return response.json() as Promise<{
            observations?: Array<{ d?: string; FXUSDCAD?: { v?: string } }>;
          }>;
        })
        .then((data) => {
          const observation = data.observations?.[0];
          const value = Number(observation?.FXUSDCAD?.v);
          if (!observation?.d || !Number.isFinite(value)) {
            throw new Error("Exchange-rate response was incomplete");
          }
          const nextRate = { date: observation.d, value };
          setRate(nextRate);
          if (checkedOn) lastFetchedOn = checkedOn;
          if (checkedOn === observation.d) lastUpdatedOn = checkedOn;
          localStorage.setItem(
            EXCHANGE_RATE_CACHE_KEY,
            JSON.stringify({ checkedOn, rate: nextRate }),
          );
        })
        .catch((error: unknown) => {
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            // Keep showing a previously cached rate if the refresh fails.
          }
        })
        .finally(() => {
          requestInFlight = false;
          setLoading(false);
        });
    };

    const checkSchedule = () => {
      const clock = getTorontoClock();
      const afterPublication = clock.minutes >= 16 * 60 + 30;
      if (
        (lastFetchedOn !== clock.date ||
          (afterPublication && lastUpdatedOn !== clock.date)) &&
        Date.now() >= nextAttemptAt
      ) {
        fetchRate(clock.date);
      }
    };

    const clock = getTorontoClock();
    if (!cachedRate) {
      fetchRate(clock.date);
    } else {
      checkSchedule();
    }
    const scheduleTimer = window.setInterval(checkSchedule, 30_000);

    return () => {
      controller.abort();
      window.clearInterval(scheduleTimer);
    };
  }, []);

  const formattedDate = rate
    ? new Date(`${rate.date}T12:00:00`).toLocaleDateString("en-CA", {
        month: "short",
        day: "numeric",
      })
    : "";

  return (
    <div
      className="exchange-rate"
      title={
        rate
          ? `Bank of Canada daily rate for ${rate.date}`
          : "Bank of Canada exchange rate unavailable"
      }
      aria-live="polite"
    >
      <CircleDollarSign />
      <span>
        <small>USD / CAD</small>
        <b>{rate ? rate.value.toFixed(4) : loading ? "Loading…" : "Unavailable"}</b>
      </span>
      {rate && <time dateTime={rate.date}>{formattedDate}</time>}
    </div>
  );
}

const nav = [
  ["Dashboard", "/", LayoutDashboard, ["admin"]],
  ["Calendar", "/calendar", CalendarDays, ["admin", "sales", "warehouse"]],
  ["Customers", "/customers", Users, ["admin", "sales"]],
  ["Orders", "/orders", ShoppingCart, ["admin", "sales"]],
  ["Inventory", "/inventory", Boxes, ["admin", "sales", "warehouse"]],
  ["Products", "/products", PackageSearch, ["admin", "sales"]],
  ["SKU Suggestions", "/sku-generator", Tags, ["admin", "sales"]],
  ["Profitability", "/profitability", BarChart3, ["admin"]],
  ["Quote Calculator", "/quote-calculator", Calculator, ["admin"]],
  ["Order Builder", "/order-builder", ShoppingCart, ["admin"]],
  ["Settings", "/settings", Settings, ["admin", "sales"]],
] as const;

export function AppLayout() {
  const { displayName, role, roleLabel, signOut } = useAuth();
  const { data: customers = [] } = useCustomers();
  const { data: orders = [] } = useOrders();
  const { data: calendarEvents = [] } = useCalendarEvents();
  const [mobile, setMobile] = useState(false),
    [theme, setTheme] = useState(
      () => localStorage.getItem("theme") || "light",
    );
  const [search, setSearch] = useState(""),
    [searchOpen, setSearchOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [dismissedReminderIds, setDismissedReminderIds] = useState<string[]>(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem("dismissed-calendar-reminders") || "[]",
      );
    } catch {
      return [];
    }
  });
  const navigate = useNavigate();
  const initials = displayName
    .split(/\s|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase())
    .join("");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);
  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const dueReminders = calendarEvents.filter((event) => {
    if (event.notifyMinutesBefore === null) return false;
    const start = new Date(event.startsAt).getTime();
    return (
      currentTime >= start - event.notifyMinutesBefore * 60_000 &&
      currentTime <= start + 24 * 60 * 60_000
    );
  });
  const unseenReminders = dueReminders.filter(
    (event) => !dismissedReminderIds.includes(event.id),
  );
  useEffect(() => {
    if (!unseenReminders.length) return;
    const timer = window.setTimeout(() => setRemindersOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [unseenReminders.length]);
  const dismissReminders = () => {
    const next = Array.from(
      new Set([
        ...dismissedReminderIds,
        ...unseenReminders.map((event) => event.id),
      ]),
    );
    sessionStorage.setItem(
      "dismissed-calendar-reminders",
      JSON.stringify(next),
    );
    setDismissedReminderIds(next);
    setRemindersOpen(false);
  };
  const results =
    search.length > 1
      ? customers
          .filter((c) => c.name.toLowerCase().includes(search.toLowerCase()))
          .slice(0, 3)
      : [];
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <div className="brand">
          <img src={demoLogo} alt="Distribution Operations Demo" />
          <button className="mobile-close" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        <nav>
          {nav.filter(([, , , roles]) => (roles as readonly UserRole[]).includes(role)).map(([label, to, Icon]) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === "/" }}
              activeProps={{ className: "active" }}
              onClick={() => setMobile(false)}
            >
              <Icon />
              {label}
              {label === "Orders" && (
                <span className="nav-count">
                  {orders.filter((o) => o.status !== "Paid").length}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="user">
            <span>{initials}</span>
            <div>
              <b title={displayName}>{displayName}</b>
              <small>{roleLabel}</small>
            </div>
            <button className="user-signout" type="button" onClick={() => void signOut()} aria-label="Sign out" title="Sign out">
              <LogOut />
            </button>
          </div>
        </div>
      </aside>
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <div className="main-wrap">
        <header className="topbar">
          <button className="menu" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="global-search">
            <Search />
            <input
              aria-label="Global search"
              placeholder="Search customers, orders, products…"
              value={search}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchOpen(true);
              }}
            />
            <kbd>
              <Command /> K
            </kbd>
            {searchOpen && search.length > 1 && (
              <div className="search-popover">
                {results.length ? (
                  results.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        navigate({
                          to: "/customers/$customerId",
                          params: { customerId: c.id },
                        });
                        setSearch("");
                        setSearchOpen(false);
                      }}
                    >
                      <span>{c.name}</span>
                      <small>{c.location}</small>
                    </button>
                  ))
                ) : (
                  <div className="no-result">No customers found</div>
                )}
              </div>
            )}
          </div>
          <UsExchangeRate />
          <div className="top-actions">
            <Button
              className="icon-button"
              aria-label="Change theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button
              className="icon-button notification"
              aria-label={
                unseenReminders.length
                  ? `Notifications (${unseenReminders.length} unread)`
                  : "Notifications"
              }
              onClick={() => {
                if (unseenReminders.length) setRemindersOpen(true);
              }}
            >
              <Bell />
              {unseenReminders.length > 0 && <i />}
            </Button>
          </div>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
      {remindersOpen && unseenReminders.length > 0 && (
        <div className="modal-backdrop">
          <section
            className="modal-card reminder-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reminder-title"
          >
            <div className="reminder-icon"><Bell /></div>
            <h2 id="reminder-title">Calendar reminder</h2>
            <p>
              You have {unseenReminders.length}{" "}
              {unseenReminders.length === 1 ? "event" : "events"} requiring
              attention.
            </p>
            <div className="reminder-list">
              {unseenReminders.map((event) => (
                <div key={event.id}>
                  <CalendarDays />
                  <span>
                    <b>{event.title}</b>
                    <small>
                      {new Date(event.startsAt).toLocaleString("en-CA", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      · {event.kind}
                    </small>
                  </span>
                </div>
              ))}
            </div>
            <Button onClick={dismissReminders}>Got it</Button>
          </section>
        </div>
      )}
    </div>
  );
}
