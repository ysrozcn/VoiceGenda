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
  useWindowDimensions,
} from 'react-native';
import { Audio } from 'expo-av';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { useTranslation } from 'react-i18next';
import { Colors } from '../constants/colors';
import { TopicIcon } from '../components/TopicIcon';
import { useApp } from '../context/AppContext';
import { usePremium } from '../context/PremiumContext';
import { useLanguage } from '../context/LanguageContext';
import { formatDateTime, formatDuration, formatDurationLong } from '../utils/dateUtils';
import { getCachedAudioUri } from '../utils/audioCache';
import { generateSummaryFromAudio, generateQuizFromNote, generateMindMapFromNote } from '../services/geminiService';
import { RootStackParamList } from '../navigation/types';
import { Quiz, MindMap } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, 'NoteDetail'>;

const NoteDetailScreen: React.FC = () => {
  const { t } = useTranslation();
  const { locale } = useLanguage();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { noteId } = route.params;
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const { state, updateNote, deleteNote, addQuiz, getTopicById, getQuizzesByNote } = useApp();
  const { isPremium, checkFeature, recordUsage } = usePremium();
  const note = state.notes.find((n) => n.id === noteId);
  const topic = note ? getTopicById(note.topicId) : undefined;
  const quizzes = note ? getQuizzesByNote(noteId) : [];

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [isGeneratingMindMap, setIsGeneratingMindMap] = useState(false);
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
        <Text style={styles.errorText}>{t('noteDetail.notFound')}</Text>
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
          const playUri = await getCachedAudioUri(note.audioUri);
          const { sound } = await Audio.Sound.createAsync(
            { uri: playUri },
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
      Alert.alert(t('common.error'), t('noteDetail.audioPlayError'));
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
    const { allowed, message } = await checkFeature('summaries');
    if (!allowed) {
      Alert.alert(t('noteDetail.limitExceeded'), message || t('noteDetail.summaryLimitMessage'), [
        { text: t('common.ok') },
        { text: t('noteDetail.goToPremium'), onPress: () => navigation.navigate('Subscription') },
      ]);
      return;
    }
    setIsGeneratingSummary(true);
    try {
      const summary = await generateSummaryFromAudio(note.audioUri, locale);
      await updateNote({ ...note, summary });
      await recordUsage('summaries');
      Alert.alert(t('common.success'), t('noteDetail.summarySuccess'));
    } catch (error) {
      console.error('Özet oluşturulurken hata:', error);
      Alert.alert(t('common.error'), t('noteDetail.summaryError'));
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleGenerateQuiz = async () => {
    const count = parseInt(questionCount, 10);
    if (isNaN(count) || count < 1 || count > 20) {
      Alert.alert(t('common.error'), t('noteDetail.quizCountError'));
      return;
    }

    const { allowed, message } = await checkFeature('quizzes', count);
    if (!allowed) {
      Alert.alert(t('noteDetail.limitExceeded'), message || t('noteDetail.quizLimitMessage'), [
        { text: t('common.ok') },
        { text: t('noteDetail.goToPremium'), onPress: () => navigation.navigate('Subscription') },
      ]);
      return;
    }

    setShowQuizModal(false);
    setIsGeneratingQuiz(true);

    try {
      const questions = await generateQuizFromNote(
        note.audioUri,
        note.summary,
        note.transcription,
        count,
        locale
      );

      const newQuiz: Quiz = {
        id: generateId(),
        noteId: note.id,
        title: `${note.title} - Quiz`,
        questions,
        createdAt: new Date(),
      };

      await addQuiz(newQuiz);
      await recordUsage('quizzes');
      Alert.alert(t('common.success'), t('noteDetail.quizSuccess', { count: questions.length }));
      navigation.navigate('Quiz', { quizId: newQuiz.id });
    } catch (error) {
      console.error('Quiz oluşturulurken hata:', error);
      Alert.alert(t('common.error'), t('noteDetail.quizError'));
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleGenerateMindMap = async () => {
    // Eğer zaten mind map varsa, direkt açalım
    if (note.mindMap) {
      navigation.navigate('MindMap', { noteId: note.id });
      return;
    }

    const { allowed, message } = await checkFeature('mindMaps');
    if (!allowed) {
      Alert.alert(t('noteDetail.limitExceeded'), message || t('noteDetail.mindMapLimitMessage'), [
        { text: t('common.ok') },
        { text: t('noteDetail.goToPremium'), onPress: () => navigation.navigate('Subscription') },
      ]);
      return;
    }

    setIsGeneratingMindMap(true);
    try {
      const mindMap = await generateMindMapFromNote(
        note.title,
        note.audioUri,
        note.summary,
        note.transcription,
        locale
      );

      await updateNote({ ...note, mindMap });
      await recordUsage('mindMaps');
      Alert.alert(t('common.success'), t('noteDetail.mindMapSuccess'), [
        {
          text: t('common.view'),
          onPress: () => navigation.navigate('MindMap', { noteId: note.id }),
        },
      ]);
    } catch (error) {
      console.error('Beyin haritası oluşturulurken hata:', error);
      Alert.alert(t('common.error'), t('noteDetail.mindMapError'));
    } finally {
      setIsGeneratingMindMap(false);
    }
  };

  const handleDeleteNote = () => {
    Alert.alert(
      t('noteDetail.deleteNote'),
      t('noteDetail.deleteNoteConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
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
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={isTablet ? 28 : 24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleDeleteNote} style={styles.headerButton}>
          <Ionicons name="trash-outline" size={isTablet ? 26 : 22} color={Colors.error} />
        </TouchableOpacity>
      </View>

      <ScrollView style={[styles.content, isTablet && styles.contentTablet]} showsVerticalScrollIndicator={false}>
        {/* Topic badge */}
        <View style={[styles.topicBadge, { backgroundColor: topic?.color + '30' }]}>
          <TopicIcon icon={topic?.icon} size={isTablet ? 20 : 18} color={topic?.color ?? Colors.textPrimary} />
          <Text style={[styles.topicName, isTablet && styles.topicNameTablet, { color: topic?.color }]}>{topic?.name}</Text>
        </View>

        {/* Title */}
        <Text style={[styles.title, isTablet && styles.titleTablet]}>{note.title}</Text>
        <Text style={[styles.date, isTablet && styles.dateTablet]}>{formatDateTime(new Date(note.createdAt))}</Text>

        {/* Audio Player */}
        <View style={[styles.playerContainer, isTablet && styles.playerContainerTablet]}>
          <TouchableOpacity style={[styles.playButton, isTablet && styles.playButtonTablet]} onPress={togglePlayback}>
            <Ionicons 
              name={isPlaying ? 'pause' : 'play'} 
              size={isTablet ? 32 : 24} 
              color={Colors.textPrimary}
              style={{ marginLeft: isPlaying ? 0 : 3 }} 
            />
          </TouchableOpacity>

          <View style={styles.playerInfo}>
            <View style={[styles.progressBarContainer, isTablet && styles.progressBarContainerTablet]}>
              <View style={[styles.progressBar, { width: `${progressPercentage}%` }]} />
            </View>
            <View style={styles.timeContainer}>
              <Text style={[styles.timeText, isTablet && styles.timeTextTablet]}>{formatDuration(playbackPosition)}</Text>
              <Text style={[styles.timeText, isTablet && styles.timeTextTablet]}>{formatDuration(note.duration)}</Text>
            </View>
          </View>
        </View>

        {/* Duration info */}
        <View style={styles.durationInfoContainer}>
          <Ionicons name="mic" size={isTablet ? 18 : 16} color={Colors.textSecondary} />
          <Text style={[styles.durationInfo, isTablet && styles.durationInfoTablet]}>
            {t('noteDetail.recordingDuration')} {formatDurationLong(note.duration)}
          </Text>
        </View>

        {/* AI Actions */}
        <View style={[styles.actionsContainer, isTablet && styles.actionsContainerTablet]}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="flash" size={isTablet ? 22 : 18} color={Colors.accent} />
            <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>{t('noteDetail.aiTools')}</Text>
          </View>

          <TouchableOpacity
            style={[styles.actionButton, isTablet && styles.actionButtonTablet, isGeneratingSummary && styles.actionButtonDisabled]}
            onPress={handleGenerateSummary}
            disabled={isGeneratingSummary}
          >
            {isGeneratingSummary ? (
              <ActivityIndicator color={Colors.textPrimary} size={isTablet ? 'large' : 'small'} />
            ) : (
              <>
                <View style={[styles.actionIconContainer, { backgroundColor: Colors.accent + '20' }]}>
                  <Ionicons name="sparkles" size={isTablet ? 28 : 24} color={Colors.accent} />
                </View>
                <View style={styles.actionContent}>
                  <Text style={[styles.actionTitle, isTablet && styles.actionTitleTablet]}>
                    {note.summary ? t('noteDetail.refreshSummary') : t('noteDetail.createSummary')}
                  </Text>
                  <Text style={[styles.actionDescription, isTablet && styles.actionDescriptionTablet]}>
                    {t('noteDetail.summaryFromAudio')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textMuted} />
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionButton,
              isTablet && styles.actionButtonTablet,
              isGeneratingQuiz && styles.actionButtonDisabled,
              styles.actionButtonHighlight,
            ]}
            onPress={() => setShowQuizModal(true)}
            disabled={isGeneratingQuiz}
          >
            {isGeneratingQuiz ? (
              <ActivityIndicator color={Colors.textPrimary} size={isTablet ? 'large' : 'small'} />
            ) : (
              <>
                <View style={[styles.actionIconContainer, { backgroundColor: Colors.accent + '25' }]}>
                  <Ionicons name="help-circle" size={isTablet ? 28 : 24} color={Colors.accent} />
                </View>
                <View style={styles.actionContent}>
                  <Text style={[styles.actionTitle, isTablet && styles.actionTitleTablet]}>{t('noteDetail.createQuiz')}</Text>
                  <Text style={[styles.actionDescription, isTablet && styles.actionDescriptionTablet]}>
                    {t('noteDetail.quizFromNote')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textMuted} />
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, isTablet && styles.actionButtonTablet, isGeneratingMindMap && styles.actionButtonDisabled]}
            onPress={handleGenerateMindMap}
            disabled={isGeneratingMindMap}
          >
            {isGeneratingMindMap ? (
              <ActivityIndicator color={Colors.textPrimary} size={isTablet ? 'large' : 'small'} />
            ) : (
              <>
                <View style={[styles.actionIconContainer, { backgroundColor: Colors.accentSecondary + '20' }]}>
                  <Ionicons name="git-network" size={isTablet ? 28 : 24} color={Colors.accentSecondary} />
                </View>
                <View style={styles.actionContent}>
                  <Text style={[styles.actionTitle, isTablet && styles.actionTitleTablet]}>
                    {note.mindMap ? t('noteDetail.viewMindMap') : t('noteDetail.createMindMap')}
                  </Text>
                  <Text style={[styles.actionDescription, isTablet && styles.actionDescriptionTablet]}>
                    {note.mindMap ? t('noteDetail.mindMapOpen') : t('noteDetail.mindMapCreate')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textMuted} />
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Summary */}
        {note.summary && (
          <View style={[styles.summaryContainer, isTablet && styles.summaryContainerTablet]}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="document-text" size={isTablet ? 22 : 18} color={Colors.primary} />
              <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>{t('noteDetail.summary')}</Text>
            </View>

            <View style={styles.summarySection}>
              <Text style={[styles.summarySubtitle, isTablet && styles.summarySubtitleTablet]}>{t('noteDetail.mainPoints')}</Text>
              {note.summary.mainPoints.map((point, index) => (
                <View key={index} style={styles.mainPointItem}>
                  <Ionicons name="checkmark-circle" size={isTablet ? 18 : 16} color={Colors.primary} style={{ marginTop: 2 }} />
                  <Text style={[styles.mainPointText, isTablet && styles.mainPointTextTablet]}>{point}</Text>
                </View>
              ))}
            </View>

            <View style={styles.summarySection}>
              <Text style={[styles.summarySubtitle, isTablet && styles.summarySubtitleTablet]}>{t('noteDetail.detailedSummary')}</Text>
              <Text style={[styles.detailedSummaryText, isTablet && styles.detailedSummaryTextTablet]}>
                {note.summary.detailedSummary}
              </Text>
            </View>

            {note.summary.keywords.length > 0 && (
              <View style={styles.summarySection}>
                <Text style={[styles.summarySubtitle, isTablet && styles.summarySubtitleTablet]}>{t('noteDetail.keywords')}</Text>
                <View style={styles.keywordsContainer}>
                  {note.summary.keywords.map((keyword, index) => (
                    <View key={index} style={[styles.keywordTag, isTablet && styles.keywordTagTablet]}>
                      <Text style={[styles.keywordText, isTablet && styles.keywordTextTablet]}>{keyword}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* Quizzes */}
        {quizzes.length > 0 && (
          <View style={[styles.quizzesContainer, isTablet && styles.quizzesContainerTablet]}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="school" size={isTablet ? 22 : 18} color={Colors.accentSecondary} />
              <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>{t('noteDetail.quizzes')}</Text>
            </View>
            {quizzes.map((quiz) => (
              <TouchableOpacity
                key={quiz.id}
                style={[styles.quizItem, isTablet && styles.quizItemTablet]}
                onPress={() => navigation.navigate('Quiz', { quizId: quiz.id })}
              >
                <View style={styles.quizContent}>
                  <Text style={[styles.quizTitle, isTablet && styles.quizTitleTablet]}>{quiz.title}</Text>
                  <Text style={[styles.quizInfo, isTablet && styles.quizInfoTablet]}>
                    {quiz.questions.length} {t('noteDetail.questionsCount')} • {formatDateTime(new Date(quiz.createdAt))}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textMuted} />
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
            <Text style={styles.modalTitle}>{t('noteDetail.quizModalTitle')}</Text>
            <Text style={styles.modalDescription}>
              {t('noteDetail.quizModalDesc')}
              {!isPremium && t('noteDetail.quizModalFreeHint')}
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
                <Text style={styles.modalButtonCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalButtonConfirm}
                onPress={handleGenerateQuiz}
              >
                <Text style={styles.modalButtonConfirmText}>{t('noteDetail.create')}</Text>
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
  headerTablet: {
    paddingHorizontal: 40,
    paddingTop: 70,
  },
  headerButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  contentTablet: {
    paddingHorizontal: 60,
    maxWidth: 900,
    alignSelf: 'center',
    width: '100%',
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
  topicIconTablet: {
    fontSize: 18,
    marginRight: 8,
  },
  topicName: {
    fontSize: 14,
    fontWeight: '500',
  },
  topicNameTablet: {
    fontSize: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  titleTablet: {
    fontSize: 36,
    marginBottom: 12,
  },
  date: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 24,
  },
  dateTablet: {
    fontSize: 16,
    marginBottom: 32,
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
  playerContainerTablet: {
    padding: 24,
    borderRadius: 20,
    marginBottom: 20,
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
  playButtonTablet: {
    width: 72,
    height: 72,
    borderRadius: 36,
    marginRight: 24,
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
  progressBarContainerTablet: {
    height: 8,
    borderRadius: 4,
    marginBottom: 12,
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
  timeTextTablet: {
    fontSize: 14,
  },
  durationInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  durationInfo: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginLeft: 8,
  },
  durationInfoTablet: {
    fontSize: 16,
    marginLeft: 10,
  },
  actionsContainer: {
    marginBottom: 24,
  },
  actionsContainerTablet: {
    marginBottom: 32,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginLeft: 8,
  },
  sectionTitleTablet: {
    fontSize: 22,
    marginLeft: 10,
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
  actionButtonTablet: {
    padding: 20,
    borderRadius: 20,
    marginBottom: 16,
  },
  actionButtonHighlight: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
    backgroundColor: Colors.accent + '12',
    borderColor: Colors.accent + '35',
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  actionIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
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
  actionTitleTablet: {
    fontSize: 18,
    marginBottom: 6,
  },
  actionDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  actionDescriptionTablet: {
    fontSize: 15,
  },
  summaryContainer: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryContainerTablet: {
    padding: 28,
    borderRadius: 20,
    marginBottom: 32,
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
  summarySubtitleTablet: {
    fontSize: 16,
    marginBottom: 16,
  },
  mainPointItem: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  mainPointText: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    lineHeight: 22,
    marginLeft: 10,
  },
  mainPointTextTablet: {
    fontSize: 17,
    lineHeight: 26,
    marginLeft: 12,
  },
  detailedSummaryText: {
    fontSize: 15,
    color: Colors.textSecondary,
    lineHeight: 24,
  },
  detailedSummaryTextTablet: {
    fontSize: 17,
    lineHeight: 28,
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
  keywordTagTablet: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  keywordText: {
    fontSize: 13,
    color: Colors.primary,
  },
  keywordTextTablet: {
    fontSize: 15,
  },
  quizzesContainer: {
    marginBottom: 24,
  },
  quizzesContainerTablet: {
    marginBottom: 32,
  },
  quizItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quizItemTablet: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
  },
  quizContent: {
    flex: 1,
  },
  quizTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  quizTitleTablet: {
    fontSize: 18,
    marginBottom: 6,
  },
  quizInfo: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  quizInfoTablet: {
    fontSize: 15,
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
