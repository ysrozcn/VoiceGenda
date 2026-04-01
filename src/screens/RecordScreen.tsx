import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  Animated,
  Modal,
  ScrollView,
  useWindowDimensions,
  Platform,
  Linking,
  KeyboardAvoidingView,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { Colors } from '../constants/colors';
import { TopicIcon } from '../components/TopicIcon';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { uploadRecordingWithFallback } from '../services/storageService';
import { formatDuration } from '../utils/dateUtils';
import { MAX_RECORDING_DURATION_SEC, getAudioDuration } from '../utils/audioUtils';
import { RootStackParamList } from '../navigation/types';
import { RecordingStatus, VoiceNote } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const RecordScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();
  const { isPremium } = usePremium();
  const { state, addNote } = useApp();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [duration, setDuration] = useState(0);
  const [title, setTitle] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('general');
  const [showTopicModal, setShowTopicModal] = useState(false);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const ripple1 = useRef(new Animated.Value(1)).current;
  const ripple2 = useRef(new Animated.Value(1)).current;
  const ripple3 = useRef(new Animated.Value(1)).current;
  const rippleOpacity1 = useRef(new Animated.Value(0.5)).current;
  const rippleOpacity2 = useRef(new Animated.Value(0.4)).current;
  const rippleOpacity3 = useRef(new Animated.Value(0.2)).current;
  const saveInFlightRef = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (recordingRef.current) {
        recordingRef.current.stopAndUnloadAsync();
      }
    };
  }, []);

  // 60 dakika limiti: otomatik durdur
  const maxDurationReachedRef = useRef(false);
  useEffect(() => {
    if (
      recordingStatus === 'recording' &&
      duration >= MAX_RECORDING_DURATION_SEC &&
      recordingRef.current &&
      !maxDurationReachedRef.current
    ) {
      maxDurationReachedRef.current = true;
      const recording = recordingRef.current;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      recording.stopAndUnloadAsync().then(async () => {
        const uri = recording.getURI?.();
        recordingRef.current = null;
        if (uri) {
          const fileName = `recording_${Date.now()}.m4a`;
          const documentDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
          if (documentDir) {
            const newUri = documentDir + fileName;
            await FileSystem.copyAsync({ from: uri, to: newUri });
            setAudioUri(newUri);
            setDuration(MAX_RECORDING_DURATION_SEC);
            setRecordingStatus('stopped');
            Alert.alert(
              t('record.maxDurationReached'),
              t('record.maxDurationMessage'),
              [{ text: t('common.ok') }]
            );
          }
        }
      });
    }
  }, [duration, recordingStatus, t]);

  useEffect(() => {
    if (recordingStatus === 'recording') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.06, duration: 700, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
        ])
      ).start();

      const makeRipple = (scale: Animated.Value, opacity: Animated.Value, delay: number) =>
        Animated.loop(
          Animated.sequence([
            Animated.delay(delay),
            Animated.parallel([
              Animated.timing(scale, { toValue: 2.2, duration: 1800, useNativeDriver: true }),
              Animated.timing(opacity, { toValue: 0, duration: 1800, useNativeDriver: true }),
            ]),
            Animated.parallel([
              Animated.timing(scale, { toValue: 1, duration: 0, useNativeDriver: true }),
              Animated.timing(opacity, { toValue: 0.5, duration: 0, useNativeDriver: true }),
            ]),
          ])
        );

      makeRipple(ripple1, rippleOpacity1, 0).start();
      makeRipple(ripple2, rippleOpacity2, 600).start();
      makeRipple(ripple3, rippleOpacity3, 1200).start();
    } else {
      pulseAnim.setValue(1);
      ripple1.setValue(1);
      ripple2.setValue(1);
      ripple3.setValue(1);
      rippleOpacity1.setValue(0.5);
      rippleOpacity2.setValue(0.4);
      rippleOpacity3.setValue(0.2);
    }
  }, [recordingStatus]);

  const startRecording = async () => {
    try {
      // Önce izin kontrolü yap
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          t('record.micPermissionTitle'),
          t('record.micPermissionMessage'),
          [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('record.goToSettings'), onPress: () => {
              // iOS için Settings'e yönlendirme
              if (Platform.OS === 'ios') {
                Linking.openURL('app-settings:');
              }
            }},
          ]
        );
        return;
      }

      console.log('Audio modu ayarlanıyor...');
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });

      console.log('Kayıt başlatılıyor...');
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );

      console.log('Kayıt başarıyla başlatıldı');
      recordingRef.current = recording;
      maxDurationReachedRef.current = false;
      setRecordingStatus('recording');
      setDuration(0);

      timerRef.current = setInterval(() => {
        setDuration((prev) => Math.min(prev + 1, MAX_RECORDING_DURATION_SEC));
      }, 1000);
    } catch (error: any) {
      console.error('Kayıt başlatılırken hata:', error);
      console.error('Hata detayı:', JSON.stringify(error, null, 2));
      Alert.alert(
        t('common.error'),
        `${error?.message || ''}`,
        [{ text: t('common.ok') }]
      );
    }
  };

  const pauseRecording = async () => {
    if (recordingRef.current && recordingStatus === 'recording') {
      await recordingRef.current.pauseAsync();
      setRecordingStatus('paused');
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const resumeRecording = async () => {
    if (recordingRef.current && recordingStatus === 'paused') {
      await recordingRef.current.startAsync();
      setRecordingStatus('recording');
      timerRef.current = setInterval(() => {
        setDuration((prev) => Math.min(prev + 1, MAX_RECORDING_DURATION_SEC));
      }, 1000);
    }
  };

  const stopRecording = async () => {
    if (recordingRef.current) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }

      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      
      if (uri) {
        // Dosyayı kalıcı dizine kopyala
        // Ses dosyaları cihazın document directory'sinde saklanır
        // iOS: Documents/ klasörü
        // Android: app-specific documents dizini
        const fileName = `recording_${Date.now()}.m4a`;
        // expo-file-system v19 legacy API kullanımı
        const documentDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
        if (!documentDir) {
          throw new Error('Document directory bulunamadı');
        }
        const newUri = documentDir + fileName;
        await FileSystem.copyAsync({ from: uri, to: newUri });
        setAudioUri(newUri);
        console.log('Ses dosyası kaydedildi:', newUri);
      }

      recordingRef.current = null;
      setRecordingStatus('stopped');
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        
        // Dosyayı kalıcı dizine kopyala
        const fileName = `imported_${Date.now()}_${asset.name}`;
        const documentDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
        if (!documentDir) {
          throw new Error('Document directory bulunamadı');
        }
        const newUri = documentDir + fileName;
        await FileSystem.copyAsync({ from: asset.uri, to: newUri });
        
        setAudioUri(newUri);
        setRecordingStatus('stopped');
        
        // Süreyi dosyadan al
        const fileDuration = await getAudioDuration(newUri);
        if (fileDuration > 0) {
          setDuration(fileDuration);
        }
        
        // Dosya adından başlık öner
        const suggestedTitle = asset.name.replace(/\.[^/.]+$/, '');
        if (!title) {
          setTitle(suggestedTitle);
        }
      }
    } catch (error) {
      console.error('Dosya seçilirken hata:', error);
      Alert.alert(t('common.error'), t('record.fileUploadError'));
    }
  };

  const saveNote = async () => {
    if (saveInFlightRef.current || isSaving) return;
    if (!audioUri) {
      Alert.alert(t('common.error'), t('record.noRecordingError'));
      return;
    }

    if (!title.trim()) {
      Alert.alert(t('common.error'), t('record.noTitleError'));
      return;
    }

    Keyboard.dismiss();
    saveInFlightRef.current = true;
    setIsSaving(true);
    try {
      const noteId = generateId();
      // Premium: cloud'a yükle; başarısız olursa local path kullanılır (fallback)
      const finalAudioUri =
        user?.uid && isPremium
          ? await uploadRecordingWithFallback(
              audioUri,
              noteId,
              user.email ?? undefined,
              user.uid
            )
          : audioUri;
      if (user?.uid && isPremium && finalAudioUri !== audioUri) {
        console.log('Ses kaydı Storage\'a yüklendi:', finalAudioUri);
      }

      const newNote: VoiceNote = {
        id: noteId,
        title: title.trim(),
        audioUri: finalAudioUri,
        duration,
        createdAt: new Date(),
        topicId: selectedTopicId,
      };

      await addNote(newNote);
      console.log('Not başarıyla kaydedildi:', newNote.title);
      navigation.goBack();
    } catch (error) {
      console.error('Not kaydedilirken hata:', error);
      Alert.alert(t('common.error'), t('record.saveError'));
    } finally {
      saveInFlightRef.current = false;
      setIsSaving(false);
    }
  };

  const discardRecording = () => {
    Alert.alert(
      t('record.discardRecording'),
      t('record.discardRecordingConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            setAudioUri(null);
            setDuration(0);
            setRecordingStatus('idle');
            setTitle('');
          },
        },
      ]
    );
  };

  const selectedTopic = state.topics.find((topic) => topic.id === selectedTopicId);
  const MIC_SIZE = isTablet ? 180 : 150;
  const RIPPLE_SIZE = MIC_SIZE;

  const statusBadge = () => {
    if (recordingStatus === 'recording') {
      return (
        <View style={styles.recordingBadge}>
          <Animated.View style={[styles.badgeDot, { transform: [{ scale: pulseAnim }] }]} />
          <Text style={styles.recordingBadgeText}>KAYIT</Text>
        </View>
      );
    }
    if (recordingStatus === 'paused') {
      return (
        <View style={styles.pausedBadge}>
          <Ionicons name="pause-circle" size={16} color={Colors.warning} />
          <Text style={styles.pausedBadgeText}>Duraklatıldı</Text>
        </View>
      );
    }
    if (recordingStatus === 'stopped') {
      return (
        <View style={styles.doneBadge}>
          <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
          <Text style={styles.doneBadgeText}>{t('record.recordingComplete')}</Text>
        </View>
      );
    }
    return <Text style={styles.idleHint}>{t('record.tapToStart')}</Text>;
  };

  const renderRecorderBody = () => (
    <>
      {/* Status badge + süre */}
      <View style={styles.statusArea}>
        {statusBadge()}
        <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>
          {formatDuration(duration)}
        </Text>
      </View>

      {/* Mikrofon alanı */}
      <View style={[styles.micArea, { height: RIPPLE_SIZE * 2.4 }]}>
          {/* Ripple dalgaları — sadece kayıt sırasında */}
          {recordingStatus === 'recording' && (
            <>
              {[
                { scale: ripple1, opacity: rippleOpacity1 },
                { scale: ripple2, opacity: rippleOpacity2 },
                { scale: ripple3, opacity: rippleOpacity3 },
              ].map((r, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.ripple,
                    {
                      width: RIPPLE_SIZE,
                      height: RIPPLE_SIZE,
                      borderRadius: RIPPLE_SIZE / 2,
                      transform: [{ scale: r.scale }],
                      opacity: r.opacity,
                    },
                  ]}
                />
              ))}
            </>
          )}

          {/* Dış dekoratif halka */}
          <View
            style={[
              styles.micOuterRing,
              {
                width: MIC_SIZE + 32,
                height: MIC_SIZE + 32,
                borderRadius: (MIC_SIZE + 32) / 2,
                borderColor:
                  recordingStatus === 'recording'
                    ? Colors.error + '60'
                    : recordingStatus === 'paused'
                    ? Colors.warning + '60'
                    : recordingStatus === 'stopped'
                    ? Colors.success + '60'
                    : Colors.primary + '40',
              },
            ]}
          />

          {/* idle: kırmızı kayıt butonu */}
          {(recordingStatus === 'idle' || recordingStatus === 'stopped') && (
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity
                style={[
                  styles.micButton,
                  { width: MIC_SIZE, height: MIC_SIZE, borderRadius: MIC_SIZE / 2 },
                  styles.micButtonIdle,
                ]}
                onPress={startRecording}
                activeOpacity={0.85}
              >
                <View
                  style={[
                    styles.micInnerDot,
                    recordingStatus === 'stopped' && styles.micInnerDotStopped,
                  ]}
                />
              </TouchableOpacity>
            </Animated.View>
          )}

          {/* recording: durdur butonu */}
          {recordingStatus === 'recording' && (
            <TouchableOpacity
              style={[
                styles.micButton,
                { width: MIC_SIZE, height: MIC_SIZE, borderRadius: MIC_SIZE / 2 },
                styles.micButtonRecording,
              ]}
              onPress={stopRecording}
              activeOpacity={0.85}
            >
              <View style={styles.stopIcon} />
            </TouchableOpacity>
          )}

          {/* paused: devam et butonu */}
          {recordingStatus === 'paused' && (
            <TouchableOpacity
              style={[
                styles.micButton,
                { width: MIC_SIZE, height: MIC_SIZE, borderRadius: MIC_SIZE / 2 },
                styles.micButtonPaused,
              ]}
              onPress={resumeRecording}
              activeOpacity={0.85}
            >
              <Ionicons name="play" size={isTablet ? 52 : 44} color={Colors.warning} />
            </TouchableOpacity>
          )}
        </View>

        {/* Alt kontroller */}
        <View style={styles.controlsRow}>
          {/* Sol: Dosya yükle (idle) veya Sil (diğer) */}
          {recordingStatus === 'idle' ? (
            <TouchableOpacity style={styles.sideButton} onPress={pickDocument}>
              <View style={styles.sideButtonIcon}>
                <Ionicons name="musical-note" size={22} color={Colors.accentSecondary} />
              </View>
              <Text style={styles.sideButtonLabel}>{t('record.uploadFile')}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.sideButton} onPress={discardRecording}>
              <View style={[styles.sideButtonIcon, styles.sideButtonIconDanger]}>
                <Ionicons name="trash-outline" size={22} color={Colors.error} />
              </View>
              <Text style={[styles.sideButtonLabel, styles.sideButtonLabelDanger]}>Sil</Text>
            </TouchableOpacity>
          )}

          {/* Sağ: Duraklat (recording) veya Kaydet (stopped) */}
          {recordingStatus === 'recording' && (
            <TouchableOpacity style={styles.sideButton} onPress={pauseRecording}>
              <View style={styles.sideButtonIcon}>
                <Ionicons name="pause" size={22} color={Colors.textPrimary} />
              </View>
              <Text style={styles.sideButtonLabel}>Duraklat</Text>
            </TouchableOpacity>
          )}
          {recordingStatus === 'paused' && (
            <TouchableOpacity style={styles.sideButton} onPress={stopRecording}>
              <View style={[styles.sideButtonIcon, styles.sideButtonIconSuccess]}>
                <Ionicons name="checkmark" size={22} color={Colors.success} />
              </View>
              <Text style={[styles.sideButtonLabel, styles.sideButtonLabelSuccess]}>Bitir</Text>
            </TouchableOpacity>
          )}
          {(recordingStatus === 'idle' || recordingStatus === 'stopped') && (
            <View style={{ width: 72 }} />
          )}
        </View>
    </>
  );

  const noteDetailsForm = (
    <View style={[styles.detailsContainer, isTablet && styles.detailsContainerTablet]}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerLabel}>{t('record.noteInfoSection')}</Text>
        <View style={styles.dividerLine} />
      </View>

      <TextInput
        style={[styles.titleInput, isTablet && styles.titleInputTablet]}
        placeholder={t('record.titlePlaceholder')}
        placeholderTextColor={Colors.textMuted}
        value={title}
        onChangeText={setTitle}
      />

      <TouchableOpacity
        style={[styles.topicSelector, isTablet && styles.topicSelectorTablet]}
        onPress={() => setShowTopicModal(true)}
      >
        <View style={styles.topicSelectorContent}>
          <TopicIcon icon={selectedTopic?.icon} size={isTablet ? 22 : 18} color={selectedTopic?.color ?? Colors.textPrimary} />
          <Text style={[styles.topicSelectorText, isTablet && styles.topicSelectorTextTablet]}>
            {selectedTopic?.name}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.saveButton, isTablet && styles.saveButtonTablet, isSaving && styles.saveButtonDisabled]}
        onPress={saveNote}
        activeOpacity={0.85}
        disabled={isSaving}
      >
        <Ionicons name="checkmark-circle" size={20} color={Colors.textPrimary} />
        <Text style={[styles.saveButtonText, isTablet && styles.saveButtonTextTablet]}>
          {t('record.saveNoteButton')}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeButton}>
          <Ionicons name="close" size={isTablet ? 26 : 22} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>
          {recordingStatus === 'idle' ? t('record.newRecord') : t('record.record')}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {recordingStatus === 'stopped' ? (
        <KeyboardAvoidingView
          style={styles.keyboardAvoid}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 56 : 0}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.content, isTablet && styles.contentTablet, styles.contentWhenFormDocked]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {renderRecorderBody()}
          </ScrollView>
          <View style={[styles.detailsFooter, { paddingBottom: insets.bottom + 16 }]}>
            {noteDetailsForm}
          </View>
        </KeyboardAvoidingView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {renderRecorderBody()}
        </ScrollView>
      )}

      {/* Topic Modal */}
      <Modal
        visible={showTopicModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowTopicModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isTablet && styles.modalContentTablet]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isTablet && styles.modalTitleTablet]}>Kategori Seç</Text>
              <TouchableOpacity onPress={() => setShowTopicModal(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.topicList}>
              {state.topics.map((topic) => (
                <TouchableOpacity
                  key={topic.id}
                  style={[
                    styles.topicItem,
                    isTablet && styles.topicItemTablet,
                    selectedTopicId === topic.id && styles.topicItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedTopicId(topic.id);
                    setShowTopicModal(false);
                  }}
                >
                  <View
                    style={[
                      styles.topicItemIcon,
                      isTablet && styles.topicItemIconTablet,
                      { backgroundColor: topic.color + '30' },
                    ]}
                  >
                    <TopicIcon icon={topic.icon} size={isTablet ? 20 : 16} color={topic.color} />
                  </View>
                  <Text style={[styles.topicItemName, isTablet && styles.topicItemNameTablet]}>
                    {topic.name}
                  </Text>
                  {selectedTopicId === topic.id && (
                    <Ionicons name="checkmark-circle" size={isTablet ? 24 : 20} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={isSaving} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.savingOverlay} pointerEvents="auto">
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.savingOverlayText}>{t('record.savingNote')}</Text>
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
  // ─── Header ────────────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTablet: {
    paddingHorizontal: 40,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  headerTitleTablet: {
    fontSize: 20,
  },
  // ─── Scroll / Content ──────────────────────────────────────────────────────
  scroll: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 48,
    alignItems: 'center',
  },
  contentWhenFormDocked: {
    paddingBottom: 20,
    flexGrow: 1,
  },
  contentTablet: {
    paddingHorizontal: 60,
    maxWidth: 800,
    alignSelf: 'center',
    width: '100%',
  },
  detailsFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  // ─── Status + Duration ─────────────────────────────────────────────────────
  statusArea: {
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 8,
    gap: 10,
  },
  recordingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.error + '20',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.error + '50',
  },
  badgeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.error,
  },
  recordingBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.error,
    letterSpacing: 1.5,
  },
  pausedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.warning + '20',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.warning + '50',
  },
  pausedBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.warning,
  },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.success + '20',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.success + '50',
  },
  doneBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.success,
  },
  idleHint: {
    fontSize: 14,
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
  durationText: {
    fontSize: 64,
    fontWeight: '200',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
  },
  durationTextTablet: {
    fontSize: 80,
  },
  // ─── Mic Area ──────────────────────────────────────────────────────────────
  micArea: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginVertical: 8,
  },
  ripple: {
    position: 'absolute',
    backgroundColor: Colors.error + '28',
    borderWidth: 1,
    borderColor: Colors.error + '40',
  },
  micOuterRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  micButton: {
    justifyContent: 'center',
    alignItems: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 10,
  },
  micButtonIdle: {
    backgroundColor: Colors.error + '20',
    borderWidth: 3,
    borderColor: Colors.error,
    shadowColor: Colors.error,
  },
  micButtonRecording: {
    backgroundColor: Colors.error + '15',
    borderWidth: 2,
    borderColor: Colors.error,
    shadowColor: Colors.error,
  },
  micButtonPaused: {
    backgroundColor: Colors.warning + '15',
    borderWidth: 2,
    borderColor: Colors.warning,
    shadowColor: Colors.warning,
  },
  micInnerDot: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.error,
  },
  micInnerDotStopped: {
    backgroundColor: Colors.error,
    opacity: 0.7,
  },
  stopIcon: {
    width: 32,
    height: 32,
    backgroundColor: Colors.error,
    borderRadius: 6,
  },
  // ─── Side Buttons ──────────────────────────────────────────────────────────
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    paddingHorizontal: 24,
    marginTop: 4,
    marginBottom: 8,
  },
  sideButton: {
    alignItems: 'center',
    gap: 8,
    width: 72,
  },
  sideButtonIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.accentSecondary + '40',
  },
  sideButtonIconDanger: {
    borderColor: Colors.error + '40',
  },
  sideButtonIconSuccess: {
    borderColor: Colors.success + '40',
  },
  sideButtonLabel: {
    fontSize: 12,
    color: Colors.accentSecondary,
    fontWeight: '500',
  },
  sideButtonLabelDanger: {
    color: Colors.error,
  },
  sideButtonLabelSuccess: {
    color: Colors.success,
  },
  // ─── Note Details ──────────────────────────────────────────────────────────
  detailsContainer: {
    alignSelf: 'stretch',
    gap: 14,
    marginTop: 8,
  },
  detailsContainerTablet: {
    gap: 18,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  titleInput: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 14,
    padding: 16,
    fontSize: 16,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  titleInputTablet: {
    padding: 20,
    fontSize: 18,
    borderRadius: 16,
  },
  topicSelector: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  topicSelectorTablet: {
    padding: 20,
    borderRadius: 16,
  },
  topicSelectorContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topicSelectorIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  topicSelectorIconTablet: {
    fontSize: 24,
    marginRight: 16,
  },
  topicSelectorText: {
    fontSize: 16,
    color: Colors.textPrimary,
  },
  topicSelectorTextTablet: {
    fontSize: 18,
  },
  saveButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 10,
  },
  saveButtonTablet: {
    padding: 22,
    borderRadius: 20,
  },
  saveButtonDisabled: {
    opacity: 0.55,
  },
  savingOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  savingOverlayText: {
    fontSize: 16,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  saveButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  saveButtonTextTablet: {
    fontSize: 19,
  },
  // ─── Topic Modal ───────────────────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.backgroundSecondary,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 40,
    maxHeight: '60%',
  },
  modalContentTablet: {
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  modalTitleTablet: {
    fontSize: 22,
  },
  modalCloseButton: {
    padding: 4,
  },
  topicList: {
    padding: 16,
  },
  topicItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  topicItemTablet: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 12,
  },
  topicItemSelected: {
    backgroundColor: Colors.primary + '20',
  },
  topicItemIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  topicItemIconTablet: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 20,
  },
  topicItemName: {
    flex: 1,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  topicItemNameTablet: {
    fontSize: 18,
  },
});

export default RecordScreen;
