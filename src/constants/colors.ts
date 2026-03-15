/**
 * VoiceGenda renk paleti
 * Tasarım kararı: Arka plan soğuk navy/slate; primary aynı aileden
 * soft slate-blue — tek hue, düşük doygunluk, ekran tek parça hissi.
 */
export const Colors = {
  // Ana renk: Soft slate-blue — navy ile aynı mavi ailesi, göz yormayan
  primary: '#5B7A9E',
  primaryLight: '#7A9AB8',
  primaryDark: '#4A6A8A',

  // Arka plan: Deep navy / slate — göz yormayan, premium koyu mod (saturasyon düşük)
  background: '#0C1120',
  backgroundSecondary: '#111827',
  backgroundTertiary: '#1E293B',

  // Metin: Yüksek kontrast, okunabilirlik (WCAG)
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',

  // Aksan: Amber — etkileşim ve “çağrı” vurgusu (öğrenme arayüzlerinde önerilen sıcak ton)
  accent: '#F59E0B',
  accentSecondary: '#38BDF8',

  // Durum renkleri
  success: '#22C55E',
  warning: '#EAB308',
  error: '#EF4444',
  info: '#3B82F6',

  // Kategori renkleri — primary ailesi + birkaç canlı ton (kartlarda ilgi çekici)
  topicColors: [
    '#7A9AB8', // Slate-blue açık
    '#6B9B9B', // Dusty teal
    '#38BDF8', // Sky (canlı)
    '#22C55E', // Yeşil (canlı)
    '#C9A86C', // Soft gold
    '#F59E0B', // Amber (canlı)
    '#6B8BB8', // Blue
    '#7AB89A', // Sage
  ],

  // Gradyanlar — slate-blue
  gradients: {
    primary: ['#5B7A9E', '#7A9AB8'],
    accent: ['#F59E0B', '#EAB308'],
    dark: ['#111827', '#0C1120'],
  },

  // Kenarlık — slate ile uyumlu
  border: '#334155',
  borderLight: '#475569',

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
