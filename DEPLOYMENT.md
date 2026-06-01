# دليل نشر IL Real Estate OS على Render

هذا التطبيق لا يعمل على GitHub Pages، لأنه ليس موقعًا ثابتًا فقط.  
هو يحتاج:

- سيرفر Node.js شغال دائمًا
- API داخلي (`/api/...`)
- قاعدة بيانات SQLite
- رفع ملفات وصور

لهذا السبب، **Render Web Service** هو الاختيار المناسب، ومعه **Persistent Disk** حتى لا تضيع البيانات بعد إعادة التشغيل.

## لماذا GitHub Pages لا يصلح؟

GitHub Pages يشغّل ملفات HTML/CSS/JS فقط.  
هذا التطبيق يحتاج `server.js` وقاعدة بيانات ورفع ملفات، لذلك لو رفعته على GitHub Pages:

- تسجيل الدخول لن يعمل
- التسجيل لن يعمل
- إضافة العملاء لن تعمل
- حفظ الملفات لن يعمل

## لماذا Render Web Service مطلوب؟

لأن Render يشغّل التطبيق كسيرفر Node حقيقي، وبالتالي:

- تسجيل الدخول يعمل
- تسجيل الحسابات يعمل
- إدارة العملاء تعمل
- رفع الملفات يعمل

## لماذا Persistent Disk مهم؟

لأن قاعدة البيانات والملفات المرفوعة لازم تظل موجودة بعد:

- إعادة تشغيل السيرفر
- إعادة نشر التطبيق
- أي توقف مؤقت للخدمة

بدون Persistent Disk قد تضيع:

- الحسابات
- العملاء
- الملفات
- صور البروفايل والغلاف

## الملفات المهمة التي يجب أن تكون في المشروع

- `server.js`
- `package.json`
- `package-lock.json`
- `public/index.html`
- `il.db` إذا أردت بدء النشر ببيانات الديمو الحالية

## إعدادات Render بالضبط

عند إنشاء الخدمة:

- **Service Type:** Web Service
- **Build Command:** `npm install`
- **Start Command:** `npm start`

## إعدادات Persistent Disk بالضبط

أضف Persistent Disk إلى نفس الخدمة بالقيم التالية:

- **Mount Path:** `/var/data`

## Environment Variables التي يجب إضافتها

أضف هذه القيم داخل Render:

```env
NODE_ENV=production
JWT_SECRET=change-me-long-secret
CORS_ORIGINS=https://YOUR-APP.onrender.com
UPLOAD_MAX_MB=20
DB_PATH=/var/data/il.db
UPLOADS_DIR=/var/data/uploads
BOOTSTRAP_DB_FROM_LOCAL=1
```

### شرح سريع

- `JWT_SECRET`  
  ضع قيمة طويلة وعشوائية جدًا.

- `CORS_ORIGINS`  
  استبدل `YOUR-APP` باسم رابطك الحقيقي على Render.

- `DB_PATH=/var/data/il.db`  
  هذا يجعل قاعدة البيانات تُحفظ على القرص الدائم.

- `UPLOADS_DIR=/var/data/uploads`  
  هذا يجعل الصور والملفات المرفوعة تُحفظ على القرص الدائم.

- `BOOTSTRAP_DB_FROM_LOCAL=1`  
  في أول تشغيل فقط، إذا لم توجد قاعدة بيانات داخل `/var/data/il.db` وكان هناك `il.db` داخل المشروع، سيأخذ التطبيق منها نسخة أولية.

## قبل أول Deploy

تأكد من التالي:

1. يوجد ملف `il.db` داخل المشروع إذا أردت البدء ببيانات ديمو جاهزة
2. يوجد:
   - `public/assets/login-bg.png`
   - `public/assets/il-realestate-logo.png`

إذا لم تكن موجودة، انسخها يدويًا إلى هذا المجلد قبل النشر.

## ماذا أفعل داخل Render خطوة بخطوة؟

1. ارفع المشروع إلى Git repository
2. افتح Render
3. اختر **New Web Service**
4. اربط المستودع
5. في الإعدادات اكتب:
   - Build Command: `npm install`
   - Start Command: `npm start`
