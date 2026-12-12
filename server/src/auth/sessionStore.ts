export interface SessionRevocationStore {
  isRevoked(tokenHash: string): Promise<boolean>;
  revoke(tokenHash: string, expiresAt: string): Promise<void>;
}
