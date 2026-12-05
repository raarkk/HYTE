// Raarkk Session, Username/Password, and WebAuthn Passkey Auth Helpers
import {
  AlbumSummary,
  AppFontId,
  ArtistSearchHit,
  ConnectedDeviceInfo,
  LyricProviderConfig,
  LyricsFormat,
  Playlist,
  RaarkkUser,
  RecentSearchItem,
  SearchResponsePayload,
  Track,
} from '../types/music';

export interface CloudLastSearchSnapshot {
  query: string;
  source: string;
  results: Track[];
  lyricMatches: Track[];
  artists: ArtistSearchHit[];
  albums: AlbumSummary[];
  playlists: SearchResponsePayload['playlists'];
}

export interface CloudUserProfilePayload {
  appThemeId?: string;
  appFontId?: AppFontId;
  darkMode?: boolean;
  adaptiveAlbumColor?: boolean;
  autoSongEffects?: boolean;
  showTranslatedLyrics?: boolean;
  showRomanizedLyrics?: boolean;
  lyricsFormat?: LyricsFormat;
  performanceMode?: boolean;
  autoplaySimilar?: boolean;
  preferredCountry?: string;
  lyricLatencyOffset?: number;
  batteryMode?: string;
  devicePairingCode?: string;
  handle?: string;
  avatarUrl?: string;
  currentTrackId?: string;
  currentTrackMeta?: Track;
  queueOrder?: string[];
  queueTracksMeta?: Track[];
  playbackPosition?: number;
  isPlaying?: boolean;
  shuffle?: boolean;
  repeat?: 'off' | 'all' | 'one';
  originDeviceId?: string;
  customProviderNames?: string[];
  providers?: LyricProviderConfig[];
  trackProviderOverrides?: Record<string, Record<string, boolean>>;
  likedTrackIds?: string[];
  dislikedTrackIds?: string[];
  followedArtistIds?: string[];
  playlists?: Playlist[];
  playHistory?: Track[];
  recentSearches?: RecentSearchItem[];
  lastSearch?: CloudLastSearchSnapshot;
  updatedAtMs?: number;
  customLyrics?: Record<
    string,
    {
      format: string;
      providerId: string;
      offsetSeconds: number;
      lines: Array<{ id: string; time: number; text: string }>;
    }
  >;
}

const RAARKK_SESSION_STORAGE_KEY = 'raarkk_session_token_v1';

