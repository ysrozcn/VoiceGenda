import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  useWindowDimensions,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { useLanguage } from '../context/LanguageContext';
import { useNavigation } from '@react-navigation/native';

const ProfileScreen: React.FC = () => {
  const { t } = useTranslation();
  const { locale, setLocale } = useLanguage();
  const { user, signOut, deleteAccount, loading } = useAuth();
  const { isPremium, isStudyBuddyPremium, loading: checkingPremium } = usePremium();
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleUpgradePress = () => {
    navigation.navigate('Subscription');
  };

  const handleSignOut = async () => {
    Alert.alert(
      t('profile.signOut'),
      t('app.signOutConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('profile.signOut'),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsSigningOut(true);
              await signOut();
            } catch (err) {
              Alert.alert(t('common.error'), t('app.signOutError'));
            } finally {
              setIsSigningOut(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      t('profile.deleteAccount'),
      t('app.deleteAccountConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('profile.deleteAccount'),
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              t('app.finalConfirm'),
              t('app.deleteAccountFinalConfirm'),
              [
                { text: t('common.cancel'), style: 'cancel' },
                {
                  text: t('common.yesDelete'),
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await deleteAccount();
                    } catch (err: any) {
                      if (err.code === 'auth/requires-recent-login') {
                        Alert.alert(
                          t('app.recentLoginRequired'),
                          t('app.recentLoginMessage')
                        );
                      } else {
                        Alert.alert(t('common.error'), t('app.deleteAccountError'));
                      }
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  // Kullanıcı adının baş harflerini al
  const getInitials = (name: string | null) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        isTablet && styles.contentTablet,
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <Text style={[styles.title, isTablet && styles.titleTablet]}>{t('profile.title')}</Text>
      </View>

      {/* Profile Card */}
      <View style={[styles.profileCard, isTablet && styles.profileCardTablet]}>
        {/* Avatar */}
        <View style={[styles.avatarContainer, isTablet && styles.avatarContainerTablet]}>
          {user?.photoURL ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatarPlaceholder, isTablet && styles.avatarPlaceholderTablet]}>
              <Text style={[styles.avatarText, isTablet && styles.avatarTextTablet]}>
                {getInitials(user?.displayName || '')}
              </Text>
            </View>
          )}
        </View>

        {/* User Info */}
        <Text style={[styles.userName, isTablet && styles.userNameTablet]}>
          {user?.displayName || t('profile.user')}
        </Text>
        <Text style={[styles.userEmail, isTablet && styles.userEmailTablet]}>
          {user?.email}
        </Text>

        {/* Provider Badge */}
        {user?.providerData[0]?.providerId && (
          <View style={styles.providerBadge}>
            <Ionicons
              name={
                user.providerData[0].providerId === 'google.com'
                  ? 'logo-google'
                  : user.providerData[0].providerId === 'apple.com'
                  ? 'logo-apple'
                  : 'mail'
              }
              size={14}
              color={Colors.textSecondary}
            />
            <Text style={styles.providerText}>
              {user.providerData[0].providerId === 'google.com'
                ? t('profile.googleAccount')
                : user.providerData[0].providerId === 'apple.com'
                ? t('profile.appleAccount')
                : t('profile.emailAccount')}
            </Text>
          </View>
        )}
      </View>

      {/* Subscription Card */}
      <View style={[styles.card, isTablet && styles.cardTablet]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardIconContainer}>
            <Ionicons 
              name={isStudyBuddyPremium ? "school" : isPremium ? "diamond" : "diamond-outline"} 
              size={24} 
              color={isStudyBuddyPremium ? Colors.primary : Colors.accent} 
            />
          </View>
          <View style={styles.cardTitleContainer}>
            <Text style={[styles.cardTitle, isTablet && styles.cardTitleTablet]}>
              {t('profile.subscription')}
            </Text>
            {checkingPremium ? (
              <Text style={[styles.cardSubtitle, isTablet && styles.cardSubtitleTablet]}>
                {t('profile.checking')}
              </Text>
            ) : (
              <>
                <Text style={[styles.cardSubtitle, isTablet && styles.cardSubtitleTablet]}>
                  {isStudyBuddyPremium 
                    ? t('subscription.studyBuddyPremium')
                    : isPremium 
                    ? t('profile.premiumPlan') 
                    : t('profile.freePlan')}
                </Text>
                {isStudyBuddyPremium && (
                  <Text style={[styles.planIncludesText]}>
                    {t('subscription.includesPremiumFeatures')}
                  </Text>
                )}
              </>
            )}
          </View>
        </View>

        {/* Premium durumuna göre badge/button */}
        {isStudyBuddyPremium && (
          <View style={[styles.premiumBadge, styles.studyBuddyBadge]}>
            <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
            <Text style={styles.premiumBadgeText}>{t('profile.activePremium')}</Text>
          </View>
        )}

        {!isStudyBuddyPremium && isPremium && (
          <>
            <View style={styles.premiumBadge}>
              <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
              <Text style={styles.premiumBadgeText}>{t('profile.activePremium')}</Text>
            </View>
            <TouchableOpacity 
              style={[styles.upgradeButton, styles.studyBuddyUpgradeButton]}
              onPress={() => navigation.navigate('StudyBuddySubscription')}
            >
              <Text style={[styles.upgradeButtonText, { color: Colors.primary }]}>
                StudyBuddy'ye Geç
              </Text>
              <Ionicons name="arrow-forward" size={16} color={Colors.primary} />
            </TouchableOpacity>
          </>
        )}

        {!isPremium && (
          <TouchableOpacity 
            style={styles.upgradeButton}
            onPress={handleUpgradePress}
          >
            <Text style={styles.upgradeButtonText}>{t('profile.upgradeToPremium')}</Text>
            <Ionicons name="arrow-forward" size={16} color={Colors.primary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Stats Card */}
      <View style={[styles.card, isTablet && styles.cardTablet]}>
        <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
          {t('profile.statistics')}
        </Text>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>-</Text>
            <Text style={[styles.statLabel, isTablet && styles.statLabelTablet]}>{t('home.totalNotes')}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>-</Text>
            <Text style={[styles.statLabel, isTablet && styles.statLabelTablet]}>{t('home.category')}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, isTablet && styles.statValueTablet]}>-</Text>
            <Text style={[styles.statLabel, isTablet && styles.statLabelTablet]}>{t('home.quiz')}</Text>
          </View>
        </View>
      </View>

      {/* Settings */}
      <View style={[styles.card, isTablet && styles.cardTablet]}>
        <Text style={[styles.sectionTitle, isTablet && styles.sectionTitleTablet]}>
          {t('profile.account')}
        </Text>
        
        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => navigation.navigate('EditProfile')}
        >
          <View style={styles.menuItemLeft}>
            <View style={[styles.menuIconContainer, { backgroundColor: Colors.info + '20' }]}>
              <Ionicons name="person-outline" size={20} color={Colors.info} />
            </View>
            <Text style={[styles.menuItemText, isTablet && styles.menuItemTextTablet]}>
              {t('profile.editProfile')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem}>
          <View style={styles.menuItemLeft}>
            <View style={[styles.menuIconContainer, { backgroundColor: Colors.accent + '20' }]}>
              <Ionicons name="language-outline" size={20} color={Colors.accent} />
            </View>
            <Text style={[styles.menuItemText, isTablet && styles.menuItemTextTablet]}>
              {t('profile.language')}
            </Text>
          </View>
          <View style={styles.languageSelector}>
            <TouchableOpacity
              style={[styles.langOption, locale === 'tr' && styles.langOptionActive]}
              onPress={() => setLocale('tr')}
            >
              <Text style={[styles.langOptionText, locale === 'tr' && styles.langOptionTextActive]}>
                {t('profile.turkish')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.langOption, locale === 'en' && styles.langOptionActive]}
              onPress={() => setLocale('en')}
            >
              <Text style={[styles.langOptionText, locale === 'en' && styles.langOptionTextActive]}>
                {t('profile.english')}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </View>

      {/* Actions */}
      <View style={[styles.card, isTablet && styles.cardTablet]}>
        <TouchableOpacity
          style={styles.menuItem}
          onPress={handleSignOut}
          disabled={isSigningOut || loading}
        >
          <View style={styles.menuItemLeft}>
            <View style={[styles.menuIconContainer, { backgroundColor: Colors.primary + '20' }]}>
              <Ionicons name="log-out-outline" size={20} color={Colors.primary} />
            </View>
            <Text style={[styles.menuItemText, isTablet && styles.menuItemTextTablet]}>
              {isSigningOut ? t('profile.signingOut') : t('profile.signOut')}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={handleDeleteAccount}>
          <View style={styles.menuItemLeft}>
            <View style={[styles.menuIconContainer, { backgroundColor: Colors.error + '20' }]}>
              <Ionicons name="trash-outline" size={20} color={Colors.error} />
            </View>
            <Text style={[styles.menuItemText, styles.deleteText, isTablet && styles.menuItemTextTablet]}>
              {t('profile.deleteAccount')}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Version */}
      <Text style={styles.version}>VoiceGenda v1.0.0</Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 20,
    paddingBottom: 120,
  },
  contentTablet: {
    padding: 40,
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
  },
  header: {
    paddingTop: 40,
    paddingBottom: 16,
  },
  headerTablet: {
    paddingTop: 50,
    paddingBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  titleTablet: {
    fontSize: 36,
  },
  profileCard: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  profileCardTablet: {
    padding: 32,
    borderRadius: 24,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatarContainerTablet: {
    marginBottom: 20,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarPlaceholderTablet: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  avatarTextTablet: {
    fontSize: 36,
  },
  userName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  userNameTablet: {
    fontSize: 28,
  },
  userEmail: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  userEmailTablet: {
    fontSize: 16,
  },
  providerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundTertiary,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  providerText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginLeft: 6,
  },
  card: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTablet: {
    padding: 20,
    borderRadius: 20,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  cardIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.accent + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  cardTitleContainer: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  cardTitleTablet: {
    fontSize: 18,
  },
  cardSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  cardSubtitleTablet: {
    fontSize: 14,
  },
  planIncludesText: {
    fontSize: 11,
    color: Colors.success,
    marginTop: 4,
    fontWeight: '500',
  },
  studyBuddyBadge: {
    backgroundColor: Colors.primary + '15',
    borderColor: Colors.primary + '40',
  },
  studyBuddyUpgradeButton: {
    backgroundColor: Colors.primary + '15',
    borderColor: Colors.primary + '40',
    marginTop: 8,
  },
  upgradeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  upgradeButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 16,
  },
  sectionTitleTablet: {
    fontSize: 18,
    marginBottom: 20,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  statValueTablet: {
    fontSize: 28,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  statLabelTablet: {
    fontSize: 14,
  },
  statDivider: {
    width: 1,
    height: '100%',
    backgroundColor: Colors.border,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuItemText: {
    fontSize: 15,
    color: Colors.textPrimary,
  },
  menuItemTextTablet: {
    fontSize: 16,
  },
  deleteText: {
    color: Colors.error,
  },
  languageSelector: {
    flexDirection: 'row',
    gap: 8,
  },
  langOption: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Colors.backgroundTertiary,
  },
  langOptionActive: {
    backgroundColor: Colors.primary,
  },
  langOptionText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  langOptionTextActive: {
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  premiumBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.success + '20',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.success + '40',
  },
  premiumBadgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.success,
    marginLeft: 8,
  },
  version: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
});

export default ProfileScreen;
