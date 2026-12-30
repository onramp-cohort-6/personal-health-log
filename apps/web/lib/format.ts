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

const dayDateTime = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** A date and time as "Sun 7 Dec, 10:30" */
export function formatDayDateTime(date: DateField): string {
  return dayDateTime.format(new Date(date));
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

/** "Good morning", "Good afternoon" or "Good evening" for the local time */
export function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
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
