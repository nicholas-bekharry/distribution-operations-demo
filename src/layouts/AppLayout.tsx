import { useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  Boxes,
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
import { useCustomers, useOrders } from "../hooks/use-data";

const nav = [
  ["Dashboard", "/", LayoutDashboard, ["admin"]],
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
  const [mobile, setMobile] = useState(false),
    [theme, setTheme] = useState(
      () => localStorage.getItem("theme") || "light",
    );
  const [search, setSearch] = useState(""),
    [searchOpen, setSearchOpen] = useState(false);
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
          {role === "admin" && <div className="sync-mini">
            <span className="status-dot" />
            <div>
              <b>QuickBooks synced</b>
              <small>Today at 9:42 AM</small>
            </div>
          </div>}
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
              aria-label="Notifications"
            >
              <Bell />
              <i />
            </Button>
          </div>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
