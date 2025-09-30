// متغيرات عامة
let socket = null;
let currentUser = null;
let currentRoom = null;
let isConnected = false;
let isMuted = false;

// عناصر DOM
const elements = {
    loadingScreen: document.getElementById('loading-screen'),
    welcomeScreen: document.getElementById('welcome-screen'),
    roomsScreen: document.getElementById('rooms-screen'),
    roomScreen: document.getElementById('room-screen'),
    userForm: document.getElementById('user-form'),
    usernameInput: document.getElementById('username'),
    connectionStatus: document.getElementById('connection-status'),
    roomsGrid: document.getElementById('rooms-grid'),
    createRoomBtn: document.getElementById('create-room-btn'),
    createRoomModal: document.getElementById('create-room-modal'),
    createRoomForm: document.getElementById('create-room-form'),
    roomNameInput: document.getElementById('room-name-input'),
    closeModal: document.getElementById('close-modal'),
    cancelCreate: document.getElementById('cancel-create'),
    roomName: document.getElementById('room-name'),
    roomMembersCount: document.getElementById('room-members-count'),
    membersList: document.getElementById('members-list'),
    leaveRoomBtn: document.getElementById('leave-room-btn'),
    muteBtn: document.getElementById('mute-btn'),
    requestMicBtn: document.getElementById('request-mic-btn'),
    notificationsContainer: document.getElementById('notifications')
};

// تهيئة التطبيق
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
});

// تهيئة التطبيق
function initializeApp() {
    // إخفاء شاشة التحميل بعد ثانيتين
    setTimeout(() => {
        elements.loadingScreen.classList.add('hidden');
    }, 2000);

    // محاولة الاتصال بالسيرفر
    connectToServer();
    
    // إضافة معالج للأخطاء العامة
    window.addEventListener('error', (event) => {
        console.error('خطأ عام:', event.error);
        showNotification('خطأ', 'حدث خطأ غير متوقع', 'error');
    });
    
    // إضافة معالج لأخطاء Promise
    window.addEventListener('unhandledrejection', (event) => {
        console.error('خطأ في Promise:', event.reason);
        showNotification('خطأ', 'حدث خطأ في المعالجة', 'error');
    });
}

// إعداد مستمعي الأحداث
function setupEventListeners() {
    // نموذج تسجيل المستخدم
    elements.userForm.addEventListener('submit', handleUserRegistration);
    
    // أزرار إنشاء الغرفة
    elements.createRoomBtn.addEventListener('click', showCreateRoomModal);
    elements.createRoomForm.addEventListener('submit', handleCreateRoom);
    elements.closeModal.addEventListener('click', hideCreateRoomModal);
    elements.cancelCreate.addEventListener('click', hideCreateRoomModal);
    
    // أزرار الغرفة
    elements.leaveRoomBtn.addEventListener('click', leaveRoom);
    elements.muteBtn.addEventListener('click', toggleMute);
    elements.requestMicBtn.addEventListener('click', requestMicrophonePermission);
    
    // إغلاق النافذة المنبثقة عند النقر خارجها
    elements.createRoomModal.addEventListener('click', (e) => {
        if (e.target === elements.createRoomModal) {
            hideCreateRoomModal();
        }
    });
}

// الاتصال بالسيرفر
function connectToServer() {
    try {
        socket = io();
        
        socket.on('connect', () => {
            console.log('تم الاتصال بالسيرفر');
            isConnected = true;
            updateConnectionStatus(true);
            
            // طلب قائمة الغرف الحالية عند الاتصال
            requestRoomsList();
        });
        
        socket.on('disconnect', () => {
            console.log('تم قطع الاتصال عن السيرفر');
            isConnected = false;
            updateConnectionStatus(false);
            showNotification('خطأ', 'تم قطع الاتصال عن السيرفر', 'error');
        });
        
        socket.on('connect_error', () => {
            console.log('خطأ في الاتصال بالسيرفر');
            isConnected = false;
            updateConnectionStatus(false);
            showNotification('خطأ', 'فشل الاتصال بالسيرفر', 'error');
        });
        
        // أحداث الغرف
        socket.on('rooms-updated', handleRoomsUpdate);
        socket.on('room-created', handleRoomCreated);
        socket.on('joined-room', handleJoinedRoom);
        socket.on('user-joined', handleUserJoined);
        socket.on('user-left', handleUserLeft);
        socket.on('room-closed', handleRoomClosed);
        socket.on('user-mute-changed', handleUserMuteChanged);
        socket.on('error', handleError);
        
    } catch (error) {
        console.error('خطأ في إنشاء الاتصال:', error);
        showNotification('خطأ', 'فشل في إنشاء الاتصال', 'error');
    }
}

