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
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { uploadRecording } from '../services/storageService';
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
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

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
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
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
    if (!audioUri) {
      Alert.alert(t('common.error'), t('record.noRecordingError'));
      return;
    }

    if (!title.trim()) {
      Alert.alert(t('common.error'), t('record.noTitleError'));
      return;
    }

    try {
      const noteId = generateId();
      let finalAudioUri = audioUri;

      if (user?.uid && isPremium) {
        try {
          finalAudioUri = await uploadRecording(
            audioUri,
            noteId,
            user.email ?? undefined,
            user.uid
          );
          console.log('Ses kaydı Storage\'a yüklendi:', finalAudioUri);
        } catch (uploadErr) {
          console.error('Storage yükleme hatası:', uploadErr);
          console.warn('Local URI kullanılıyor:', audioUri);
        }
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

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeButton}>
          <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>
          {recordingStatus === 'idle' ? t('record.newRecord') : t('record.record')}
        </Text>
        <View style={{ width: isTablet ? 48 : 40 }} />
      </View>

      {/* Main content */}
      <View style={[styles.content, isTablet && styles.contentTablet]}>
        {/* Duration display */}
        <View style={styles.durationContainer}>
          <Text style={[styles.durationText, isTablet && styles.durationTextTablet]}>{formatDuration(duration)}</Text>
          {recordingStatus === 'recording' && (
            <Animated.View
              style={[
                styles.recordingIndicator,
                isTablet && styles.recordingIndicatorTablet,
                { transform: [{ scale: pulseAnim }] },
              ]}
            />
          )}
        </View>

        {/* Waveform placeholder */}
        <View style={[styles.waveformContainer, isTablet && styles.waveformContainerTablet]}>
          {recordingStatus === 'recording' ? (
            <View style={styles.waveform}>
              {[...Array(isTablet ? 30 : 20)].map((_, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.waveformBar,
                    isTablet && styles.waveformBarTablet,
                    {
                      height: Math.random() * (isTablet ? 80 : 60) + 20,
                      opacity: 0.5 + Math.random() * 0.5,
                    },
                  ]}
                />
              ))}
            </View>
          ) : (
            <View style={styles.waveformPlaceholderContainer}>
              {recordingStatus === 'stopped' ? (
                <>
                  <Ionicons name="checkmark-circle" size={isTablet ? 48 : 40} color={Colors.success} style={{ marginBottom: 12 }} />
                  <Text style={[styles.waveformPlaceholder, isTablet && styles.waveformPlaceholderTablet]}>{t('record.recordingComplete')}</Text>
                </>
              ) : (
                <>
                  <Ionicons name="mic" size={isTablet ? 48 : 40} color={Colors.textSecondary} style={{ marginBottom: 12 }} />
                  <Text style={[styles.waveformPlaceholder, isTablet && styles.waveformPlaceholderTablet]}>{t('record.tapToStart')}</Text>
                </>
              )}
            </View>
          )}
        </View>

        {/* Record controls */}
        <View style={[styles.controlsContainer, isTablet && styles.controlsContainerTablet]}>
          {recordingStatus === 'idle' && (
            <>
              <TouchableOpacity style={[styles.uploadButton, isTablet && styles.uploadButtonTablet]} onPress={pickDocument}>
                <Ionicons name="folder-open" size={isTablet ? 28 : 24} color={Colors.primary} />
                <Text style={[styles.uploadText, isTablet && styles.uploadTextTablet]}>{t('record.uploadFile')}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.recordButton, isTablet && styles.recordButtonTablet]} onPress={startRecording}>
                <View style={[styles.recordButtonInner, isTablet && styles.recordButtonInnerTablet]} />
              </TouchableOpacity>

              <View style={{ width: isTablet ? 100 : 80 }} />
            </>
          )}

          {recordingStatus === 'recording' && (
            <>
              <TouchableOpacity style={[styles.controlButton, isTablet && styles.controlButtonTablet]} onPress={pauseRecording}>
                <Ionicons name="pause" size={isTablet ? 28 : 24} color={Colors.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity style={[styles.stopButton, isTablet && styles.stopButtonTablet]} onPress={stopRecording}>
                <View style={[styles.stopButtonInner, isTablet && styles.stopButtonInnerTablet]} />
              </TouchableOpacity>

              <View style={{ width: isTablet ? 72 : 60 }} />
            </>
          )}

          {recordingStatus === 'paused' && (
            <>
              <TouchableOpacity style={[styles.controlButton, isTablet && styles.controlButtonTablet]} onPress={discardRecording}>
                <Ionicons name="trash-outline" size={isTablet ? 28 : 24} color={Colors.error} />
              </TouchableOpacity>

              <TouchableOpacity style={[styles.recordButton, isTablet && styles.recordButtonTablet]} onPress={resumeRecording}>
                <View style={[styles.recordButtonInner, isTablet && styles.recordButtonInnerTablet]} />
              </TouchableOpacity>

              <TouchableOpacity style={[styles.controlButton, isTablet && styles.controlButtonTablet]} onPress={stopRecording}>
                <Ionicons name="checkmark" size={isTablet ? 28 : 24} color={Colors.success} />
              </TouchableOpacity>
            </>
          )}

          {recordingStatus === 'stopped' && (
            <>
              <TouchableOpacity style={[styles.controlButton, isTablet && styles.controlButtonTablet]} onPress={discardRecording}>
                <Ionicons name="trash-outline" size={isTablet ? 28 : 24} color={Colors.error} />
              </TouchableOpacity>

              <TouchableOpacity style={[styles.recordButton, isTablet && styles.recordButtonTablet]} onPress={startRecording}>
                <View style={[styles.recordButtonInner, isTablet && styles.recordButtonInnerTablet]} />
              </TouchableOpacity>

              <View style={{ width: isTablet ? 72 : 60 }} />
            </>
          )}
        </View>

        {/* Note details (when stopped) */}
        {recordingStatus === 'stopped' && (
          <View style={[styles.detailsContainer, isTablet && styles.detailsContainerTablet]}>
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
                <Text style={[styles.topicSelectorIcon, isTablet && styles.topicSelectorIconTablet]}>{selectedTopic?.icon}</Text>
                <Text style={[styles.topicSelectorText, isTablet && styles.topicSelectorTextTablet]}>{selectedTopic?.name}</Text>
              </View>
              <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity style={[styles.saveButton, isTablet && styles.saveButtonTablet]} onPress={saveNote}>
              <Ionicons name="save-outline" size={isTablet ? 22 : 18} color={Colors.textPrimary} style={{ marginRight: 8 }} />
              <Text style={[styles.saveButtonText, isTablet && styles.saveButtonTextTablet]}>Notu Kaydet</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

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
                  <View style={[styles.topicItemIcon, isTablet && styles.topicItemIconTablet, { backgroundColor: topic.color + '30' }]}>
                    <Text style={{ fontSize: isTablet ? 20 : 16 }}>{topic.icon}</Text>
                  </View>
                  <Text style={[styles.topicItemName, isTablet && styles.topicItemNameTablet]}>{topic.name}</Text>
                  {selectedTopicId === topic.id && (
                    <Ionicons name="checkmark-circle" size={isTablet ? 24 : 20} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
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
    paddingBottom: 20,
  },
  headerTablet: {
    paddingHorizontal: 40,
    paddingTop: 70,
  },
  closeButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  headerTitleTablet: {
    fontSize: 22,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  contentTablet: {
    paddingHorizontal: 60,
    maxWidth: 800,
    alignSelf: 'center',
    width: '100%',
  },
  durationContainer: {
    alignItems: 'center',
    marginTop: 40,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  durationText: {
    fontSize: 64,
    fontWeight: '200',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  durationTextTablet: {
    fontSize: 80,
  },
  recordingIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.error,
    marginLeft: 16,
  },
  recordingIndicatorTablet: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginLeft: 20,
  },
  waveformContainer: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 40,
  },
  waveformContainerTablet: {
    height: 140,
    marginVertical: 50,
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  waveformBar: {
    width: 4,
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  waveformBarTablet: {
    width: 6,
    borderRadius: 3,
  },
  waveformPlaceholderContainer: {
    alignItems: 'center',
  },
  waveformPlaceholder: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  waveformPlaceholderTablet: {
    fontSize: 18,
  },
  controlsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 32,
    marginBottom: 40,
  },
  controlsContainerTablet: {
    gap: 48,
    marginBottom: 50,
  },
  uploadButton: {
    alignItems: 'center',
    width: 80,
  },
  uploadButtonTablet: {
    width: 100,
  },
  uploadText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  uploadTextTablet: {
    fontSize: 14,
    marginTop: 10,
  },
  recordButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.error + '30',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: Colors.error,
  },
  recordButtonTablet: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 5,
  },
  recordButtonInner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.error,
  },
  recordButtonInnerTablet: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  stopButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.error + '30',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: Colors.error,
  },
  stopButtonTablet: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 5,
  },
  stopButtonInner: {
    width: 28,
    height: 28,
    borderRadius: 4,
    backgroundColor: Colors.error,
  },
  stopButtonInnerTablet: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  controlButtonTablet: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  detailsContainer: {
    gap: 16,
  },
  detailsContainerTablet: {
    gap: 20,
  },
  titleInput: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 12,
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
    borderRadius: 12,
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
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonTablet: {
    padding: 22,
    borderRadius: 16,
    marginTop: 12,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  saveButtonTextTablet: {
    fontSize: 18,
  },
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
