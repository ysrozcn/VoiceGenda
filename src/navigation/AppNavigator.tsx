import React from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
// @ts-ignore: Suppress error if type declarations for @expo/vector-icons are missing
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import LoadingScreen from '../components/LoadingScreen';
import { RootStackParamList, MainTabParamList, AuthStackParamList } from './types';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../context/PremiumContext';

// Main Screens
import HomeScreen from '../screens/HomeScreen';
import CalendarScreen from '../screens/CalendarScreen';
import TopicsScreen from '../screens/TopicsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RecordScreen from '../screens/RecordScreen';
import NoteDetailScreen from '../screens/NoteDetailScreen';
import TopicNotesScreen from '../screens/TopicNotesScreen';
import QuizScreen from '../screens/QuizScreen';
import MindMapScreen from '../screens/MindMapScreen';
import SubscriptionScreen from '../screens/SubscriptionScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import StudyBuddyScreen from '../screens/StudyBuddyScreen';
import StudyBuddyRecordScreen from '../screens/StudyBuddyRecordScreen';
import StudyBuddyAnalysisScreen from '../screens/StudyBuddyAnalysisScreen';
import StudyBuddySubscriptionScreen from '../screens/StudyBuddySubscriptionScreen';

// Auth Screens
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

interface TabIconProps {
  focused: boolean;
  iconName: keyof typeof Ionicons.glyphMap;
  iconNameFocused: keyof typeof Ionicons.glyphMap;
  label: string;
  isTablet: boolean;
  badgeIcon?: keyof typeof Ionicons.glyphMap;
  badgeColor?: string;
}

const TabIcon: React.FC<TabIconProps> = ({ focused, iconName, iconNameFocused, label, isTablet, badgeIcon, badgeColor }) => (
  <View style={[styles.tabIconContainer, isTablet && styles.tabIconContainerTablet, focused && styles.tabIconContainerFocused]}>
    <View>
      <Ionicons
        name={focused ? iconNameFocused : iconName}
        size={isTablet ? 26 : 24}
        color={focused ? Colors.primary : Colors.textMuted}
      />
      {badgeIcon != null && (
        <View style={[styles.tabBadge, { backgroundColor: badgeColor || Colors.success }]}>
          <Ionicons name={badgeIcon} size={12} color="#fff" />
        </View>
      )}
    </View>
    <Text
      style={[
        styles.tabLabel,
        isTablet && styles.tabLabelTablet,
        focused && styles.tabLabelFocused
      ]}
      numberOfLines={1}
    >
      {label}
    </Text>
    {focused && <View style={styles.tabIndicator} />}
  </View>
);

const MainTabs: React.FC = () => {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const { isPremium, isStudyBuddyPremium } = usePremium();
  
  // StudyBuddy tab badge (icon only, no emoji)
  const getStudyBuddyBadge = () => {
    if (isStudyBuddyPremium) return undefined;
    if (isPremium) return { badgeIcon: 'star' as const, color: '#FF9500' };
    return { badgeIcon: 'gift' as const, color: Colors.success };
  };

  const studyBuddyBadge = getStudyBuddyBadge();
  
  // Tablet için tab bar genişliğini sınırla
  const tabBarMaxWidth = isTablet ? Math.min(width, 600) : width;
  const tabBarHorizontalMargin = isTablet ? (width - tabBarMaxWidth) / 2 : 0;
  
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: [
          styles.tabBar,
          isTablet && styles.tabBarTablet,
          isTablet && {
            marginHorizontal: tabBarHorizontalMargin,
            borderRadius: 24,
            bottom: 20,
          }
        ],
        tabBarShowLabel: false,
        tabBarItemStyle: isTablet ? styles.tabBarItemTablet : undefined,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} iconName="home-outline" iconNameFocused="home" label={t('tabs.home')} isTablet={isTablet} />
          ),
        }}
      />
      <Tab.Screen
        name="Calendar"
        component={CalendarScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} iconName="calendar-outline" iconNameFocused="calendar" label={t('tabs.calendar')} isTablet={isTablet} />
          ),
        }}
      />
      <Tab.Screen
        name="Topics"
        component={TopicsScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} iconName="folder-outline" iconNameFocused="folder" label={t('tabs.topics')} isTablet={isTablet} />
          ),
        }}
      />
      <Tab.Screen
        name="StudyBuddy"
        component={StudyBuddyScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon 
              focused={focused} 
              iconName="book-outline" 
              iconNameFocused="book" 
              label={t('tabs.studyBuddy')} 
              isTablet={isTablet}
              badgeIcon={studyBuddyBadge?.badgeIcon}
              badgeColor={studyBuddyBadge?.color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} iconName="person-outline" iconNameFocused="person" label={t('tabs.profile')} isTablet={isTablet} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

// Auth Navigator - Giriş yapmamış kullanıcılar için
const AuthNavigator: React.FC = () => {
  return (
    <AuthStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
        animation: 'slide_from_right',
      }}
    >
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
    </AuthStack.Navigator>
  );
};

