import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { DatabaseService } from '../database/database.service';
import { ACCESS_KEY, AuthUser, Role, ROLES_KEY } from './auth.decorators';
import { TokenVerifier } from './token-verifier.service';

const CACHE_TTL_MS = 30_000;

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly cache = new Map<string, { user: AuthUser; expires: number }>();

  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: TokenVerifier,
    private readonly db: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    const access = this.reflector.getAllAndOverride<'public' | 'optional' | undefined>(ACCESS_KEY, targets);
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.extractToken(req);

    if (!token) {
      if (access === 'public' || access === 'optional') return true;
      throw new UnauthorizedException('Please sign in to continue.');
    }

    try {
      req.user = await this.resolveUser(token);
    } catch (error) {
      if (access === 'public') return true;
      throw error;
    }

    if (req.user.status !== 'active') throw new ForbiddenException('This account has been suspended. Please contact support.');
    if (roles?.length && !roles.includes(req.user.role)) throw new ForbiddenException('You do not have permission to perform this action.');
    return true;
  }

  invalidate(userId: string) {
    for (const [key, entry] of this.cache) if (entry.user.id === userId) this.cache.delete(key);
  }

  private extractToken(req: Request) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    return token.length > 20 ? token : null;
  }

  private async resolveUser(token: string): Promise<AuthUser> {
    const cached = this.cache.get(token);
    if (cached && cached.expires > Date.now()) return cached.user;

    const claims = await this.verifier.verify(token);
    const row = await this.db.maybeOne<AuthUser>(
      `insert into profiles (id, email) values ($1, $2)
       on conflict (id) do update set email = coalesce(excluded.email, profiles.email)
       returning id, email, role, status, group_id as "groupId", full_name as "fullName"`,
      [claims.sub, claims.email ?? `${claims.sub}@users.invalid`],
    );
    if (!row) throw new UnauthorizedException();

    if (this.cache.size > 5000) this.cache.clear();
    const exp = typeof claims.exp === 'number' ? claims.exp * 1000 : Date.now() + CACHE_TTL_MS;
    this.cache.set(token, { user: row, expires: Math.min(Date.now() + CACHE_TTL_MS, exp) });
    return row;
  }
}