// تحديث حالة الاتصال
function updateConnectionStatus(connected) {
    const statusIndicator = elements.connectionStatus.querySelector('.status-indicator');
    const statusText = elements.connectionStatus.querySelector('.status-text');
    
    if (connected) {
        statusIndicator.classList.remove('offline');
        statusIndicator.classList.add('online');
        statusText.textContent = 'متصل';
    } else {
        statusIndicator.classList.remove('online');
        statusIndicator.classList.add('offline');
        statusText.textContent = 'غير متصل';
    }
}

// طلب قائمة الغرف من السيرفر
function requestRoomsList() {
    if (isConnected && socket) {
        // استخدام API للحصول على قائمة الغرف
        fetch('/api/rooms')
            .then(response => response.json())
            .then(rooms => {
                handleRoomsUpdate(rooms);
            })
            .catch(error => {
                console.error('خطأ في جلب قائمة الغرف:', error);
            });
    }
}

// تسجيل المستخدم
function handleUserRegistration(e) {
    e.preventDefault();
    
    const username = elements.usernameInput.value.trim();
    if (!username) {
        showNotification('خطأ', 'يرجى إدخال اسم المستخدم', 'error');
        return;
    }
    
    if (!isConnected) {
        showNotification('خطأ', 'غير متصل بالسيرفر', 'error');
        return;
    }
    
    currentUser = {
        name: username,
        isHost: false,
        isMuted: false
    };
    
    socket.emit('register-user', { name: username });
    showScreen('rooms');
    showNotification('نجح', `مرحباً ${username}!`, 'success');
    
    // طلب قائمة الغرف بعد تسجيل المستخدم
    requestRoomsList();
}

// عرض شاشة معينة
function showScreen(screenName) {
    // إخفاء جميع الشاشات
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    
    // عرض الشاشة المطلوبة
    const targetScreen = document.getElementById(`${screenName}-screen`);
    if (targetScreen) {
        targetScreen.classList.add('active');
    }
}

// عرض نافذة إنشاء الغرفة
function showCreateRoomModal() {
    elements.createRoomModal.classList.add('active');
    elements.roomNameInput.focus();
}

// إخفاء نافذة إنشاء الغرفة
function hideCreateRoomModal() {
    elements.createRoomModal.classList.remove('active');
    elements.createRoomForm.reset();
}

// إنشاء غرفة جديدة
function handleCreateRoom(e) {
    e.preventDefault();
    
    const roomName = elements.roomNameInput.value.trim();
    if (!roomName) {
        showNotification('خطأ', 'يرجى إدخال اسم الغرفة', 'error');
        return;
    }
    
    socket.emit('create-room', { name: roomName });
    hideCreateRoomModal();
}

// التعامل مع إنشاء الغرفة
function handleRoomCreated(data) {
    currentRoom = {
        id: data.roomId,
        name: data.roomName,
        isHost: data.isHost
    };
    
    showScreen('room');
    elements.roomName.textContent = data.roomName;
    showNotification('نجح', `تم إنشاء الغرفة: ${data.roomName}`, 'success');
    
    // تهيئة WebRTC بعد إنشاء الغرفة
    if (window.webRTCManager && !window.webRTCManager.isInitialized) {
        window.webRTCManager.initialize(socket).then(success => {
            if (success) {
                console.log('تم تهيئة WebRTC بنجاح للمضيف');
                // إخفاء زر طلب الإذن وإظهار زر المايك
                elements.requestMicBtn.style.display = 'none';
                elements.muteBtn.style.display = 'block';
            } else {
                showNotification('تحذير', 'فشل في تهيئة الصوت. اضغط على "تفعيل المايك" للمحاولة مرة أخرى.', 'warning');
                // إظهار زر طلب الإذن وإخفاء زر المايك
                elements.requestMicBtn.style.display = 'block';
                elements.muteBtn.style.display = 'none';
            }
        });
    }
}

