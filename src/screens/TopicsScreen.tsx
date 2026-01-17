import React, { useState } from 'react';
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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
// uuid yerine basit ID üretici - React Native uyumluluğu için
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
};
import { Colors, TopicIcons } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { Topic } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const TopicsScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { state, addTopic, updateTopic, deleteTopic, getNotesByTopic } = useApp();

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
    setSelectedIcon(topic.icon);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!topicName.trim()) {
      Alert.alert('Hata', 'Lütfen bir başlık adı girin.');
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
      'Başlığı Sil',
      noteCount > 0
        ? `Bu başlıkta ${noteCount} not var. Notlar "Genel" kategorisine taşınacak. Devam etmek istiyor musunuz?`
        : 'Bu başlığı silmek istediğinizden emin misiniz?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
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
        style={styles.topicCard}
        onPress={() => navigation.navigate('TopicNotes', { topicId: item.id })}
        onLongPress={() => !isDefault && openEditModal(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.topicIconContainer, { backgroundColor: item.color + '30' }]}>
          <Text style={styles.topicIcon}>{item.icon}</Text>
        </View>

        <View style={styles.topicInfo}>
          <Text style={styles.topicName}>{item.name}</Text>
          <Text style={styles.topicNoteCount}>
            {noteCount} not
          </Text>
        </View>

        <View style={styles.topicActions}>
          {!isDefault && (
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => handleDelete(item)}
            >
              <Text style={styles.deleteButtonText}>🗑️</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.chevron}>›</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Kategoriler</Text>
        <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>

      {/* Topics list */}
      <FlatList
        data={state.topics}
        renderItem={renderTopic}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />

      {/* Add/Edit Modal */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingTopic ? 'Kategoriyi Düzenle' : 'Yeni Kategori'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Name input */}
              <Text style={styles.inputLabel}>Kategori Adı</Text>
              <TextInput
                style={styles.input}
                value={topicName}
                onChangeText={setTopicName}
                placeholder="Örn: Matematik Notları"
                placeholderTextColor={Colors.textMuted}
              />

              {/* Icon selection */}
              <Text style={styles.inputLabel}>İkon</Text>
              <View style={styles.iconGrid}>
                {TopicIcons.map((icon, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.iconOption,
                      selectedIcon === icon && styles.iconOptionSelected,
                    ]}
                    onPress={() => setSelectedIcon(icon)}
                  >
                    <Text style={styles.iconOptionText}>{icon}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Color selection */}
              <Text style={styles.inputLabel}>Renk</Text>
              <View style={styles.colorGrid}>
                {Colors.topicColors.map((color, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.colorOption,
                      { backgroundColor: color },
                      selectedColor === color && styles.colorOptionSelected,
                    ]}
                    onPress={() => setSelectedColor(color)}
                  >
                    {selectedColor === color && (
                      <Text style={styles.colorCheck}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              {/* Preview */}
              <Text style={styles.inputLabel}>Önizleme</Text>
              <View style={styles.preview}>
                <View style={[styles.previewIcon, { backgroundColor: selectedColor + '30' }]}>
                  <Text style={styles.previewIconText}>{selectedIcon}</Text>
                </View>
                <Text style={[styles.previewName, { color: selectedColor }]}>
                  {topicName || 'Kategori Adı'}
                </Text>
              </View>
            </ScrollView>

            <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
              <Text style={styles.saveButtonText}>
                {editingTopic ? 'Güncelle' : 'Oluştur'}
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
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonText: {
    fontSize: 24,
    color: Colors.textPrimary,
    fontWeight: '300',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 100,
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
  topicIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  topicIcon: {
    fontSize: 24,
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
  topicNoteCount: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  topicActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteButton: {
    padding: 8,
    marginRight: 8,
  },
  deleteButtonText: {
    fontSize: 18,
  },
  chevron: {
    fontSize: 24,
    color: Colors.textMuted,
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
  modalBody: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginBottom: 10,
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
  iconOptionSelected: {
    borderColor: Colors.primary,
  },
  iconOptionText: {
    fontSize: 24,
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
  colorOptionSelected: {
    borderColor: Colors.textPrimary,
  },
  colorCheck: {
    fontSize: 18,
    color: Colors.textPrimary,
    fontWeight: 'bold',
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  previewIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  previewIconText: {
    fontSize: 20,
  },
  previewName: {
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: Colors.primary,
    marginHorizontal: 20,
    marginBottom: 40,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});

export default TopicsScreen;
