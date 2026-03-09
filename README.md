# VoiceBook 🎙️

VoiceBook, sesli notlarınızı organize etmenizi, AI ile özetlemenizi ve ders notlarınızdan quiz oluşturmanızı sağlayan bir React Native uygulamasıdır.

## 📱 Özellikler

### 🎤 Ses Kaydı ve Dosya Yükleme
- Uygulama içinden yüksek kaliteli ses kaydı
- Harici ses dosyalarını yükleme (mp3, m4a, wav vb.)
- Kayıt sırasında durdurma ve devam ettirme

### 📅 Ajanda Görünümü
- Sesli notları günlere göre organize edin
- Takvim görünümünde notlarınızı görüntüleyin
- Kolay navigasyon ile geçmiş notlara erişin

### 🏷️ Kategori Yönetimi
- Özel kategoriler oluşturun
- Her kategoriye emoji ve renk atayın
- Notları kategorilere göre filtreleme

### 🤖 AI Destekli Özellikler (Gemini)
- Ses kayıtlarından otomatik özet oluşturma
- Ana noktaları ve anahtar kelimeleri çıkarma
- Ders notlarından çoktan seçmeli quiz oluşturma
- Özelleştirilebilir soru sayısı

## 🛠️ Kurulum

### Ön Gereksinimler
- Node.js (v18 veya üzeri)
- pnpm (veya npm/yarn)
- Expo CLI
- iOS için: Xcode (Mac gerekli)
- Android için: Android Studio

### Adımlar

1. **Bağımlılıkları yükleyin:**
```bash
cd VoiceBook
pnpm install
```

2. **Gemini API Key'i ekleyin:**

`src/services/geminiService.ts` dosyasını açın ve `YOUR_GEMINI_API_KEY_HERE` yerine kendi Gemini API anahtarınızı yazın:

```typescript
const GEMINI_API_KEY = 'sizin-api-anahtariniz';
```

Gemini API anahtarı almak için: https://makersuite.google.com/app/apikey

3. **Uygulamayı başlatın:**

```bash
# Expo development server'ı başlat
pnpm start

# iOS için (Mac gerekli)
pnpm run ios

# Android için
pnpm run android
```

## 📱 Test Etme

### Expo Go ile Test (Önerilen)
1. Telefonunuza [Expo Go](https://expo.dev/client) uygulamasını indirin
2. Terminal'de `pnpm start` komutunu çalıştırın
3. Çıkan QR kodu Expo Go ile tarayın

### Emulator/Simulator ile Test

**iOS Simulator (Mac):**
```bash
pnpm run ios
```

**Android Emulator:**
```bash
pnpm run android
```

### Fiziksel Cihazda Test

**Development Build Oluşturma:**
```bash
# iOS
npx expo run:ios --device

# Android
npx expo run:android --device
```

## 📂 Proje Yapısı

```
VoiceBook/
├── App.tsx                 # Ana uygulama bileşeni
├── app.json               # Expo yapılandırması
├── package.json           # Bağımlılıklar
├── src/
│   ├── constants/
│   │   └── colors.ts      # Renk paleti
│   ├── context/
│   │   └── AppContext.tsx # Global state yönetimi
│   ├── navigation/
│   │   ├── types.ts       # Navigasyon tipleri
│   │   └── AppNavigator.tsx
│   ├── screens/
│   │   ├── HomeScreen.tsx        # Ana ekran
│   │   ├── CalendarScreen.tsx    # Ajanda görünümü
│   │   ├── TopicsScreen.tsx      # Kategori yönetimi
│   │   ├── RecordScreen.tsx      # Ses kaydı
│   │   ├── NoteDetailScreen.tsx  # Not detayları
│   │   ├── TopicNotesScreen.tsx  # Kategori notları
│   │   ├── QuizScreen.tsx        # Quiz ekranı
│   │   └── OnboardingScreen.tsx  # İlk açılış ekranı
│   ├── services/
│   │   └── geminiService.ts      # Gemini API entegrasyonu
│   ├── types/
│   │   └── index.ts       # TypeScript tipleri
│   └── utils/
│       ├── storage.ts     # AsyncStorage işlemleri
│       └── dateUtils.ts   # Tarih yardımcıları
└── assets/                # Uygulama ikonları ve görseller
```

## 🔑 Gemini API Entegrasyonu

Uygulama, ses kayıtlarını analiz etmek için Google Gemini 1.5 Flash modelini kullanır. API şu işlevler için kullanılır:

1. **Özet Oluşturma**: Ses kaydından ana noktalar, detaylı özet ve anahtar kelimeler çıkarır
2. **Quiz Oluşturma**: İçerikten çoktan seçmeli sorular oluşturur

### API Limitleri
- Ücretsiz tier: 60 istek/dakika
- Ses dosyası boyut limiti: 20MB

## 🎨 Özelleştirme

### Renkler
`src/constants/colors.ts` dosyasından uygulama renklerini özelleştirebilirsiniz.

### Kategoriler
Varsayılan kategoriler `src/utils/storage.ts` dosyasındaki `getDefaultTopics()` fonksiyonunda tanımlıdır.

## 🐛 Sorun Giderme

### Mikrofon izni çalışmıyor
- iOS: Info.plist'te `NSMicrophoneUsageDescription` olduğundan emin olun
- Android: `RECORD_AUDIO` izni manifest'te olmalı

### Gemini API hatası
- API anahtarınızın doğru olduğundan emin olun
- İnternet bağlantınızı kontrol edin
- API kotanızı aşmadığınızdan emin olun

### Ses kaydı oynatılmıyor
- Dosyanın cihazda mevcut olduğundan emin olun
- Desteklenen formatlarda olduğunu kontrol edin (m4a, mp3, wav)

## 📄 Lisans

Bu proje MIT lisansı altında lisanslanmıştır.

## 🤝 Katkıda Bulunma

Pull request'ler memnuniyetle karşılanır. Büyük değişiklikler için lütfen önce bir issue açın.