let inMemoryRaarkkSessionToken: string | null = (() => {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(RAARKK_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
})();

export function getRaarkkSessionToken(): string | null {
  return inMemoryRaarkkSessionToken;
}

export function setRaarkkSessionToken(token: string | null): void {
  inMemoryRaarkkSessionToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      localStorage.setItem(RAARKK_SESSION_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(RAARKK_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota
  }
}

export function clearAuthTokens(): void {
  setRaarkkSessionToken(null);
}

export function getClientDeviceMeta(): {
  deviceId: string;
  deviceName: string;
  deviceType: 'tv' | 'pc' | 'phone';
} {
  if (typeof window === 'undefined') {
    return { deviceId: 'dev-server', deviceName: 'Raarkk Web', deviceType: 'pc' };
  }
  let deviceId = '';
  try {
    deviceId = sessionStorage.getItem('raarkk_device_instance_id') || '';
    if (!deviceId) {
      deviceId = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('raarkk_device_instance_id', deviceId);
    }
  } catch {
    deviceId = `dev-${Math.random().toString(36).slice(2, 10)}`;
  }

  const ua = navigator.userAgent || '';
  const isTv = /SmartTV|Tizen|Web0S|GoogleTV|Android TV|BRAVIA|AppleTV/i.test(ua);
  const isPhone = !isTv && (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || window.innerWidth < 768);
  const deviceType: 'tv' | 'pc' | 'phone' = isTv ? 'tv' : isPhone ? 'phone' : 'pc';

  let deviceName = 'Raarkk Web Browser';
  if (/iPhone/i.test(ua)) deviceName = 'iPhone';
  else if (/iPad/i.test(ua)) deviceName = 'iPad';
  else if (/Android/i.test(ua)) deviceName = isTv ? 'Android TV' : 'Android Device';
  else if (/Macintosh|Mac OS X/i.test(ua)) deviceName = 'Mac Browser';
  else if (/Windows/i.test(ua)) deviceName = 'Windows PC';
  else if (/Linux/i.test(ua)) deviceName = 'Linux Desktop';

  if (/Edg\//i.test(ua)) deviceName = `${deviceName} (Edge)`;
  else if (/Firefox\//i.test(ua)) deviceName = `${deviceName} (Firefox)`;
  else if (/Chrome\//i.test(ua)) deviceName = `${deviceName} (Chrome)`;
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) deviceName = `${deviceName} (Safari)`;

  return { deviceId, deviceName, deviceType };
}

function bufferToBase64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64urlToArrayBuffer(b64url: string): ArrayBuffer {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function signInWithUsernameServer(
  username: string,
  password: string
): Promise<{ user: RaarkkUser; profile?: CloudUserProfilePayload }> {
  const devMeta = getClientDeviceMeta();
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Raarkk-Device-Id': devMeta.deviceId,
      'X-Raarkk-Device-Name': devMeta.deviceName,
      'X-Raarkk-Device-Type': devMeta.deviceType,
    },
    body: JSON.stringify({
      username: username.trim().replace(/^@+/, ''),
      password,
      deviceId: devMeta.deviceId,
      deviceName: devMeta.deviceName,
      deviceType: devMeta.deviceType,
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    sessionToken?: string;
    user?: RaarkkUser;
    profile?: CloudUserProfilePayload;
    error?: string;
    code?: string;
  };
  if (!res.ok || !data.ok || !data.user || !data.sessionToken) {
    const err = new Error(data.error || 'Incorrect username or password.') as Error & { code?: string };
    if (data.code) err.code = data.code;
    throw err;
  }
  setRaarkkSessionToken(data.sessionToken);
  return { user: data.user, profile: data.profile };
}

export async function signUpWithUsernameServer(
  username: string,
  password: string,
  displayName?: string
): Promise<{ user: RaarkkUser; profile?: CloudUserProfilePayload }> {
  const devMeta = getClientDeviceMeta();
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Raarkk-Device-Id': devMeta.deviceId,
      'X-Raarkk-Device-Name': devMeta.deviceName,
      'X-Raarkk-Device-Type': devMeta.deviceType,
    },
    body: JSON.stringify({
      username: username.trim().replace(/^@+/, ''),
      password,
      displayName: displayName?.trim() || undefined,
      deviceId: devMeta.deviceId,
      deviceName: devMeta.deviceName,
      deviceType: devMeta.deviceType,
    }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    sessionToken?: string;
    user?: RaarkkUser;
    profile?: CloudUserProfilePayload;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.user || !data.sessionToken) {
    throw new Error(data.error || 'Could not create account.');
  }
  setRaarkkSessionToken(data.sessionToken);
  return { user: data.user, profile: data.profile };
}

export async function registerPasskeyCredential(
  label = 'This Device Passkey'
): Promise<RaarkkUser> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    throw new Error('WebAuthn Passkeys are not supported in this browser.');
  }

  const optRes = await authFetch('/api/auth/passkey/register-options', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  const optData = (await optRes.json()) as {
    ok?: boolean;
    challenge?: string;
    rp?: { name?: string };
    user?: { id: string; name: string; displayName: string };
    excludeCredentials?: Array<{ id: string; type: 'public-key' }>;
    error?: string;
  };
  if (!optRes.ok || !optData.ok || !optData.challenge || !optData.user) {
    throw new Error(optData.error || 'Could not start passkey registration.');
  }

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: base64urlToArrayBuffer(optData.challenge),
      rp: { name: optData.rp?.name || 'Raarkk Music' },
      user: {
        id: base64urlToArrayBuffer(optData.user.id),
        name: optData.user.name,
        displayName: optData.user.displayName,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
      excludeCredentials: (optData.excludeCredentials || []).map((c) => ({
        id: base64urlToArrayBuffer(c.id),
        type: 'public-key',
      })),
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Passkey registration was cancelled.');
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const verifyRes = await authFetch('/api/auth/passkey/register-verify', {
    method: 'POST',
    body: JSON.stringify({
      id: credential.id,
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
      attestationObject: bufferToBase64url(response.attestationObject),
      label,
    }),
  });
  const verifyData = (await verifyRes.json()) as {
    ok?: boolean;
    user?: RaarkkUser;
    error?: string;
  };
  if (!verifyRes.ok || !verifyData.ok || !verifyData.user) {
    throw new Error(verifyData.error || 'Passkey verification failed.');
  }
  return verifyData.user;
}

export async function signInWithPasskeyServer(
  username?: string
): Promise<{ user: RaarkkUser; profile?: CloudUserProfilePayload }> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
    throw new Error('WebAuthn Passkeys are not supported in this browser.');
  }

  const optRes = await fetch('/api/auth/passkey/login-options', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username?.trim() || undefined }),
  });
  const optData = (await optRes.json()) as {
    ok?: boolean;
    challenge?: string;
    allowCredentials?: Array<{ id: string; type: 'public-key' }>;
    error?: string;
  };
  if (!optRes.ok || !optData.ok || !optData.challenge) {
    throw new Error(optData.error || 'Unable to start passkey sign-in.');
  }

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64urlToArrayBuffer(optData.challenge),
      allowCredentials: (optData.allowCredentials || []).map((c) => ({
        id: base64urlToArrayBuffer(c.id),
        type: 'public-key',
      })),
      userVerification: 'preferred',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Passkey prompt was cancelled.');
  }

  const devMeta = getClientDeviceMeta();
  const response = assertion.response as AuthenticatorAssertionResponse;
  const verifyRes = await fetch('/api/auth/passkey/login-verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Raarkk-Device-Id': devMeta.deviceId,
      'X-Raarkk-Device-Name': devMeta.deviceName,
      'X-Raarkk-Device-Type': devMeta.deviceType,
    },
    body: JSON.stringify({
      id: assertion.id,
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
      authenticatorData: bufferToBase64url(response.authenticatorData),
      signature: bufferToBase64url(response.signature),
      deviceId: devMeta.deviceId,
      deviceName: devMeta.deviceName,
      deviceType: devMeta.deviceType,
    }),
  });
  const verifyData = (await verifyRes.json()) as {
    ok?: boolean;
    sessionToken?: string;
    user?: RaarkkUser;
    profile?: CloudUserProfilePayload;
    error?: string;
  };
  if (!verifyRes.ok || !verifyData.ok || !verifyData.user || !verifyData.sessionToken) {
    throw new Error(verifyData.error || 'No matching passkey found.');
  }
  setRaarkkSessionToken(verifyData.sessionToken);
  return { user: verifyData.user, profile: verifyData.profile };
}

