# تجهيز نسخة iPhone

أُضيف مشروع iOS في مجلد `ios`، وأُنشئت أيقونة التطبيق من صورة المشروع، وفُعّل نمط الصوت في الخلفية. المشروع مضبوط على Capacitor 9، ويدعم iOS 16 فأحدث ويتطلب Xcode 27 أو أحدث بحسب متطلبات Capacitor الحالية.

## إكمال البناء على Mac

يتطلب بناء iOS وجود macOS وXcode وXcode Command Line Tools. افتح نسخة المشروع على Mac، ثم نفّذ من مجلد المشروع:

```bash
npm install
npm run ios:sync
npm run ios:open
```

في Xcode اختر فريق التوقيع من `Signing & Capabilities`، واضبط Bundle Identifier النهائي إذا كان التطبيق سيُنشر. لتجربة التطبيق على جهاز اختر iPhone موصولاً واضغط Run. لإنشاء نسخة توزيع، استخدم `Product > Archive` ثم اتبع التصدير أو الرفع إلى App Store Connect.

## ما لم يُنجز على هذا الجهاز

بيئة العمل الحالية Windows؛ لذلك لم يمكن تشغيل Xcode أو توقيع وإخراج IPA هنا. حاولت مزامنة مشروع iOS، لكن إنشاء رابط Swift Package الرمزي توقف بسبب قيود Windows. يُعاد ذلك على Mac بأمر `npm run ios:sync`.

التلاوات ونصوص السور تُجلب من الإنترنت ما لم تُنزّل. أُضيف إعداد صوت الخلفية، لكن يجب اختبار قفل الشاشة وأزرار التحكم فعلياً على iPhone قبل التوزيع. نشر التطبيق عبر App Store أو TestFlight يتطلب إعداد توقيع Apple Developer؛ راجع [توثيق Capacitor لـ iOS](https://capacitorjs.com/docs/ios) و[دليل Apple للتوزيع](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases/).
