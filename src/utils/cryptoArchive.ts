import type { AuthSession, UserRole } from '../types/production';

const SESSION_STORAGE_KEY = 'diecut-stats.authSession';
const LOCAL_ARCHIVE_STORAGE_KEY = 'diecut-stats.cachedArchive';

// SHA-256 hashes of the two PIN codes (no plain-text admin PIN in source)
const GUEST_PIN_HASH =
  '22ce80214e28a7831ac944a4d1202595be5a5d538407f09b2c3747a78e9ff67a';
const ADMIN_PIN_HASH =
  'b056d05d3a38ca34e46a3d4b8963a21f133e51135ce38fd221a29fa7b070ee7d';

const PBKDF2_ITERATIONS = 120_000;

interface WrappedKeySlot {
  readonly saltB64: string;
  readonly ivB64: string;
  readonly wrappedKeyB64: string;
}

interface EncryptedArchiveEnvelope {
  readonly version: 1;
  readonly fileName: string;
  readonly createdAt: string;
  readonly dataIvB64: string;
  readonly ciphertextB64: string;
  readonly slots: {
    readonly guest: WrappedKeySlot | null;
    readonly admin: WrappedKeySlot | null;
  };
}

function toStrictBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return window.btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  window.crypto.getRandomValues(bytes);
  return bytes;
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', toStrictBuffer(encoded));
  const hashBytes = new Uint8Array(digest);
  return Array.from(hashBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveWrappingKey(
  pin: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const pinBytes = new TextEncoder().encode(pin);
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    toStrictBuffer(pinBytes),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

async function wrapDataKeyForPin(
  dataKey: CryptoKey,
  pin: string
): Promise<WrappedKeySlot> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const wrappingKey = await deriveWrappingKey(pin, salt);
  const wrapped = await window.crypto.subtle.wrapKey(
    'raw',
    dataKey,
    wrappingKey,
    { name: 'AES-GCM', iv }
  );

  return {
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    wrappedKeyB64: bytesToBase64(new Uint8Array(wrapped)),
  };
}

async function unwrapDataKeyWithPin(
  slot: WrappedKeySlot,
  pin: string
): Promise<CryptoKey> {
  const salt = base64ToBytes(slot.saltB64);
  const iv = base64ToBytes(slot.ivB64);
  const wrappedBytes = base64ToBytes(slot.wrappedKeyB64);
  const wrappingKey = await deriveWrappingKey(pin, salt);

  return window.crypto.subtle.unwrapKey(
    'raw',
    wrappedBytes,
    wrappingKey,
    { name: 'AES-GCM', iv },
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

export async function verifyPin(rawPin: string): Promise<AuthSession | null> {
  const normalized = rawPin.trim();
  if (!normalized) {
    return null;
  }

  const hash = await sha256Hex(normalized);
  if (hash === ADMIN_PIN_HASH) {
    return { role: 'admin', pin: normalized };
  }
  if (hash === GUEST_PIN_HASH) {
    return { role: 'guest', pin: normalized };
  }
  return null;
}

export function loadSessionFromStorage(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      (parsed.role === 'guest' || parsed.role === 'admin') &&
      typeof parsed.pin === 'string' &&
      parsed.pin.length > 0
    ) {
      return { role: parsed.role, pin: parsed.pin };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function saveSessionToStorage(session: AuthSession): void {
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export async function encryptCsvArchive(
  csvText: string,
  fileName: string,
  adminPin: string | null
): Promise<string> {
  const dataKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const dataIv = randomBytes(12);
  const plainBytes = new TextEncoder().encode(csvText);
  const ciphertext = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: dataIv },
    dataKey,
    toStrictBuffer(plainBytes)
  );

  const guestPin = window.atob('Z3Vlc3QyMQ==');
  const guestSlot = await wrapDataKeyForPin(dataKey, guestPin);
  const adminSlot =
    adminPin !== null ? await wrapDataKeyForPin(dataKey, adminPin) : null;

  const envelope: EncryptedArchiveEnvelope = {
    version: 1,
    fileName,
    createdAt: new Date().toISOString(),
    dataIvB64: bytesToBase64(dataIv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)),
    slots: {
      guest: guestSlot,
      admin: adminSlot,
    },
  };

  return JSON.stringify(envelope);
}

export async function decryptCsvArchive(
  serializedEnvelope: string,
  session: AuthSession
): Promise<{ readonly csvText: string; readonly fileName: string }> {
  const envelope = JSON.parse(serializedEnvelope) as Partial<EncryptedArchiveEnvelope>;
  if (
    envelope.version !== 1 ||
    typeof envelope.fileName !== 'string' ||
    typeof envelope.dataIvB64 !== 'string' ||
    typeof envelope.ciphertextB64 !== 'string' ||
    !envelope.slots
  ) {
    throw new Error('INVALID_ARCHIVE_FORMAT');
  }

  const targetSlot: WrappedKeySlot | null =
    session.role === 'admin'
      ? envelope.slots.admin ?? envelope.slots.guest
      : envelope.slots.guest;

  if (!targetSlot) {
    throw new Error('MISSING_ROLE_KEY_SLOT');
  }

  const dataKey = await unwrapDataKeyWithPin(targetSlot, session.pin);
  const dataIv = base64ToBytes(envelope.dataIvB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: dataIv },
    dataKey,
    ciphertext
  );

  const csvText = new TextDecoder('utf-8').decode(decryptedBuffer);
  return {
    csvText,
    fileName: envelope.fileName,
  };
}

export function loadCachedArchiveFromLocalStorage(): string | null {
  try {
    return window.localStorage.getItem(LOCAL_ARCHIVE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveCachedArchiveToLocalStorage(serializedEnvelope: string): void {
  try {
    window.localStorage.setItem(LOCAL_ARCHIVE_STORAGE_KEY, serializedEnvelope);
  } catch {
    // Ignore quota or storage errors
  }
}

export function clearCachedArchiveFromLocalStorage(): void {
  try {
    window.localStorage.removeItem(LOCAL_ARCHIVE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getRoleFromSession(session: AuthSession | null): UserRole | null {
  return session ? session.role : null;
}