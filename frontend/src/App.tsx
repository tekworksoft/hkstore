import { lazy, ReactNode, Suspense, useEffect } from 'react';
import { RouteError } from '@/components/RouteError';
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router';
import { activeStore, dashboardUrl, isPlatform, STORE_BASE } from '@/lib/tenant';
import { PlatformTheme } from '@/providers/PlatformBrand';
import { useStore } from '@/providers/StoreProvider';
import { StoreLayout } from '@/components/store/StoreLayout';
import { PageLoader } from '@/components/ui/Feedback';
import Home from '@/pages/store/Home';
import Shop from '@/pages/store/Shop';
import { NotFound } from '@/pages/store/NotFound';

const page = <T extends Record<string, any>>(loader: () => Promise<T>, name: keyof T) =>
  lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType<any> })));

const Product = lazy(() => import('@/pages/store/Product'));
const Cart = lazy(() => import('@/pages/store/Cart'));
const Checkout = lazy(() => import('@/pages/store/Checkout'));
const content = () => import('@/pages/store/Content');
const orders = () => import('@/pages/store/OrderStatus');
const auth = () => import('@/pages/auth/AuthPages');
const account = () => import('@/pages/account/Account');
const admin = () => import('@/pages/admin/routes');

const About = page(content, 'About');
const Faq = page(content, 'Faq');
const Policy = page(content, 'Policy');
const Contact = page(content, 'Contact');
const CheckoutComplete = page(orders, 'CheckoutComplete');
const OrderByToken = page(orders, 'OrderByToken');
const TrackOrder = page(orders, 'TrackOrder');
const Login = page(auth, 'Login');
const Register = page(auth, 'Register');
const ForgotPassword = page(auth, 'ForgotPassword');
const ResetPassword = page(auth, 'ResetPassword');
const ConfirmEmail = page(auth, 'ConfirmEmail');
const AccountLayout = page(account, 'AccountLayout');
const AccountOverview = page(account, 'AccountOverview');
const AccountOrders = page(account, 'AccountOrders');
const AccountOrderDetail = page(account, 'AccountOrderDetail');
const AccountAddresses = page(account, 'AccountAddresses');
const AccountWishlist = page(account, 'AccountWishlist');
const AccountNotifications = page(account, 'AccountNotifications');
const AccountSupport = page(account, 'AccountSupport');
const AdminApp = page(admin, 'AdminApp');
const platformSite = () => import('@/pages/platform/PlatformSite');
const PlatformLayout = page(platformSite, 'PlatformLayout');
const Landing = page(platformSite, 'Landing');
const StartStore = page(platformSite, 'StartStore');
const MyStores = page(platformSite, 'MyStores');
const LegalPage = page(platformSite, 'LegalPage');
const PricingPage = page(platformSite, 'PricingPage');
const SuperAdminApp = page(() => import('@/pages/platform/SuperAdmin'), 'SuperAdminApp');

const s = (node: ReactNode) => <Suspense fallback={<PageLoader />}>{node}</Suspense>;

function DashboardEntry() {
  const params = useParams();
  const slug = params.slug!.toLowerCase();
  activeStore.set(slug);
  return <Navigate to={`/admin${params['*'] ? `/${params['*']}` : ''}`} replace />;
}

function ToDashboard() {
  const { store } = useStore();
  const rest = useParams()['*'];
  useEffect(() => {
    if (store) window.location.replace(dashboardUrl(store.slug, rest ?? ''));
  }, [store, rest]);
  return <PageLoader />;
}

const authRoutes = [
  { path: 'login', element: s(<Login />) },
  { path: 'register', element: s(<Register />) },
  { path: 'forgot-password', element: s(<ForgotPassword />) },
  { path: 'reset-password', element: s(<ResetPassword />) },
  { path: 'auth/confirm', element: s(<ConfirmEmail />) },
  { path: 'signup', element: <Navigate to="/register" replace /> },
  { path: 'signin', element: <Navigate to="/login" replace /> },
];

const platformRouter = () => createBrowserRouter([
  {
    path: '/',
    element: s(<PlatformLayout />),
    errorElement: <RouteError />,
    children: [
      { index: true, element: s(<Landing />) },
      { path: 'start', element: s(<StartStore />) },
      { path: 'pricing', element: s(<PricingPage />) },
      { path: 'stores', element: s(<MyStores />) },
      { path: 'terms', element: s(<LegalPage kind="terms" />) },
      { path: 'privacy', element: s(<LegalPage kind="privacy" />) },
      ...authRoutes,
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/dashboard/:slug/*', element: <DashboardEntry />, errorElement: <RouteError /> },
  { path: '/admin/*', element: s(<AdminApp />), errorElement: <RouteError /> },
  { path: '/platform/*', element: s(<SuperAdminApp />), errorElement: <RouteError /> },
]);

const storeRouter = () => createBrowserRouter([
  {
    path: '/',
    element: <StoreLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Home /> },
      { path: 'shop', element: <Shop mode="all" /> },
      { path: 'search', element: <Shop mode="search" /> },
      { path: 'category/:category', element: <Shop mode="category" /> },
      { path: 'collection/:collection', element: <Shop mode="collection" /> },
      { path: 'products/:slug', element: s(<Product />) },
      { path: 'cart', element: s(<Cart />) },
      { path: 'checkout', element: s(<Checkout />) },
      { path: 'checkout/complete', element: s(<CheckoutComplete />) },
      { path: 'orders/:token', element: s(<OrderByToken />) },
      { path: 'track', element: s(<TrackOrder />) },
      { path: 'about', element: s(<About />) },
      { path: 'faq', element: s(<Faq />) },
      { path: 'contact', element: s(<Contact />) },
      { path: 'policies/:slug', element: s(<Policy />) },
      ...authRoutes,
      {
        path: 'account',
        element: s(<AccountLayout />),
        children: [
          { index: true, element: s(<AccountOverview />) },
          { path: 'orders', element: s(<AccountOrders />) },
          { path: 'orders/:id', element: s(<AccountOrderDetail />) },
          { path: 'addresses', element: s(<AccountAddresses />) },
          { path: 'wishlist', element: s(<AccountWishlist />) },
          { path: 'notifications', element: s(<AccountNotifications />) },
          { path: 'support', element: s(<AccountSupport />) },
        ],
      },
      { path: 'wishlist', element: <Navigate to="/account/wishlist" replace /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/admin/*', element: <ToDashboard /> },
], STORE_BASE ? { basename: STORE_BASE } : undefined);

const router = isPlatform ? platformRouter() : storeRouter();

export function App() {
  return (
    <>
      {isPlatform && <PlatformTheme />}
      <RouterProvider router={router} />
    </>
  );
}
