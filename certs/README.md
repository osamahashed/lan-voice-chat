# شهادات SSL

هذا المجلد يحتوي على شهادات SSL المطلوبة لتشغيل السيرفر عبر HTTPS.

## إنشاء شهادات SSL للتطوير المحلي

### الطريقة الأولى: استخدام OpenSSL

```bash
# إنشاء مفتاح خاص
openssl genrsa -out server.key 2048

# إنشاء طلب توقيع شهادة
openssl req -new -key server.key -out server.csr

# إنشاء شهادة ذاتية التوقيع
openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt
```

### الطريقة الثانية: استخدام mkcert (مُوصى به للتطوير)

```bash
# تثبيت mkcert
# Windows (Chocolatey):
choco install mkcert

# أو تحميل من: https://github.com/FiloSottile/mkcert/releases

# إنشاء شهادات محلية
mkcert -install
mkcert localhost 127.0.0.1 ::1
```

## ملاحظات مهمة

1. **للاستخدام المحلي فقط**: هذه الشهادات مخصصة للتطوير المحلي فقط
2. **الأمان**: لا تستخدم هذه الشهادات في الإنتاج
3. **المتصفحات**: قد تحتاج لقبول الشهادة في المتصفح عند أول استخدام
4. **الأجهزة المحمولة**: HTTPS مطلوب للوصول للميكروفون في الأجهزة المحمولة

## الملفات المطلوبة

- `server.key`: المفتاح الخاص
- `server.crt`: الشهادة العامة

## تفعيل HTTPS

بعد وضع الملفات في هذا المجلد، سيتم تشغيل السيرفر تلقائياً على:
- HTTP: http://localhost:3000
- HTTPS: https://localhost:3443

