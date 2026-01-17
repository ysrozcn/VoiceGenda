import { format, isToday, isYesterday, isSameDay, startOfDay, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { VoiceNote, DayGroup } from '../types';

export const formatDate = (date: Date): string => {
  if (isToday(date)) {
    return 'Bugün';
  }
  if (isYesterday(date)) {
    return 'Dün';
  }
  return format(date, 'd MMMM yyyy, EEEE', { locale: tr });
};

export const formatTime = (date: Date): string => {
  return format(date, 'HH:mm', { locale: tr });
};

export const formatDateTime = (date: Date): string => {
  return format(date, 'd MMMM yyyy, HH:mm', { locale: tr });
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
    return `${secs} saniye`;
  }
  if (secs === 0) {
    return `${mins} dakika`;
  }
  return `${mins} dakika ${secs} saniye`;
};

export const groupNotesByDay = (notes: VoiceNote[]): DayGroup[] => {
  const groups: Map<string, VoiceNote[]> = new Map();
  
  // Notları tarihe göre sırala (en yeni en üstte)
  const sortedNotes = [...notes].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  
  sortedNotes.forEach((note) => {
    const dateKey = startOfDay(new Date(note.createdAt)).toISOString();
    const existing = groups.get(dateKey) || [];
    groups.set(dateKey, [...existing, note]);
  });
  
  // Map'i array'e çevir ve tarihe göre sırala
  const result: DayGroup[] = Array.from(groups.entries())
    .map(([dateStr, notes]) => ({
      date: new Date(dateStr),
      notes,
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  
  return result;
};

export const getMonthYear = (date: Date): string => {
  return format(date, 'MMMM yyyy', { locale: tr });
};

export const getDayOfMonth = (date: Date): string => {
  return format(date, 'd', { locale: tr });
};

export const getDayName = (date: Date): string => {
  return format(date, 'EEE', { locale: tr });
};
