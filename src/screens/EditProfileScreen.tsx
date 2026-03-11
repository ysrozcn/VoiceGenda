import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../constants/colors';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';
import { RootStackParamList } from '../navigation/types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditProfile'>;

const EditProfileScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { user, updateProfile } = useAuth();
  const { refreshPremium } = usePremium();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const trimmed = displayName.trim();
    if (!trimmed) {
      Alert.alert(t('common.error'), t('profile.editProfileNameRequired'));
      return;
    }
    if (trimmed === user?.displayName) {
      navigation.goBack();
      return;
    }
    try {
      setSaving(true);
      await updateProfile(trimmed);
      await refreshPremium();
      navigation.goBack();
    } catch (err) {
      Alert.alert(t('common.error'), t('profile.editProfileError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeButton}>
          <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>
          {t('profile.editProfile')}
        </Text>
        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          style={styles.saveButton}
        >
          {saving ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Text style={styles.saveButtonText}>{t('common.save')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={[styles.content, isTablet && styles.contentTablet]}>
        <Text style={[styles.label, isTablet && styles.labelTablet]}>
          {t('profile.displayName')}
        </Text>
        <TextInput
          style={[styles.input, isTablet && styles.inputTablet]}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder={t('profile.displayNamePlaceholder')}
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="words"
          maxLength={50}
          editable={!saving}
        />
        <Text style={styles.hint}>{t('profile.editProfileHint')}</Text>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTablet: {
    paddingHorizontal: 24,
    paddingTop: 64,
  },
  closeButton: {
    padding: 4,
    width: 40,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  headerTitleTablet: {
    fontSize: 20,
  },
  saveButton: {
    minWidth: 60,
    alignItems: 'flex-end',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.primary,
  },
  content: {
    padding: 20,
  },
  contentTablet: {
    padding: 40,
    maxWidth: 500,
    alignSelf: 'center',
    width: '100%',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  labelTablet: {
    fontSize: 16,
  },
  input: {
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputTablet: {
    padding: 18,
    fontSize: 18,
    borderRadius: 14,
  },
  hint: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 12,
  },
});

export default EditProfileScreen;
