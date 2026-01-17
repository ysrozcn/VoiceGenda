import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Dimensions,
} from 'react-native';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
} from 'date-fns';
import { tr } from 'date-fns/locale';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { formatTime, formatDuration } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const { width } = Dimensions.get('window');
const DAY_SIZE = (width - 40 - 48) / 7;

const CalendarScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { state, getTopicById } = useApp();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  // Seçilen güne ait notları getir
  const selectedDayNotes = useMemo(() => {
    if (!selectedDate) return [];
    return state.notes.filter((note) =>
      isSameDay(new Date(note.createdAt), selectedDate)
    );
  }, [selectedDate, state.notes]);

  // Takvim günlerini oluştur
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(monthStart);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });

    const days: Date[] = [];
    let day = startDate;
    while (day <= endDate) {
      days.push(day);
      day = addDays(day, 1);
    }
    return days;
  }, [currentMonth]);

  // Günlere göre not sayısını hesapla
  const notesCountByDay = useMemo(() => {
    const counts: { [key: string]: number } = {};
    state.notes.forEach((note) => {
      const dateKey = format(new Date(note.createdAt), 'yyyy-MM-dd');
      counts[dateKey] = (counts[dateKey] || 0) + 1;
    });
    return counts;
  }, [state.notes]);

  const goToPreviousMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const goToNextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const goToToday = () => {
    setCurrentMonth(new Date());
    setSelectedDate(new Date());
  };

  const renderDay = (day: Date, index: number) => {
    const dateKey = format(day, 'yyyy-MM-dd');
    const noteCount = notesCountByDay[dateKey] || 0;
    const isCurrentMonth = isSameMonth(day, currentMonth);
    const isSelected = selectedDate && isSameDay(day, selectedDate);
    const isToday = isSameDay(day, new Date());

    return (
      <TouchableOpacity
        key={index}
        style={[
          styles.dayCell,
          isSelected && styles.dayCellSelected,
          isToday && !isSelected && styles.dayCellToday,
        ]}
        onPress={() => setSelectedDate(day)}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.dayText,
            !isCurrentMonth && styles.dayTextMuted,
            isSelected && styles.dayTextSelected,
          ]}
        >
          {format(day, 'd')}
        </Text>
        {noteCount > 0 && (
          <View style={[styles.noteIndicator, isSelected && styles.noteIndicatorSelected]}>
            {noteCount > 1 && (
              <Text style={styles.noteCount}>{noteCount > 9 ? '9+' : noteCount}</Text>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderNote = ({ item }: { item: any }) => {
    const topic = getTopicById(item.topicId);

    return (
      <TouchableOpacity
        style={styles.noteCard}
        onPress={() => navigation.navigate('NoteDetail', { noteId: item.id })}
        activeOpacity={0.7}
      >
        <View style={styles.noteHeader}>
          <View style={[styles.topicBadge, { backgroundColor: topic?.color + '30' }]}>
            <Text style={styles.topicIcon}>{topic?.icon}</Text>
            <Text style={[styles.topicName, { color: topic?.color }]}>{topic?.name}</Text>
          </View>
          <Text style={styles.noteTime}>{formatTime(new Date(item.createdAt))}</Text>
        </View>

        <Text style={styles.noteTitle} numberOfLines={2}>
          {item.title}
        </Text>

        <View style={styles.noteFooter}>
          <Text style={styles.durationText}>🎙️ {formatDuration(item.duration)}</Text>
          {item.summary && <Text style={styles.summaryBadge}>✨ Özet</Text>}
        </View>
      </TouchableOpacity>
    );
  };

  const weekDays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Ajanda</Text>
        <TouchableOpacity style={styles.todayButton} onPress={goToToday}>
          <Text style={styles.todayButtonText}>Bugün</Text>
        </TouchableOpacity>
      </View>

      {/* Month navigation */}
      <View style={styles.monthNav}>
        <TouchableOpacity onPress={goToPreviousMonth} style={styles.navButton}>
          <Text style={styles.navButtonText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.monthText}>
          {format(currentMonth, 'MMMM yyyy', { locale: tr })}
        </Text>
        <TouchableOpacity onPress={goToNextMonth} style={styles.navButton}>
          <Text style={styles.navButtonText}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Week days header */}
      <View style={styles.weekHeader}>
        {weekDays.map((day, index) => (
          <View key={index} style={styles.weekDayCell}>
            <Text style={styles.weekDayText}>{day}</Text>
          </View>
        ))}
      </View>

      {/* Calendar grid */}
      <View style={styles.calendarGrid}>
        {calendarDays.map((day, index) => renderDay(day, index))}
      </View>

      {/* Selected day notes */}
      {selectedDate && (
        <View style={styles.notesSection}>
          <Text style={styles.notesHeader}>
            {format(selectedDate, 'd MMMM yyyy, EEEE', { locale: tr })}
          </Text>
          {selectedDayNotes.length === 0 ? (
            <View style={styles.emptyNotes}>
              <Text style={styles.emptyNotesIcon}>📭</Text>
              <Text style={styles.emptyNotesText}>Bu gün için not yok</Text>
            </View>
          ) : (
            <FlatList
              data={selectedDayNotes}
              renderItem={renderNote}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.notesList}
            />
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  todayButton: {
    backgroundColor: Colors.primary + '30',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  todayButtonText: {
    fontSize: 14,
    color: Colors.primary,
    fontWeight: '500',
  },
  monthNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navButtonText: {
    fontSize: 24,
    color: Colors.textPrimary,
  },
  monthText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    textTransform: 'capitalize',
  },
  weekHeader: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  weekDayCell: {
    width: DAY_SIZE,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  weekDayText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  dayCell: {
    width: DAY_SIZE,
    height: DAY_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
    marginVertical: 2,
    borderRadius: DAY_SIZE / 2,
  },
  dayCellSelected: {
    backgroundColor: Colors.primary,
  },
  dayCellToday: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  dayText: {
    fontSize: 14,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  dayTextMuted: {
    color: Colors.textMuted,
  },
  dayTextSelected: {
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  noteIndicator: {
    position: 'absolute',
    bottom: 4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.accent,
  },
  noteIndicatorSelected: {
    backgroundColor: Colors.textPrimary,
  },
  noteCount: {
    fontSize: 8,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  notesSection: {
    flex: 1,
    backgroundColor: Colors.backgroundSecondary,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  notesHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 16,
    textTransform: 'capitalize',
  },
  notesList: {
    paddingBottom: 100,
  },
  noteCard: {
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  topicBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  topicIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  topicName: {
    fontSize: 11,
    fontWeight: '500',
  },
  noteTime: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 10,
    lineHeight: 20,
  },
  noteFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  durationText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginRight: 12,
  },
  summaryBadge: {
    fontSize: 11,
    color: Colors.accent,
    backgroundColor: Colors.accent + '20',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  emptyNotes: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 60,
  },
  emptyNotesIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyNotesText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
});

export default CalendarScreen;
