import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Animated,
  useWindowDimensions,
  Platform,
  Linking,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { formatDuration } from '../utils/dateUtils';
import { MAX_RECORDING_DURATION_SEC, getAudioDuration } from '../utils/audioUtils';
import { RootStackParamList } from '../navigation/types';
import { RecordingStatus } from '../types';
import { loadStudyDocuments, loadStudySessions, saveStudySessions } from '../utils/studyStorage';
import { generateTranscription, analyzeStudyBuddy } from '../services/geminiService';
import { uploadStudySessionAudioWithFallback } from '../services/storageService';
import type { Locale } from '../i18n';
import i18n from '../i18n';

const generateId = (): string =>
  `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type StudyBuddyRecordRouteProp = RouteProp<RootStackParamList, 'StudyBuddyRecord'>;

const StudyBuddyRecordScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<StudyBuddyRecordRouteProp>();
  const { documentId } = route.params;
  const { user } = useAuth();
  const { recordUsage } = usePremium();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [document, setDocument] = useState<{ id: string; title: string; extractedText: string } | null>(null);
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [duration, setDuration] = useState(0);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState('');

  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const ripple1 = useRef(new Animated.Value(1)).current;
  const ripple2 = useRef(new Animated.Value(1)).current;
  const ripple3 = useRef(new Animated.Value(1)).current;
  const rippleOpacity1 = useRef(new Animated.Value(0.6)).current;
  const rippleOpacity2 = useRef(new Animated.Value(0.4)).current;
  const rippleOpacity3 = useRef(new Animated.Value(0.2)).current;
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const loadDoc = async () => {
      if (!user?.uid) return;
      const docs = await loadStudyDocuments(user.uid);
      const doc = docs.find((d) => d.id === documentId);
      if (doc) {
        setDocument({ id: doc.id, title: doc.title, extractedText: doc.extractedText });
      } else {
        Alert.alert(t('common.error'), 'Döküman bulunamadı.');
        navigation.goBack();
      }
    };
    loadDoc();
  }, [documentId, user?.uid, navigation, t]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recordingRef.current) recordingRef.current.stopAndUnloadAsync();
    };
  }, []);

  useEffect(() => {
    if (recordingStatus === 'recording') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.08, duration: 700, useNativeDriver: true }),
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
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('record.micPermissionTitle'), t('record.micPermissionMessage'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('record.goToSettings'), onPress: () => Platform.OS === 'ios' && Linking.openURL('app-settings:') },
        ]);
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      setRecordingStatus('recording');
      setDuration(0);
      timerRef.current = setInterval(() => setDuration((p) => Math.min(p + 1, MAX_RECORDING_DURATION_SEC)), 1000);
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.message || '');
    }
  };

  const stopRecording = async () => {
    if (!recordingRef.current) return;
    if (timerRef.current) clearInterval(timerRef.current);
    await recordingRef.current.stopAndUnloadAsync();
    const uri = recordingRef.current.getURI();
    recordingRef.current = null;
    if (uri) {
      const documentDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
      if (documentDir) {
        const newUri = documentDir + `study_rec_${Date.now()}.m4a`;
        await FileSystem.copyAsync({ from: uri, to: newUri });
        setAudioUri(newUri);
      }
    }
    setRecordingStatus('stopped');
  };

  const pickAudio = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const documentDir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
      if (!documentDir) return;
      const newUri = documentDir + `study_import_${Date.now()}_${asset.name}`;
      await FileSystem.copyAsync({ from: asset.uri, to: newUri });
      setAudioUri(newUri);
      setRecordingStatus('stopped');
      const d = await getAudioDuration(newUri);
      if (d > 0) setDuration(d);
    } catch (error) {
      Alert.alert(t('common.error'), t('record.fileUploadError'));
    }
  };

  const runAnalysis = async () => {
    if (!audioUri || !document || !user?.uid) return;
    setProcessing(true);
    try {
      setProcessingStep(t('studyBuddy.transcribing'));
      const locale = (i18n.language?.startsWith('en') ? 'en' : 'tr') as Locale;
      const transcription = await generateTranscription(audioUri, locale);

      setProcessingStep(t('studyBuddy.analyzing'));
      const analysis = await analyzeStudyBuddy(document.extractedText, transcription, locale);

      const sessionId = generateId();
      // Cloud'a yükle; başarısız olursa local path kullanılır (fallback)
      const finalAudioUri = await uploadStudySessionAudioWithFallback(
        audioUri,
        sessionId,
        user.email ?? undefined,
        user.uid
      );

      const session = {
        id: sessionId,
        documentId: document.id,
        documentTitle: document.title,
        audioUri: finalAudioUri,
        duration,
        transcription,
        analysis,
        createdAt: new Date(),
      };

      const sessions = await loadStudySessions(user.uid);
      const updated = [session, ...sessions];
      await saveStudySessions(updated, user.uid);

      // StudyBuddy usage'ı artır
      await recordUsage('studyBuddySessions', 1);

      navigation.replace('StudyBuddyAnalysis', { sessionId: session.id });
    } catch (error: any) {
      console.error('StudyBuddy analiz hatası:', error);
      Alert.alert(t('common.error'), error?.message || 'Analiz sırasında bir hata oluştu.');
    } finally {
      setProcessing(false);
      setProcessingStep('');
    }
  };

  const discardRecording = () => {
    Alert.alert(t('record.discardRecording'), t('record.discardRecordingConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          setAudioUri(null);
          setDuration(0);
          setRecordingStatus('idle');
        },
      },
    ]);
  };

  const MIC_SIZE = isTablet ? 180 : 150;
  const RIPPLE_SIZE = MIC_SIZE;

  if (!document) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }, isTablet && styles.headerTablet]}>
        <TouchableOpacity
          onPress={() => !processing && navigation.goBack()}
          style={styles.closeButton}
          disabled={processing}
        >
          <Ionicons name="arrow-back" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]} numberOfLines={1}>
          {document.title}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {processing ? (
        /* ─── Analiz Yükleniyor ─────────────────────────────────────────── */
        <View style={styles.processingContainer}>
          <View style={styles.processingCard}>
            <View style={styles.processingIconRing}>
              <ActivityIndicator size="large" color={Colors.primary} />
            </View>
            <Text style={styles.processingTitle}>Analiz Ediliyor</Text>
            <Text style={styles.processingText}>{processingStep}</Text>
            <View style={styles.processingDots}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.processingDot, { opacity: 0.4 + i * 0.2 }]} />
              ))}
            </View>
          </View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
          showsVerticalScrollIndicator={false}
        >
          {/* ─── Döküman Bilgi Kartı ──────────────────────────────────────── */}
          <View style={styles.docInfoCard}>
            <View style={styles.docInfoIcon}>
              <Ionicons name="document-text" size={20} color={Colors.accent} />
            </View>
            <Text style={styles.docInfoLabel} numberOfLines={2}>
              {document.title}
            </Text>
          </View>

          {/* ─── Durum / Süre ─────────────────────────────────────────────── */}
          <View style={styles.statusArea}>
            {recordingStatus === 'recording' ? (
              <View style={styles.recordingBadge}>
                <Animated.View style={[styles.recordingDot, { transform: [{ scale: pulseAnim }] }]} />
                <Text style={styles.recordingBadgeText}>KAYIT</Text>
              </View>
            ) : recordingStatus === 'stopped' ? (
              <View style={styles.doneBadge}>
                <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                <Text style={styles.doneBadgeText}>Kayıt Tamamlandı</Text>
              </View>
            ) : (
              <Text style={styles.idleHint}>Konuşun, AI sizi dinliyor</Text>
            )}
            <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>
              {formatDuration(duration)}
            </Text>
          </View>

          {/* ─── Mikrofon Butonu Alanı ────────────────────────────────────── */}
          <View style={[styles.micArea, { height: RIPPLE_SIZE * 2.4 }]}>
            {/* Ripple dalgaları (sadece kayıt sırasında) */}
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
                      : recordingStatus === 'stopped'
                      ? Colors.success + '60'
                      : Colors.primary + '40',
                },
              ]}
            />

            {/* Ana buton */}
            {recordingStatus === 'idle' && !audioUri && (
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
                  <Ionicons name="mic" size={isTablet ? 60 : 52} color={Colors.textPrimary} />
                  <Text style={styles.micButtonLabel}>{t('studyBuddy.recordAudio')}</Text>
                </TouchableOpacity>
              </Animated.View>
            )}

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
                <Text style={styles.micButtonLabelDark}>Durdur</Text>
              </TouchableOpacity>
            )}

            {recordingStatus === 'stopped' && audioUri && (
              <View
                style={[
                  styles.micButton,
                  { width: MIC_SIZE, height: MIC_SIZE, borderRadius: MIC_SIZE / 2 },
                  styles.micButtonDone,
                ]}
              >
                <Ionicons name="checkmark" size={isTablet ? 60 : 52} color={Colors.success} />
              </View>
            )}
          </View>

          {/* ─── Alt Aksiyonlar ───────────────────────────────────────────── */}
          {recordingStatus === 'idle' && !audioUri && (
            <View style={styles.bottomActions}>
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerLabel}>veya</Text>
                <View style={styles.dividerLine} />
              </View>
              <TouchableOpacity style={styles.uploadButton} onPress={pickAudio} activeOpacity={0.8}>
                <Ionicons name="musical-note" size={22} color={Colors.accentSecondary} />
                <Text style={styles.uploadButtonText}>{t('record.uploadFile')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {recordingStatus === 'stopped' && audioUri && (
            <View style={styles.analyzeSection}>
              <TouchableOpacity style={styles.analyzeButton} onPress={runAnalysis} activeOpacity={0.85}>
                <Ionicons name="sparkles" size={22} color={Colors.textPrimary} />
                <Text style={styles.analyzeButtonText}>AI Analizi Başlat</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.discardButton} onPress={discardRecording} activeOpacity={0.8}>
                <Ionicons name="trash-outline" size={16} color={Colors.textMuted} />
                <Text style={styles.discardButtonText}>{t('record.discardRecording')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ─── İpuçları ─────────────────────────────────────────────────── */}
          {recordingStatus === 'idle' && (
            <View style={styles.tipsCard}>
              <View style={styles.tipsTitleRow}>
                <Ionicons name="bulb" size={20} color={Colors.accent} style={{ marginRight: 8 }} />
                <Text style={styles.tipsTitle}>İpuçları</Text>
              </View>
              <Text style={styles.tipItem}>• Dokümanı yüksek sesle ve net anlatın</Text>
              <Text style={styles.tipItem}>• Sessiz bir ortamda kayıt yapın</Text>
              <Text style={styles.tipItem}>• Konuyu kendi kelimelerinizle ifade edin</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTablet: {
    paddingHorizontal: 24,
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
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  headerTitleTablet: {
    fontSize: 18,
  },
  // ─── Content ───────────────────────────────────────────────────────────────
  content: {
    paddingHorizontal: 24,
    paddingBottom: 40,
    alignItems: 'center',
  },
  contentTablet: {
    paddingHorizontal: 48,
  },
  // ─── Doc Info Card ─────────────────────────────────────────────────────────
  docInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 4,
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: Colors.accent + '30',
    gap: 12,
  },
  docInfoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.accent + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  docInfoLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  // ─── Status Area ───────────────────────────────────────────────────────────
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
  recordingDot: {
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
    fontSize: 52,
    fontWeight: '200',
    color: Colors.textPrimary,
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
  },
  durationTextTablet: {
    fontSize: 68,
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
    backgroundColor: Colors.error + '30',
    borderWidth: 1,
    borderColor: Colors.error + '50',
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
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  micButtonIdle: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
  },
  micButtonRecording: {
    backgroundColor: Colors.error + '20',
    borderWidth: 2,
    borderColor: Colors.error,
    shadowColor: Colors.error,
  },
  micButtonDone: {
    backgroundColor: Colors.success + '15',
    borderWidth: 2,
    borderColor: Colors.success,
    shadowColor: Colors.success,
  },
  micButtonLabel: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    opacity: 0.9,
  },
  micButtonLabelDark: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.error,
  },
  stopIcon: {
    width: 28,
    height: 28,
    backgroundColor: Colors.error,
    borderRadius: 6,
  },
  // ─── Bottom Actions ────────────────────────────────────────────────────────
  bottomActions: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 16,
    marginTop: 8,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerLabel: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.accentSecondary + '40',
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  uploadButtonText: {
    fontSize: 15,
    color: Colors.accentSecondary,
    fontWeight: '600',
  },
  // ─── Analyze Section ───────────────────────────────────────────────────────
  analyzeSection: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
  },
  analyzeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 18,
    paddingHorizontal: 36,
    borderRadius: 20,
    gap: 10,
    alignSelf: 'stretch',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  analyzeButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  discardButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  discardButtonText: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  // ─── Processing ────────────────────────────────────────────────────────────
  processingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  processingCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 28,
    paddingVertical: 40,
    paddingHorizontal: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primary + '40',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 12,
    width: '100%',
    gap: 12,
  },
  processingIconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.primary + '50',
    marginBottom: 8,
  },
  processingTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  processingText: {
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  processingDots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  processingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  // ─── Tips Card ─────────────────────────────────────────────────────────────
  tipsCard: {
    alignSelf: 'stretch',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginTop: 24,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  tipsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  tipsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  tipItem: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 20,
  },
});

export default StudyBuddyRecordScreen;
