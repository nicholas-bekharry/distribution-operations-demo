import { useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronDown,
  CircleDollarSign,
  Command,
  LayoutDashboard,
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
import { customers, orders } from "../mock-data";
import { Button } from "../components/ui";

const nav = [
  ["Dashboard", "/", LayoutDashboard],
  ["Customers", "/customers", Users],
  ["Orders", "/orders", ShoppingCart],
  ["Inventory", "/inventory", Boxes],
  ["Products", "/products", PackageSearch],
  ["Profitability", "/profitability", BarChart3],
  ["Settings", "/settings", Settings],
] as const;

export function AppLayout() {
  const [mobile, setMobile] = useState(false),
    [theme, setTheme] = useState(
      () => localStorage.getItem("theme") || "light",
    );
  const [search, setSearch] = useState(""),
    [searchOpen, setSearchOpen] = useState(false);
  const navigate = useNavigate();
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
          <span className="brandmark">
            <CircleDollarSign />
          </span>
          <span>
            Distribution Operations Demo<span className="brand-dot">.</span>
          </span>
          <button className="mobile-close" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        <nav>
          {nav.map(([label, to, Icon]) => (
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
          <div className="sync-mini">
            <span className="status-dot" />
            <div>
              <b>QuickBooks synced</b>
              <small>Today at 9:42 AM</small>
            </div>
          </div>
          <div className="user">
            <span>JW</span>
            <div>
              <b>Joe Ward</b>
              <small>Owner</small>
            </div>
            <ChevronDown />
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
