import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
  ScrollView,
  Animated,
  Easing,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { loadStudyDocuments, loadStudySessions, saveStudyDocuments } from '../utils/studyStorage';
import { extractTextFromPdf, isPdfExtractAvailable } from '../services/pdfService';
import { uploadStudyDocumentWithFallback } from '../services/storageService';
import { RootStackParamList } from '../navigation/types';
import { StudyDocument, StudySession } from '../types';
import { formatDuration } from '../utils/dateUtils';

const generateId = (): string =>
  `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const StudyBuddyScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();
  const { isStudyBuddyPremium, checkStudyBuddyAccess, usage } = usePremium();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const emptyBounce = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (documents.length === 0 && sessions.length === 0 && !loading) {
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(emptyBounce, {
            toValue: 1,
            duration: 1500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(emptyBounce, {
            toValue: 0,
            duration: 1500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      anim.start();
      return () => anim.stop();
    }
  }, [documents.length, sessions.length, loading]);

  const loadData = useCallback(async () => {
    if (!user?.uid) {
      setDocuments([]);
      setSessions([]);
      setLoading(false);
      return;
    }
    try {
      const [docs, sess] = await Promise.all([
        loadStudyDocuments(user.uid),
        loadStudySessions(user.uid),
      ]);
      setDocuments(docs);
      setSessions(sess);
    } catch (error) {
      console.error('Study data yüklenirken hata:', error);
      setDocuments([]);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleAddDocument = async () => {
    const access = await checkStudyBuddyAccess();
    if (!access.allowed) {
      navigation.navigate('StudyBuddySubscription');
      return;
    }

    if (!isPdfExtractAvailable()) {
      Alert.alert(t('common.error'), t('studyBuddy.pdfNotAvailable'));
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      setUploading(true);

      const documentDir =
        (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
      if (!documentDir) throw new Error('Document directory bulunamadı');

      const fileName = `study_${Date.now()}_${asset.name}`;
      const newUri = documentDir + fileName;
      await FileSystem.copyAsync({ from: asset.uri, to: newUri });

      const extractedText = await extractTextFromPdf(newUri);
      if (!extractedText.trim()) {
        throw new Error(t('studyBuddy.pdfExtractError'));
      }

      const docId = generateId();
      // Cloud'a yükle; başarısız olursa undefined, dosya local'de (fileUri) kalır
      const storageUrl = user?.uid
        ? await uploadStudyDocumentWithFallback(
            newUri,
            docId,
            asset.name,
            user.email ?? undefined,
            user.uid
          )
        : undefined;

      const newDoc: StudyDocument = {
        id: docId,
        title: asset.name.replace(/\.pdf$/i, ''),
        fileUri: newUri,
        storageUrl,
        extractedText,
        createdAt: new Date(),
      };

      const updated = [newDoc, ...documents];
      setDocuments(updated);
      if (user?.uid) {
        await saveStudyDocuments(updated, user.uid);
      }
    } catch (error: any) {
      console.error('PDF yükleme hatası:', error);
      Alert.alert(t('common.error'), error?.message || t('studyBuddy.pdfExtractError'));
    } finally {
      setUploading(false);
    }
  };

  const handleDocumentPress = async (doc: StudyDocument) => {
    const access = await checkStudyBuddyAccess();
    if (!access.allowed) {
      // Limit dolmuş - kullanıcıya mesaj göster
      Alert.alert(
        t('studyBuddy.limitReached'),
        access.message,
        [
          { text: t('common.cancel'), style: 'cancel' },
          { 
            text: 'Premium\'a Geç', 
            onPress: () => navigation.navigate('StudyBuddySubscription') 
          }
        ]
      );
      return;
    }

    // Free kullanıcı için uyarı (ilk kullanım)
    if (!isStudyBuddyPremium && access.current === 0) {
      Alert.alert(
        t('studyBuddy.freeTrial'),
        t('studyBuddy.freeTrialMessage'),
        [
          { 
            text: t('common.continue'), 
            onPress: () => navigation.navigate('StudyBuddyRecord', { documentId: doc.id })
          }
        ]
      );
      return;
    }

    navigation.navigate('StudyBuddyRecord', { documentId: doc.id });
  };

  /** Sadece __DEV__: Minimal PDF oluşturur, Storage'a yükler ve listeye ekler. */
  const handleAddTestDocument = async () => {
    if (!user?.uid) return;
    setUploading(true);
    try {
      const docId = generateId();
      const fileName = 'Test_PDF_Simulator.pdf';
      // Minimal geçerli PDF (tek sayfa, boş) – base64
      const minimalPdfBase64 =
        'JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFIKPj4KZW5kb2JqCjIgMCBvYmoKPDwvVHlwZS9QYWdlcy9LaWRzWzMgMCBSXS9Db3VudCAxPj4KZW5kb2JqCjMgMCBvYmoKPDwvVHlwZS9QYWdlL01lZGlhQm94WzAgMCA2MTIgNzkyXS9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCnhyZWYKMCA0CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDUyIDAwMDAwIG4gCjAwMDAwMDAxMDEgMDAwMDAgbiAKdHJhaWxlcgo8PC9TaXplIDQvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgoxNzgKJSVFT0YK';
      const documentDir =
        (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory;
      if (!documentDir) throw new Error('Document directory bulunamadı');
      const newUri = documentDir + `study_${docId}_${fileName}`;
      await FileSystem.writeAsStringAsync(newUri, minimalPdfBase64, {
        encoding: (FileSystem as any).EncodingType?.Base64 || 'base64',
      });

      // Cloud'a yükle; başarısız olursa local'de kalır (fallback)
      const storageUrl = await uploadStudyDocumentWithFallback(
        newUri,
        docId,
        fileName,
        user.email ?? undefined,
        user.uid
      );

      const testDoc: StudyDocument = {
        id: docId,
        title: 'Test PDF (Simulator)',
        fileUri: newUri,
        storageUrl,
        extractedText:
          'Bu test dökümanı simülatörde kullanılır. Kayıt sonrası AI analizi bu metin ve transkript üzerinden çalışır.',
        createdAt: new Date(),
      };
      const updated = [testDoc, ...documents];
      setDocuments(updated);
      await saveStudyDocuments(updated, user.uid);
    } catch (error: any) {
      console.error('Test döküman ekleme hatası:', error);
      Alert.alert(t('common.error'), error?.message || 'Test dökümanı eklenemedi.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = (doc: StudyDocument) => {
    Alert.alert(
      t('studyBuddy.deleteDocument'),
      t('studyBuddy.deleteDocumentConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            const updated = documents.filter((d) => d.id !== doc.id);
            setDocuments(updated);
            if (user?.uid) {
              await saveStudyDocuments(updated, user.uid);
            }
          },
        },
      ]
    );
  };

  const handleSessionPress = (session: StudySession) => {
    navigation.navigate('StudyBuddyAnalysis', { sessionId: session.id });
  };

  const renderDocument = ({ item }: { item: StudyDocument }) => (
    <TouchableOpacity
      style={[styles.docCard, isTablet && styles.docCardTablet, styles.docCardHover]}
      onPress={() => handleDocumentPress(item)}
      onLongPress={() => handleDeleteDocument(item)}
      activeOpacity={0.8}
    >
      <View style={[styles.docIconContainer, styles.docIconGlow]}>
        <Ionicons name="document-text" size={32} color={Colors.accent} />
      </View>
      <View style={styles.docInfo}>
        <Text style={[styles.docTitle, isTablet && styles.docTitleTablet]} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.docMeta}>
          {new Date(item.createdAt).toLocaleDateString()}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={24} color={Colors.textMuted} />
    </TouchableOpacity>
  );

  if (!user) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.placeholderText}>{t('profile.checking')}</Text>
      </View>
    );
  }

  const emptyTranslateY = emptyBounce.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -8],
  });

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Animated.View style={[styles.emptyEmojiRow, { transform: [{ translateY: emptyTranslateY }] }]}>
        <Text style={styles.emptyEmoji}>📚</Text>
        <Text style={styles.emptyEmoji}>🎤</Text>
        <Text style={styles.emptyEmoji}>✨</Text>
      </Animated.View>
      <Text style={[styles.emptyTitle, isTablet && styles.emptyTitleTablet]}>
        {t('studyBuddy.noDocuments')}
      </Text>
      <Text style={[styles.emptyDesc, isTablet && styles.emptyDescTablet]}>
        {t('studyBuddy.noDocumentsDesc')}
      </Text>
      <Text style={styles.emptyHint}>PDF yükle → Ses kaydet → AI analizi al 🚀</Text>
      <TouchableOpacity
        style={[styles.addButton, styles.addButtonGlow]}
        onPress={handleAddDocument}
        disabled={uploading}
        activeOpacity={0.85}
      >
        {uploading ? (
          <ActivityIndicator size="small" color={Colors.textPrimary} />
        ) : (
          <>
            <Ionicons name="add-circle" size={28} color={Colors.textPrimary} />
            <Text style={styles.addButtonText}>{t('studyBuddy.addDocument')}</Text>
          </>
        )}
      </TouchableOpacity>
      {__DEV__ && (
        <TouchableOpacity
          style={[styles.addButton, styles.testDocumentButton]}
          onPress={handleAddTestDocument}
          disabled={uploading}
          activeOpacity={0.85}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={Colors.accent} />
          ) : (
            <>
              <Ionicons name="document-text-outline" size={22} color={Colors.accent} />
              <Text style={styles.testDocumentButtonText}>
                Test: Örnek döküman ekle (Storage'a yükler)
              </Text>
            </>
          )}
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Free Deneme Banner */}
      {!isStudyBuddyPremium && (
        <View
          style={[
            styles.freeTrialBanner,
            { paddingTop: 12 + Math.max(insets.top, 0) },
          ]}
        >
          <View style={styles.freeTrialContent}>
            <Ionicons name="gift" size={20} color={Colors.success} />
            <Text style={styles.freeTrialText}>
              📚 {t('studyBuddy.trialRemaining', { count: Math.max(0, 1 - (usage.studyBuddySessions || 0)) })}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.freeTrialButton}
            onPress={() => navigation.navigate('StudyBuddySubscription')}
            activeOpacity={0.8}
          >
            <Text style={styles.freeTrialButtonText}>Premium →</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <View>
          <Text style={[styles.title, isTablet && styles.titleTablet]}>
            {t('studyBuddy.title')}
          </Text>
          <Text style={[styles.subtitle, isTablet && styles.subtitleTablet]}>
            {t('studyBuddy.subtitle')}
          </Text>
        </View>
        <View style={[styles.headerActions, isTablet && styles.headerActionsTablet]}>
          {__DEV__ && (
            <TouchableOpacity
              style={styles.testFab}
              onPress={handleAddTestDocument}
              disabled={uploading}
              activeOpacity={0.9}
            >
              <Text style={styles.testFabText}>Test</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.addFab, isTablet && styles.addFabTablet, styles.addFabGlow]}
            onPress={handleAddDocument}
            disabled={uploading}
            activeOpacity={0.9}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={Colors.textPrimary} />
            ) : (
              <Ionicons name="add" size={28} color={Colors.textPrimary} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : documents.length === 0 && sessions.length === 0 ? (
        renderEmpty()
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {documents.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
                {t('studyBuddy.documents')}
              </Text>
              {documents.map((doc) => (
                <View key={doc.id} style={styles.docCardWrapper}>
                  {renderDocument({ item: doc })}
                </View>
              ))}
            </>
          )}
          {sessions.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet, styles.sectionTitleMargin]}>
                {t('studyBuddy.pastSessions')}
              </Text>
              {sessions.map((session) => (
                <TouchableOpacity
                  key={session.id}
                  style={[styles.sessionCard, isTablet && styles.sessionCardTablet, styles.sessionCardHover]}
                  onPress={() => handleSessionPress(session)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.sessionIconContainer, styles.sessionIconGlow]}>
                    <Ionicons name="mic" size={24} color={Colors.accent} />
                  </View>
                  <View style={styles.sessionInfo}>
                    <Text style={[styles.sessionTitle, isTablet && styles.sessionTitleTablet]} numberOfLines={2}>
                      {session.documentTitle}
                    </Text>
                    <Text style={styles.sessionMeta}>
                      {new Date(session.createdAt).toLocaleDateString()} • {formatDuration(session.duration)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={24} color={Colors.textMuted} />
                </TouchableOpacity>
              ))}
            </>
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
  freeTrialBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: Colors.success + '15',
    borderBottomWidth: 1,
    borderBottomColor: Colors.success + '40',
  },
  freeTrialContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  freeTrialText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.success,
    flex: 1,
  },
  freeTrialButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.success,
    borderRadius: 8,
  },
  freeTrialButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  placeholderText: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  header: {
    marginBottom: 20,
    paddingHorizontal: 20,
    paddingTop: 60,
  },
  headerTablet: {
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  titleTablet: {
    fontSize: 34,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  subtitleTablet: {
    fontSize: 16,
  },
  headerActions: {
    position: 'absolute',
    right: 20,
    top: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerActionsTablet: {
    right: 40,
    top: 80,
  },
  testFab: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: Colors.accent + '30',
    borderWidth: 1,
    borderColor: Colors.accent + '60',
  },
  testFabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.accent,
  },
  addFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addFabGlow: {
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  addFabTablet: {
    right: 40,
    top: 80,
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  scroll: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 12,
    marginTop: 8,
  },
  sectionTitleTablet: {
    fontSize: 20,
  },
  sectionTitleMargin: {
    marginTop: 24,
  },
  docCardWrapper: {
    marginBottom: 12,
  },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sessionCardTablet: {
    padding: 20,
    marginBottom: 16,
    borderRadius: 20,
  },
  sessionCardHover: {
    borderLeftWidth: 4,
    borderLeftColor: Colors.accentSecondary + '60',
  },
  sessionIconGlow: {
    shadowColor: Colors.accentSecondary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  sessionIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.accent + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  sessionInfo: {
    flex: 1,
  },
  sessionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  sessionTitleTablet: {
    fontSize: 18,
  },
  sessionMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  docCardHover: {
    borderLeftWidth: 4,
    borderLeftColor: Colors.accent + '60',
  },
  docIconGlow: {
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  docCardTablet: {
    padding: 20,
    marginBottom: 16,
    borderRadius: 20,
  },
  docIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.accent + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  docInfo: {
    flex: 1,
  },
  docTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  docTitleTablet: {
    fontSize: 18,
  },
  docMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyEmojiRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 20,
  },
  emptyEmoji: {
    fontSize: 48,
  },
  emptyHint: {
    fontSize: 13,
    color: Colors.accent,
    marginTop: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginTop: 12,
    textAlign: 'center',
  },
  emptyTitleTablet: {
    fontSize: 24,
  },
  emptyDesc: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  emptyDescTablet: {
    fontSize: 16,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 20,
    marginTop: 28,
    gap: 10,
  },
  addButtonGlow: {
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  testDocumentButton: {
    marginTop: 12,
    backgroundColor: Colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Colors.accent + '50',
  },
  testDocumentButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.accent,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  paywallContent: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  paywallContentTablet: {
    paddingHorizontal: 48,
    maxWidth: 500,
    alignSelf: 'center',
  },
  paywallCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.accent + '40',
  },
  paywallCardGlow: {
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 12,
  },
  paywallEmojiRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  paywallEmoji: {
    fontSize: 36,
  },
  paywallTagline: {
    fontSize: 16,
    color: Colors.accent,
    fontWeight: '600',
    marginBottom: 12,
  },
  paywallIconContainer: {
    marginBottom: 20,
  },
  paywallTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 12,
    textAlign: 'center',
  },
  paywallTitleTablet: {
    fontSize: 28,
  },
  paywallDesc: {
    fontSize: 15,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  paywallDescTablet: {
    fontSize: 16,
  },
  paywallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accent,
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 16,
    marginTop: 24,
    gap: 8,
  },
  paywallButtonPulse: {
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  paywallButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
});

export default StudyBuddyScreen;
