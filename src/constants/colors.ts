export const Colors = {
  // Ana renkler
  primary: '#6366f1',
  primaryLight: '#818cf8',
  primaryDark: '#4f46e5',
  
  // Arka plan renkleri
  background: '#0f0f23',
  backgroundSecondary: '#1a1a2e',
  backgroundTertiary: '#252542',
  
  // Metin renkleri
  textPrimary: '#ffffff',
  textSecondary: '#a0a0b2',
  textMuted: '#6b6b80',
  
  // Aksan renkler
  accent: '#f472b6',
  accentSecondary: '#22d3ee',
  
  // Durum renkleri
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  info: '#3b82f6',
  
  // Başlık renkleri
  topicColors: [
    '#f472b6', // Pembe
    '#22d3ee', // Cyan
    '#a78bfa', // Mor
    '#34d399', // Yeşil
    '#fbbf24', // Sarı
    '#fb7185', // Kırmızı
    '#60a5fa', // Mavi
    '#f97316', // Turuncu
  ],
  
  // Gradyanlar
  gradients: {
    primary: ['#6366f1', '#8b5cf6'],
    accent: ['#f472b6', '#ec4899'],
    dark: ['#1a1a2e', '#0f0f23'],
  },
  
  // Kenarlık
  border: '#2a2a42',
  borderLight: '#3a3a52',
  
  // Overlay
  overlay: 'rgba(0, 0, 0, 0.5)',
  overlayLight: 'rgba(0, 0, 0, 0.3)',
};

/** Ionicons glyph names for topic icons (no emojis). */
export const TopicIcons = [
  'book',
  'book-outline',
  'school',
  'briefcase',
  'bulb',
  'flag',
  'flask',
  'color-palette',
  'musical-notes',
  'create',
  'chatbubble',
  'document-text',
];

const topicIconSet = new Set(TopicIcons);

/** Resolve topic icon for display: use icon if it's a valid Ionicons name, else fallback (e.g. legacy emoji). */
export function getTopicIconName(icon: string | undefined): string {
  if (!icon || typeof icon !== 'string') return 'document-text';
  const trimmed = icon.trim();
  if (topicIconSet.has(trimmed)) return trimmed;
  return 'document-text';
}
