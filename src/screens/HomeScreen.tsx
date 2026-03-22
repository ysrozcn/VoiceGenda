import React, { useMemo, useCallback, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  Image,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { TopicIcon } from '../components/TopicIcon';
import { useApp } from '../context/AppContext';
import { usePremium } from '../context/PremiumContext';
import { groupNotesByDay, formatDate, formatTime, formatDuration } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const HomeScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { state, getTopicById, refreshNotes } = useApp();
  const { isPremium, isStudyBuddyPremium } = usePremium();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isTablet = width >= 768;
  const emptyScrollBottomPad = 24 + insets.bottom + 72;

  const [refreshing, setRefreshing] = useState(false);
  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinLoop = useRef<Animated.CompositeAnimation | null>(null);

  const startSpin = useCallback(() => {
    spinAnim.setValue(0);
    spinLoop.current = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      })
    );
    spinLoop.current.start();
  }, [spinAnim]);

  const stopSpin = useCallback(() => {
    spinLoop.current?.stop();
    spinAnim.setValue(0);
  }, [spinAnim]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    startSpin();
    try {
      await refreshNotes();
    } finally {
      stopSpin();
      setRefreshing(false);
    }
  }, [refreshing, refreshNotes, startSpin, stopSpin]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  // Ekrana her dönüşte Firestore'dan güncelle (çok cihaz desteği)
  useFocusEffect(
    useCallback(() => {
      refreshNotes();
    }, [refreshNotes])
  );

  const dayGroups = useMemo(() => groupNotesByDay(state.notes), [state.notes]);

  const renderNote = (note: any) => {
    const topic = getTopicById(note.topicId);
    
    return (
      <TouchableOpacity
        key={note.id}
        style={[
          styles.noteCard,
          note.summary && { borderLeftWidth: 3, borderLeftColor: Colors.accent },
        ]}
        onPress={() => navigation.navigate('NoteDetail', { noteId: note.id })}
        activeOpacity={0.7}
      >
        <View style={styles.noteHeader}>
          <View style={[styles.topicBadge, { backgroundColor: topic?.color + '30' }]}>
            <TopicIcon icon={topic?.icon} size={isTablet ? 18 : 14} color={topic?.color ?? Colors.textPrimary} />
            <Text style={[styles.topicName, { color: topic?.color }]}>
              {topic?.name}
            </Text>
          </View>
          <Text style={styles.noteTime}>{formatTime(new Date(note.createdAt))}</Text>
        </View>

        <Text style={styles.noteTitle} numberOfLines={2}>
          {note.title}
        </Text>

        <View style={styles.noteFooter}>
          <View style={styles.durationContainer}>
            <Ionicons name="mic" size={isTablet ? 18 : 14} color={Colors.textSecondary} />
            <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>{formatDuration(note.duration)}</Text>
          </View>
          
          {note.summary && (
            <View style={styles.summaryBadge}>
              <Ionicons name="sparkles" size={isTablet ? 14 : 12} color={Colors.accent} />
              <Text style={[styles.summaryText, isTablet && styles.summaryTextTablet]}>{t('home.summaryAvailable')}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderDayGroup = ({ item }: { item: any }) => (
    <View style={styles.dayGroup}>
      <View style={styles.dateHeader}>
        <View style={styles.dateLine} />
        <Text style={styles.dateText}>{formatDate(item.date)}</Text>
        <View style={styles.dateLine} />
      </View>
      {item.notes.map(renderNote)}
    </View>
  );

  const renderHomeTop = () => (
    <>
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <View>
          <View style={styles.greetingRow}>
            <Text style={[styles.greeting, isTablet && styles.greetingTablet]}>{t('home.greeting')}</Text>
          </View>
          <Text style={[styles.title, isTablet && styles.titleTablet]}>{t('home.title')}</Text>
        </View>
        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={[styles.refreshButton, isTablet && styles.refreshButtonTablet]}
            onPress={handleRefresh}
            disabled={refreshing}
            activeOpacity={0.7}
          >
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <Ionicons
                name="refresh"
                size={isTablet ? 24 : 20}
                color={refreshing ? Colors.primary : Colors.textSecondary}
              />
            </Animated.View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.addButton, isTablet && styles.addButtonTablet]}
            onPress={() => navigation.navigate('Record')}
          >
            <Ionicons name="add" size={isTablet ? 32 : 28} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{state.notes.length}</Text>
          <Text style={styles.statLabel}>{t('home.totalNotes')}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{state.topics.length}</Text>
          <Text style={styles.statLabel}>{t('home.category')}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{state.quizzes.length}</Text>
          <Text style={styles.statLabel}>{t('home.quiz')}</Text>
        </View>
      </View>

      {!isPremium && !isStudyBuddyPremium && (
        <>
          <TouchableOpacity
            style={[styles.premiumBanner, styles.studyBuddyBanner]}
            onPress={() => navigation.navigate('StudyBuddySubscription')}
            activeOpacity={0.8}
          >
            <Ionicons name="school" size={24} color={Colors.primary} />
            <View style={styles.premiumBannerTextContainer}>
              <Text style={[styles.premiumBannerTitle, { color: Colors.primary }]}>
                {t('home.tryStudyBuddy')}
              </Text>
              <Text style={styles.premiumBannerText}>
                {t('home.tryStudyBuddyDesc')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.premiumBanner}
            onPress={() => navigation.navigate('Subscription')}
            activeOpacity={0.8}
          >
            <Ionicons name="diamond-outline" size={20} color={Colors.accent} />
            <View style={styles.premiumBannerTextContainer}>
              <Text style={styles.premiumBannerTitle}>{t('home.freePlan')}</Text>
              <Text style={styles.premiumBannerText}>
                {t('home.freePlanDesc')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </>
      )}

      {isPremium && !isStudyBuddyPremium && (
        <TouchableOpacity
          style={[styles.premiumBanner, styles.studyBuddyBanner]}
          onPress={() => navigation.navigate('StudyBuddySubscription')}
          activeOpacity={0.8}
        >
          <Ionicons name="school" size={24} color={Colors.primary} />
          <View style={styles.premiumBannerTextContainer}>
            <Text style={[styles.premiumBannerTitle, { color: Colors.primary }]}>
              {t('home.tryStudyBuddy')}
            </Text>
            <Text style={styles.premiumBannerText}>
              {t('home.tryStudyBuddyDesc')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
        </TouchableOpacity>
      )}
    </>
  );

  return (
    <View style={styles.container}>
      {state.notes.length === 0 ? (
        <ScrollView
          style={styles.emptyScrollView}
          contentContainerStyle={[styles.emptyScrollContent, { paddingBottom: emptyScrollBottomPad }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {renderHomeTop()}
          <View style={styles.emptyContainer}>
            <View style={styles.emptyMascotContainer}>
              <Image
                source={require('../assets/images/mascot.png')}
                style={styles.emptyMascotImage}
                resizeMode="contain"
              />
            </View>
            <Text style={[styles.emptyTitle, isTablet && styles.emptyTitleTablet]}>{t('home.noNotesYet')}</Text>
            <Text style={[styles.emptyDescription, isTablet && styles.emptyDescriptionTablet]}>
              {t('home.noNotesDesc')}
            </Text>
            <TouchableOpacity
              style={[styles.emptyButton, isTablet && styles.emptyButtonTablet]}
              onPress={() => navigation.navigate('Record')}
            >
              <Ionicons name="mic" size={isTablet ? 22 : 18} color={Colors.textPrimary} style={{ marginRight: 8 }} />
              <Text style={[styles.emptyButtonText, isTablet && styles.emptyButtonTextTablet]}>{t('home.startRecording')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <>
          {renderHomeTop()}
          <FlatList
            data={dayGroups}
            renderItem={renderDayGroup}
            keyExtractor={(item) => item.date.toISOString()}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  emptyScrollView: {
    flex: 1,
  },
  emptyScrollContent: {
    flexGrow: 1,
  },
  premiumBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent + '15',
    borderWidth: 1,
    borderColor: Colors.accent + '40',
    borderRadius: 16,
    marginHorizontal: 20,
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  studyBuddyBanner: {
    backgroundColor: Colors.primary + '15',
    borderColor: Colors.primary + '50',
    borderWidth: 2,
    borderLeftWidth: 4,
    borderLeftColor: Colors.accent,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  premiumBannerTextContainer: {
    flex: 1,
  },
  premiumBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.accent,
    marginBottom: 2,
  },
  premiumBannerText: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  headerTablet: {
    paddingHorizontal: 40,
    paddingTop: 70,
    paddingBottom: 28,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  waveIcon: {
    marginLeft: 6,
  },
  greeting: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  greetingTablet: {
    fontSize: 20,
    marginBottom: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  titleTablet: {
    fontSize: 36,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  refreshButtonTablet: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  addButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
  },
  addButtonTablet: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 24,
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  dayGroup: {
    marginBottom: 24,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  dateLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dateText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginHorizontal: 16,
    fontWeight: '500',
  },
  noteCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  topicBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  topicIcon: {
    fontSize: 12,
    marginRight: 6,
  },
  topicName: {
    fontSize: 12,
    fontWeight: '500',
  },
  noteTime: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  noteTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 12,
    lineHeight: 22,
  },
  noteFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  durationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },
  durationText: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginLeft: 6,
  },
  durationTextTablet: {
    fontSize: 15,
    marginLeft: 8,
  },
  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent + '20',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  summaryText: {
    fontSize: 12,
    color: Colors.accent,
    marginLeft: 4,
  },
  summaryTextTablet: {
    fontSize: 14,
    marginLeft: 6,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingTop: 8,
    paddingBottom: 8,
  },
  emptyMascotContainer: {
    width: 160,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  emptyMascotImage: {
    width: '100%',
    height: '100%',
    opacity: 0.8,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  emptyTitleTablet: {
    fontSize: 28,
    marginBottom: 12,
  },
  emptyDescription: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  emptyDescriptionTablet: {
    fontSize: 18,
    lineHeight: 28,
    marginBottom: 40,
    maxWidth: 400,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  emptyButtonTablet: {
    paddingVertical: 18,
    paddingHorizontal: 40,
    borderRadius: 16,
  },
  emptyButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  emptyButtonTextTablet: {
    fontSize: 18,
  },
});

export default HomeScreen;
