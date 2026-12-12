import { createDecipheriv, pbkdf2Sync } from 'node:crypto';

interface LegacyKeySlot {
  readonly saltB64: string;
  readonly ivB64: string;
  readonly wrappedKeyB64: string;
}

interface LegacyArchiveV1 {
  readonly version: 1;
  readonly fileName: string;
  readonly createdAt: string;
  readonly dataIvB64: string;
  readonly ciphertextB64: string;
  readonly slots: {
    readonly guest: LegacyKeySlot | null;
    readonly admin: LegacyKeySlot | null;
  };
}

const PBKDF2_ITERATIONS = 120_000;
const GCM_TAG_BYTES = 16;
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;

function decodeBase64(value: unknown, exactLength?: number): Buffer | null {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) {
    return null;
  }
  const decoded = Buffer.from(value, 'base64');
  if (decoded.toString('base64') !== value || (exactLength !== undefined && decoded.length !== exactLength)) {
    return null;
  }
  return decoded;
}

function isKeySlot(value: unknown): value is LegacyKeySlot {
  if (typeof value !== 'object' || value === null) return false;
  const slot = value as Record<string, unknown>;
  return decodeBase64(slot.saltB64, 16) !== null &&
    decodeBase64(slot.ivB64, 12) !== null &&
    decodeBase64(slot.wrappedKeyB64, 48) !== null;
}

function isArchive(value: unknown): value is LegacyArchiveV1 {
  if (typeof value !== 'object' || value === null) return false;
  const archive = value as Record<string, unknown>;
  if (
    archive.version !== 1 ||
    typeof archive.fileName !== 'string' ||
    archive.fileName.trim().length === 0 ||
    archive.fileName.length > 255 ||
    typeof archive.createdAt !== 'string' ||
    typeof archive.slots !== 'object' || archive.slots === null
  ) {
    return false;
  }
  const slots = archive.slots as Record<string, unknown>;
  const guestValid = slots.guest === null || isKeySlot(slots.guest);
  const adminValid = slots.admin === null || isKeySlot(slots.admin);
  return guestValid && adminValid && (slots.guest !== null || slots.admin !== null) &&
    decodeBase64(archive.dataIvB64, 12) !== null &&
    (decodeBase64(archive.ciphertextB64)?.length ?? 0) > GCM_TAG_BYTES;
}

function decryptGcm(key: Buffer, iv: Buffer, encrypted: Buffer): Buffer {
  if (encrypted.length <= GCM_TAG_BYTES) throw new Error('DECRYPTION_FAILED');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(encrypted.subarray(encrypted.length - GCM_TAG_BYTES));
  return Buffer.concat([
    decipher.update(encrypted.subarray(0, encrypted.length - GCM_TAG_BYTES)),
    decipher.final(),
  ]);
}

function unwrapDataKey(slot: LegacyKeySlot, pin: string): Buffer {
  const salt = decodeBase64(slot.saltB64, 16)!;
  const iv = decodeBase64(slot.ivB64, 12)!;
  const wrapped = decodeBase64(slot.wrappedKeyB64, 48)!;
  const wrappingKey = pbkdf2Sync(pin, salt, PBKDF2_ITERATIONS, 32, 'sha256');
  return decryptGcm(wrappingKey, iv, wrapped);
}

export async function readLegacyArchive(
  serialized: string,
  pin: string
): Promise<{ csvText: string; fileName: string }> {
  if (Buffer.byteLength(serialized, 'utf8') > MAX_ARCHIVE_BYTES) {
    throw new Error('ARCHIVE_TOO_LARGE');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    throw new Error('INVALID_ARCHIVE_FORMAT');
  }

  if (typeof parsed === 'object' && parsed !== null && 'version' in parsed && parsed.version !== 1) {
    throw new Error('UNSUPPORTED_ARCHIVE_VERSION');
  }
  if (!isArchive(parsed)) {
    throw new Error('INVALID_ARCHIVE_FORMAT');
  }

  const archive = parsed;
  const dataIv = decodeBase64(archive.dataIvB64, 12)!;
  const encryptedCsv = decodeBase64(archive.ciphertextB64)!;
  const slots = [archive.slots.admin, archive.slots.guest].filter((slot): slot is LegacyKeySlot => slot !== null);
  for (const slot of slots) {
    try {
      const dataKey = unwrapDataKey(slot, pin.trim());
      if (dataKey.length !== 32) continue;
      const clearText = decryptGcm(dataKey, dataIv, encryptedCsv);
      const csvText = new TextDecoder('utf-8', { fatal: true }).decode(clearText);
      return { csvText, fileName: archive.fileName };
    } catch {
      // Try the other v1 PIN slot before returning the same generic failure.
    }
  }
  throw new Error('DECRYPTION_FAILED');
}
