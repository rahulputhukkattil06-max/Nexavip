export const DEFAULT_SHARED_LIVE_ORIGIN =
  'https://maharaj-games.onrender.com';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function isLegacyDeprecatedDomain(raw: string): boolean {
  const lower = raw.toLowerCase();
  return (
    lower.includes('nexavip.duckdns.org') ||
    lower.includes('nexa-vip-347203283905.asia-southeast1.run.app') ||
    lower.includes('ais-pre-m3senirv5jfpybiofzqbvz-216541795718.asia-southeast1.run.app') ||
    lower.includes('aistudio.google.com')
  );
}

export function buildCloudflareWorkerProxyCode(upstreamOrigin: string): string {
  const cleanUpstream = normalizeOrigin(upstreamOrigin || DEFAULT_SHARED_LIVE_ORIGIN);
  return `export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = new URL('${cleanUpstream}' + url.pathname + url.search);
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', url.host);
    return fetch(target.toString(), {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    });
  },
};`;
}

export function resolvePublicAppOrigin(customDomainUrl?: string, fallbackOrigin?: string): string {
  const raw = (customDomainUrl || '').trim().replace(/\/+$/, '');
  if (raw && !isLegacyDeprecatedDomain(raw)) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      return normalizeOrigin(`${parsed.protocol}//${parsed.host}`);
    } catch {
      return normalizeOrigin(raw);
    }
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    const winOrigin = normalizeOrigin(window.location.origin);
    if (winOrigin && !winOrigin.toLowerCase().includes('aistudio.google.com')) {
      return winOrigin;
    }
  }

  if (fallbackOrigin) {
    const fb = normalizeOrigin(fallbackOrigin);
    if (fb && !fb.toLowerCase().includes('aistudio.google.com')) return fb;
  }

  return DEFAULT_SHARED_LIVE_ORIGIN;
}

export function resolveGamePublicUrl(customDomainUrl?: string, fallbackOrigin?: string): string {
  const raw = (customDomainUrl || '').trim().replace(/\/+$/, '');
  if (raw && !isLegacyDeprecatedDomain(raw)) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      const origin = normalizeOrigin(`${parsed.protocol}//${parsed.host}`);
      const cleanPath = parsed.pathname.replace(/\/+$/, '');
      if (cleanPath && cleanPath !== '/' && cleanPath !== '/maharaj-games') {
        return `${origin}${cleanPath}`;
      }
      return origin;
    } catch {
      // Fallback below
    }
  }

  const origin = resolvePublicAppOrigin(customDomainUrl, fallbackOrigin);
  return origin || '/';
}

export function resolveOwnerDashboardUrl(customDomainUrl?: string, fallbackOrigin?: string): string {
  const base = resolveGamePublicUrl(customDomainUrl, fallbackOrigin).replace(/\/+$/, '');
  return base ? `${base}/maharaj-dashboard` : '/maharaj-dashboard';
}

export function buildReferralUrl(
  referralCode: string,
  uidNumber: string,
  customDomainUrl?: string
): string {
  const gameUrl = resolveGamePublicUrl(customDomainUrl).replace(/\/+$/, '');
  const code = (referralCode || '').trim();
  const uid = (uidNumber || '').trim();
  const slug = code || uid;
  if (!slug) return gameUrl || '/';
  return gameUrl ? `${gameUrl}/r/${encodeURIComponent(slug)}` : `/r/${encodeURIComponent(slug)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for iframe / restricted contexts
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(ta);
    return copied;
  } catch {
    return false;
  }
}
