const STORAGE_KEY = 'gsoc_byok_session_v1';
const META_KEY = 'gsoc_byok_meta_v1';

export interface ByokSettings {
  provider: string;
  model: string;
  apiKey: string;
}

let sessionAesKey: CryptoKey | null = null;

async function getOrCreateAesKey(): Promise<CryptoKey> {
  if (sessionAesKey) return sessionAesKey;
  sessionAesKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  return sessionAesKey;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function saveEncryptedSession(settings: ByokSettings): Promise<void> {
  const key = await getOrCreateAesKey();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(settings.apiKey.trim());
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(encrypted)),
    })
  );
  sessionStorage.setItem(
    META_KEY,
    JSON.stringify({
      provider: settings.provider,
      model: settings.model,
    })
  );
}

export async function loadEncryptedSession(): Promise<ByokSettings | null> {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  const metaRaw = sessionStorage.getItem(META_KEY);
  if (!raw || !metaRaw || !sessionAesKey) return null;

  try {
    const { iv, ciphertext } = JSON.parse(raw) as { iv: string; ciphertext: string };
    const { provider, model } = JSON.parse(metaRaw) as { provider: string; model: string };
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(iv) as BufferSource },
      sessionAesKey,
      fromBase64(ciphertext) as BufferSource
    );
    return {
      provider,
      model,
      apiKey: new TextDecoder().decode(decrypted),
    };
  } catch {
    return null;
  }
}

export function loadSavedMeta(): { provider: string; model: string } | null {
  const raw = sessionStorage.getItem(META_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { provider: string; model: string };
  } catch {
    return null;
  }
}

export function clearSessionKey(): void {
  sessionAesKey = null;
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(META_KEY);
}
