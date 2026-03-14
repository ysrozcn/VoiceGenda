# Cloud Functions (Storage upload workaround)

React Native'da Blob kısıtı nedeniyle PDF/ses yükleme bu callable function üzerinden yapılıyor.

**İlk kurulum ve deploy (bir kez):**

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

Bundan sonra uygulama içi yüklemeler (test PDF dahil) Firebase Storage’a yazılacaktır.

---

## "Missing permission on the build service account" hatası

Deploy sırasında **Could not build the function due to a missing permission on the build service account** alırsan, Cloud Build’in kullandığı hesaba yetki vermen gerekir.

1. **Proje numarasını öğren** (Firebase Console → Proje ayarları veya build log’daki `project=...` değeri). Örnek: `259868964517`.

2. **gcloud ile yetki ver** (Google Cloud CLI kurulu ve `gcloud auth login` yapılmış olmalı):

```bash
# PROJECT_ID = Firebase proje ID’n (örn. voicegenda)
# PROJECT_NUMBER = proje numarası (örn. 259868964517)
gcloud projects add-iam-policy-binding voicegenda \
  --member="serviceAccount:259868964517-compute@developer.gserviceaccount.com" \
  --role="roles/cloudbuild.builds.builder"
```

Proje numaran farklıysa `259868964517` kısmını kendi numaranla değiştir. Proje ID’n farklıysa `voicegenda` yerine onu yaz.

3. Birkaç dakika bekleyip tekrar dene:

```bash
firebase deploy --only functions
```

Detay: [Cloud Functions – Build service account](https://cloud.google.com/functions/docs/troubleshooting#build-service-account)
