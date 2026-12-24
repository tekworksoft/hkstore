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
}

export const ACCESS_KEY = 'access';
export const ROLES_KEY = 'roles';
export const PLATFORM_KEY = 'platform';

export const Public = () => SetMetadata(ACCESS_KEY, 'public');
export const OptionalAuth = () => SetMetadata(ACCESS_KEY, 'optional');
export const Roles = (...roles: Exclude<Role, 'customer'>[]) => SetMetadata(ROLES_KEY, roles);
export const StaffOnly = () => Roles('staff', 'admin');
export const AdminOnly = () => Roles('admin');
export const SuperAdminOnly = () => SetMetadata(PLATFORM_KEY, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest().user;
});