// Main Navigator - Giriş yapmış kullanıcılar için
const MainNavigator: React.FC = () => {
  const { t } = useTranslation();
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="MainTabs" component={MainTabs} />
      <Stack.Screen
        name="Record"
        component={RecordScreen}
        options={{
          animation: 'slide_from_bottom',
          presentation: 'modal',
        }}
      />
      <Stack.Screen name="NoteDetail" component={NoteDetailScreen} />
      <Stack.Screen name="TopicNotes" component={TopicNotesScreen} />
      <Stack.Screen
        name="Quiz"
        component={QuizScreen}
        options={{
          animation: 'slide_from_bottom',
          presentation: 'modal',
        }}
      />
      <Stack.Screen
        name="MindMap"
        component={MindMapScreen}
        options={{
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="Subscription"
        component={SubscriptionScreen}
        options={{
          headerShown: true,
          headerTitle: t('subscription.headerTitle'),
          headerStyle: {
            backgroundColor: Colors.backgroundSecondary,
          },
          headerTintColor: Colors.textPrimary,
          headerTitleStyle: {
            fontWeight: '600',
          },
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="StudyBuddyRecord"
        component={StudyBuddyRecordScreen}
        options={{
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="StudyBuddyAnalysis"
        component={StudyBuddyAnalysisScreen}
        options={{
          animation: 'slide_from_right',
        }}
      />
      <Stack.Screen
        name="StudyBuddySubscription"
        component={StudyBuddySubscriptionScreen}
        options={{
          animation: 'slide_from_bottom',
          presentation: 'modal',
        }}
      />
    </Stack.Navigator>
  );
};

// Loading Screen - Using the shared LoadingScreen component

const AppNavigator: React.FC = () => {
  const { t } = useTranslation();
  const { user, loading } = useAuth();

  return (
    <NavigationContainer>
      {loading ? (
        <LoadingScreen message={t('common.loading')} />
      ) : user ? (
        <MainNavigator />
      ) : (
        <AuthNavigator />
      )}
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: Colors.backgroundSecondary,
    borderTopColor: Colors.border,
    borderTopWidth: 1,
    height: 80,
    paddingBottom: 20,
    paddingTop: 10,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    elevation: 0,
    shadowOpacity: 0,
  },
  tabBarTablet: {
    height: 70,
    paddingBottom: 12,
    paddingTop: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tabBarItemTablet: {
    paddingHorizontal: 16,
  },
  tabIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 60,
  },
  tabIconContainerFocused: {
    backgroundColor: Colors.primary + '14',
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  tabIndicator: {
    position: 'absolute',
    bottom: -10,
    left: '50%',
    marginLeft: -12,
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: Colors.primary,
  },
  tabIconContainerTablet: {
    flexDirection: 'row',
    minWidth: 100,
    gap: 8,
  },
  tabLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
    marginTop: 4,
  },
  tabLabelTablet: {
    fontSize: 14,
    marginTop: 0,
  },
  tabLabelFocused: {
    color: Colors.primary,
  },
  tabBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
});

export default AppNavigator;
