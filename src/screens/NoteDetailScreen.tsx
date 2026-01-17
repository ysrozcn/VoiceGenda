import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  TextInput,
  Modal,
} from 'react-native';
import { Audio } from 'expo-av';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { formatDateTime, formatDuration, formatDurationLong } from '../utils/dateUtils';
import { generateSummaryFromAudio, generateQuizFromNote } from '../services/geminiService';
import { RootStackParamList } from '../navigation/types';
import { Quiz } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, 'NoteDetail'>;

const NoteDetailScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { noteId } = route.params;

  const { state, updateNote, deleteNote, addQuiz, getTopicById, getQuizzesByNote } = useApp();
  const note = state.notes.find((n) => n.id === noteId);
  const topic = note ? getTopicById(note.topicId) : undefined;
  const quizzes = note ? getQuizzesByNote(noteId) : [];

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [questionCount, setQuestionCount] = useState('5');

  const soundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    // Component yüklendiğinde ses modunu hoparlör için ayarla
    const setupAudioMode = async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false, // Android: hoparlörden çal
          allowsRecordingIOS: false,
        });
      } catch (error) {
        console.error('Audio modu ayarlanırken hata:', error);
      }
    };
    setupAudioMode();

    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  if (!note) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Not bulunamadı</Text>
      </View>
    );
  }

  const togglePlayback = async () => {
    try {
      if (isPlaying && soundRef.current) {
        await soundRef.current.pauseAsync();
        setIsPlaying(false);
      } else {
        // Ses modunu ayarla - hoparlörden çalması için
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false, // Android: hoparlörden çal (ankesörden değil)
          allowsRecordingIOS: false,
        });

        if (!soundRef.current) {
          const { sound } = await Audio.Sound.createAsync(
            { uri: note.audioUri },
            { 
              shouldPlay: true,
              volume: 1.0, // Maksimum ses seviyesi
              isMuted: false,
            },
            onPlaybackStatusUpdate
          );
          soundRef.current = sound;
          // Ses seviyesini maksimuma ayarla ve hoparlörden çal
          await sound.setVolumeAsync(1.0);
        } else {
          await soundRef.current.setVolumeAsync(1.0);
          await soundRef.current.playAsync();
        }
        setIsPlaying(true);
      }
    } catch (error) {
      console.error('Ses oynatılırken hata:', error);
      Alert.alert('Hata', 'Ses dosyası oynatılamadı.');
    }
  };

  const onPlaybackStatusUpdate = (status: any) => {
    if (status.isLoaded) {
      setPlaybackPosition(status.positionMillis / 1000);
      if (status.didJustFinish) {
        setIsPlaying(false);
        setPlaybackPosition(0);
        soundRef.current?.setPositionAsync(0);
      }
    }
  };

  const handleGenerateSummary = async () => {
    setIsGeneratingSummary(true);
    try {
      const summary = await generateSummaryFromAudio(note.audioUri);
      await updateNote({ ...note, summary });
      Alert.alert('Başarılı', 'Özet oluşturuldu!');
    } catch (error) {
      console.error('Özet oluşturulurken hata:', error);
      Alert.alert('Hata', 'Özet oluşturulurken bir hata oluştu. Lütfen tekrar deneyin.');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleGenerateQuiz = async () => {
    const count = parseInt(questionCount, 10);
    if (isNaN(count) || count < 1 || count > 20) {
      Alert.alert('Hata', 'Lütfen 1-20 arasında bir soru sayısı girin.');
      return;
    }

    setShowQuizModal(false);
    setIsGeneratingQuiz(true);

    try {
      const questions = await generateQuizFromNote(
        note.audioUri,
        note.summary,
        note.transcription,
        count
      );

      const newQuiz: Quiz = {
        id: generateId(),
        noteId: note.id,
        title: `${note.title} - Quiz`,
        questions,
        createdAt: new Date(),
      };

      await addQuiz(newQuiz);
      Alert.alert('Başarılı', `${questions.length} soruluk quiz oluşturuldu!`);
      navigation.navigate('Quiz', { quizId: newQuiz.id });
    } catch (error) {
      console.error('Quiz oluşturulurken hata:', error);
      Alert.alert('Hata', 'Quiz oluşturulurken bir hata oluştu. Lütfen tekrar deneyin.');
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleDeleteNote = () => {
    Alert.alert(
      'Notu Sil',
      'Bu notu silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            await deleteNote(noteId);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const progressPercentage = note.duration > 0 ? (playbackPosition / note.duration) * 100 : 0;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>←</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleDeleteNote}>
          <Text style={styles.deleteButton}>🗑️</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Topic badge */}
        <View style={[styles.topicBadge, { backgroundColor: topic?.color + '30' }]}>
          <Text style={styles.topicIcon}>{topic?.icon}</Text>
          <Text style={[styles.topicName, { color: topic?.color }]}>{topic?.name}</Text>
        </View>

        {/* Title */}
        <Text style={styles.title}>{note.title}</Text>
        <Text style={styles.date}>{formatDateTime(new Date(note.createdAt))}</Text>

        {/* Audio Player */}
        <View style={styles.playerContainer}>
          <TouchableOpacity style={styles.playButton} onPress={togglePlayback}>
            <Text style={styles.playButtonIcon}>{isPlaying ? '⏸️' : '▶️'}</Text>
          </TouchableOpacity>

          <View style={styles.playerInfo}>
            <View style={styles.progressBarContainer}>
              <View style={[styles.progressBar, { width: `${progressPercentage}%` }]} />
            </View>
            <View style={styles.timeContainer}>
              <Text style={styles.timeText}>{formatDuration(playbackPosition)}</Text>
              <Text style={styles.timeText}>{formatDuration(note.duration)}</Text>
            </View>
          </View>
        </View>

        {/* Duration info */}
        <Text style={styles.durationInfo}>
          🎙️ Kayıt süresi: {formatDurationLong(note.duration)}
        </Text>

        {/* AI Actions */}
        <View style={styles.actionsContainer}>
          <Text style={styles.sectionTitle}>AI Araçları</Text>

          <TouchableOpacity
            style={[styles.actionButton, isGeneratingSummary && styles.actionButtonDisabled]}
            onPress={handleGenerateSummary}
            disabled={isGeneratingSummary}
          >
            {isGeneratingSummary ? (
              <ActivityIndicator color={Colors.textPrimary} />
            ) : (
              <>
                <Text style={styles.actionIcon}>✨</Text>
                <View style={styles.actionContent}>
                  <Text style={styles.actionTitle}>
                    {note.summary ? 'Özeti Yenile' : 'AI Özet Oluştur'}
                  </Text>
                  <Text style={styles.actionDescription}>
                    Ses kaydından detaylı özet ve ana noktalar
                  </Text>
                </View>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, isGeneratingQuiz && styles.actionButtonDisabled]}
            onPress={() => setShowQuizModal(true)}
            disabled={isGeneratingQuiz}
          >
            {isGeneratingQuiz ? (
              <ActivityIndicator color={Colors.textPrimary} />
            ) : (
              <>
                <Text style={styles.actionIcon}>📝</Text>
                <View style={styles.actionContent}>
                  <Text style={styles.actionTitle}>Quiz Oluştur</Text>
                  <Text style={styles.actionDescription}>
                    Ders notundan çoktan seçmeli sorular
                  </Text>
                </View>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Summary */}
        {note.summary && (
          <View style={styles.summaryContainer}>
            <Text style={styles.sectionTitle}>📋 Özet</Text>

            <View style={styles.summarySection}>
              <Text style={styles.summarySubtitle}>Ana Noktalar</Text>
              {note.summary.mainPoints.map((point, index) => (
                <View key={index} style={styles.mainPointItem}>
                  <Text style={styles.mainPointBullet}>•</Text>
                  <Text style={styles.mainPointText}>{point}</Text>
                </View>
              ))}
            </View>

            <View style={styles.summarySection}>
              <Text style={styles.summarySubtitle}>Detaylı Özet</Text>
              <Text style={styles.detailedSummaryText}>
                {note.summary.detailedSummary}
              </Text>
            </View>

            {note.summary.keywords.length > 0 && (
              <View style={styles.summarySection}>
                <Text style={styles.summarySubtitle}>Anahtar Kelimeler</Text>
                <View style={styles.keywordsContainer}>
                  {note.summary.keywords.map((keyword, index) => (
                    <View key={index} style={styles.keywordTag}>
                      <Text style={styles.keywordText}>{keyword}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* Quizzes */}
        {quizzes.length > 0 && (
          <View style={styles.quizzesContainer}>
            <Text style={styles.sectionTitle}>📚 Quizler</Text>
            {quizzes.map((quiz) => (
              <TouchableOpacity
                key={quiz.id}
                style={styles.quizItem}
                onPress={() => navigation.navigate('Quiz', { quizId: quiz.id })}
              >
                <Text style={styles.quizTitle}>{quiz.title}</Text>
                <Text style={styles.quizInfo}>
                  {quiz.questions.length} soru • {formatDateTime(new Date(quiz.createdAt))}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Quiz Modal */}
      <Modal
        visible={showQuizModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowQuizModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Quiz Oluştur</Text>
            <Text style={styles.modalDescription}>
              Kaç soru oluşturmak istiyorsunuz?
            </Text>

            <TextInput
              style={styles.modalInput}
              value={questionCount}
              onChangeText={setQuestionCount}
              keyboardType="number-pad"
              placeholder="5"
              placeholderTextColor={Colors.textMuted}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalButtonCancel}
                onPress={() => setShowQuizModal(false)}
              >
                <Text style={styles.modalButtonCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalButtonConfirm}
                onPress={handleGenerateQuiz}
              >
                <Text style={styles.modalButtonConfirmText}>Oluştur</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  deleteButton: {
    fontSize: 24,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  topicBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginBottom: 16,
  },
  topicIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  topicName: {
    fontSize: 14,
    fontWeight: '500',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  date: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 24,
  },
  playerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  playButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  playButtonIcon: {
    fontSize: 24,
  },
  playerInfo: {
    flex: 1,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 3,
    marginBottom: 8,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  durationInfo: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 24,
  },
  actionsContainer: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  actionIcon: {
    fontSize: 28,
    marginRight: 16,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  actionDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  summaryContainer: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summarySection: {
    marginBottom: 20,
  },
  summarySubtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.accent,
    marginBottom: 12,
  },
  mainPointItem: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  mainPointBullet: {
    fontSize: 16,
    color: Colors.primary,
    marginRight: 10,
    marginTop: 2,
  },
  mainPointText: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  detailedSummaryText: {
    fontSize: 15,
    color: Colors.textSecondary,
    lineHeight: 24,
  },
  keywordsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  keywordTag: {
    backgroundColor: Colors.primary + '30',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  keywordText: {
    fontSize: 13,
    color: Colors.primary,
  },
  quizzesContainer: {
    marginBottom: 24,
  },
  quizItem: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quizTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  quizInfo: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  errorText: {
    color: Colors.error,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 100,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 20,
    padding: 24,
    width: '80%',
    maxWidth: 320,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalDescription: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalInput: {
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
    padding: 16,
    fontSize: 18,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButtonCancel: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.backgroundTertiary,
    alignItems: 'center',
  },
  modalButtonCancelText: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  modalButtonConfirm: {
    flex: 1,
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  modalButtonConfirmText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});

export default NoteDetailScreen;