export async function fetchCloudProfileServer(): Promise<CloudUserProfilePayload | null> {
  if (!inMemoryRaarkkSessionToken) return null;
  const res = await authFetch('/api/cloud/profile');
  if (res.status === 401) {
    clearAuthTokens();
    return null;
  }
  if (!res.ok) return null;
  const data = (await res.json()) as { ok?: boolean; profile?: CloudUserProfilePayload };
  return data.ok && data.profile ? data.profile : null;
}

export async function fetchConnectedDevicesServer(): Promise<ConnectedDeviceInfo[]> {
  if (!inMemoryRaarkkSessionToken) return [];
  const res = await authFetch('/api/account/devices');
  if (!res.ok) return [];
  const data = (await res.json()) as { ok?: boolean; devices?: ConnectedDeviceInfo[] };
  return data.ok && Array.isArray(data.devices) ? data.devices : [];
}

export async function removeConnectedDeviceServer(
  deviceId: string
): Promise<{ ok: boolean; devices: ConnectedDeviceInfo[]; error?: string }> {
  if (!inMemoryRaarkkSessionToken) {
    return { ok: false, devices: [], error: 'Sign in required' };
  }
  const res = await authFetch(`/api/account/devices/${encodeURIComponent(deviceId)}`, {
    method: 'DELETE',
  });
  const data = (await res.json()) as {
    ok?: boolean;
    devices?: ConnectedDeviceInfo[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    return { ok: false, devices: [], error: data.error || 'Could not remove device' };
  }
  return { ok: true, devices: Array.isArray(data.devices) ? data.devices : [] };
}

export async function signOutServer(): Promise<void> {
  if (inMemoryRaarkkSessionToken) {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore offline logout
    }
  }
  clearAuthTokens();
}

export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const devMeta = getClientDeviceMeta();
  if (inMemoryRaarkkSessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryRaarkkSessionToken}`);
  }
  if (!headers.has('X-Raarkk-Device-Id')) {
    headers.set('X-Raarkk-Device-Id', devMeta.deviceId);
  }
  if (!headers.has('X-Raarkk-Device-Name')) {
    headers.set('X-Raarkk-Device-Name', devMeta.deviceName);
  }
  if (!headers.has('X-Raarkk-Device-Type')) {
    headers.set('X-Raarkk-Device-Type', devMeta.deviceType);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(url, { ...init, headers });
}

export function sanitizeTrackForCloud(t: Track): Record<string, unknown> {
  const meta: Record<string, unknown> = {
    id: String(t.id).slice(0, 128),
    source: t.source || 'youtube',
    title: String(t.title || 'Track').slice(0, 140),
    artist: String(t.artist || 'Artist').slice(0, 100),
    artistId: String(t.artistId || 'unknown-artist').slice(0, 128),
    album: String(t.album || 'Single').slice(0, 120),
    duration: Number(t.duration || 0),
    durationFormatted: String(t.durationFormatted || '0:00').slice(0, 16),
    artworkUrl: String(t.artworkUrl || '').slice(0, 500),
    artworkAlt: String(t.artworkAlt || t.title || 'Track').slice(0, 160),
    bpm: typeof t.bpm === 'number' && t.bpm > 0 ? Math.round(t.bpm) : null,
    dominantColor: String(t.dominantColor || '#e2e8f0').slice(0, 32),
    secondaryColor: String(t.secondaryColor || '#94a3b8').slice(0, 32),
  };
  if (t.youtubeVideoId) meta.youtubeVideoId = String(t.youtubeVideoId).slice(0, 64);
  if (t.streamUrl) meta.streamUrl = String(t.streamUrl).slice(0, 500);
  if (typeof t.viewCount === 'number' && t.viewCount > 0) meta.viewCount = t.viewCount;
  if (t.viewCountFormatted) meta.viewCountFormatted = String(t.viewCountFormatted).slice(0, 32);
  return meta;
}
