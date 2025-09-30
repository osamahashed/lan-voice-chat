#!/bin/bash

# تطبيق الدردشة الصوتية المحلية - LAN Voice Chat App
# ملف التشغيل السريع

echo "🚀 بدء تشغيل تطبيق الدردشة الصوتية المحلية..."
echo "=================================================="

# فحص وجود Node.js
if ! command -v node &> /dev/null; then
    echo "❌ خطأ: Node.js غير مثبت على النظام"
    echo "يرجى تثبيت Node.js من: https://nodejs.org"
    exit 1
fi

# فحص وجود npm
if ! command -v npm &> /dev/null; then
    echo "❌ خطأ: npm غير مثبت على النظام"
    exit 1
fi

echo "✅ تم العثور على Node.js و npm"

# فحص وجود ملف package.json
if [ ! -f "package.json" ]; then
    echo "❌ خطأ: ملف package.json غير موجود"
    echo "تأكد من تشغيل الملف من مجلد المشروع الصحيح"
    exit 1
fi

# فحص وجود مجلد node_modules
if [ ! -d "node_modules" ]; then
    echo "📦 تثبيت التبعيات..."
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ فشل في تثبيت التبعيات"
        exit 1
    fi
    echo "✅ تم تثبيت التبعيات بنجاح"
else
    echo "✅ التبعيات مثبتة مسبقاً"
fi

# فحص وجود شهادات SSL
if [ -f "certs/server.crt" ] && [ -f "certs/server.key" ]; then
    echo "✅ تم العثور على شهادات SSL"
    echo "🔒 سيتم تشغيل HTTPS على المنفذ 3443"
elif [ -f "ssl/server.crt" ] && [ -f "ssl/server.key" ]; then
    echo "✅ تم العثور على شهادات SSL في مجلد ssl/"
    echo "🔒 سيتم تشغيل HTTPS على المنفذ 3443"
else
    echo "⚠️  لم يتم العثور على شهادات SSL"
    echo "💡 لإنشاء شهادات تجريبية:"
    echo "   mkdir certs && openssl req -x509 -newkey rsa:4096 -keyout certs/server.key -out certs/server.crt -days 365 -nodes"
fi

# الحصول على عنوان IP المحلي
echo ""
echo "🌐 معلومات الشبكة:"
echo "==================="

# للأنظمة المختلفة
if command -v ip &> /dev/null; then
    LOCAL_IP=$(ip route get 1 | awk '{print $7; exit}' 2>/dev/null)
elif command -v ifconfig &> /dev/null; then
    LOCAL_IP=$(ifconfig | grep -Eo 'inet (addr:)?([0-9]*\.){3}[0-9]*' | grep -Eo '([0-9]*\.){3}[0-9]*' | grep -v '127.0.0.1' | head -1)
else
    LOCAL_IP="غير متاح"
fi

PORT=${PORT:-3000}

echo "📍 عنوان IP المحلي: $LOCAL_IP"
echo "🔌 المنفذ: $PORT"
echo ""
echo "🔗 روابط الوصول:"
echo "=================="
echo "📱 على نفس الجهاز: http://localhost:$PORT"
if [ "$LOCAL_IP" != "غير متاح" ]; then
    echo "🌐 من أجهزة أخرى: http://$LOCAL_IP:$PORT"
fi

if [ -f "certs/server.crt" ] || [ -f "ssl/server.crt" ]; then
    echo "🔒 HTTPS على نفس الجهاز: https://localhost:3443"
    if [ "$LOCAL_IP" != "غير متاح" ]; then
        echo "   أو من أجهزة أخرى: https://$LOCAL_IP:3443"
    fi
    echo ""
    echo "💡 للأجهزة المحمولة، استخدم رابط HTTPS"
fi

echo ""
echo "🚀 بدء تشغيل السيرفر..."
echo "========================="
echo "💡 لإيقاف السيرفر: اضغط Ctrl+C"
echo ""

# تشغيل التطبيق
npm start