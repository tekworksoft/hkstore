import { lazy, ReactNode, Suspense } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { StoreLayout } from '@/components/store/StoreLayout';
import { PageLoader } from '@/components/ui/Feedback';
import Home from '@/pages/store/Home';
import Shop from '@/pages/store/Shop';
import { NotFound } from '@/pages/store/NotFound';

const page = <T extends Record<string, React.ComponentType<any>>>(loader: () => Promise<T>, name: keyof T) =>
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
const AccountLayout = page(account, 'AccountLayout');
const AccountOverview = page(account, 'AccountOverview');
const AccountOrders = page(account, 'AccountOrders');
const AccountOrderDetail = page(account, 'AccountOrderDetail');
const AccountAddresses = page(account, 'AccountAddresses');
const AccountWishlist = page(account, 'AccountWishlist');
const AccountNotifications = page(account, 'AccountNotifications');
const AccountSupport = page(account, 'AccountSupport');
const AdminApp = page(admin, 'AdminApp');

const s = (node: ReactNode) => <Suspense fallback={<PageLoader />}>{node}</Suspense>;

const router = createBrowserRouter([
  {
    path: '/',
    element: <StoreLayout />,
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
      { path: 'login', element: s(<Login />) },
      { path: 'register', element: s(<Register />) },
      { path: 'forgot-password', element: s(<ForgotPassword />) },
      { path: 'reset-password', element: s(<ResetPassword />) },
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
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/admin/*', element: s(<AdminApp />) },
]);

export function App() {
  return <RouterProvider router={router} />;
}