// التعامل مع الانضمام للغرفة
function handleJoinedRoom(data) {
    currentRoom = {
        id: data.roomId,
        name: data.roomName,
        isHost: data.isHost
    };
    
    showScreen('room');
    elements.roomName.textContent = data.roomName;
    updateMembersList(data.members);
    showNotification('نجح', `انضممت للغرفة: ${data.roomName}`, 'success');
    
    // تهيئة WebRTC بعد الانضمام للغرفة
    if (window.webRTCManager && !window.webRTCManager.isInitialized) {
        window.webRTCManager.initialize(socket).then(success => {
            if (success) {
                console.log('تم تهيئة WebRTC بنجاح');
                // إخفاء زر طلب الإذن وإظهار زر المايك
                elements.requestMicBtn.style.display = 'none';
                elements.muteBtn.style.display = 'block';
                
                // إنشاء اتصالات مع جميع الأعضاء الموجودين
                if (data.members && data.members.length > 1) {
                    window.webRTCManager.connectToAllMembers(data.members);
                }
            } else {
                showNotification('تحذير', 'فشل في تهيئة الصوت. اضغط على "تفعيل المايك" للمحاولة مرة أخرى.', 'warning');
                // إظهار زر طلب الإذن وإخفاء زر المايك
                elements.requestMicBtn.style.display = 'block';
                elements.muteBtn.style.display = 'none';
            }
        });
    }
}

// التعامل مع تحديث قائمة الغرف
function handleRoomsUpdate(rooms) {
    displayRooms(rooms);
}

// عرض قائمة الغرف
function displayRooms(rooms) {
    if (!rooms || rooms.length === 0) {
        elements.roomsGrid.innerHTML = `
            <div class="no-rooms">
                <i class="fas fa-comments"></i>
                <h3>لا توجد غرف متاحة</h3>
                <p>كن أول من ينشئ غرفة دردشة!</p>
            </div>
        `;
        return;
    }
    
    elements.roomsGrid.innerHTML = rooms.map(room => `
        <div class="room-card interactive" onclick="joinRoom('${room.id}')">
            <div class="room-card-header">
                <div>
                    <div class="room-name">${room.name}</div>
                    <div class="room-host">
                        <span class="host-badge">HOST</span>
                        ${room.host}
                    </div>
                </div>
            </div>
            <div class="room-members">
                <i class="fas fa-users"></i>
                <span>${room.memberCount} عضو</span>
            </div>
            <div class="room-actions">
                <button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); joinRoom('${room.id}')">
                    <i class="fas fa-sign-in-alt"></i>
                    انضمام
                </button>
            </div>
        </div>
    `).join('');
}

// الانضمام لغرفة
function joinRoom(roomId) {
    if (!currentUser) {
        showNotification('خطأ', 'يرجى تسجيل الدخول أولاً', 'error');
        return;
    }
    
    if (!isConnected || !socket) {
        showNotification('خطأ', 'غير متصل بالسيرفر', 'error');
        return;
    }
    
    // التحقق من وجود الغرفة أولاً
    fetch('/api/rooms')
        .then(response => response.json())
        .then(rooms => {
            const room = rooms.find(r => r.id === roomId);
            if (!room) {
                showNotification('خطأ', 'الغرفة غير موجودة', 'error');
                return;
            }
            
            // إرسال طلب الانضمام
            socket.emit('join-room', { roomId });
            showNotification('جاري الانضمام', 'جاري الانضمام للغرفة...', 'info');
        })
        .catch(error => {
            console.error('خطأ في التحقق من الغرفة:', error);
            showNotification('خطأ', 'فشل في التحقق من الغرفة', 'error');
        });
}

