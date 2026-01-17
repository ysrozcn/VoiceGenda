import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { groupNotesByDay, formatDate, formatTime, formatDuration } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const HomeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { state, getTopicById } = useApp();

  const dayGroups = useMemo(() => groupNotesByDay(state.notes), [state.notes]);

  const renderNote = (note: any) => {
    const topic = getTopicById(note.topicId);
    
    return (
      <TouchableOpacity
        key={note.id}
        style={styles.noteCard}
        onPress={() => navigation.navigate('NoteDetail', { noteId: note.id })}
        activeOpacity={0.7}
      >
        <View style={styles.noteHeader}>
          <View style={[styles.topicBadge, { backgroundColor: topic?.color + '30' }]}>
            <Text style={styles.topicIcon}>{topic?.icon}</Text>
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
            <Text style={styles.durationIcon}>🎙️</Text>
            <Text style={styles.durationText}>{formatDuration(note.duration)}</Text>
          </View>
          
          {note.summary && (
            <View style={styles.summaryBadge}>
              <Text style={styles.summaryIcon}>✨</Text>
              <Text style={styles.summaryText}>Özet mevcut</Text>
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

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Merhaba! 👋</Text>
          <Text style={styles.title}>Sesli Notların</Text>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate('Record')}
        >
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{state.notes.length}</Text>
          <Text style={styles.statLabel}>Toplam Not</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{state.topics.length}</Text>
          <Text style={styles.statLabel}>Kategori</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statNumber}>{state.quizzes.length}</Text>
          <Text style={styles.statLabel}>Quiz</Text>
        </View>
      </View>

      {/* Notes List */}
      {state.notes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🎙️</Text>
          <Text style={styles.emptyTitle}>Henüz not yok</Text>
          <Text style={styles.emptyDescription}>
            İlk sesli notunuzu kaydetmek için aşağıdaki butona tıklayın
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
          data={dayGroups}
          renderItem={renderDayGroup}
          keyExtractor={(item) => item.date.toISOString()}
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
    paddingBottom: 20,
  },
  greeting: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  addButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  addButtonText: {
    fontSize: 28,
    color: Colors.textPrimary,
    fontWeight: '300',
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
});

export default HomeScreen;
