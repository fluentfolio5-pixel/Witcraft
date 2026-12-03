export interface StreakAlertSettings {
  enabled: boolean;
  reminderHour: number; // 0..23 local hour (default 20 = 8:00 PM)
  lastNotifiedDate?: string; // YYYY-MM-DD
}

const STREAK_ALERT_KEY = 'witcraft_streak_alerts_v1';

export function loadStreakAlertSettings(): StreakAlertSettings {
  try {
    const raw = localStorage.getItem(STREAK_ALERT_KEY);
    if (!raw) return { enabled: false, reminderHour: 20 };
    const parsed = JSON.parse(raw) as Partial<StreakAlertSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      reminderHour:
        typeof parsed.reminderHour === 'number' && parsed.reminderHour >= 0 && parsed.reminderHour <= 23
          ? parsed.reminderHour
          : 20,
      lastNotifiedDate: typeof parsed.lastNotifiedDate === 'string' ? parsed.lastNotifiedDate : undefined,
    };
  } catch {
    return { enabled: false, reminderHour: 20 };
  }
}

export function saveStreakAlertSettings(settings: StreakAlertSettings): void {
  try {
    localStorage.setItem(STREAK_ALERT_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage failures
  }
}

export function getTodayLocalIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDailyResetCountdown(): { hours: number; minutes: number; urgent: boolean } {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, midnight.getTime() - now.getTime());
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const minutes = totalMins % 60;
  return {
    hours,
    minutes,
    urgent: hours < 6,
  };
}

export function getNotificationSupportStatus(): 'unsupported' | NotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestStreakNotificationPermission(): Promise<'granted' | 'denied' | 'default' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function fireStreakSaverNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'witcraft-streak-saver',
    });
    return true;
  } catch {
    return false;
  }
}
