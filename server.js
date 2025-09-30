const express = require('express');
const http = require('http');
const https = require('https');
const socketIo = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// إعداد CORS
app.use(cors());
app.use(express.json());

// تقديم الملفات الثابتة
app.use(express.static(path.join(__dirname, 'public')));

// إضافة middleware للكشف عن البروتوكول
app.use((req, res, next) => {
  req.isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  next();
});

// الصفحة الرئيسية
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API للتحقق من حالة HTTPS
app.get('/api/check-https', (req, res) => {
  res.json({ isHttps: req.isSecure });
});

// API للحصول على قائمة الغرف
app.get('/api/rooms', (req, res) => {
  const roomList = Array.from(rooms.values()).map(room => ({
    id: room.id,
    name: room.name,
    host: room.host,
    memberCount: room.members.size,
    members: Array.from(room.members.values())
  }));
  res.json(roomList);
});

// إعادة توجيه HTTP إلى HTTPS للأجهزة المحمولة
app.use((req, res, next) => {
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(req.headers['user-agent']);
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    
    if (isMobile && !isHttps && httpsServer) {
        const httpsUrl = `https://${req.headers.host.replace(/:\d+$/, '')}:3443${req.url}`;
        return res.redirect(httpsUrl);
    }
    next();
});

// متغيرات لحفظ الغرف والمستخدمين
const rooms = new Map();
const users = new Map();

// إدارة اتصالات WebSocket
io.on('connection', (socket) => {
  console.log('مستخدم جديد متصل:', socket.id);
  setupSocketHandlers(io, socket);
});

// بدء السيرفر
const PORT = process.env.PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

// محاولة تشغيل HTTPS إذا كانت الشهادات متوفرة
let httpsServer = null;
let httpsIo = null;

try {
  // البحث عن الشهادات في مواقع مختلفة
  const certPaths = [
    './certs/server.crt',
    './ssl/server.crt',
    './certificate.crt'
  ];
  
  const keyPaths = [
    './certs/server.key',
    './ssl/server.key',
    './private.key'
  ];
  
  let certPath = null;
  let keyPath = null;
  
  for (const path of certPaths) {
    if (fs.existsSync(path)) {
      certPath = path;
      break;
    }
  }
  
  for (const path of keyPaths) {
    if (fs.existsSync(path)) {
      keyPath = path;
      break;
    }
  }
  
  if (certPath && keyPath) {
    const options = {
      key: fs.readFileSync(keyPath, 'utf8'),
      cert: fs.readFileSync(certPath, 'utf8')
    };
    
    httpsServer = https.createServer(options, app);
    httpsIo = socketIo(httpsServer, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"]
      }
    });
    
    // نسخ نفس منطق WebSocket للـ HTTPS
    httpsIo.on('connection', (socket) => {
      console.log('مستخدم جديد متصل عبر HTTPS:', socket.id);
      setupSocketHandlers(httpsIo, socket);
    });
    
    httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
      console.log(`🔒 السيرفر الآمن يعمل على المنفذ ${HTTPS_PORT}`);
      console.log(`🌐 يمكن الوصول للتطبيق عبر: https://localhost:${HTTPS_PORT}`);
      console.log(`📱 للوصول من أجهزة أخرى في الشبكة: https://[IP_ADDRESS]:${HTTPS_PORT}`);
    });
    
  } else {
    console.log('⚠️  لم يتم العثور على شهادات SSL. سيتم تشغيل HTTP فقط.');
    console.log('💡 لتفعيل HTTPS، قم بوضع ملفات الشهادات في مجلد certs/ أو ssl/');
    console.log('💡 يمكنك إنشاء شهادات تجريبية باستخدام:');
    console.log('   openssl req -x509 -newkey rsa:4096 -keyout certs/server.key -out certs/server.crt -days 365 -nodes');
  }
  
} catch (error) {
  console.log('⚠️  خطأ في تحميل شهادات SSL:', error.message);
}

// تشغيل HTTP
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 السيرفر يعمل على المنفذ ${PORT}`);
  console.log(`🌐 يمكن الوصول للتطبيق عبر: http://localhost:${PORT}`);
  
  if (httpsServer) {
    console.log(`🔒 كما يمكن الوصول عبر HTTPS: https://localhost:${HTTPS_PORT}`);
  }
  
  // الحصول على عنوان IP المحلي
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`📱 للوصول من أجهزة أخرى في الشبكة: http://${net.address}:${PORT}`);
        if (httpsServer) {
          console.log(`   أو عبر HTTPS: https://${net.address}:${HTTPS_PORT}`);
        }
        break;
      }
    }
  }
});

