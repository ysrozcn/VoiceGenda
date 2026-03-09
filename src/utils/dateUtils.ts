import { format, isToday, isYesterday, startOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';
import { enUS } from 'date-fns/locale';
import { VoiceNote, DayGroup } from '../types';
import i18n from '../i18n';

export type DateLocale = 'tr' | 'en';

export const formatDate = (date: Date, locale?: DateLocale): string => {
  const lng = locale ?? (i18n.language as DateLocale);
  if (isToday(date)) {
    return i18n.t('date.today');
  }
  if (isYesterday(date)) {
    return i18n.t('date.yesterday');
  }
  const dateLocale = lng === 'en' ? enUS : tr;
  return format(date, 'd MMMM yyyy, EEEE', { locale: dateLocale });
};

export const formatTime = (date: Date, locale?: DateLocale): string => {
  const dateLocale = (locale ?? i18n.language) === 'en' ? enUS : tr;
  return format(date, 'HH:mm', { locale: dateLocale });
};

export const formatDateTime = (date: Date, locale?: DateLocale): string => {
  const dateLocale = (locale ?? i18n.language) === 'en' ? enUS : tr;
  return format(date, 'd MMMM yyyy, HH:mm', { locale: dateLocale });
};

export const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const formatDurationLong = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) {
    return `${secs} ${i18n.t('date.seconds')}`;
  }
  if (secs === 0) {
    return `${mins} ${i18n.t('date.minutes')}`;
  }
  return i18n.t('date.minutesAndSeconds', { mins, secs });
};

export const groupNotesByDay = (notes: VoiceNote[]): DayGroup[] => {
  const groups: Map<string, VoiceNote[]> = new Map();

  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  sortedNotes.forEach((note) => {
    const dateKey = startOfDay(new Date(note.createdAt)).toISOString();
    const existing = groups.get(dateKey) || [];
    groups.set(dateKey, [...existing, note]);
  });

  const result: DayGroup[] = Array.from(groups.entries())
    .map(([dateStr, notes]) => ({
      date: new Date(dateStr),
      notes,
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  return result;
};

export const getMonthYear = (date: Date, locale?: DateLocale): string => {
  const dateLocale = (locale ?? i18n.language) === 'en' ? enUS : tr;
  return format(date, 'MMMM yyyy', { locale: dateLocale });
};

export const getDayOfMonth = (date: Date, locale?: DateLocale): string => {
  const dateLocale = (locale ?? i18n.language) === 'en' ? enUS : tr;
  return format(date, 'd', { locale: dateLocale });
};

export const getDayName = (date: Date, locale?: DateLocale): string => {
  const dateLocale = (locale ?? i18n.language) === 'en' ? enUS : tr;
  return format(date, 'EEE', { locale: dateLocale });
};
