import { lazy, ReactNode, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { PageLoader } from '@/components/ui/Feedback';
import { NotFound } from '@/pages/store/NotFound';
import { AdminLayout } from './AdminLayout';
import { ResourcePage } from './ResourcePage';
import { bannerConfig, collectionConfig, discountConfig, groupConfig, shippingConfig, taxConfig, useCategoryConfig } from './resources';

const named = <T extends Record<string, React.ComponentType<any>>>(loader: () => Promise<T>, name: keyof T) =>
  lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType<any> })));

const dashboard = () => import('./Dashboard');
const catalog = () => import('./Catalog');
const sales = () => import('./Sales');
const store = () => import('./StoreAdmin');
const billing = () => import('./Billing');

const Dashboard = named(dashboard, 'Dashboard');
const AccountSettings = named(() => import('./AccountSettings'), 'AccountSettings');
const BulkAdd = named(() => import('./BulkAdd'), 'BulkAdd');
const Scan = named(() => import('./Scan'), 'Scan');
const Labels = named(() => import('./Labels'), 'Labels');
const PrintOrders = named(() => import('./PrintOrders'), 'PrintOrders');
const Developers = named(() => import('./Developers'), 'Developers');
const DesignEditor = named(() => import('./DesignEditor'), 'DesignEditor');
const PaymentSettings = named(() => import('./PaymentSettings'), 'PaymentSettings');
const Team = named(() => import('./Team'), 'Team');
const SetupWizard = named(() => import('./SetupWizard'), 'SetupWizard');
const Services = named(() => import('./Services'), 'Services');
const Reports = named(dashboard, 'Reports');
const Products = named(catalog, 'Products');
const ProductEditor = named(catalog, 'ProductEditor');
const Inventory = named(catalog, 'Inventory');
const Reviews = named(catalog, 'Reviews');
const Orders = named(sales, 'Orders');
const OrderDetail = named(sales, 'OrderDetail');
const Customers = named(sales, 'Customers');
const CustomerDetail = named(sales, 'CustomerDetail');
const Support = named(() => import('./Inbox'), 'Support');
const Settings = named(store, 'Settings');
const EmailTemplates = named(store, 'EmailTemplates');
const AuditLog = named(store, 'AuditLog');
const Notifications = named(store, 'Notifications');
const Billing = named(billing, 'Billing');
const Domain = named(billing, 'Domain');

function Categories() {
  return <ResourcePage config={useCategoryConfig()} />;
}

const s = (node: ReactNode) => <Suspense fallback={<PageLoader />}>{node}</Suspense>;

export function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={s(<Dashboard />)} />
        <Route path="reports" element={s(<Reports />)} />
        <Route path="orders" element={s(<Orders />)} />
        <Route path="orders/print" element={s(<PrintOrders />)} />
        <Route path="orders/:id" element={s(<OrderDetail />)} />
        <Route path="customers" element={s(<Customers />)} />
        <Route path="customers/:id" element={s(<CustomerDetail />)} />
        <Route path="customer-groups" element={<ResourcePage config={groupConfig} />} />
        <Route path="support" element={s(<Support />)} />
        <Route path="support/:id" element={s(<Support />)} />
        <Route path="products" element={s(<Products />)} />
        <Route path="products/bulk" element={s(<BulkAdd />)} />
        <Route path="products/labels" element={s(<Labels />)} />
        <Route path="products/new" element={s(<ProductEditor />)} />
        <Route path="products/:id" element={s(<ProductEditor />)} />
        <Route path="inventory" element={s(<Inventory />)} />
        <Route path="scan" element={s(<Scan />)} />
        <Route path="categories" element={<Categories />} />
        <Route path="collections" element={<ResourcePage config={collectionConfig} />} />
        <Route path="reviews" element={s(<Reviews />)} />
        <Route path="discounts" element={<ResourcePage config={discountConfig} />} />
        <Route path="banners" element={<ResourcePage config={bannerConfig} />} />
        <Route path="shipping" element={<ResourcePage config={shippingConfig} />} />
        <Route path="taxes" element={<ResourcePage config={taxConfig} />} />
        <Route path="settings" element={s(<Settings />)} />
        <Route path="billing" element={s(<Billing />)} />
        <Route path="team" element={s(<Team />)} />
        <Route path="setup" element={s(<SetupWizard />)} />
        <Route path="services" element={s(<Services />)} />
        <Route path="domain" element={s(<Domain />)} />
        <Route path="emails" element={s(<EmailTemplates />)} />
        <Route path="audit" element={s(<AuditLog />)} />
        <Route path="notifications" element={s(<Notifications />)} />
        <Route path="developers" element={s(<Developers />)} />
        <Route path="design" element={s(<DesignEditor />)} />
        <Route path="payments" element={s(<PaymentSettings />)} />
        <Route path="account" element={s(<AccountSettings />)} />
        <Route path="account/:tab" element={s(<AccountSettings />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