// دالة لإعداد مستمعي WebSocket
function setupSocketHandlers(ioInstance, socket) {
  // تسجيل مستخدم جديد
  socket.on('register-user', (userData) => {
    const user = {
      id: socket.id,
      name: userData.name || `مستخدم ${socket.id.substring(0, 6)}`,
      isHost: false,
      isMuted: false,
      room: null
    };
    users.set(socket.id, user);
    console.log('تم تسجيل المستخدم:', user.name);
  });

  // إنشاء غرفة جديدة
  socket.on('create-room', (roomData) => {
    const user = users.get(socket.id);
    if (!user) return;

    const roomId = uuidv4();
    const room = {
      id: roomId,
      name: roomData.name,
      host: user.name,
      hostId: socket.id,
      members: new Map(),
      createdAt: new Date()
    };

    // إضافة المضيف للغرفة
    user.isHost = true;
    user.room = roomId;
    room.members.set(socket.id, user);
    
    rooms.set(roomId, room);
    socket.join(roomId);

    console.log(`تم إنشاء غرفة جديدة: ${room.name} بواسطة ${user.name}`);

    // إرسال تأكيد للمضيف
    socket.emit('room-created', {
      roomId: roomId,
      roomName: room.name,
      isHost: true
    });

    // بث قائمة الغرف المحدثة لجميع المستخدمين
    broadcastRoomList(ioInstance);
  });

  // الانضمام لغرفة
  socket.on('join-room', (data) => {
    const user = users.get(socket.id);
    const room = rooms.get(data.roomId);
    
    if (!user || !room) {
      socket.emit('error', 'الغرفة غير موجودة');
      return;
    }

    // إضافة المستخدم للغرفة
    user.room = data.roomId;
    room.members.set(socket.id, user);
    socket.join(data.roomId);

    console.log(`${user.name} انضم للغرفة: ${room.name}`);

    // إرسال تأكيد الانضمام
    socket.emit('joined-room', {
      roomId: data.roomId,
      roomName: room.name,
      isHost: false,
      members: Array.from(room.members.values())
    });

    // إخبار باقي أعضاء الغرفة
    socket.to(data.roomId).emit('user-joined', {
      user: user,
      memberCount: room.members.size
    });

    // بث قائمة الغرف المحدثة
    broadcastRoomList(ioInstance);
  });

  // مغادرة الغرفة
  socket.on('leave-room', () => {
    handleUserLeave(socket.id, ioInstance);
  });

  // تبديل حالة المايك
  socket.on('toggle-mute', (data) => {
    const user = users.get(socket.id);
    if (user) {
      user.isMuted = data.isMuted;
      if (user.room) {
        socket.to(user.room).emit('user-mute-changed', {
          userId: socket.id,
          isMuted: data.isMuted
        });
      }
    }
  });

  // إشارات WebRTC
  socket.on('webrtc-offer', (data) => {
    socket.to(data.target).emit('webrtc-offer', {
      offer: data.offer,
      sender: socket.id
    });
  });

  socket.on('webrtc-answer', (data) => {
    socket.to(data.target).emit('webrtc-answer', {
      answer: data.answer,
      sender: socket.id
    });
  });

  socket.on('webrtc-ice-candidate', (data) => {
    socket.to(data.target).emit('webrtc-ice-candidate', {
      candidate: data.candidate,
      sender: socket.id
    });
  });

  // قطع الاتصال
  socket.on('disconnect', () => {
    console.log('مستخدم قطع الاتصال:', socket.id);
    handleUserLeave(socket.id, ioInstance);
  });
}

// دالة للتعامل مع مغادرة المستخدم
function handleUserLeave(socketId, ioInstance) {
  const user = users.get(socketId);
  if (!user || !user.room) return;

  const room = rooms.get(user.room);
  if (!room) return;

  // إزالة المستخدم من الغرفة
  room.members.delete(socketId);

  // إذا كان المستخدم هو المضيف، احذف الغرفة
  if (user.isHost) {
    // إخبار جميع الأعضاء أن الغرفة تم إغلاقها
    ioInstance.to(user.room).emit('room-closed', {
      message: 'تم إغلاق الغرفة لأن المضيف غادر'
    });
    
    // إزالة جميع الأعضاء من الغرفة
    room.members.forEach((member, memberId) => {
      const memberUser = users.get(memberId);
      if (memberUser) {
        memberUser.room = null;
        memberUser.isHost = false;
      }
    });
    
    rooms.delete(user.room);
    console.log(`تم حذف الغرفة: ${room.name} لأن المضيف غادر`);
  } else {
    // إخبار باقي الأعضاء أن المستخدم غادر
    ioInstance.to(user.room).emit('user-left', {
      user: user,
      memberCount: room.members.size
    });
  }

  // تنظيف بيانات المستخدم
  user.room = null;
  user.isHost = false;
  users.delete(socketId);

  // بث قائمة الغرف المحدثة
  broadcastRoomList(ioInstance);
}

// دالة لبث قائمة الغرف لجميع المستخدمين
function broadcastRoomList(ioInstance) {
  const roomList = Array.from(rooms.values()).map(room => ({
    id: room.id,
    name: room.name,
    host: room.host,
    memberCount: room.members.size,
    members: Array.from(room.members.values()).map(member => ({
      id: member.id,
      name: member.name,
      isHost: member.isHost,
      isMuted: member.isMuted
    }))
  }));
  
  ioInstance.emit('rooms-updated', roomList);
}