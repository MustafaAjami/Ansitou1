# آنصتوا (Ansitou)

مشغّل قرآن عربي يعمل كتطبيق ويب، ويمكن تغليفه لأندرويد وiOS وويندوز.
صدقة جارية لروح وحيدة عجمي.

## إمكانات التطبيق

- اختيار القارئ (30 قارئًا) والسورة أو الاستماع آيةً بآية مع عرض النص العثماني.
- متابعة التلاوة في الخلفية والتحكم بها من إشعارات أندرويد وسماعة الرأس وشاشة القفل.
- تنزيل السور أو المصحف كاملًا للاستماع دون اتصال بالإنترنت عبر التخزين المحلي (IndexedDB).

## تحميل وتثبيت التطبيق

- **صفحة المشاركة والتنزيل التلقائي (أندرويد وويندوز):** https://mustafaajami.github.io/Ansitou1/
- **رابط ملف أندرويد (APK) المباشر الدائم:** https://github.com/MustafaAjami/Ansitou1/releases/latest/download/Ansitou-Android.apk
- **رابط ملف ويندوز (EXE) المباشر الدائم:** https://github.com/MustafaAjami/Ansitou1/releases/latest/download/Ansitou-Windows-Setup.exe

## تشغيل نسخة الويب

```bash
npm install
npm run build:web
```

افتح `www/index.html` عبر خادم محلي (لا تفتح الملف مباشرة عبر `file://` إذا كانت ميزات التخزين المحلي مقيّدة في المتصفح).

## البناء للمنصات

- **Android**: راجع [ANDROID.md](ANDROID.md). يتطلب Android Studio وAndroid SDK.
  ```powershell
  npm install
  npm run android:debug
  ```
- **iPhone (iOS)**: راجع [IOS.md](IOS.md). يتطلب Mac وXcode؛ لا يمكن بناء IPA على Windows.
- **Windows**: راجع [WINDOWS.md](WINDOWS.md). ينتج `npm run desktop:dist` مُثبّت NSIS داخل `release/`.

## هيكل المشروع

- `index.html` و`src/`: واجهة التطبيق ومحرك التشغيل والبيانات والتخزين والتصميم.
- `android/` و`ios/`: مشاريع Capacitor الأصلية (بما في ذلك خدمة التشغيل في الخلفية لأندرويد).
- `desktop/`: غلاف Electron وأيقونة ويندوز.
- `scripts/`: سكربتات نسخ ملفات الويب وبناء أندرويد.

الصوت والنص القرآني يُجلبان من مصادر إنترنت عامة (`mp3quran.net` و`everyayah.com` و`api.alquran.cloud`) مع دعم التنزيل المحلي من داخل التطبيق.
