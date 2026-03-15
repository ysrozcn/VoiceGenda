import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { TopicIcon } from '../components/TopicIcon';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatDuration } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/types';
import { VoiceNote } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, 'TopicNotes'>;

const TopicNotesScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { topicId } = route.params;
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const { getTopicById, getNotesByTopic } = useApp();
  const topic = getTopicById(topicId);
  const notes = getNotesByTopic(topicId).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (!topic) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{t('topicNotes.notFound')}</Text>
      </View>
    );
  }

  const renderNote = ({ item }: { item: VoiceNote }) => (
    <TouchableOpacity
      style={[styles.noteCard, isTablet && styles.noteCardTablet]}
      onPress={() => navigation.navigate('NoteDetail', { noteId: item.id })}
      activeOpacity={0.7}
    >
      <Text style={[styles.noteTitle, isTablet && styles.noteTitleTablet]} numberOfLines={2}>
        {item.title}
      </Text>

      <Text style={[styles.noteDate, isTablet && styles.noteDateTablet]}>
        {formatDateTime(new Date(item.createdAt))}
      </Text>

      <View style={styles.noteFooter}>
        <View style={styles.durationContainer}>
          <Ionicons name="mic" size={isTablet ? 16 : 14} color={Colors.textSecondary} />
          <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>{formatDuration(item.duration)}</Text>
        </View>

        {item.summary && (
          <View style={styles.summaryBadge}>
            <Ionicons name="sparkles" size={isTablet ? 14 : 12} color={Colors.accent} />
            <Text style={[styles.summaryText, isTablet && styles.summaryTextTablet]}>{t('topicNotes.summary')}</Text>
          </View>
        )}
      </View>

      {item.summary && (
        <Text style={[styles.summaryPreview, isTablet && styles.summaryPreviewTablet]} numberOfLines={2}>
          {item.summary.detailedSummary}
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButtonContainer}>
          <Ionicons name="arrow-back" size={isTablet ? 28 : 24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={[styles.topicBadge, { backgroundColor: topic.color + '30' }]}>
          <TopicIcon icon={topic.icon} size={isTablet ? 20 : 18} color={topic.color} />
          <Text style={[styles.topicName, isTablet && styles.topicNameTablet, { color: topic.color }]}>{topic.name}</Text>
        </View>
        <View style={{ width: isTablet ? 48 : 40 }} />
      </View>

      {/* Stats */}
      <View style={[styles.statsContainer, isTablet && styles.statsContainerTablet]}>
        <View style={styles.statsRow}>
          <Ionicons name="documents-outline" size={isTablet ? 18 : 16} color={Colors.textSecondary} />
          <Text style={[styles.statsText, isTablet && styles.statsTextTablet]}>
            {notes.length} {t('topicNotes.notesCount')}
          </Text>
        </View>
      </View>

      {/* Notes list */}
      {notes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <Ionicons name="mail-open-outline" size={isTablet ? 72 : 56} color={Colors.textMuted} />
          </View>
          <Text style={[styles.emptyTitle, isTablet && styles.emptyTitleTablet]}>{t('topicNotes.noNotesYet')}</Text>
          <Text style={[styles.emptyDescription, isTablet && styles.emptyDescriptionTablet]}>
            {t('topicNotes.noNotesInCategory')}
          </Text>
          <TouchableOpacity
            style={[styles.emptyButton, isTablet && styles.emptyButtonTablet]}
            onPress={() => navigation.navigate('Record')}
          >
            <Ionicons name="mic" size={isTablet ? 20 : 16} color={Colors.textPrimary} style={{ marginRight: 8 }} />
            <Text style={[styles.emptyButtonText, isTablet && styles.emptyButtonTextTablet]}>{t('topicNotes.startRecording')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notes}
          renderItem={renderNote}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, isTablet && styles.listContentTablet]}
          showsVerticalScrollIndicator={false}
        />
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
  backButtonContainer: {
    padding: 4,
  },
  topicBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  topicIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  topicIconTablet: {
    fontSize: 22,
    marginRight: 10,
  },
  topicName: {
    fontSize: 16,
    fontWeight: '600',
  },
  topicNameTablet: {
    fontSize: 20,
  },
  statsContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  statsContainerTablet: {
    paddingHorizontal: 40,
    marginBottom: 24,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginLeft: 8,
  },
  statsTextTablet: {
    fontSize: 16,
    marginLeft: 10,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  listContentTablet: {
    paddingHorizontal: 40,
    maxWidth: 900,
    alignSelf: 'center',
    width: '100%',
  },
  noteCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noteCardTablet: {
    padding: 20,
    borderRadius: 20,
    marginBottom: 16,
  },
  noteTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
    lineHeight: 24,
  },
  noteTitleTablet: {
    fontSize: 20,
    marginBottom: 10,
    lineHeight: 28,
  },
  noteDate: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  noteDateTablet: {
    fontSize: 15,
    marginBottom: 16,
  },
  noteFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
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
  summaryPreview: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 20,
    marginTop: 8,
    fontStyle: 'italic',
  },
  summaryPreviewTablet: {
    fontSize: 15,
    lineHeight: 24,
    marginTop: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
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
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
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
  errorText: {
    color: Colors.error,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 100,
  },
});

export default TopicNotesScreen;