// مغادرة الغرفة
function leaveRoom() {
    if (currentRoom) {
        socket.emit('leave-room');
        currentRoom = null;
        showScreen('rooms');
        showNotification('تم', 'تم مغادرة الغرفة', 'success');
    }
}

// طلب إذن الميكروفون
async function requestMicrophonePermission() {
    try {
        // التحقق من HTTPS للأجهزة المحمولة
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i.test(navigator.userAgent);
        
        if (isMobile) {
            try {
                const response = await fetch('/api/check-https');
                const data = await response.json();
                
                if (!data.isHttps) {
                    const localIp = window.location.hostname;
                    const httpsPort = 3443;
                    const httpsUrl = `https://${localIp}:${httpsPort}`;
                    
                    showNotification(
                        'مطلوب HTTPS', 
                        `الأجهزة المحمولة تتطلب HTTPS. يرجى استخدام: ${httpsUrl}`,
                        'warning',
                        10000
                    );
                    
                    return false;
                }
            } catch (error) {
                console.warn('لا يمكن التحقق من حالة HTTPS:', error);
            }
        }
        
        if (window.webRTCManager) {
            showNotification('جاري التحميل', 'جاري طلب إذن الميكروفون...', 'info');
            
            const success = await window.webRTCManager.requestMicrophonePermission();
            if (success) {
                showNotification('نجح', 'تم الحصول على إذن الميكروفون بنجاح', 'success');
                elements.requestMicBtn.style.display = 'none';
                elements.muteBtn.style.display = 'block';
                
                if (window.webRTCManager && !window.webRTCManager.isInitialized) {
                    window.webRTCManager.initialize(socket).then(success => {
                        if (success) {
                            console.log('تم تهيئة WebRTC بنجاح بعد الحصول على الإذن');
                        }
                    });
                }
            }
            return success;
        }
        return false;
    } catch (error) {
        console.error('فشل في طلب إذن الميكروفون:', error);
        showNotification('خطأ', error.message, 'error');
        return false;
    }
}

// تبديل حالة المايك
function toggleMute() {
    isMuted = !isMuted;
    
    const icon = elements.muteBtn.querySelector('i');
    const text = elements.muteBtn.querySelector('span');
    
    if (isMuted) {
        elements.muteBtn.classList.add('muted');
        icon.className = 'fas fa-microphone-slash';
        text.textContent = 'تشغيل المايك';
    } else {
        elements.muteBtn.classList.remove('muted');
        icon.className = 'fas fa-microphone';
        text.textContent = 'إيقاف المايك';
    }
    
    // إرسال حالة المايك للسيرفر
    if (socket && currentRoom) {
        socket.emit('toggle-mute', { isMuted });
    }
    
    // تحديث WebRTC
    if (window.webRTCManager) {
        window.webRTCManager.setMuted(isMuted);
    }
}

// التعامل مع انضمام مستخدم جديد
function handleUserJoined(data) {
    showNotification('انضمام', `${data.user.name} انضم للغرفة`, 'success');
    elements.roomMembersCount.textContent = `${data.memberCount} عضو`;
    
    // إضافة المستخدم لقائمة الأعضاء
    addMemberToList(data.user);
    
    // إنشاء اتصال WebRTC مع المستخدم الجديد
    if (window.webRTCManager && window.webRTCManager.isInitialized) {
        console.log(`إنشاء اتصال مع المستخدم الجديد: ${data.user.name}`);
        window.webRTCManager.createPeerConnection(data.user.id, true);
    }
}

// التعامل مع مغادرة مستخدم
function handleUserLeft(data) {
    showNotification('مغادرة', `${data.user.name} غادر الغرفة`, 'warning');
    elements.roomMembersCount.textContent = `${data.memberCount} عضو`;
    
    // إزالة المستخدم من قائمة الأعضاء
    removeMemberFromList(data.user.id);
}

