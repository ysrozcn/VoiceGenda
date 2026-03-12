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
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { formatDuration } from '../utils/dateUtils';
import { MAX_RECORDING_DURATION_SEC, getAudioDuration } from '../utils/audioUtils';
import { RootStackParamList } from '../navigation/types';
import { RecordingStatus } from '../types';
import { loadStudyDocuments, loadStudySessions, saveStudySessions } from '../utils/studyStorage';
import { generateTranscription, analyzeStudyBuddy } from '../services/geminiService';
import { uploadStudySessionAudio } from '../services/storageService';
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
          Animated.timing(pulseAnim, { toValue: 1.2, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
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
      let finalAudioUri = audioUri;

      // Storage'a yükle
      try {
        finalAudioUri = await uploadStudySessionAudio(
          audioUri,
          sessionId,
          user.email ?? undefined,
          user.uid
        );
      } catch (uploadErr) {
        console.warn('Study session ses Storage yükleme hatası:', uploadErr);
      }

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

  if (!document) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => !processing && navigation.goBack()} style={styles.closeButton}>
          <Ionicons name="arrow-back" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]} numberOfLines={1}>
          {document.title}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {processing ? (
        <View style={styles.processingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.processingText}>{processingStep}</Text>
        </View>
      ) : (
        <View style={[styles.content, isTablet && styles.contentTablet]}>
          <View style={styles.durationContainer}>
            <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>
              {formatDuration(duration)}
            </Text>
            {recordingStatus === 'recording' && (
              <Animated.View
                style={[styles.recordingDot, { transform: [{ scale: pulseAnim }] }]}
              />
            )}
          </View>

          {recordingStatus === 'idle' && !audioUri && (
            <View style={styles.actionsRow}>
              <TouchableOpacity style={styles.recordButton} onPress={startRecording}>
                <Ionicons name="mic" size={48} color={Colors.textPrimary} />
                <Text style={styles.recordButtonText}>{t('studyBuddy.recordAudio')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.uploadButton} onPress={pickAudio}>
                <Ionicons name="document-attach" size={32} color={Colors.textPrimary} />
                <Text style={styles.uploadButtonText}>{t('record.uploadFile')}</Text>
              </TouchableOpacity>
            </View>
          )}

          {recordingStatus === 'recording' && (
            <TouchableOpacity style={styles.stopButton} onPress={stopRecording}>
              <Ionicons name="stop" size={64} color={Colors.error} />
              <Text style={styles.stopButtonText}>Kaydı Durdur</Text>
            </TouchableOpacity>
          )}

          {recordingStatus === 'stopped' && audioUri && (
            <View style={styles.analyzeSection}>
              <Text style={styles.analyzeLabel}>{t('studyBuddy.analysisComplete')}</Text>
              <TouchableOpacity style={styles.analyzeButton} onPress={runAnalysis}>
                <Ionicons name="analytics" size={24} color={Colors.textPrimary} />
                <Text style={styles.analyzeButtonText}>Analizi Görüntüle</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.discardButton} onPress={discardRecording}>
                <Text style={styles.discardButtonText}>{t('record.discardRecording')}</Text>
              </TouchableOpacity>
            </View>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 16,
  },
  headerTablet: {
    paddingTop: 64,
    paddingHorizontal: 24,
  },
  closeButton: {
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  headerTitleTablet: {
    fontSize: 20,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 40,
  },
  contentTablet: {
    paddingHorizontal: 48,
    paddingTop: 60,
  },
  durationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 32,
  },
  durationText: {
    fontSize: 36,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  durationTextTablet: {
    fontSize: 42,
  },
  recordingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.error,
  },
  actionsRow: {
    alignItems: 'center',
    gap: 24,
  },
  recordButton: {
    alignItems: 'center',
    backgroundColor: Colors.primary,
    width: 140,
    height: 140,
    borderRadius: 70,
    justifyContent: 'center',
  },
  recordButtonText: {
    marginTop: 8,
    fontSize: 14,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  uploadButtonText: {
    fontSize: 16,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  stopButton: {
    alignItems: 'center',
  },
  stopButtonText: {
    marginTop: 12,
    fontSize: 16,
    color: Colors.error,
    fontWeight: '600',
  },
  processingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  processingText: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  analyzeSection: {
    alignItems: 'center',
    gap: 16,
  },
  analyzeLabel: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  analyzeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent,
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 16,
    gap: 10,
  },
  analyzeButtonText: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  discardButton: {
    paddingVertical: 12,
  },
  discardButtonText: {
    fontSize: 14,
    color: Colors.textMuted,
  },
});

export default StudyBuddyRecordScreen;
