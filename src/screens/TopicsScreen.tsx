import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  TextInput,
  ScrollView,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { Colors, TopicIcons, getTopicIconName } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { TopicIcon } from '../components/TopicIcon';
import { RootStackParamList } from '../navigation/types';
import { Topic } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const TopicsScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { state, addTopic, updateTopic, deleteTopic, getNotesByTopic } = useApp();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [showModal, setShowModal] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [topicName, setTopicName] = useState('');
  const [selectedColor, setSelectedColor] = useState(Colors.topicColors[0]);
  const [selectedIcon, setSelectedIcon] = useState(TopicIcons[0]);

  const openAddModal = () => {
    setEditingTopic(null);
    setTopicName('');
    setSelectedColor(Colors.topicColors[0]);
    setSelectedIcon(TopicIcons[0]);
    setShowModal(true);
  };

  const openEditModal = (topic: Topic) => {
    setEditingTopic(topic);
    setTopicName(topic.name);
    setSelectedColor(topic.color);
    setSelectedIcon(getTopicIconName(topic.icon));
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!topicName.trim()) {
      Alert.alert(t('common.error'), t('topics.categoryNameRequired'));
      return;
    }

    if (editingTopic) {
      await updateTopic({
        ...editingTopic,
        name: topicName.trim(),
        color: selectedColor,
        icon: selectedIcon,
      });
    } else {
      const newTopic: Topic = {
        id: generateId(),
        name: topicName.trim(),
        color: selectedColor,
        icon: selectedIcon,
        createdAt: new Date(),
        noteCount: 0,
      };
      await addTopic(newTopic);
    }

    setShowModal(false);
  };

  const handleDelete = (topic: Topic) => {
    const noteCount = getNotesByTopic(topic.id).length;

    Alert.alert(
      t('topics.deleteCategoryTitle'),
      noteCount > 0
        ? t('topics.deleteCategoryWithNotes', { count: noteCount })
        : t('topics.deleteCategoryConfirmSimple'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => deleteTopic(topic.id),
        },
      ]
    );
  };

  const renderTopic = ({ item }: { item: Topic }) => {
    const noteCount = getNotesByTopic(item.id).length;
    const isDefault = ['general', 'study', 'work', 'ideas'].includes(item.id);

    return (
      <TouchableOpacity
        style={[styles.topicCard, isTablet && styles.topicCardTablet]}
        onPress={() => navigation.navigate('TopicNotes', { topicId: item.id })}
        onLongPress={() => !isDefault && openEditModal(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.topicIconContainer, isTablet && styles.topicIconContainerTablet, { backgroundColor: item.color + '30' }]}>
          <TopicIcon icon={item.icon} size={isTablet ? 28 : 24} color={item.color} />
        </View>

        <View style={styles.topicInfo}>
          <Text style={[styles.topicName, isTablet && styles.topicNameTablet]}>{item.name}</Text>
          <Text style={[styles.topicNoteCount, isTablet && styles.topicNoteCountTablet]}>
            {noteCount} {t('topics.notesCount')}
          </Text>
        </View>

        <View style={styles.topicActions}>
          {!isDefault && (
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => handleDelete(item)}
            >
              <Ionicons name="trash-outline" size={isTablet ? 22 : 18} color={Colors.error} />
            </TouchableOpacity>
          )}
          <Ionicons name="chevron-forward" size={isTablet ? 24 : 20} color={Colors.textMuted} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <Text style={[styles.title, isTablet && styles.titleTablet]}>{t('topics.title')}</Text>
        <TouchableOpacity style={[styles.addButton, isTablet && styles.addButtonTablet]} onPress={openAddModal}>
          <Ionicons name="add" size={isTablet ? 28 : 24} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Topics list */}
      <FlatList
        data={state.topics}
        renderItem={renderTopic}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.listContent, isTablet && styles.listContentTablet]}
        showsVerticalScrollIndicator={false}
        numColumns={isTablet ? 2 : 1}
        key={isTablet ? 'tablet' : 'phone'}
        columnWrapperStyle={isTablet ? styles.columnWrapper : undefined}
      />

      {/* Add/Edit Modal */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, isTablet && styles.modalContentTablet]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isTablet && styles.modalTitleTablet]}>
                {editingTopic ? t('topics.editCategory') : t('topics.newCategory')}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Name input */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('topics.categoryNameLabel')}</Text>
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                value={topicName}
                onChangeText={setTopicName}
                placeholder={t('topics.placeholder')}
                placeholderTextColor={Colors.textMuted}
              />

              {/* Icon selection */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('topics.icon')}</Text>
              <View style={styles.iconGrid}>
                {TopicIcons.map((icon, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.iconOption,
                      isTablet && styles.iconOptionTablet,
                      selectedIcon === icon && styles.iconOptionSelected,
                    ]}
                    onPress={() => setSelectedIcon(icon)}
                  >
                    <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={isTablet ? 26 : 22} color={Colors.textPrimary} />
                  </TouchableOpacity>
                ))}
              </View>

              {/* Color selection */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('topics.color')}</Text>
              <View style={styles.colorGrid}>
                {Colors.topicColors.map((color, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.colorOption,
                      isTablet && styles.colorOptionTablet,
                      { backgroundColor: color },
                      selectedColor === color && styles.colorOptionSelected,
                    ]}
                    onPress={() => setSelectedColor(color)}
                  >
                    {selectedColor === color && (
                      <Ionicons name="checkmark" size={isTablet ? 22 : 18} color={Colors.textPrimary} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              {/* Preview */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('topics.preview')}</Text>
              <View style={[styles.preview, isTablet && styles.previewTablet]}>
                <View style={[styles.previewIcon, isTablet && styles.previewIconTablet, { backgroundColor: selectedColor + '30' }]}>
                  <TopicIcon icon={selectedIcon} size={isTablet ? 32 : 28} color={selectedColor} />
                </View>
                <Text style={[styles.previewName, isTablet && styles.previewNameTablet, { color: selectedColor }]}>
                  {topicName || t('topics.categoryNameLabel')}
                </Text>
              </View>
            </ScrollView>

            <TouchableOpacity style={[styles.saveButton, isTablet && styles.saveButtonTablet]} onPress={handleSave}>
              <Ionicons name={editingTopic ? 'refresh' : 'add-circle'} size={isTablet ? 22 : 18} color={Colors.textPrimary} style={{ marginRight: 8 }} />
              <Text style={[styles.saveButtonText, isTablet && styles.saveButtonTextTablet]}>
                {editingTopic ? t('topics.update') : t('topics.create')}
              </Text>
            </TouchableOpacity>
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
    paddingBottom: 28,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  titleTablet: {
    fontSize: 36,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  addButtonTablet: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  listContentTablet: {
    paddingHorizontal: 40,
  },
  columnWrapper: {
    gap: 16,
  },
  topicCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  topicCardTablet: {
    flex: 1,
    padding: 20,
    borderRadius: 20,
    marginBottom: 16,
  },
  topicIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  topicIconContainerTablet: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginRight: 20,
  },
  topicIcon: {
    fontSize: 24,
  },
  topicIconTablet: {
    fontSize: 28,
  },
  topicInfo: {
    flex: 1,
  },
  topicName: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  topicNameTablet: {
    fontSize: 18,
    marginBottom: 6,
  },
  topicNoteCount: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  topicNoteCountTablet: {
    fontSize: 15,
  },
  topicActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteButton: {
    padding: 8,
    marginRight: 8,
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
    maxHeight: '85%',
  },
  modalContentTablet: {
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
  modalBody: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginBottom: 10,
  },
  inputLabelTablet: {
    fontSize: 16,
    marginBottom: 12,
  },
  input: {
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.textPrimary,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputTablet: {
    padding: 18,
    fontSize: 18,
    borderRadius: 14,
    marginBottom: 28,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  iconOption: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: Colors.backgroundTertiary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconOptionTablet: {
    width: 60,
    height: 60,
    borderRadius: 14,
  },
  iconOptionSelected: {
    borderColor: Colors.primary,
  },
  iconOptionText: {
    fontSize: 24,
  },
  iconOptionTextTablet: {
    fontSize: 28,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  colorOption: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  colorOptionTablet: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 4,
  },
  colorOptionSelected: {
    borderColor: Colors.textPrimary,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  previewTablet: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
  },
  previewIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  previewIconTablet: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginRight: 18,
  },
  previewIconText: {
    fontSize: 20,
  },
  previewIconTextTablet: {
    fontSize: 24,
  },
  previewName: {
    fontSize: 16,
    fontWeight: '600',
  },
  previewNameTablet: {
    fontSize: 18,
  },
  saveButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    marginHorizontal: 20,
    marginBottom: 40,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonTablet: {
    paddingVertical: 18,
    borderRadius: 14,
    marginBottom: 50,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  saveButtonTextTablet: {
    fontSize: 18,
  },
});

export default TopicsScreen;