// التعامل مع إغلاق الغرفة
function handleRoomClosed(data) {
    showNotification('إغلاق الغرفة', data.message, 'warning');
    currentRoom = null;
    showScreen('rooms');
}

// التعامل مع تغيير حالة المايك
function handleUserMuteChanged(data) {
    updateMemberMuteStatus(data.userId, data.isMuted);
}

// التعامل مع الأخطاء
function handleError(message) {
    showNotification('خطأ', message, 'error');
}

// تحديث قائمة الأعضاء
function updateMembersList(members) {
    if (!members) return;
    
    elements.membersList.innerHTML = '';
    elements.roomMembersCount.textContent = `${members.length} عضو`;
    
    members.forEach(member => {
        addMemberToList(member);
    });
}

// إضافة عضو لقائمة الأعضاء
function addMemberToList(member) {
    const memberElement = document.createElement('div');
    memberElement.className = 'member-card';
    memberElement.id = `member-${member.id}`;
    
    const avatar = member.name.charAt(0).toUpperCase();
    const muteIcon = member.isMuted ? 'fa-microphone-slash' : 'fa-microphone';
    const hostIcon = member.isHost ? '<i class="fas fa-crown"></i>' : '';
    
    memberElement.innerHTML = `
        <div class="member-avatar">${avatar}</div>
        <div class="member-info">
            <div class="member-name">${member.name}</div>
            <div class="member-status">${member.isHost ? 'مضيف' : 'عضو'}</div>
        </div>
        <div class="member-controls">
            ${hostIcon}
            <i class="fas ${muteIcon}"></i>
        </div>
    `;
    
    elements.membersList.appendChild(memberElement);
}

// إزالة عضو من قائمة الأعضاء
function removeMemberFromList(memberId) {
    const memberElement = document.getElementById(`member-${memberId}`);
    if (memberElement) {
        memberElement.remove();
    }
}

// تحديث حالة المايك للعضو
function updateMemberMuteStatus(memberId, isMuted) {
    const memberElement = document.getElementById(`member-${memberId}`);
    if (memberElement) {
        const muteIcon = memberElement.querySelector('.member-controls .fa-microphone, .member-controls .fa-microphone-slash');
        if (muteIcon) {
            muteIcon.className = isMuted ? 'fas fa-microphone-slash' : 'fas fa-microphone';
        }
    }
}

// عرض التنبيهات
function showNotification(title, message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    
    notification.innerHTML = `
        <div class="notification-content">
            <div class="notification-icon">
                <i class="fas ${icons[type] || icons.info}"></i>
            </div>
            <div class="notification-text">
                <div class="notification-title">${title}</div>
                <div class="notification-message">${message}</div>
            </div>
        </div>
    `;
    
    elements.notificationsContainer.appendChild(notification);
    
    // إزالة التنبيه بعد 5 ثوان
    setTimeout(() => {
        notification.style.animation = 'slideInLeft 0.3s ease reverse';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 5000);
}

// تأثيرات صوتية للمايك
function simulateVolumeIndicator() {
    if (isMuted) return;
    
    const volumeBars = document.querySelectorAll('.volume-bar');
    const randomBars = Math.floor(Math.random() * volumeBars.length);
    
    volumeBars.forEach((bar, index) => {
        if (index <= randomBars) {
            bar.classList.add('active');
        } else {
            bar.classList.remove('active');
        }
    });
    
    setTimeout(() => {
        volumeBars.forEach(bar => bar.classList.remove('active'));
    }, 200);
}

// محاكاة نشاط المايك كل ثانية
setInterval(() => {
    if (!isMuted && currentRoom) {
        simulateVolumeIndicator();
    }
}, 1000);

// تحديث دوري لقائمة الغرف كل 10 ثوان
setInterval(() => {
    if (isConnected && currentUser && !currentRoom) {
        requestRoomsList();
    }
}, 10000);

// تصدير الوظائف للاستخدام العام
window.joinRoom = joinRoom;
window.currentUser = () => currentUser;
window.currentRoom = () => currentRoom;
window.socket = () => socket;

