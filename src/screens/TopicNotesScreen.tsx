import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatDuration } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/types';
import { VoiceNote } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, 'TopicNotes'>;

const TopicNotesScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { topicId } = route.params;

  const { getTopicById, getNotesByTopic } = useApp();
  const topic = getTopicById(topicId);
  const notes = getNotesByTopic(topicId).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (!topic) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Kategori bulunamadı</Text>
      </View>
    );
  }

  const renderNote = ({ item }: { item: VoiceNote }) => (
    <TouchableOpacity
      style={styles.noteCard}
      onPress={() => navigation.navigate('NoteDetail', { noteId: item.id })}
      activeOpacity={0.7}
    >
      <Text style={styles.noteTitle} numberOfLines={2}>
        {item.title}
      </Text>

      <Text style={styles.noteDate}>
        {formatDateTime(new Date(item.createdAt))}
      </Text>

      <View style={styles.noteFooter}>
        <View style={styles.durationContainer}>
          <Text style={styles.durationIcon}>🎙️</Text>
          <Text style={styles.durationText}>{formatDuration(item.duration)}</Text>
        </View>

        {item.summary && (
          <View style={styles.summaryBadge}>
            <Text style={styles.summaryIcon}>✨</Text>
            <Text style={styles.summaryText}>Özet</Text>
          </View>
        )}
      </View>

      {item.summary && (
        <Text style={styles.summaryPreview} numberOfLines={2}>
          {item.summary.detailedSummary}
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>←</Text>
        </TouchableOpacity>
        <View style={[styles.topicBadge, { backgroundColor: topic.color + '30' }]}>
          <Text style={styles.topicIcon}>{topic.icon}</Text>
          <Text style={[styles.topicName, { color: topic.color }]}>{topic.name}</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <Text style={styles.statsText}>
          {notes.length} not
        </Text>
      </View>

      {/* Notes list */}
      {notes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📭</Text>
          <Text style={styles.emptyTitle}>Henüz not yok</Text>
          <Text style={styles.emptyDescription}>
            Bu kategoride henüz sesli not bulunmuyor
          </Text>
          <TouchableOpacity
            style={styles.emptyButton}
            onPress={() => navigation.navigate('Record')}
          >
            <Text style={styles.emptyButtonText}>Kayıt Başlat</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notes}
          renderItem={renderNote}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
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
  backButton: {
    fontSize: 28,
    color: Colors.textPrimary,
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
  topicName: {
    fontSize: 16,
    fontWeight: '600',
  },
  statsContainer: {
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  statsText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  noteCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noteTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 8,
    lineHeight: 24,
  },
  noteDate: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 12,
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
  durationIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  durationText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent + '20',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  summaryIcon: {
    fontSize: 12,
    marginRight: 4,
  },
  summaryText: {
    fontSize: 12,
    color: Colors.accent,
  },
  summaryPreview: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 20,
    marginTop: 8,
    fontStyle: 'italic',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  emptyButton: {
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  emptyButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  errorText: {
    color: Colors.error,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 100,
  },
});

export default TopicNotesScreen;
