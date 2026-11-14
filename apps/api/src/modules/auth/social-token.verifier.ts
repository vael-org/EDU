import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { AuthProvider } from '@prisma/client';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { ErrorCode } from '@edu/shared';
import { AppException } from '../../common/app-exception';
import { sha256 } from '../../common/utils/crypto';
import { ENV, type Env } from '../../config/env';

export interface SocialClaims {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

/** Verifies Google / Apple ID tokens locally against the providers' published signing keys. */
@Injectable()
export class SocialTokenVerifier {
  private readonly googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  private readonly appleKeys = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

  constructor(@Inject(ENV) private readonly env: Env) {}

  async verify(provider: AuthProvider, idToken: string, nonce?: string): Promise<SocialClaims> {
    const cfg =
      provider === 'GOOGLE'
        ? { keys: this.googleKeys, issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: this.env.GOOGLE_CLIENT_IDS }
        : { keys: this.appleKeys, issuer: 'https://appleid.apple.com', audience: this.env.APPLE_CLIENT_IDS };

    if (cfg.audience.length === 0) throw this.invalid(`${provider} sign-in is not configured`);

    let payload: JWTPayload & Record<string, unknown>;
    try {
      ({ payload } = await jwtVerify(idToken, cfg.keys, { issuer: cfg.issuer, audience: cfg.audience }));
    } catch {
      throw this.invalid();
    }
    if (!payload.sub) throw this.invalid();

    if (nonce !== undefined) {
      // Apple stores the SHA-256 of the nonce when the client hashes it; accept both forms.
      if (payload.nonce !== nonce && payload.nonce !== sha256(nonce)) throw this.invalid();
    }

    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    return {
      sub: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
      emailVerified,
      name: typeof payload.name === 'string' ? payload.name : null,
    };
  }

  private invalid(message = 'Invalid identity token') {
    return new AppException(ErrorCode.SOCIAL_TOKEN_INVALID, HttpStatus.UNAUTHORIZED, message);
  }
}
