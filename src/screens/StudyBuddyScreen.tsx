import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
  ScrollView,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { loadStudyDocuments, saveStudyDocuments } from '../utils/studyStorage';
import { extractTextFromPdf, isPdfExtractAvailable } from '../services/pdfService';
import { uploadStudyDocument } from '../services/storageService';
import { RootStackParamList } from '../navigation/types';
import { StudyDocument } from '../types';

const generateId = (): string =>
  `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const StudyBuddyScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();
  const { isStudyBuddyPremium, checkStudyBuddyAccess } = usePremium();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!user?.uid) {
      setDocuments([]);
      setLoading(false);
      return;
    }
    try {
      const docs = await loadStudyDocuments(user.uid);
      setDocuments(docs);
    } catch (error) {
      console.error('Study documents yüklenirken hata:', error);
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      loadDocuments();
    }, [loadDocuments])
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
      const newDoc: StudyDocument = {
        id: docId,
        title: asset.name.replace(/\.pdf$/i, ''),
        fileUri: newUri,
        extractedText,
        createdAt: new Date(),
      };

      // Storage'a yedekle (email ile path)
      if (user?.uid) {
        try {
          await uploadStudyDocument(
            newUri,
            docId,
            asset.name,
            user.email ?? undefined,
            user.uid
          );
        } catch (uploadErr) {
          console.warn('PDF Storage yükleme hatası:', uploadErr);
        }
      }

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
      navigation.navigate('StudyBuddySubscription');
      return;
    }
    navigation.navigate('StudyBuddyRecord', { documentId: doc.id });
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

  const renderDocument = ({ item }: { item: StudyDocument }) => (
    <TouchableOpacity
      style={[styles.docCard, isTablet && styles.docCardTablet]}
      onPress={() => handleDocumentPress(item)}
      onLongPress={() => handleDeleteDocument(item)}
      activeOpacity={0.7}
    >
      <View style={styles.docIconContainer}>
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

  if (!isStudyBuddyPremium) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.paywallContent, isTablet && styles.paywallContentTablet]}
      >
        <View style={styles.paywallCard}>
          <View style={styles.paywallIconContainer}>
            <Ionicons name="school" size={64} color={Colors.accent} />
          </View>
          <Text style={[styles.paywallTitle, isTablet && styles.paywallTitleTablet]}>
            {t('studyBuddy.title')}
          </Text>
          <Text style={[styles.paywallDesc, isTablet && styles.paywallDescTablet]}>
            {t('studyBuddy.premiumRequiredDesc')}
          </Text>
          <TouchableOpacity
            style={styles.paywallButton}
            onPress={() => navigation.navigate('StudyBuddySubscription')}
          >
            <Text style={styles.paywallButtonText}>{t('studyBuddy.goPremium')}</Text>
            <Ionicons name="arrow-forward" size={20} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="document-text-outline" size={64} color={Colors.textMuted} />
      <Text style={[styles.emptyTitle, isTablet && styles.emptyTitleTablet]}>
        {t('studyBuddy.noDocuments')}
      </Text>
      <Text style={[styles.emptyDesc, isTablet && styles.emptyDescTablet]}>
        {t('studyBuddy.noDocumentsDesc')}
      </Text>
      <TouchableOpacity
        style={styles.addButton}
        onPress={handleAddDocument}
        disabled={uploading}
      >
        {uploading ? (
          <ActivityIndicator size="small" color={Colors.textPrimary} />
        ) : (
          <>
            <Ionicons name="add" size={24} color={Colors.textPrimary} />
            <Text style={styles.addButtonText}>{t('studyBuddy.addDocument')}</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <View>
          <Text style={[styles.title, isTablet && styles.titleTablet]}>
            {t('studyBuddy.title')}
          </Text>
          <Text style={[styles.subtitle, isTablet && styles.subtitleTablet]}>
            {t('studyBuddy.subtitle')}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.addFab, isTablet && styles.addFabTablet]}
          onPress={handleAddDocument}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator size="small" color={Colors.textPrimary} />
          ) : (
            <Ionicons name="add" size={28} color={Colors.textPrimary} />
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : documents.length === 0 ? (
        renderEmpty()
      ) : (
        <FlatList
          data={documents}
          renderItem={renderDocument}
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
  addFab: {
    position: 'absolute',
    right: 20,
    top: 60,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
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
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 16,
    marginTop: 24,
    gap: 8,
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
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
  paywallButtonText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
});

export default StudyBuddyScreen;
