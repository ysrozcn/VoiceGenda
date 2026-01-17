import React, { useState, useRef, useEffect } from 'react';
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
} from 'react-native';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { formatDuration } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/types';
import { RecordingStatus, VoiceNote } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const RecordScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { state, addNote } = useApp();
  
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [duration, setDuration] = useState(0);
  const [title, setTitle] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('general');
  const [showTopicModal, setShowTopicModal] = useState(false);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  
  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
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
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );

      recordingRef.current = recording;
      setRecordingStatus('recording');
      setDuration(0);

      timerRef.current = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    } catch (error) {
      console.error('Kayıt başlatılırken hata:', error);
      Alert.alert('Hata', 'Ses kaydı başlatılamadı. Lütfen mikrofon izinlerini kontrol edin.');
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
        setDuration((prev) => prev + 1);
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
        const newUri = FileSystem.documentDirectory + fileName;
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
        const newUri = FileSystem.documentDirectory + fileName;
        await FileSystem.copyAsync({ from: asset.uri, to: newUri });
        
        setAudioUri(newUri);
        setRecordingStatus('stopped');
        
        // Dosya adından başlık öner
        const suggestedTitle = asset.name.replace(/\.[^/.]+$/, '');
        if (!title) {
          setTitle(suggestedTitle);
        }
      }
    } catch (error) {
      console.error('Dosya seçilirken hata:', error);
      Alert.alert('Hata', 'Ses dosyası yüklenirken bir hata oluştu.');
    }
  };

  const saveNote = async () => {
    if (!audioUri) {
      Alert.alert('Hata', 'Lütfen önce bir ses kaydı yapın veya dosya yükleyin.');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Hata', 'Lütfen not için bir başlık girin.');
      return;
    }

    try {
      const newNote: VoiceNote = {
        id: generateId(),
        title: title.trim(),
        audioUri,
        duration,
        createdAt: new Date(),
        topicId: selectedTopicId,
      };

      await addNote(newNote);
      console.log('Not başarıyla kaydedildi:', newNote.title);
      navigation.goBack();
    } catch (error) {
      console.error('Not kaydedilirken hata:', error);
      Alert.alert('Hata', 'Not kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.');
    }
  };

  const discardRecording = () => {
    Alert.alert(
      'Kaydı Sil',
      'Kaydı silmek istediğinizden emin misiniz?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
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

  const selectedTopic = state.topics.find((t) => t.id === selectedTopicId);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>✕</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {recordingStatus === 'idle' ? 'Yeni Kayıt' : 'Kayıt'}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Main content */}
      <View style={styles.content}>
        {/* Duration display */}
        <View style={styles.durationContainer}>
          <Text style={styles.durationText}>{formatDuration(duration)}</Text>
          {recordingStatus === 'recording' && (
            <Animated.View
              style={[
                styles.recordingIndicator,
                { transform: [{ scale: pulseAnim }] },
              ]}
            />
          )}
        </View>

        {/* Waveform placeholder */}
        <View style={styles.waveformContainer}>
          {recordingStatus === 'recording' ? (
            <View style={styles.waveform}>
              {[...Array(20)].map((_, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.waveformBar,
                    {
                      height: Math.random() * 60 + 20,
                      opacity: 0.5 + Math.random() * 0.5,
                    },
                  ]}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.waveformPlaceholder}>
              {recordingStatus === 'stopped'
                ? '✓ Kayıt tamamlandı'
                : '🎙️ Kayda başlamak için butona tıklayın'}
            </Text>
          )}
        </View>

        {/* Record controls */}
        <View style={styles.controlsContainer}>
          {recordingStatus === 'idle' && (
            <>
              <TouchableOpacity style={styles.uploadButton} onPress={pickDocument}>
                <Text style={styles.uploadIcon}>📁</Text>
                <Text style={styles.uploadText}>Dosya Yükle</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.recordButton} onPress={startRecording}>
                <View style={styles.recordButtonInner} />
              </TouchableOpacity>

              <View style={{ width: 80 }} />
            </>
          )}

          {recordingStatus === 'recording' && (
            <>
              <TouchableOpacity style={styles.controlButton} onPress={pauseRecording}>
                <Text style={styles.controlIcon}>⏸️</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.stopButton} onPress={stopRecording}>
                <View style={styles.stopButtonInner} />
              </TouchableOpacity>

              <View style={{ width: 60 }} />
            </>
          )}

          {recordingStatus === 'paused' && (
            <>
              <TouchableOpacity style={styles.controlButton} onPress={discardRecording}>
                <Text style={styles.controlIcon}>🗑️</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.recordButton} onPress={resumeRecording}>
                <View style={styles.recordButtonInner} />
              </TouchableOpacity>

              <TouchableOpacity style={styles.controlButton} onPress={stopRecording}>
                <Text style={styles.controlIcon}>✓</Text>
              </TouchableOpacity>
            </>
          )}

          {recordingStatus === 'stopped' && (
            <>
              <TouchableOpacity style={styles.controlButton} onPress={discardRecording}>
                <Text style={styles.controlIcon}>🗑️</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.recordButton} onPress={startRecording}>
                <View style={styles.recordButtonInner} />
              </TouchableOpacity>

              <View style={{ width: 60 }} />
            </>
          )}
        </View>

        {/* Note details (when stopped) */}
        {recordingStatus === 'stopped' && (
          <View style={styles.detailsContainer}>
            <TextInput
              style={styles.titleInput}
              placeholder="Not başlığı girin..."
              placeholderTextColor={Colors.textMuted}
              value={title}
              onChangeText={setTitle}
            />

            <TouchableOpacity
              style={styles.topicSelector}
              onPress={() => setShowTopicModal(true)}
            >
              <View style={styles.topicSelectorContent}>
                <Text style={styles.topicSelectorIcon}>{selectedTopic?.icon}</Text>
                <Text style={styles.topicSelectorText}>{selectedTopic?.name}</Text>
              </View>
              <Text style={styles.topicSelectorArrow}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.saveButton} onPress={saveNote}>
              <Text style={styles.saveButtonText}>Notu Kaydet</Text>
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
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Kategori Seç</Text>
              <TouchableOpacity onPress={() => setShowTopicModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.topicList}>
              {state.topics.map((topic) => (
                <TouchableOpacity
                  key={topic.id}
                  style={[
                    styles.topicItem,
                    selectedTopicId === topic.id && styles.topicItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedTopicId(topic.id);
                    setShowTopicModal(false);
                  }}
                >
                  <View style={[styles.topicItemIcon, { backgroundColor: topic.color + '30' }]}>
                    <Text>{topic.icon}</Text>
                  </View>
                  <Text style={styles.topicItemName}>{topic.name}</Text>
                  {selectedTopicId === topic.id && (
                    <Text style={styles.topicItemCheck}>✓</Text>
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
  backButton: {
    fontSize: 24,
    color: Colors.textSecondary,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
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
  recordingIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.error,
    marginLeft: 16,
  },
  waveformContainer: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 40,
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
  waveformPlaceholder: {
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  controlsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 32,
    marginBottom: 40,
  },
  uploadButton: {
    alignItems: 'center',
    width: 80,
  },
  uploadIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  uploadText: {
    fontSize: 12,
    color: Colors.textSecondary,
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
  recordButtonInner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.error,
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
  stopButtonInner: {
    width: 28,
    height: 28,
    borderRadius: 4,
    backgroundColor: Colors.error,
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
  controlIcon: {
    fontSize: 24,
  },
  detailsContainer: {
    gap: 16,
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
  topicSelectorContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topicSelectorIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  topicSelectorText: {
    fontSize: 16,
    color: Colors.textPrimary,
  },
  topicSelectorArrow: {
    fontSize: 24,
    color: Colors.textSecondary,
  },
  saveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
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
  modalClose: {
    fontSize: 24,
    color: Colors.textSecondary,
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
  topicItemName: {
    flex: 1,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  topicItemCheck: {
    fontSize: 18,
    color: Colors.primary,
  },
});

export default RecordScreen;
