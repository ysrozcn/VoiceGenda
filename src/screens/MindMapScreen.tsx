import React, { useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { MindMap, MindMapNode, MindMapEdge } from '../types';
import MindMapWebView from '../components/MindMapWebView';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, 'MindMap'>;

const NODE_COLORS = [
  '#6366f1', // Primary
  '#f472b6', // Pink
  '#22d3ee', // Cyan
  '#a78bfa', // Purple
  '#34d399', // Green
  '#fbbf24', // Yellow
  '#fb7185', // Red
  '#60a5fa', // Blue
];

const MindMapScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const NODE_TYPES: Array<{ value: MindMapNode['type']; label: string }> = [
    { value: 'main', label: t('mindmap.mainBranch') },
    { value: 'sub', label: t('mindmap.subBranch') },
    { value: 'detail', label: t('mindmap.detail') },
    { value: 'note', label: t('mindmap.note') },
  ];
  const route = useRoute<RouteProps>();
  const { noteId } = route.params;
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const { state, updateNote } = useApp();
  const note = state.notes.find((n) => n.id === noteId);

  const [mindMap, setMindMap] = useState<MindMap | null>(note?.mindMap || null);
  const [selectedNode, setSelectedNode] = useState<MindMapNode | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddNodeModal, setShowAddNodeModal] = useState(false);
  const [showAddNoteModal, setShowAddNoteModal] = useState(false);
  const [editLabel, setEditLabel] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editColor, setEditColor] = useState<string | undefined>(undefined);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeType, setNewNodeType] = useState<MindMapNode['type']>('sub');
  const [newNoteText, setNewNoteText] = useState('');
  const [newNodePosition, setNewNodePosition] = useState<{ x: number; y: number } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [isWebViewReady, setIsWebViewReady] = useState(false);

  useEffect(() => {
    if (note?.mindMap) {
      setMindMap(note.mindMap);
    }
  }, [note?.mindMap]);

  const handleNodeClick = useCallback((node: MindMapNode) => {
    setSelectedNode(node);
    setEditLabel(node.label);
    setEditNotes(node.notes || '');
    setEditColor(node.color);
    setShowEditModal(true);
  }, []);

  const handleNodeMove = useCallback((nodeId: string, position: { x: number; y: number }) => {
    if (!mindMap) return;

    const updatedNodes = mindMap.nodes.map((node) =>
      node.id === nodeId ? { ...node, position } : node
    );

    setMindMap({
      ...mindMap,
      nodes: updatedNodes,
      lastEditedAt: new Date(),
    });
    setHasChanges(true);
  }, [mindMap]);

  const handleSaveRequest = useCallback((nodes: MindMapNode[], edges: MindMapEdge[]) => {
    setMindMap({
      nodes,
      edges,
      generatedAt: mindMap?.generatedAt || new Date(),
      lastEditedAt: new Date(),
    });
    setHasChanges(true);
  }, [mindMap?.generatedAt]);

  const handleDataChange = useCallback((nodes: MindMapNode[], edges: MindMapEdge[]) => {
    setMindMap((prev) => ({
      nodes,
      edges,
      generatedAt: prev?.generatedAt || new Date(),
      lastEditedAt: new Date(),
    }));
    setHasChanges(true);
  }, []);

  const handleRequestAddNode = useCallback((position: { x: number; y: number }) => {
    setNewNodePosition(position);
    setNewNodeLabel('');
    setNewNodeType('sub');
    setShowAddNodeModal(true);
  }, []);

  const handleRequestAddNote = useCallback((position: { x: number; y: number }) => {
    setNewNodePosition(position);
    setNewNoteText('');
    setShowAddNoteModal(true);
  }, []);

  const handleEdgeAdded = useCallback((edge: MindMapEdge) => {
    if (!mindMap) return;
    
    setMindMap({
      ...mindMap,
      edges: [...mindMap.edges, edge],
      lastEditedAt: new Date(),
    });
    setHasChanges(true);
  }, [mindMap]);

  const handleWebViewReady = useCallback(() => {
    setIsWebViewReady(true);
  }, []);

  const handleAddNewNode = useCallback(() => {
    if (!mindMap || !newNodePosition || !newNodeLabel.trim()) {
      Alert.alert(t('common.error'), t('mindmap.nodeTitleRequired'));
      return;
    }

    const newNode: MindMapNode = {
      id: `node-${Date.now()}`,
      label: newNodeLabel.trim(),
      type: newNodeType,
      position: newNodePosition,
      color: NODE_COLORS[Math.floor(Math.random() * NODE_COLORS.length)],
    };

    setMindMap({
      ...mindMap,
      nodes: [...mindMap.nodes, newNode],
      lastEditedAt: new Date(),
    });
    setHasChanges(true);
    setShowAddNodeModal(false);
    setNewNodeLabel('');
    setNewNodePosition(null);
  }, [mindMap, newNodePosition, newNodeLabel, newNodeType]);

  const handleAddNewNote = useCallback(() => {
    if (!mindMap || !newNodePosition || !newNoteText.trim()) {
      Alert.alert(t('common.error'), t('mindmap.noteTextRequired'));
      return;
    }

    const newNode: MindMapNode = {
      id: `note-${Date.now()}`,
      label: newNoteText.trim(),
      type: 'note',
      position: newNodePosition,
    };

    setMindMap({
      ...mindMap,
      nodes: [...mindMap.nodes, newNode],
      lastEditedAt: new Date(),
    });
    setHasChanges(true);
    setShowAddNoteModal(false);
    setNewNoteText('');
    setNewNodePosition(null);
  }, [mindMap, newNodePosition, newNoteText]);

  const handleSaveNodeEdit = useCallback(() => {
    if (!selectedNode || !mindMap) return;

    const updatedNodes = mindMap.nodes.map((node) =>
      node.id === selectedNode.id
        ? {
            ...node,
            label: editLabel.trim() || node.label,
            notes: editNotes.trim() || undefined,
            color: editColor,
          }
        : node
    );

    setMindMap({
      ...mindMap,
      nodes: updatedNodes,
      lastEditedAt: new Date(),
    });
    setHasChanges(true);
    setShowEditModal(false);
    setSelectedNode(null);
  }, [selectedNode, mindMap, editLabel, editNotes, editColor]);

  const handleDeleteNode = useCallback(() => {
    if (!selectedNode || !mindMap) return;

    // Root node silinemez
    if (selectedNode.type === 'root') {
      Alert.alert(t('common.error'), t('mindmap.rootDeleteWarning'));
      return;
    }

    Alert.alert(
      t('mindmap.deleteNodeTitle'),
      t('mindmap.deleteNodeConfirmWithLabel', { label: selectedNode.label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            const updatedNodes = mindMap.nodes.filter((n) => n.id !== selectedNode.id);
            const updatedEdges = mindMap.edges.filter(
              (e) => e.source !== selectedNode.id && e.target !== selectedNode.id
            );

            setMindMap({
              ...mindMap,
              nodes: updatedNodes,
              edges: updatedEdges,
              lastEditedAt: new Date(),
            });
            setHasChanges(true);
            setShowEditModal(false);
            setSelectedNode(null);
          },
        },
      ]
    );
  }, [selectedNode, mindMap]);

  const handleSaveMindMap = useCallback(async () => {
    if (!note || !mindMap) return;

    setIsSaving(true);
    try {
      await updateNote({
        ...note,
        mindMap: {
          ...mindMap,
          lastEditedAt: new Date(),
        },
      });
      setHasChanges(false);
      Alert.alert(t('common.success'), t('mindmap.saveSuccess'));
    } catch (error) {
      console.error('Beyin haritası kaydedilirken hata:', error);
      Alert.alert(t('common.error'), t('mindmap.saveError'));
    } finally {
      setIsSaving(false);
    }
  }, [note, mindMap, updateNote]);

  const handleGoBack = useCallback(() => {
    if (hasChanges) {
      Alert.alert(
        t('mindmap.unsavedChanges'),
        t('mindmap.unsavedChangesMessage'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('mindmap.saveAndExit'), onPress: async () => {
            await handleSaveMindMap();
            navigation.goBack();
          }},
          { text: t('mindmap.exitWithoutSaving'), style: 'destructive', onPress: () => navigation.goBack() },
        ]
      );
    } else {
      navigation.goBack();
    }
  }, [hasChanges, handleSaveMindMap, navigation]);

  if (!note) {
    return (
      <View style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={64} color={Colors.error} />
          <Text style={styles.errorText}>{t('noteDetail.notFound')}</Text>
        </View>
      </View>
    );
  }

  if (!mindMap) {
    return (
      <View style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="git-branch-outline" size={64} color={Colors.textMuted} />
          <Text style={styles.errorText}>{t('mindmap.mindMapNotFound')}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={handleGoBack} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={isTablet ? 28 : 24} color={Colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]} numberOfLines={1}>
            {note.title}
          </Text>
          <Text style={[styles.headerSubtitle, isTablet && styles.headerSubtitleTablet]}>
            {t('mindmap.title')}
          </Text>
        </View>

        <TouchableOpacity
          onPress={handleSaveMindMap}
          style={[styles.saveButton, isTablet && styles.saveButtonTablet]}
          disabled={isSaving || !hasChanges}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={Colors.textPrimary} />
          ) : (
            <>
              <Ionicons
                name={hasChanges ? 'save' : 'checkmark-circle'}
                size={isTablet ? 22 : 18}
                color={hasChanges ? Colors.textPrimary : Colors.success}
              />
              <Text style={[styles.saveButtonText, isTablet && styles.saveButtonTextTablet]}>
                {hasChanges ? t('common.save') : t('mindmap.saved')}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Mind Map WebView */}
      <View style={styles.mindMapContainer}>
        {!isWebViewReady && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>{t('mindmap.loading')}</Text>
          </View>
        )}
        <MindMapWebView
          mindMap={mindMap}
          onNodeClick={handleNodeClick}
          onNodeMove={handleNodeMove}
          onSaveRequest={handleSaveRequest}
          onDataChange={handleDataChange}
          onRequestAddNode={handleRequestAddNode}
          onRequestAddNote={handleRequestAddNote}
          onEdgeAdded={handleEdgeAdded}
          onReady={handleWebViewReady}
        />
      </View>

      {/* Edit Node Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, isTablet && styles.modalContentTablet]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isTablet && styles.modalTitleTablet]}>
                {t('mindmap.editNode')}
              </Text>
              <TouchableOpacity onPress={() => setShowEditModal(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Label */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('mindmap.titleLabel')}</Text>
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                value={editLabel}
                onChangeText={setEditLabel}
                placeholder={t('mindmap.nodeTitlePlaceholder')}
                placeholderTextColor={Colors.textMuted}
              />

              {/* Notes */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('mindmap.yourNotes')}</Text>
              <TextInput
                style={[styles.textArea, isTablet && styles.textAreaTablet]}
                value={editNotes}
                onChangeText={setEditNotes}
                placeholder={t('mindmap.nodeNotesPlaceholder')}
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              {/* Color */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('topics.color')}</Text>
              <View style={styles.colorGrid}>
                <TouchableOpacity
                  style={[
                    styles.colorOption,
                    !editColor && styles.colorOptionSelected,
                    { backgroundColor: Colors.backgroundTertiary },
                  ]}
                  onPress={() => setEditColor(undefined)}
                >
                  {!editColor && (
                    <Ionicons name="checkmark" size={18} color={Colors.textPrimary} />
                  )}
                </TouchableOpacity>
                {NODE_COLORS.map((color) => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorOption,
                      { backgroundColor: color },
                      editColor === color && styles.colorOptionSelected,
                    ]}
                    onPress={() => setEditColor(color)}
                  >
                    {editColor === color && (
                      <Ionicons name="checkmark" size={18} color={Colors.textPrimary} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              {/* Node Type Info */}
              {selectedNode && (
                <View style={styles.nodeTypeInfo}>
                  <Ionicons
                    name={
                      selectedNode.type === 'root' ? 'git-network' :
                      selectedNode.type === 'main' ? 'git-branch' :
                      selectedNode.type === 'sub' ? 'git-commit' :
                      selectedNode.type === 'note' ? 'document-text' : 'ellipse'
                    }
                    size={16}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.nodeTypeText}>
                    {selectedNode.type === 'root' ? t('mindmap.mainTopic') :
                     selectedNode.type === 'main' ? t('mindmap.mainBranch') :
                     selectedNode.type === 'sub' ? t('mindmap.subBranch') :
                     selectedNode.type === 'note' ? t('mindmap.note') : t('mindmap.detail')}
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.modalActions}>
              {selectedNode?.type !== 'root' && (
                <TouchableOpacity
                  style={[styles.deleteButton, isTablet && styles.deleteButtonTablet]}
                  onPress={handleDeleteNode}
                >
                  <Ionicons name="trash-outline" size={isTablet ? 20 : 18} color={Colors.error} />
                  <Text style={[styles.deleteButtonText, isTablet && styles.deleteButtonTextTablet]}>{t('common.delete')}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.confirmButton, isTablet && styles.confirmButtonTablet]}
                onPress={handleSaveNodeEdit}
              >
                <Ionicons name="checkmark" size={isTablet ? 22 : 18} color={Colors.textPrimary} />
                <Text style={[styles.confirmButtonText, isTablet && styles.confirmButtonTextTablet]}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Node Modal */}
      <Modal
        visible={showAddNodeModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddNodeModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, isTablet && styles.modalContentTablet]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isTablet && styles.modalTitleTablet]}>
                {t('mindmap.addNewNode')}
              </Text>
              <TouchableOpacity onPress={() => setShowAddNodeModal(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              {/* Label */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('mindmap.titleLabel')}</Text>
              <TextInput
                style={[styles.input, isTablet && styles.inputTablet]}
                value={newNodeLabel}
                onChangeText={setNewNodeLabel}
                placeholder={t('mindmap.addNodeTitlePlaceholder')}
                placeholderTextColor={Colors.textMuted}
                autoFocus
              />

              {/* Node Type */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('mindmap.nodeType')}</Text>
              <View style={styles.typeGrid}>
                {NODE_TYPES.map((type) => (
                  <TouchableOpacity
                    key={type.value}
                    style={[
                      styles.typeOption,
                      newNodeType === type.value && styles.typeOptionSelected,
                    ]}
                    onPress={() => setNewNodeType(type.value)}
                  >
                    <Text
                      style={[
                        styles.typeOptionText,
                        newNodeType === type.value && styles.typeOptionTextSelected,
                      ]}
                    >
                      {type.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelButton, isTablet && styles.cancelButtonTablet]}
                onPress={() => setShowAddNodeModal(false)}
              >
                <Text style={[styles.cancelButtonText, isTablet && styles.cancelButtonTextTablet]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButton, isTablet && styles.confirmButtonTablet]}
                onPress={handleAddNewNode}
              >
                <Ionicons name="add" size={isTablet ? 22 : 18} color={Colors.textPrimary} />
                <Text style={[styles.confirmButtonText, isTablet && styles.confirmButtonTextTablet]}>{t('common.add')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Note Modal */}
      <Modal
        visible={showAddNoteModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddNoteModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, isTablet && styles.modalContentTablet]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, isTablet && styles.modalTitleTablet]}>
                {t('mindmap.addNote')}
              </Text>
              <TouchableOpacity onPress={() => setShowAddNoteModal(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              {/* Note Text */}
              <Text style={[styles.inputLabel, isTablet && styles.inputLabelTablet]}>{t('mindmap.yourNotes')}</Text>
              <TextInput
                style={[styles.textArea, isTablet && styles.textAreaTablet]}
                value={newNoteText}
                onChangeText={setNewNoteText}
                placeholder={t('mindmap.addNotePlaceholder')}
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                autoFocus
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelButton, isTablet && styles.cancelButtonTablet]}
                onPress={() => setShowAddNoteModal(false)}
              >
                <Text style={[styles.cancelButtonText, isTablet && styles.cancelButtonTextTablet]}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButton, styles.noteConfirmButton, isTablet && styles.confirmButtonTablet]}
                onPress={handleAddNewNote}
              >
                <Ionicons name="create" size={isTablet ? 22 : 18} color={Colors.textPrimary} />
                <Text style={[styles.confirmButtonText, isTablet && styles.confirmButtonTextTablet]}>{t('common.add')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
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
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 12,
    backgroundColor: Colors.backgroundSecondary,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTablet: {
    paddingHorizontal: 32,
    paddingTop: 70,
    paddingBottom: 16,
  },
  headerButton: {
    padding: 8,
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 16,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  headerTitleTablet: {
    fontSize: 20,
  },
  headerSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  headerSubtitleTablet: {
    fontSize: 14,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  saveButtonTablet: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 24,
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
    marginLeft: 6,
  },
  saveButtonTextTablet: {
    fontSize: 16,
    marginLeft: 8,
  },
  mindMapContainer: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  errorText: {
    fontSize: 16,
    color: Colors.textSecondary,
    marginTop: 16,
    textAlign: 'center',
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
    maxHeight: '80%',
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
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputTablet: {
    padding: 18,
    fontSize: 18,
    borderRadius: 14,
    marginBottom: 24,
  },
  textArea: {
    backgroundColor: Colors.backgroundTertiary,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: Colors.textPrimary,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 100,
  },
  textAreaTablet: {
    padding: 18,
    fontSize: 18,
    borderRadius: 14,
    marginBottom: 24,
    minHeight: 120,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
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
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  typeOption: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: Colors.backgroundTertiary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  typeOptionSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  typeOptionText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  typeOptionTextSelected: {
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  nodeTypeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundTertiary,
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
  },
  nodeTypeText: {
    fontSize: 13,
    color: Colors.textMuted,
    marginLeft: 8,
  },
  modalActions: {
    flexDirection: 'row',
    padding: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.error + '20',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.error + '40',
  },
  deleteButtonTablet: {
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 14,
  },
  deleteButtonText: {
    fontSize: 15,
    fontWeight: '500',
    color: Colors.error,
    marginLeft: 6,
  },
  deleteButtonTextTablet: {
    fontSize: 17,
    marginLeft: 8,
  },
  cancelButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.backgroundTertiary,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelButtonTablet: {
    paddingVertical: 16,
    borderRadius: 14,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  cancelButtonTextTablet: {
    fontSize: 18,
  },
  confirmButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
  },
  confirmButtonTablet: {
    paddingVertical: 16,
    borderRadius: 14,
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginLeft: 6,
  },
  confirmButtonTextTablet: {
    fontSize: 18,
    marginLeft: 8,
  },
  noteConfirmButton: {
    backgroundColor: '#ec4899',
  },
});

export default MindMapScreen;
