import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, decodeProtectedHeader, JWTPayload, jwtVerify } from 'jose';
import { AppConfig } from '../../config/app-config';

@Injectable()
export class TokenVerifier {
  private readonly jwks?: ReturnType<typeof createRemoteJWKSet>;
  private readonly secret?: Uint8Array;
  private readonly issuer?: string;

  constructor(config: AppConfig) {
    const { SUPABASE_URL, SUPABASE_JWT_SECRET } = config.env;
    if (SUPABASE_URL) {
      this.issuer = `${SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;
      this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`), { cooldownDuration: 60_000, cacheMaxAge: 600_000 });
    }
    if (SUPABASE_JWT_SECRET) this.secret = new TextEncoder().encode(SUPABASE_JWT_SECRET);
  }

  async verify(token: string): Promise<JWTPayload & { sub: string; email?: string }> {
    try {
      const { alg } = decodeProtectedHeader(token);
      const options = { audience: 'authenticated', issuer: this.issuer };
      const key = alg === 'HS256' ? this.secret : this.jwks;
      if (!key) throw new Error(`No verification key configured for ${alg}`);
      const { payload } = typeof key === 'function' ? await jwtVerify(token, key, options) : await jwtVerify(token, key, options);
      if (!payload.sub) throw new Error('Missing subject');
      return payload as JWTPayload & { sub: string; email?: string };
    } catch {
      throw new UnauthorizedException('Your session is invalid or has expired. Please sign in again.');
    }
  }
}
