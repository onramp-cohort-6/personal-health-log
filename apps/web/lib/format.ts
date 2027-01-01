import type { DateField, Role } from '@repo/contracts';
import { localFromMoment, previousDay } from '@repo/time';

const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
});

/** A date as "3 Sep" */
export function formatDayMonth(date: DateField): string {
  return dayMonth.format(new Date(date));
}

const diaryDayTitle = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "Today", "Yesterday", or "Sunday 20 December" */
export function formatDiaryDay(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === previousDay(today)) return 'Yesterday';
  return diaryDayTitle.format(new Date(`${date}T12:00:00Z`));
}

/**
 * The time the patient saw, in the zone the entry was saved in.
 * After midnight this is "Mon 00:20", because that night still belongs to Sunday.
 */
export function formatEntryTime(
  occurredAt: DateField,
  localDate: string,
  timeZone: string,
): string {
  const moment = new Date(occurredAt);
  const { date, time } = localFromMoment(moment, timeZone);
  if (date === localDate) return time;
  const weekday = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone,
  }).format(moment);
  return `${weekday} ${time}`;
}

const shortDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** A diary day as "20 Dec", or "20 Dec 2025" in another year than today's */
export function formatShortDay(date: string, today: string): string {
  const day = shortDay.format(new Date(`${date}T12:00:00Z`));
  const year = date.slice(0, 4);
  return year === today.slice(0, 4) ? day : `${day} ${year}`;
}

/** "40 min", "8 h", or "7 h 30 min" */
export function formatSleepLength(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins} min`;
}

const weekday = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  timeZone: 'UTC',
});

function weekdayOf(date: string): string {
  return weekday.format(new Date(`${date}T12:00:00Z`));
}

/** "Sat 23:30 to Sun 07:00 · 7 h 30 min", or "Sun 14:00 to 14:40 · 40 min" */
export function formatSleepSpan(
  bedDate: string,
  bedTime: string,
  wokeDate: string,
  wokeTime: string,
  minutes: number,
): string {
  const start = `${weekdayOf(bedDate)} ${bedTime}`;
  const end =
    bedDate === wokeDate ? wokeTime : `${weekdayOf(wokeDate)} ${wokeTime}`;
  return `${start} to ${end} · ${formatSleepLength(minutes)}`;
}

export const ROLE_LABELS: Record<Role, string> = {
  PATIENT: 'Patient',
  DOCTOR: 'Doctor',
  ADMIN: 'Clinic admin',
};

/** Roles as "Doctor, Clinic admin" */
export function formatRoles(roles: Role[]): string {
  return roles.map((role) => ROLE_LABELS[role]).join(', ');
}

/** "Rana Aoun" as "RA", for an avatar. One letter for one word or an email. */
export function initials(name = ''): string {
  const words = name.split(' ').filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
}
