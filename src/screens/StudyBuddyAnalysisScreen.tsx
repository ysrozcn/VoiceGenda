import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { loadStudySessions } from '../utils/studyStorage';
import { RootStackParamList } from '../navigation/types';
import { StudySession } from '../types';

type StudyBuddyAnalysisRouteProp = RouteProp<RootStackParamList, 'StudyBuddyAnalysis'>;

const StudyBuddyAnalysisScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute<StudyBuddyAnalysisRouteProp>();
  const { sessionId } = route.params;
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [session, setSession] = useState<StudySession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!user?.uid) return;
      const sessions = await loadStudySessions(user.uid);
      const s = sessions.find((x) => x.id === sessionId);
      setSession(s || null);
      setLoading(false);
    };
    load();
  }, [sessionId, user?.uid]);

  if (loading || !session) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const { analysis, documentTitle } = session;

  const SectionCard: React.FC<{
    title: string;
    icon: string;
    iconColor: string;
    children: React.ReactNode;
  }> = ({ title, icon, iconColor, children }) => (
    <View style={[styles.sectionCard, isTablet && styles.sectionCardTablet]}>
      <View style={[styles.sectionHeader, { backgroundColor: iconColor + '20' }]}>
        <Ionicons name={icon as any} size={24} color={iconColor} />
        <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>{title}</Text>
      </View>
      <View style={styles.sectionContent}>{children}</View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]} numberOfLines={1}>
          {documentTitle}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, isTablet && styles.scrollContentTablet]}
        showsVerticalScrollIndicator={false}
      >
        {analysis.correctParts.length > 0 && (
          <SectionCard
            title={t('studyBuddy.correctParts')}
            icon="checkmark-circle"
            iconColor={Colors.success}
          >
            {analysis.correctParts.map((item, i) => (
              <View key={i} style={styles.listItem}>
                <Ionicons name="checkmark" size={18} color={Colors.success} />
                <Text style={styles.listItemText}>{item}</Text>
              </View>
            ))}
          </SectionCard>
        )}

        {analysis.wrongParts.length > 0 && (
          <SectionCard
            title={t('studyBuddy.wrongParts')}
            icon="close-circle"
            iconColor={Colors.error}
          >
            {analysis.wrongParts.map((item, i) => (
              <View key={i} style={styles.wrongItem}>
                <View style={styles.wrongRow}>
                  <Text style={styles.wrongLabel}>{t('studyBuddy.said')}:</Text>
                  <Text style={styles.wrongSaid}>{item.said}</Text>
                </View>
                <View style={styles.wrongRow}>
                  <Text style={styles.wrongLabel}>{t('studyBuddy.correct')}:</Text>
                  <Text style={styles.wrongCorrect}>{item.correct}</Text>
                </View>
              </View>
            ))}
          </SectionCard>
        )}

        {analysis.missingParts.length > 0 && (
          <SectionCard
            title={t('studyBuddy.missingParts')}
            icon="alert-circle"
            iconColor={Colors.warning}
          >
            {analysis.missingParts.map((item, i) => (
              <View key={i} style={styles.listItem}>
                <Ionicons name="remove-circle" size={18} color={Colors.warning} />
                <Text style={styles.listItemText}>{item}</Text>
              </View>
            ))}
          </SectionCard>
        )}

        {analysis.suggestions.length > 0 && (
          <SectionCard
            title={t('studyBuddy.suggestions')}
            icon="bulb"
            iconColor={Colors.info}
          >
            {analysis.suggestions.map((item, i) => (
              <View key={i} style={styles.listItem}>
                <Ionicons name="arrow-forward" size={18} color={Colors.info} />
                <Text style={styles.listItemText}>{item}</Text>
              </View>
            ))}
          </SectionCard>
        )}

        <TouchableOpacity
          style={styles.newRecordingButton}
          onPress={() => navigation.navigate('StudyBuddyRecord', { documentId: session.documentId })}
        >
          <Ionicons name="mic" size={22} color={Colors.textPrimary} />
          <Text style={styles.newRecordingButtonText}>{t('studyBuddy.newRecording')}</Text>
        </TouchableOpacity>
      </ScrollView>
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTablet: {
    paddingTop: 64,
    paddingHorizontal: 24,
  },
  backButton: {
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  scrollContentTablet: {
    padding: 32,
    maxWidth: 700,
    alignSelf: 'center',
    width: '100%',
  },
  sectionCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sectionCardTablet: {
    borderRadius: 20,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sectionTitleTablet: {
    fontSize: 18,
  },
  sectionContent: {
    padding: 14,
    paddingTop: 8,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  listItemText: {
    flex: 1,
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  wrongItem: {
    marginBottom: 16,
    padding: 12,
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
  },
  wrongRow: {
    marginBottom: 6,
  },
  wrongLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 2,
  },
  wrongSaid: {
    fontSize: 14,
    color: Colors.error,
    fontStyle: 'italic',
  },
  wrongCorrect: {
    fontSize: 14,
    color: Colors.success,
  },
  newRecordingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    borderRadius: 16,
    marginTop: 8,
    gap: 8,
  },
  newRecordingButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});

export default StudyBuddyAnalysisScreen;
