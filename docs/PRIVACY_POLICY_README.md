# Gizlilik Politikası – Yükleme ve Kullanım

## 1. Dosya

- **`docs/privacy-policy.html`** – İngilizce gizlilik politikası metni (App Store / Play Store için uygun).

İstersen e-posta adresini değiştir: Dosyada `privacy@voicegenda.app` geçen yeri kendi destek veya gizlilik e-postanla değiştir.

---

## 2. URL Nasıl Alınır? (Barındırma Seçenekleri)

Politikayı **bir web adresinde** yayınlaman gerekiyor. App Store Connect ve Google Play Console’da “Privacy Policy URL” alanına bu adresi gireceksin.

### A) GitHub Pages (ücretsiz)

1. Bu repoyu GitHub’a push et.
2. Repo → **Settings** → **Pages** → Source: **Deploy from a branch**.
3. Branch: `main`, folder: **/ (root)** veya **/docs** (eğer site root’u `docs` ise).
4. `docs/privacy-policy.html` dosyası repoda olsun.
5. URL örneği: `https://<kullanici>.github.io/<repo>/docs/privacy-policy.html`  
   veya custom domain kullanıyorsan: `https://alanadin.com/privacy-policy.html`.

### B) Netlify / Vercel (ücretsiz)

1. [netlify.com](https://netlify.com) veya [vercel.com](https://vercel.com) hesabı aç.
2. Repoyu bağla; build ayarında “Publish directory” olarak `docs` veya proje kökünü seç.
3. `privacy-policy.html` erişilebilir olsun (örn. `docs` kökse: `https://siteadi.netlify.app/privacy-policy.html`).

### C) Kendi Web Siten

Eğer zaten bir siten varsa (örn. voicegenda.com), `privacy-policy.html` içeriğini orada bir sayfaya yapıştırıp şu tür bir URL kullan:  
`https://voicegenda.com/privacy-policy`

### D) Hazır Servisler

- [Termly](https://termly.io), [FreePrivacyPolicy.com](https://www.freeprivacypolicy.com) gibi sitelerle politika oluşturup onların verdiği linki kullanabilirsin. Bu durumda metni kendi uygulamanıza göre uyarlayın.

---

## 3. Nereye Yazacaksın?

| Platform | Nerede |
|----------|--------|
| **App Store Connect** | App → **App Information** → **Privacy Policy URL** |
| **Google Play Console** | Uygulama → **Policy** → **App content** → **Privacy policy** |

Bu alanlara yukarıda oluşturduğun **tam URL**’i (örn. `https://yasirozcan5454.github.io/VoiceBook/docs/privacy-policy.html`) yapıştırman yeterli.

---

## 4. Özet

1. `docs/privacy-policy.html` içindeki e-postayı kendi adresinle güncelle.
2. Bu HTML’i yukarıdaki yöntemlerden biriyle yayınla ve **sabit bir URL** al.
3. Bu URL’i App Store Connect ve Google Play Console’daki Privacy Policy alanına yaz.

Bu adımlarla gizlilik politikasını “yüklemiş” ve mağaza gereksinimlerini karşılamış olursun.
