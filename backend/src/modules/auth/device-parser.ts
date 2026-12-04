export interface ParsedDeviceInfo {
  deviceName: string;
  browser: string;
  os: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'unknown';
}

/**
 * Lightweight, zero-dependency User-Agent parser for displaying human-friendly
 * session labels (browser, OS, device type) in the Active Sessions manager.
 */
export function parseUserAgent(rawUa?: string | null): ParsedDeviceInfo {
  const ua = (rawUa || '').trim();
  if (!ua) {
    return {
      deviceName: 'دستگاه ناشناس',
      browser: 'مرورگر ناشناس',
      os: 'سیستم‌عامل ناشناس',
      deviceType: 'unknown',
    };
  }

  // 1. Detect Browser (order matters: Edge/Opera/Brave/Samsung include Chrome in UA)
  let browser = 'مرورگر ناشناس';
  if (/EdgA?|Edge\//i.test(ua)) {
    browser = 'Microsoft Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/SamsungBrowser\//i.test(ua)) {
    browser = 'Samsung Internet';
  } else if (/Firefox\/|FxiOS\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome\/|CriOS\//i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
    browser = 'Safari';
  } else if (/curl\//i.test(ua)) {
    browser = 'cURL';
  } else if (/PostmanRuntime/i.test(ua)) {
    browser = 'Postman';
  } else if (/node-superagent|axios|got\//i.test(ua)) {
    browser = 'HTTP Client';
  }

  // 2. Detect OS
  let os = 'سیستم‌عامل ناشناس';
  if (/iPhone/i.test(ua)) {
    os = 'iOS';
  } else if (/iPad/i.test(ua)) {
    os = 'iPadOS';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
  } else if (/Windows NT 10\.0/i.test(ua)) {
    os = 'Windows';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  // 3. Detect Device Type
  let deviceType: ParsedDeviceInfo['deviceType'] = 'unknown';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) {
    deviceType = 'mobile';
  } else if (os !== 'سیستم‌عامل ناشناس' || browser !== 'مرورگر ناشناس') {
    deviceType = 'desktop';
  }

  // 4. Compose Friendly Device Name
  let deviceName = `${browser} روی ${os}`;
  if (browser === 'مرورگر ناشناس' && os === 'سیستم‌عامل ناشناس') {
    deviceName = ua.slice(0, 60);
  } else if (os === 'سیستم‌عامل ناشناس') {
    deviceName = browser;
  } else if (browser === 'مرورگر ناشناس') {
    deviceName = os;
  }

  return {
    deviceName: deviceName.slice(0, 120),
    browser,
    os,
    deviceType,
  };
}

/**
 * Normalizes IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 -> 127.0.0.1)
 * and trims to a safe display string.
 */
export function sanitizeClientIp(rawIp?: string | null): string | null {
  if (!rawIp) return null;
  const trimmed = rawIp.split(',')[0].trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
  return normalized.slice(0, 64);
}
