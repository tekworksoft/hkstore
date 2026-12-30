import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export type Role = 'customer' | 'staff' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  status: 'active' | 'suspended';
  groupId: string | null;
  fullName: string | null;
  platformRole: 'user' | 'super_admin';
  storeRole: 'owner' | 'staff' | null;
  permissions?: string[] | null;
}

export const AREAS = ['orders', 'products', 'customers', 'marketing', 'reports', 'messages'] as const;
export type Area = (typeof AREAS)[number];
export const AREA_KEY = 'area';
export const AREA_LABELS: Record<Area, string> = { orders: 'orders', products: 'products', customers: 'customers', marketing: 'discounts and banners', reports: 'reports', messages: 'messages' };

export const ACCESS_KEY = 'access';
export const ROLES_KEY = 'roles';
export const PLATFORM_KEY = 'platform';

export const Public = () => SetMetadata(ACCESS_KEY, 'public');
export const OptionalAuth = () => SetMetadata(ACCESS_KEY, 'optional');
export const Roles = (...roles: Exclude<Role, 'customer'>[]) => SetMetadata(ROLES_KEY, roles);
export const StaffOnly = () => Roles('staff', 'admin');
export const AdminOnly = () => Roles('admin');
export const InArea = (area: Area) => SetMetadata(AREA_KEY, area);
export const SuperAdminOnly = () => SetMetadata(PLATFORM_KEY, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest().user;
});
