import { isDemoMode } from "./demo/mode";
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { AppLayout } from "./layouts/AppLayout";
import { CalendarPage } from "./pages/calendar";
import { DashboardPage } from "./pages/dashboard";
import { CustomersPage } from "./pages/customers";
import { CustomerDetailPage } from "./pages/customer-detail";
import { OrderDetailPage } from "./pages/order-detail";
import { OrdersPage } from "./pages/orders";
import { AddPurchasePage } from "./pages/add-purchase";
import { InventoryPage } from "./pages/inventory";
import { ProductsPage } from "./pages/products";
import { ProfitabilityPage } from "./pages/profitability";
import { QuoteCalculatorPage } from "./pages/quote-calculator";
import { SettingsPage } from "./pages/settings";
import { OrderBuilderPage } from "./pages/order-builder";
import { SkuGeneratorPage } from "./pages/sku-generator";
import { AuthProvider, homeForRole, useAuth, type UserRole } from "./auth";
import { Navigate } from "@tanstack/react-router";
import { LoginPage } from "./pages/LoginPage";
import { EulaPage, PrivacyPolicyPage } from "./pages/LegalPages";

function RequireRole({
  roles,
  children,
}: {
  roles: UserRole[];
  children: React.ReactNode;
}) {
  const { role } = useAuth();
  return roles.includes(role) ? children : <Navigate to={homeForRole(role)} />;
}
const protectedPage = (roles: UserRole[], Page: React.ComponentType) =>
  function ProtectedPage() {
    return (
      <RequireRole roles={roles}>
        <Page />
      </RequireRole>
    );
  };

const rootRoute = createRootRoute({ component: AppLayout });
const routes = [
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: protectedPage(["admin"], DashboardPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/calendar",
    component: protectedPage(["admin", "sales", "warehouse"], CalendarPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/customers",
    component: protectedPage(["admin", "sales"], CustomersPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/customers/$customerId",
    component: protectedPage(["admin", "sales"], CustomerDetailPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/orders",
    component: protectedPage(["admin", "sales"], OrdersPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/orders/$orderId",
    component: protectedPage(["admin", "sales"], OrderDetailPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/inventory",
    component: protectedPage(["admin", "sales", "warehouse"], InventoryPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/inventory/new",
    component: protectedPage(["admin", "warehouse"], AddPurchasePage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/products",
    validateSearch: (
      search: Record<string, unknown>,
    ): { productId?: string } => ({
      productId:
        typeof search.productId === "string" ? search.productId : undefined,
    }),
    component: protectedPage(["admin", "sales"], ProductsPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/sku-generator",
    component: protectedPage(["admin", "sales"], SkuGeneratorPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/profitability",
    component: protectedPage(["admin"], ProfitabilityPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/quote-calculator",
    component: protectedPage(["admin", "sales"], QuoteCalculatorPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/order-builder",
    component: protectedPage(["admin", "sales"], OrderBuilderPage),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings",
    component: protectedPage(["admin", "sales"], SettingsPage),
  }),
];
const router = createRouter({ routeTree: rootRoute.addChildren(routes) });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

function AuthGate() {
  const { user, loading } = useAuth();
  if (
    window.location.pathname === "/privacy" ||
    window.location.pathname === "/privacy-policy"
  )
    return <PrivacyPolicyPage />;
  if (window.location.pathname === "/eula") return <EulaPage />;
  if (loading)
    return (
      <div className="auth-loading" role="status">
        <img
          className="loading-logo"
          src="/favicon.svg"
          alt=""
          aria-hidden="true"
        />
        Loading…
      </div>
    );
  return isDemoMode || user ? <RouterProvider router={router} /> : <LoginPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
