import { useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarDays,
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
  Users,
  X,
} from "lucide-react";
import demoLogo from "../assets/demo-logo.svg";
import { Button } from "../components/ui";
import { useAuth, type UserRole } from "../auth";
import { useCalendarEvents, useCustomers, useOrders } from "../hooks/use-data";

const nav = [
  ["Dashboard", "/", LayoutDashboard, ["admin"]],
  ["Calendar", "/calendar", CalendarDays, ["admin", "sales", "warehouse"]],
  ["Customers", "/customers", Users, ["admin", "sales"]],
  ["Orders", "/orders", ShoppingCart, ["admin", "sales"]],
  ["Inventory", "/inventory", Boxes, ["admin", "sales", "warehouse"]],
  ["Products", "/products", PackageSearch, ["admin", "sales"]],
  ["Profitability", "/profitability", BarChart3, ["admin"]],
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