6. أضف **Persistent Disk**
7. اجعل **Mount Path** = `/var/data`
8. أضف Environment Variables المذكورة فوق
9. اضغط **Deploy**

## ماذا أفعل بعد أول Deploy؟

افتح رابط التطبيق واختبر التالي:

1. سجّل دخول كمدير
2. سجّل دخول كمبيعات
3. جرّب تسجيل حساب جديد
4. تأكد أن الحساب الجديد يصبح **قيد المراجعة**
5. وافق عليه من حساب المدير
6. سجّل دخول بالحساب الذي تمت الموافقة عليه
7. أضف عميلًا جديدًا
8. جرّب عميلًا مكررًا
9. ارفع صورة بروفايل
10. ارفع صورة غلاف
11. ارفع ملفًا
12. افتح Daily Center
13. افتح Alerts
14. جرّب Export CSV

## كيف أتأكد أن البيانات ثابتة بعد إعادة التشغيل؟

بعد أن تضيف:

- عميل
- ملف
- صورة بروفايل أو غلاف

اعمل **Manual Restart** للخدمة من Render، ثم ارجع واختبر:

- هل ما زال يمكنك تسجيل الدخول؟
- هل العميل ما زال موجودًا؟
- هل الملف ما زال موجودًا؟
- هل صور البروفايل والغلاف ما زالت تظهر؟

إذا كانت الإجابة نعم، فالتخزين الدائم يعمل بشكل صحيح.

## ملاحظات مهمة عن SQLite

SQLite مناسب جدًا لـ:

- الاستخدام الداخلي
- الفريق الصغير
- التشغيل التجريبي الحقيقي

لكن على المدى الطويل، الأفضل للإنتاج الكبير:

- استخدام **Persistent Disk** على الأقل
- أو نقل قاعدة البيانات إلى **PostgreSQL**

## التوصية للإنتاج الحقيقي

إذا كان الفريق سيستخدم النظام بشكل فعلي يوميًا:

1. ابدأ بـ Render + Persistent Disk
2. بعد استقرار الاستخدام، فكّر في نقل قاعدة البيانات إلى PostgreSQL
3. لاحقًا يمكن نقل الملفات إلى خدمة تخزين سحابي إذا زاد الحجم

## Troubleshooting

### 1) Failed to fetch

المعنى غالبًا:

- الخدمة لم تبدأ
- أو حدث خطأ في السيرفر
- أو CORS غير مضبوط

الحل:

- افتح Logs في Render
- تأكد أن الخدمة Running
- تأكد أن `CORS_ORIGINS` صحيح

### 2) JWT_SECRET missing

المعنى:

- نسيت تضيف `JWT_SECRET`

الحل:

- أضفه في Environment Variables
- ثم أعد التشغيل

### 3) CORS error

المعنى:

- قيمة `CORS_ORIGINS` لا تطابق رابط التطبيق الحقيقي

الحل:

- ضع الرابط الحقيقي كاملًا مثل:

```env
CORS_ORIGINS=https://YOUR-APP.onrender.com
```

### 4) database path error

المعنى:

- `DB_PATH` غير صحيح
- أو القرص الدائم غير مربوط بشكل صحيح

الحل:

- تأكد أن Persistent Disk موجود
- تأكد أن Mount Path هو `/var/data`
- تأكد أن:

```env
DB_PATH=/var/data/il.db
```

### 5) uploads not saving

المعنى:

- `UPLOADS_DIR` غير صحيح
- أو القرص الدائم غير مربوط

الحل:

- تأكد من:

```env
UPLOADS_DIR=/var/data/uploads
```

- وتأكد أن Persistent Disk مربوط على `/var/data`

## الخلاصة

أفضل طريقة بسيطة وآمنة الآن هي:

- **Render Web Service**
- **Persistent Disk**
- `DB_PATH=/var/data/il.db`
- `UPLOADS_DIR=/var/data/uploads`

وبهذا سيعمل:

- تسجيل الدخول
- تسجيل الحسابات
- الموافقات
- العملاء
- الملفات
- الصور
- حفظ البيانات بعد إعادة التشغيل
