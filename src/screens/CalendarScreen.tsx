import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  Dimensions,
  Animated,
  Easing,
} from 'react-native';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
} from 'date-fns';
import { tr, enUS } from 'date-fns/locale';
import i18n from '../i18n';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { TopicIcon } from '../components/TopicIcon';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { formatTime, formatDuration } from '../utils/dateUtils';
import { loadStudyDocuments, loadStudySessions } from '../utils/studyStorage';
import { RootStackParamList } from '../navigation/types';
import { StudyDocument, StudySession } from '../types';

type CalendarItem =
  | { type: 'note'; data: any }
  | { type: 'studyDocument'; data: StudyDocument }
  | { type: 'studySession'; data: StudySession };

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const CalendarScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { state, getTopicById } = useApp();
  const { user } = useAuth();
  const { isStudyBuddyPremium } = usePremium();
  const dateLocale = i18n.language === 'en' ? enUS : tr;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isTablet = width >= 768;
  
  // Dinamik gün boyutu hesaplama
  const horizontalPadding = isTablet ? 60 : 20;
  const calendarWidth = width - (horizontalPadding * 2) - 40; // 40 = calendarCard marginHorizontal * 2
  const DAY_SIZE = calendarWidth / 7;
  
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [studyDocuments, setStudyDocuments] = useState<StudyDocument[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);

  useEffect(() => {
    const load = async () => {
      if (!user?.uid || !isStudyBuddyPremium) {
        setStudyDocuments([]);
        setStudySessions([]);
        return;
      }
      try {
        const [docs, sess] = await Promise.all([
          loadStudyDocuments(user.uid),
          loadStudySessions(user.uid),
        ]);
        setStudyDocuments(docs);
        setStudySessions(sess);
      } catch {
        setStudyDocuments([]);
        setStudySessions([]);
      }
    };
    load();
  }, [user?.uid, isStudyBuddyPremium]);

  const SCREEN_HEIGHT = Dimensions.get('window').height;
  const COLLAPSED_OFFSET = SCREEN_HEIGHT * 0.62; // Panel kapalıyken daha aşağıda

  const slideAnim = useRef(new Animated.Value(0)).current; // 0 = kapalı, 1 = açık
  const [isExpanded, setIsExpanded] = useState(false);

  const handleToggle = () => {
    const toValue = isExpanded ? 0 : 1;
    setIsExpanded(!isExpanded);
    Animated.timing(slideAnim, {
      toValue,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  useEffect(() => {
    if (selectedDate) {
      slideAnim.setValue(0);
      setIsExpanded(false);
    }
  }, [selectedDate]);

  // Seçilen güne ait notları + StudyBuddy doküman ve oturumlarını getir
  const selectedDayItems = useMemo((): CalendarItem[] => {
    if (!selectedDate) return [];
    const notes = state.notes
      .filter((note) => isSameDay(new Date(note.createdAt), selectedDate))
      .map((n) => ({ type: 'note' as const, data: n }));
    const docs = studyDocuments
      .filter((d) => isSameDay(new Date(d.createdAt), selectedDate))
      .map((d) => ({ type: 'studyDocument' as const, data: d }));
    const sess = studySessions
      .filter((s) => isSameDay(new Date(s.createdAt), selectedDate))
      .map((s) => ({ type: 'studySession' as const, data: s }));
    const combined = [...notes, ...docs, ...sess];
    combined.sort((a, b) => {
      const aDate = new Date(a.data.createdAt).getTime();
      const bDate = new Date(b.data.createdAt).getTime();
      return bDate - aDate;
    });
    return combined;
  }, [selectedDate, state.notes, studyDocuments, studySessions]);

  // Takvim günlerini oluştur - Düzeltilmiş versiyon
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    
    // Ayın tüm günlerini al
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
    
    // Pazartesi = 0, Pazar = 6 olarak ayarla (weekStartsOn: 1)
    // getDay: Pazar = 0, Pazartesi = 1, ... Cumartesi = 6
    const firstDayOfMonth = getDay(monthStart);
    // Pazartesi başlangıcına göre kaç boş hücre gerekiyor
    const emptyDaysAtStart = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;
    
    // Önceki aydan dolgu günleri
    const prevMonthEnd = new Date(monthStart);
    prevMonthEnd.setDate(0); // Önceki ayın son günü
    const prevMonthDays: (Date | null)[] = [];
    for (let i = emptyDaysAtStart - 1; i >= 0; i--) {
      const day = new Date(prevMonthEnd);
      day.setDate(prevMonthEnd.getDate() - i);
      prevMonthDays.push(day);
    }
    
    // Sonraki aydan dolgu günleri (toplam 42 hücre için - 6 satır)
    const totalCells = 42;
    const remainingCells = totalCells - prevMonthDays.length - daysInMonth.length;
    const nextMonthDays: Date[] = [];
    for (let i = 1; i <= remainingCells; i++) {
      const day = new Date(monthEnd);
      day.setDate(monthEnd.getDate() + i);
      nextMonthDays.push(day);
    }
    
    return [...prevMonthDays, ...daysInMonth, ...nextMonthDays];
  }, [currentMonth]);

  // Günlere göre not + StudyBuddy sayısını hesapla
  const notesCountByDay = useMemo(() => {
    const counts: { [key: string]: number } = {};
    state.notes.forEach((note) => {
      const dateKey = format(new Date(note.createdAt), 'yyyy-MM-dd');
      counts[dateKey] = (counts[dateKey] || 0) + 1;
    });
    studyDocuments.forEach((d) => {
      const dateKey = format(new Date(d.createdAt), 'yyyy-MM-dd');
      counts[dateKey] = (counts[dateKey] || 0) + 1;
    });
    studySessions.forEach((s) => {
      const dateKey = format(new Date(s.createdAt), 'yyyy-MM-dd');
      counts[dateKey] = (counts[dateKey] || 0) + 1;
    });
    return counts;
  }, [state.notes, studyDocuments, studySessions]);

  const goToPreviousMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const goToNextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const goToToday = () => {
    setCurrentMonth(new Date());
    setSelectedDate(new Date());
  };

  const renderDay = (day: Date | null, index: number) => {
    if (!day) {
      return <View key={index} style={[styles.dayCell, { width: DAY_SIZE, height: DAY_SIZE }]} />;
    }
    
    const dateKey = format(day, 'yyyy-MM-dd');
    const noteCount = notesCountByDay[dateKey] || 0;
    const isCurrentMonth = isSameMonth(day, currentMonth);
    const isSelected = selectedDate && isSameDay(day, selectedDate);
    const isToday = isSameDay(day, new Date());
    const dayOfWeek = getDay(day);
    const isSunday = dayOfWeek === 0;

    return (
      <TouchableOpacity
        key={index}
        style={[
          styles.dayCell,
          { width: DAY_SIZE, height: DAY_SIZE, borderRadius: DAY_SIZE / 2 },
          isSelected && styles.dayCellSelected,
          isToday && !isSelected && styles.dayCellToday,
        ]}
        onPress={() => setSelectedDate(day)}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.dayText,
            isTablet && styles.dayTextTablet,
            !isCurrentMonth && styles.dayTextMuted,
            isSelected && styles.dayTextSelected,
            isSunday && !isSelected && styles.dayTextSunday,
          ]}
        >
          {format(day, 'd')}
        </Text>
        {noteCount > 0 && (
          <View style={[
            styles.noteIndicator, 
            isSelected && styles.noteIndicatorSelected,
            noteCount > 1 && styles.noteIndicatorMultiple,
          ]}>
            {noteCount > 1 && (
              <Text style={[styles.noteCount, isTablet && styles.noteCountTablet]}>
                {noteCount > 9 ? '9+' : noteCount}
              </Text>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderCalendarItem = ({ item }: { item: CalendarItem }) => {
    if (item.type === 'note') {
      const note = item.data;
      const topic = getTopicById(note.topicId);
      return (
        <TouchableOpacity
          style={[styles.noteCard, isTablet && styles.noteCardTablet]}
          onPress={() => navigation.navigate('NoteDetail', { noteId: note.id })}
          activeOpacity={0.7}
        >
          <View style={styles.noteHeader}>
            <View style={[styles.topicBadge, { backgroundColor: topic?.color + '30' }]}>
              <TopicIcon icon={topic?.icon} size={isTablet ? 18 : 14} color={topic?.color ?? Colors.textPrimary} />
              <Text style={[styles.topicName, { color: topic?.color }, isTablet && styles.topicNameTablet]}>{topic?.name}</Text>
            </View>
            <Text style={[styles.noteTime, isTablet && styles.noteTimeTablet]}>{formatTime(new Date(note.createdAt))}</Text>
          </View>
          <Text style={[styles.noteTitle, isTablet && styles.noteTitleTablet]} numberOfLines={2}>
            {note.title}
          </Text>
          <View style={styles.noteFooter}>
            <View style={styles.durationRow}>
              <Ionicons name="mic" size={isTablet ? 16 : 14} color={Colors.textSecondary} />
              <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>{formatDuration(note.duration)}</Text>
            </View>
            {note.summary && (
              <View style={styles.summaryBadgeContainer}>
                <Ionicons name="sparkles" size={isTablet ? 14 : 12} color={Colors.accent} />
                <Text style={[styles.summaryBadge, isTablet && styles.summaryBadgeTablet]}>{t('topicNotes.summary')}</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      );
    }
    if (item.type === 'studyDocument') {
      const doc = item.data;
      return (
        <TouchableOpacity
          style={[styles.noteCard, styles.studyBuddyCard, isTablet && styles.noteCardTablet]}
          onPress={() => navigation.navigate('StudyBuddyRecord', { documentId: doc.id })}
          activeOpacity={0.7}
        >
          <View style={styles.noteHeader}>
            <View style={[styles.topicBadge, { backgroundColor: Colors.accent + '30' }]}>
              <Ionicons name="document-text" size={isTablet ? 14 : 12} color={Colors.accent} style={{ marginRight: 6 }} />
              <Text style={[styles.topicName, { color: Colors.accent }, isTablet && styles.topicNameTablet]}>{t('studyBuddy.title')}</Text>
            </View>
            <Text style={[styles.noteTime, isTablet && styles.noteTimeTablet]}>{formatTime(new Date(doc.createdAt))}</Text>
          </View>
          <Text style={[styles.noteTitle, isTablet && styles.noteTitleTablet]} numberOfLines={2}>
            {doc.title}
          </Text>
          <View style={styles.noteFooter}>
            <Ionicons name="document-text" size={isTablet ? 16 : 14} color={Colors.textSecondary} />
            <Text style={[styles.durationText, isTablet && styles.durationTextTablet, { marginLeft: 6 }]}>{t('studyBuddy.documents')}</Text>
          </View>
        </TouchableOpacity>
      );
    }
    const session = item.data;
    return (
      <TouchableOpacity
        style={[styles.noteCard, styles.studyBuddyCard, isTablet && styles.noteCardTablet]}
        onPress={() => navigation.navigate('StudyBuddyAnalysis', { sessionId: session.id })}
        activeOpacity={0.7}
      >
        <View style={styles.noteHeader}>
          <View style={[styles.topicBadge, { backgroundColor: Colors.accent + '30' }]}>
            <Ionicons name="mic" size={isTablet ? 14 : 12} color={Colors.accent} style={{ marginRight: 6 }} />
            <Text style={[styles.topicName, { color: Colors.accent }, isTablet && styles.topicNameTablet]}>{t('studyBuddy.title')}</Text>
          </View>
          <Text style={[styles.noteTime, isTablet && styles.noteTimeTablet]}>{formatTime(new Date(session.createdAt))}</Text>
        </View>
        <Text style={[styles.noteTitle, isTablet && styles.noteTitleTablet]} numberOfLines={2}>
          {session.documentTitle}
        </Text>
        <View style={styles.noteFooter}>
          <View style={styles.durationRow}>
            <Ionicons name="mic" size={isTablet ? 16 : 14} color={Colors.textSecondary} />
            <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>{formatDuration(session.duration)}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const weekDays = [1, 2, 3, 4, 5, 6, 7].map((d) =>
    format(new Date(2024, 0, d), 'EEE', { locale: dateLocale })
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <Text style={[styles.title, isTablet && styles.titleTablet]}>{t('calendar.title')}</Text>
        <TouchableOpacity style={[styles.todayButton, isTablet && styles.todayButtonTablet]} onPress={goToToday}>
          <Ionicons name="today-outline" size={isTablet ? 18 : 16} color={Colors.primary} style={{ marginRight: 6 }} />
          <Text style={[styles.todayButtonText, isTablet && styles.todayButtonTextTablet]}>{t('date.today')}</Text>
        </TouchableOpacity>
      </View>

      {/* Calendar Card */}
      <View style={[styles.calendarCard, isTablet && styles.calendarCardTablet]}>
        {/* Month navigation */}
        <View style={[styles.monthNav, isTablet && styles.monthNavTablet]}>
          <TouchableOpacity onPress={goToPreviousMonth} style={[styles.navButton, isTablet && styles.navButtonTablet]}>
            <Ionicons name="chevron-back" size={isTablet ? 24 : 20} color={Colors.textPrimary} />
          </TouchableOpacity>
          <Text style={[styles.monthText, isTablet && styles.monthTextTablet]}>
            {format(currentMonth, 'MMMM yyyy', { locale: dateLocale })}
          </Text>
          <TouchableOpacity onPress={goToNextMonth} style={[styles.navButton, isTablet && styles.navButtonTablet]}>
            <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* Week days header */}
        <View style={styles.weekHeader}>
          {weekDays.map((day, index) => (
            <View key={index} style={[styles.weekDayCell, { width: DAY_SIZE }]}>
              <Text style={[
                styles.weekDayText, 
                isTablet && styles.weekDayTextTablet,
                index === 6 && styles.weekDaySunday
              ]}>{day}</Text>
            </View>
          ))}
        </View>

        {/* Calendar grid */}
        <View style={styles.calendarGrid}>
          {calendarDays.map((day, index) => renderDay(day, index))}
        </View>
      </View>

      {/* Selected day notes - sürüklenebilir panel */}
      {selectedDate && (
        <Animated.View
          style={[
            styles.notesSection,
            isTablet && styles.notesSectionTablet,
            styles.notesSectionAbsolute,
            { paddingTop: isExpanded ? insets.top + 20 : 12 },
            {
              transform: [
                {
                  translateY: slideAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [COLLAPSED_OFFSET, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Üst alan: Toggle butonu */}
          <View style={styles.draggableHeader}>
            <View style={styles.notesHeaderRow}>
              <View style={styles.notesHeaderLeft}>
                <Ionicons name="calendar" size={isTablet ? 22 : 18} color={Colors.primary} style={{ marginRight: 8 }} />
                <Text style={[styles.notesHeader, isTablet && styles.notesHeaderTablet]} numberOfLines={1}>
                  {format(selectedDate, 'd MMMM yyyy, EEEE', { locale: dateLocale })}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.toggleButton}
                onPress={handleToggle}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isExpanded ? 'chevron-down' : 'chevron-up'}
                  size={isTablet ? 24 : 20}
                  color={Colors.primary}
                />
              </TouchableOpacity>
            </View>
          </View>
          {selectedDayItems.length === 0 ? (
            <View style={styles.emptyNotes}>
              <View style={styles.emptyNotesIconContainer}>
                <Ionicons name="mail-open-outline" size={isTablet ? 56 : 48} color={Colors.textMuted} />
              </View>
              <Text style={[styles.emptyNotesText, isTablet && styles.emptyNotesTextTablet]}>{t('calendar.noNotesToday')}</Text>
            </View>
          ) : (
            <FlatList
              data={selectedDayItems}
              renderItem={renderCalendarItem}
              keyExtractor={(item) => `${item.type}-${item.data.id}`}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.notesList}
            />
          )}
        </Animated.View>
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
  headerTablet: {
    paddingHorizontal: 40,
    paddingTop: 70,
    paddingBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  titleTablet: {
    fontSize: 36,
  },
  todayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary + '20',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  todayButtonTablet: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 24,
  },
  todayButtonText: {
    fontSize: 14,
    color: Colors.primary,
    fontWeight: '600',
  },
  todayButtonTextTablet: {
    fontSize: 16,
  },
  calendarCard: {
    backgroundColor: Colors.backgroundSecondary,
    marginHorizontal: 20,
    borderRadius: 20,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  calendarCardTablet: {
    marginHorizontal: 40,
    borderRadius: 24,
    paddingVertical: 20,
  },
  monthNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  monthNavTablet: {
    paddingHorizontal: 24,
    marginBottom: 20,
  },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.backgroundTertiary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navButtonTablet: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  monthText: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    textTransform: 'capitalize',
  },
  monthTextTablet: {
    fontSize: 22,
  },
  weekHeader: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  weekDayCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDayText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  weekDayTextTablet: {
    fontSize: 14,
  },
  weekDaySunday: {
    color: Colors.error,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  dayCell: {
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 2,
  },
  dayCellSelected: {
    backgroundColor: Colors.primary,
  },
  dayCellToday: {
    borderWidth: 2,
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '15',
  },
  dayText: {
    fontSize: 14,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  dayTextTablet: {
    fontSize: 16,
  },
  dayTextMuted: {
    color: Colors.textMuted,
    opacity: 0.5,
  },
  dayTextSelected: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  dayTextSunday: {
    color: Colors.error,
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
  noteIndicatorMultiple: {
    width: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noteCount: {
    fontSize: 9,
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  noteCountTablet: {
    fontSize: 10,
  },
  notesSection: {
    backgroundColor: Colors.backgroundSecondary,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  notesSectionTablet: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 40,
  },
  notesSectionAbsolute: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
  notesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    minHeight: 40,
  },
  notesHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: Colors.primary + '20',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  toggleButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
    marginLeft: 6,
  },
  toggleButtonTextTablet: {
    fontSize: 16,
  },
  draggableHeader: {
    marginBottom: 0,
  },
  notesHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    textTransform: 'capitalize',
  },
  notesHeaderTablet: {
    fontSize: 20,
  },
  notesList: {
    paddingBottom: 120,
  },
  noteCard: {
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  studyBuddyCard: {
    borderLeftWidth: 4,
    borderLeftColor: Colors.accent,
  },
  noteCardTablet: {
    padding: 20,
    borderRadius: 20,
    marginBottom: 16,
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
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  topicIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  topicIconTablet: {
    fontSize: 14,
    marginRight: 6,
  },
  topicName: {
    fontSize: 12,
    fontWeight: '500',
  },
  topicNameTablet: {
    fontSize: 14,
  },
  noteTime: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  noteTimeTablet: {
    fontSize: 14,
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 12,
    lineHeight: 22,
  },
  noteTitleTablet: {
    fontSize: 18,
    lineHeight: 26,
  },
  noteFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  durationText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginLeft: 6,
  },
  durationTextTablet: {
    fontSize: 14,
    marginLeft: 8,
  },
  summaryBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent + '20',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  summaryBadge: {
    fontSize: 12,
    color: Colors.accent,
    marginLeft: 4,
  },
  summaryBadgeTablet: {
    fontSize: 14,
    marginLeft: 6,
  },
  emptyNotes: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 60,
  },
  emptyNotesIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: Colors.backgroundTertiary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyNotesText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  emptyNotesTextTablet: {
    fontSize: 18,
  },
});

export default CalendarScreen;
