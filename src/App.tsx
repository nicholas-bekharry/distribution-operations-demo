import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { AppLayout } from './layouts/AppLayout'
import { DashboardPage, CustomersPage, CustomerDetailPage, OrderDetailPage, OrdersPage } from './pages/core'
import { AddPurchasePage, InventoryPage, ProductsPage, ProfitabilityPage, SettingsPage } from './pages/operations'

const rootRoute = createRootRoute({ component: AppLayout })
const routes = [
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: DashboardPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/customers', component: CustomersPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/customers/$customerId', component: CustomerDetailPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/orders', component: OrdersPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/orders/$orderId', component: OrderDetailPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/inventory', component: InventoryPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/inventory/new', component: AddPurchasePage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/products', component: ProductsPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/profitability', component: ProfitabilityPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: SettingsPage }),
]
const router = createRouter({ routeTree: rootRoute.addChildren(routes) })
declare module '@tanstack/react-router' { interface Register { router: typeof router } }
export default function App() { return <RouterProvider router={router}/> }
