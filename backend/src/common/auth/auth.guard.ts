import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { DatabaseService } from '../database/database.service';
import { OPEN_STORE_KEY, StoreContext, StoreResolver } from '../store/store-context';
import { ACCESS_KEY, Area, AREA_KEY, AREA_LABELS, AuthUser, PLATFORM_KEY, Role, ROLES_KEY } from './auth.decorators';
import { TokenVerifier } from './token-verifier.service';

const CACHE_TTL_MS = 30_000;

interface Identity {
  id: string;
  email: string;
  status: 'active' | 'suspended';
  fullName: string | null;
  platformRole: 'user' | 'super_admin';
}

type GuardedRequest = Request & { user?: AuthUser; store?: StoreContext };

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);
  private readonly identities = new Map<string, { identity: Identity; expires: number }>();
  private readonly memberships = new Map<string, { value: Pick<AuthUser, 'storeRole' | 'groupId' | 'status'>; expires: number }>();

  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: TokenVerifier,
    private readonly db: DatabaseService,
    private readonly stores: StoreResolver,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    const access = this.reflector.getAllAndOverride<'public' | 'optional' | undefined>(ACCESS_KEY, targets);
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    const platformOnly = this.reflector.getAllAndOverride<boolean | undefined>(PLATFORM_KEY, targets);
    const requiresOpen = this.reflector.getAllAndOverride<boolean | undefined>(OPEN_STORE_KEY, targets);
    const area = this.reflector.getAllAndOverride<Area | undefined>(AREA_KEY, targets);
    const req = context.switchToHttp().getRequest<GuardedRequest>();

    req.store = (await this.stores.fromRequest(req)) ?? undefined;
    const token = this.extractToken(req);

    if (token) {
      try {
        req.user = await this.resolveUser(token, req.store);
      } catch (error) {
        if (access !== 'public') throw error;
      }
    } else if (access !== 'public' && access !== 'optional') {
      throw new UnauthorizedException('Please sign in to continue.');
    }

    const user = req.user;
    if (user && user.status !== 'active' && access !== 'public') throw new ForbiddenException('This account has been suspended. Please contact support.');
    if (platformOnly && user?.platformRole !== 'super_admin') throw new ForbiddenException('Only platform administrators can do this.');
    if (roles?.length) {
      if (!req.store) throw new BadRequestException('Choose a store first.');
      if (!user || !roles.includes(user.role)) throw new ForbiddenException('You do not have permission to perform this action.');
      if (area && user.role === 'staff' && user.permissions && !user.permissions.includes(area)) {
        throw new ForbiddenException(`The store owner has not given you access to ${AREA_LABELS[area]}.`);
      }
    }
    if (requiresOpen && req.store && req.store.status !== 'active' && !(user && (user.role === 'admin' || user.role === 'staff'))) {
      throw new HttpException({ statusCode: 423, error: 'StoreClosed', message: 'This store is not open yet.', details: { status: req.store.status, name: req.store.name } }, 423 as HttpStatus);
    }
    return true;
  }

  invalidate(userId: string) {
    for (const [key, entry] of this.identities) if (entry.identity.id === userId) this.identities.delete(key);
    for (const key of this.memberships.keys()) if (key.endsWith(`:${userId}`)) this.memberships.delete(key);
  }

  private extractToken(req: Request) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    return token.length > 20 ? token : null;
  }

  private async resolveUser(token: string, store?: StoreContext): Promise<AuthUser> {
    const identity = await this.identity(token);
    const membership = store ? await this.membership(store.id, identity.id) : { storeRole: null, groupId: null, status: 'active' as const, permissions: null };
    const superAdmin = identity.platformRole === 'super_admin';
    const role: Role = superAdmin || membership.storeRole === 'owner' ? 'admin' : membership.storeRole === 'staff' ? 'staff' : 'customer';
    const status = identity.status === 'active' && (membership.status === 'active' || role !== 'customer') ? 'active' : 'suspended';
    return { ...identity, ...membership, role, status };
  }

  private async identity(token: string): Promise<Identity> {
    const cached = this.identities.get(token);
    if (cached && cached.expires > Date.now()) return cached.identity;
    const claims = await this.verifier.verify(token);
    if (claims.aal !== 'aal2' && (await this.needsSecondStep(claims.sub))) {
      throw new UnauthorizedException('Enter the 6-digit code from your authenticator app to finish signing in.');
    }
    const row = await this.db.maybeOne<Identity>(
      `insert into profiles (id, email) values ($1, $2)
       on conflict (id) do update set email = coalesce(excluded.email, profiles.email)
       returning id, email::text, status, full_name as "fullName", platform_role as "platformRole"`,
      [claims.sub, claims.email ?? `${claims.sub}@users.invalid`],
    );
    if (!row) throw new UnauthorizedException();
    if (this.identities.size > 5000) this.identities.clear();
    const exp = typeof claims.exp === 'number' ? claims.exp * 1000 : Date.now() + CACHE_TTL_MS;
    this.identities.set(token, { identity: row, expires: Math.min(Date.now() + CACHE_TTL_MS, exp) });
    return row;
  }

  private readonly secondStep = new Map<string, { value: boolean; expires: number }>();
  private secondStepUnavailable = false;

  private async needsSecondStep(userId: string) {
    if (this.secondStepUnavailable) return false;
    const cached = this.secondStep.get(userId);
    if (cached && cached.expires > Date.now()) return cached.value;
    try {
      const row = await this.db.one<{ required: boolean }>(
        `select exists (select 1 from auth.mfa_factors where user_id = $1 and status::text = 'verified') as required`,
        [userId],
      );
      if (this.secondStep.size > 5000) this.secondStep.clear();
      this.secondStep.set(userId, { value: row.required, expires: Date.now() + CACHE_TTL_MS });
      return row.required;
    } catch (error) {
      this.secondStepUnavailable = true;
      this.logger.warn(`Two-step sign-in cannot be checked on the server: ${(error as Error).message}`);
      return false;
    }
  }

  private async membership(storeId: string, userId: string) {
    const key = `${storeId}:${userId}`;
    const cached = this.memberships.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    const row = await this.db.one<{ storeRole: 'owner' | 'staff' | null; groupId: string | null; status: 'active' | 'suspended'; permissions: string[] | null }>(
      `with customer as (
         insert into store_customers (store_id, user_id) values ($1, $2)
         on conflict (store_id, user_id) do update set store_id = excluded.store_id
         returning group_id, status
       )
       select (select role from store_members where store_id = $1 and user_id = $2) as "storeRole",
         (select permissions from store_members where store_id = $1 and user_id = $2) as permissions,
         (select group_id from customer) as "groupId", (select status from customer) as status`,
      [storeId, userId],
    );
    if (this.memberships.size > 5000) this.memberships.clear();
    this.memberships.set(key, { value: row, expires: Date.now() + CACHE_TTL_MS });
    return row;
  }
}
