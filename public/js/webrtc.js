// مدير WebRTC للاتصالات الصوتية
class WebRTCManager {
    constructor() {
        this.localStream = null;
        this.peerConnections = new Map();
        this.socket = null;
        this.isMuted = false;
        this.isInitialized = false;
        
        // إعدادات WebRTC
        this.rtcConfiguration = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun2.l.google.com:19302' }
            ],
            iceCandidatePoolSize: 10
        };
        
        // إعدادات الصوت المحسنة للأجهزة المحمولة
        this.audioConstraints = {
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                sampleRate: 44100,
                channelCount: 1,
                latency: 0.01,
                volume: 1.0
            },
            video: false
        };
        
        // إعدادات بديلة للأجهزة المحمولة
        this.mobileAudioConstraints = {
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            },
            video: false
        };
    }
    
    // تهيئة WebRTC
   // webrtc.js - استبدل دالة initialize فقط
async initialize(socket) {
    try {
        this.socket = socket;
        
        // التحقق من HTTPS للأجهزة المحمولة
        const isMobile = this.isMobileDevice();
        
        if (isMobile) {
            // محاولة التحقق من HTTPS عبر API
            try {
                const response = await fetch('/api/check-https');
                const data = await response.json();
                
                if (!data.isHttps) {
                    throw new Error('الأجهزة المحمولة تتطلب HTTPS للوصول للميكروفون. يرجى استخدام https:// بدلاً من http://');
                }
            } catch (error) {
                console.warn('لا يمكن التحقق من حالة HTTPS:', error.message);
                // الاستمرار مع التحذير
            }
        }
        
        await this.setupLocalStream();
        this.setupSocketListeners();
        this.isInitialized = true;
        console.log('تم تهيئة WebRTC بنجاح');
        return true;
    } catch (error) {
        console.error('خطأ في تهيئة WebRTC:', error);
        this.handleError('فشل في تهيئة الصوت', error.message);
        return false;
    }
}
    
    // إعداد البث المحلي
    async setupLocalStream() {
        try {
            // التحقق من دعم getUserMedia
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('المتصفح لا يدعم الوصول للميكروفون');
            }
            
            // تحديد الإعدادات المناسبة حسب الجهاز
            const isMobile = this.isMobileDevice();
            const isSecureContext = window.isSecureContext || location.protocol === 'https:';
            
            console.log(`الجهاز: ${isMobile ? 'محمول' : 'سطح مكتب'}, HTTPS: ${isSecureContext}`);
            
            // للأجهزة المحمولة، استخدم إعدادات مبسطة
            let constraints;
            if (isMobile) {
                constraints = {
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true
                    },
                    video: false
                };
            } else {
                constraints = this.audioConstraints;
            }
            
            console.log('إعدادات الصوت المستخدمة:', constraints);
            
            // طلب إذن الوصول للميكروفون
            this.localStream = await navigator.mediaDevices.getUserMedia(constraints);
            console.log('تم الحصول على البث الصوتي المحلي');
            
            // التحقق من وجود مسارات صوتية
            const audioTracks = this.localStream.getAudioTracks();
            if (audioTracks.length === 0) {
                throw new Error('لم يتم العثور على مسارات صوتية');
            }
            
            console.log(`تم العثور على ${audioTracks.length} مسار صوتي`);
            
            // إضافة مستمع لمراقبة مستوى الصوت
            this.setupAudioLevelMonitoring();
            
        } catch (error) {
            console.error('خطأ في الحصول على البث الصوتي:', error);
            
            // رسائل خطأ محددة حسب نوع الخطأ
            let errorMessage = 'لا يمكن الوصول للمايكروفون';
            if (error.name === 'NotAllowedError') {
                errorMessage = 'تم رفض الوصول للميكروفون. يرجى السماح بالوصول في إعدادات المتصفح.';
            } else if (error.name === 'NotFoundError') {
                errorMessage = 'لم يتم العثور على ميكروفون متصل.';
            } else if (error.name === 'NotSupportedError') {
                errorMessage = 'المتصفح لا يدعم الوصول للميكروفون.';
            } else if (error.name === 'NotReadableError') {
                errorMessage = 'الميكروفون مستخدم من قبل تطبيق آخر.';
            } else if (error.name === 'SecurityError') {
                errorMessage = 'خطأ أمني. تأكد من استخدام HTTPS للأجهزة المحمولة.';
            }
            
            throw new Error(errorMessage);
        }
    }
    
    // كشف الأجهزة المحمولة
    isMobileDevice() {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i.test(navigator.userAgent);
    }
    
    // طلب إذن الميكروفون مع معالجة خاصة للأجهزة المحمولة
    async requestMicrophonePermission() {
        try {
            const isMobile = this.isMobileDevice();
            const isSecureContext = window.isSecureContext || location.protocol === 'https:';
            
            if (isMobile && !isSecureContext) {
                throw new Error('الأجهزة المحمولة تتطلب HTTPS للوصول للميكروفون');
            }
            
            // إعدادات مبسطة للأجهزة المحمولة
            const constraints = isMobile ? {
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                },
                video: false
            } : this.audioConstraints;
            
            console.log('طلب إذن الميكروفون...');
            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            console.log('تم الحصول على إذن الميكروفون');
            
            // إيقاف البث فوراً بعد الحصول على الإذن
            stream.getTracks().forEach(track => track.stop());
            
            return true;
        } catch (error) {
            console.error('فشل في الحصول على إذن الميكروفون:', error);
            throw error;
        }
    }
    
    // إعداد مراقبة مستوى الصوت
    setupAudioLevelMonitoring() {
        if (!this.localStream) return;
        
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = audioContext.createAnalyser();
        const microphone = audioContext.createMediaStreamSource(this.localStream);
        
        analyser.fftSize = 256;
        microphone.connect(analyser);
        
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        
        const checkAudioLevel = () => {
            if (!this.isMuted) {
                analyser.getByteFrequencyData(dataArray);
                const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
                this.updateVolumeIndicator(average);
            }
            requestAnimationFrame(checkAudioLevel);
        };
        
        checkAudioLevel();
    }
    
    // تحديث مؤشر مستوى الصوت
    updateVolumeIndicator(level) {
        const volumeBars = document.querySelectorAll('.volume-bar');
        const activeCount = Math.floor((level / 50) * volumeBars.length);
        
        volumeBars.forEach((bar, index) => {
            if (index < activeCount && !this.isMuted) {
                bar.classList.add('active');
            } else {
                bar.classList.remove('active');
            }
        });
    }
    
    // إعداد مستمعي أحداث Socket
    setupSocketListeners() {
        if (!this.socket) return;
        
        this.socket.on('webrtc-offer', this.handleOffer.bind(this));
        this.socket.on('webrtc-answer', this.handleAnswer.bind(this));
        this.socket.on('webrtc-ice-candidate', this.handleIceCandidate.bind(this));
        this.socket.on('user-joined', this.handleUserJoined.bind(this));
        this.socket.on('user-left', this.handleUserLeft.bind(this));
    }
    
    // التعامل مع انضمام مستخدم جديد
    async handleUserJoined(data) {
        const userId = data.user.id;
        if (userId === this.socket.id) return; // تجاهل النفس
        
        try {
            console.log(`إنشاء اتصال مع المستخدم الجديد: ${userId}`);
            await this.createPeerConnection(userId, true);
        } catch (error) {
            console.error('خطأ في إنشاء اتصال للمستخدم الجديد:', error);
        }
    }
    
    // إنشاء اتصالات مع جميع الأعضاء الموجودين في الغرفة
    async connectToAllMembers(members) {
        if (!members || !Array.isArray(members)) return;
        
        console.log(`إنشاء اتصالات مع ${members.length} عضو موجود`);
        
        for (const member of members) {
            if (member.id !== this.socket.id) {
                try {
                    console.log(`إنشاء اتصال مع العضو: ${member.name} (${member.id})`);
                    await this.createPeerConnection(member.id, true);
                } catch (error) {
                    console.error(`خطأ في إنشاء اتصال مع ${member.name}:`, error);
                }
            }
        }
    }
    
    // التعامل مع مغادرة مستخدم
    handleUserLeft(data) {
        const userId = data.user.id;
        this.closePeerConnection(userId);
    }
    
    // إنشاء اتصال P2P
    async createPeerConnection(userId, isInitiator = false) {
        try {
            // التحقق من وجود اتصال مسبق
            if (this.peerConnections.has(userId)) {
                console.log(`الاتصال مع ${userId} موجود بالفعل`);
                return;
            }
            
            const peerConnection = new RTCPeerConnection(this.rtcConfiguration);
            this.peerConnections.set(userId, peerConnection);
            
            // إضافة البث المحلي
            if (this.localStream) {
                this.localStream.getTracks().forEach(track => {
                    peerConnection.addTrack(track, this.localStream);
                    console.log(`تم إضافة مسار صوتي للاتصال مع ${userId}`);
                });
            } else {
                console.warn('لا يوجد بث محلي لإضافته للاتصال');
            }
            
            // التعامل مع البث البعيد
            peerConnection.ontrack = (event) => {
                console.log(`تم استلام بث من ${userId}:`, event.streams);
                if (event.streams && event.streams[0]) {
                this.handleRemoteStream(event.streams[0], userId);
                }
            };
            
            // التعامل مع ICE candidates
            peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    console.log(`إرسال ICE candidate إلى ${userId}`);
                    this.socket.emit('webrtc-ice-candidate', {
                        target: userId,
                        candidate: event.candidate
                    });
                } else {
                    console.log(`انتهاء جمع ICE candidates للمستخدم ${userId}`);
                }
            };
            
            // التعامل مع تغيير حالة الاتصال
            peerConnection.onconnectionstatechange = () => {
                console.log(`حالة الاتصال مع ${userId}:`, peerConnection.connectionState);
                if (peerConnection.connectionState === 'failed') {
                    this.handleConnectionFailure(userId);
                } else if (peerConnection.connectionState === 'connected') {
                    console.log(`✅ تم الاتصال بنجاح مع ${userId}`);
                } else if (peerConnection.connectionState === 'connecting') {
                    console.log(`🔄 جاري الاتصال مع ${userId}...`);
                }
            };
            
            // التعامل مع تغيير حالة ICE
            peerConnection.oniceconnectionstatechange = () => {
                console.log(`حالة ICE مع ${userId}:`, peerConnection.iceConnectionState);
                if (peerConnection.iceConnectionState === 'connected') {
                    console.log(`🔗 تم تأسيس اتصال ICE مع ${userId}`);
                }
            };
            
            // إذا كان المبادر، إنشاء offer
            if (isInitiator) {
                await this.createOffer(userId, peerConnection);
            }
            
            console.log(`تم إنشاء اتصال P2P مع المستخدم: ${userId} (مبادر: ${isInitiator})`);
            
        } catch (error) {
            console.error('خطأ في إنشاء اتصال P2P:', error);
            this.handleError('فشل في إنشاء الاتصال', error.message);
        }
    }
    
    // إنشاء offer
    async createOffer(userId, peerConnection) {
        try {
            const offer = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offer);
            
            this.socket.emit('webrtc-offer', {
                target: userId,
                offer: offer
            });
            
        } catch (error) {
            console.error('خطأ في إنشاء offer:', error);
        }
    }
    
    // التعامل مع offer
    async handleOffer(data) {
        const { sender, offer } = data;
        
        try {
            // إنشاء اتصال جديد إذا لم يكن موجوداً
            if (!this.peerConnections.has(sender)) {
                await this.createPeerConnection(sender, false);
            }
            
            const peerConnection = this.peerConnections.get(sender);
            await peerConnection.setRemoteDescription(offer);
            
            // إنشاء answer
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);
            
            this.socket.emit('webrtc-answer', {
                target: sender,
                answer: answer
            });
            
        } catch (error) {
            console.error('خطأ في التعامل مع offer:', error);
        }
    }
    
    // التعامل مع answer
    async handleAnswer(data) {
        const { sender, answer } = data;
        
        try {
            const peerConnection = this.peerConnections.get(sender);
            if (peerConnection) {
                await peerConnection.setRemoteDescription(answer);
            }
        } catch (error) {
            console.error('خطأ في التعامل مع answer:', error);
        }
    }
    
    // التعامل مع ICE candidate
    async handleIceCandidate(data) {
        const { sender, candidate } = data;
        
        try {
            const peerConnection = this.peerConnections.get(sender);
            if (peerConnection) {
                await peerConnection.addIceCandidate(candidate);
            }
        } catch (error) {
            console.error('خطأ في إضافة ICE candidate:', error);
        }
    }
    
    // التعامل مع البث البعيد
    handleRemoteStream(stream, userId) {
        console.log(`تم استلام بث صوتي من المستخدم: ${userId}`);
        
        // التحقق من وجود مسارات صوتية في البث
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) {
            console.warn(`لا توجد مسارات صوتية في البث من ${userId}`);
            return;
        }
        
        console.log(`تم العثور على ${audioTracks.length} مسار صوتي من ${userId}`);
        
        // إزالة العنصر الصوتي القديم إذا كان موجوداً
        const existingAudio = document.getElementById(`audio-${userId}`);
        if (existingAudio) {
            existingAudio.remove();
        }
        
        // إنشاء عنصر صوتي لتشغيل البث
        const audioElement = document.createElement('audio');
        audioElement.srcObject = stream;
        audioElement.autoplay = true;
        audioElement.id = `audio-${userId}`;
        audioElement.volume = 1.0;
        
        // إضافة العنصر للصفحة (مخفي)
        audioElement.style.display = 'none';
        document.body.appendChild(audioElement);
        
        // إضافة مستمعات الأحداث
        audioElement.addEventListener('loadedmetadata', () => {
            console.log(`تم تحميل بيانات الصوت من ${userId}`);
        });
        
        audioElement.addEventListener('canplay', () => {
            console.log(`يمكن تشغيل الصوت من ${userId}`);
        });
        
        audioElement.addEventListener('error', (error) => {
            console.error(`خطأ في تشغيل الصوت من ${userId}:`, error);
        });
        
        // تشغيل الصوت
        audioElement.play().catch(error => {
            console.error(`خطأ في تشغيل الصوت من ${userId}:`, error);
            // محاولة تشغيل مرة أخرى بعد ثانية
            setTimeout(() => {
                audioElement.play().catch(e => {
                    console.error(`فشل في تشغيل الصوت من ${userId} مرة أخرى:`, e);
                });
            }, 1000);
        });
    }
    
    // إغلاق اتصال P2P
    closePeerConnection(userId) {
        const peerConnection = this.peerConnections.get(userId);
        if (peerConnection) {
            peerConnection.close();
            this.peerConnections.delete(userId);
            
            // إزالة عنصر الصوت
            const audioElement = document.getElementById(`audio-${userId}`);
            if (audioElement) {
                audioElement.remove();
            }
            
            console.log(`تم إغلاق الاتصال مع المستخدم: ${userId}`);
        }
    }
    
    // تبديل حالة المايك
    setMuted(muted) {
        this.isMuted = muted;
        
        if (this.localStream) {
            this.localStream.getAudioTracks().forEach(track => {
                track.enabled = !muted;
            });
        }
        
        console.log(`تم ${muted ? 'إيقاف' : 'تشغيل'} المايكروفون`);
    }
    
    // التعامل مع فشل الاتصال
    handleConnectionFailure(userId) {
        console.log(`فشل الاتصال مع المستخدم: ${userId}`);
        this.closePeerConnection(userId);
        
        // محاولة إعادة الاتصال
        setTimeout(() => {
            this.createPeerConnection(userId, true);
        }, 3000);
    }
    
    // التعامل مع الأخطاء
    handleError(title, message) {
        if (window.showNotification) {
            window.showNotification(title, message, 'error');
        } else {
            console.error(`${title}: ${message}`);
        }
    }
    
    // تنظيف الموارد
    cleanup() {
        // إغلاق جميع الاتصالات
        this.peerConnections.forEach((connection, userId) => {
            this.closePeerConnection(userId);
        });
        
        // إيقاف البث المحلي
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                track.stop();
            });
            this.localStream = null;
        }
        
        // إزالة جميع عناصر الصوت
        document.querySelectorAll('audio[id^=\"audio-\"]').forEach(audio => {
            audio.remove();
        });
        
        this.isInitialized = false;
        console.log('تم تنظيف موارد WebRTC');
    }
    
    // الحصول على إحصائيات الاتصال
    async getConnectionStats(userId) {
        const peerConnection = this.peerConnections.get(userId);
        if (!peerConnection) return null;
        
        try {
            const stats = await peerConnection.getStats();
            return stats;
        } catch (error) {
            console.error('خطأ في الحصول على إحصائيات الاتصال:', error);
            return null;
        }
    }
    
    // فحص جودة الاتصال
    async checkConnectionQuality() {
        const qualities = [];
        
        for (const [userId, connection] of this.peerConnections) {
            const stats = await this.getConnectionStats(userId);
            if (stats) {
                // تحليل الإحصائيات وتحديد جودة الاتصال
                qualities.push({
                    userId,
                    quality: this.analyzeConnectionQuality(stats)
                });
            }
        }
        
        return qualities;
    }
    
    // تحليل جودة الاتصال
    analyzeConnectionQuality(stats) {
        // تحليل بسيط لجودة الاتصال
        // يمكن تطويره أكثر حسب الحاجة
        return 'جيد'; // مؤقت
    }
}

// إنشاء مثيل عام من مدير WebRTC
window.webRTCManager = new WebRTCManager();

// تهيئة WebRTC عند الاتصال بالسيرفر
document.addEventListener('DOMContentLoaded', () => {
    // انتظار تهيئة Socket
    const initWebRTC = () => {
        if (window.socket && window.socket()) {
            window.webRTCManager.initialize(window.socket());
        } else {
            setTimeout(initWebRTC, 1000);
        }
    };
    
    setTimeout(initWebRTC, 2000);
});

// تنظيف الموارد عند إغلاق الصفحة
window.addEventListener('beforeunload', () => {
    if (window.webRTCManager) {
        window.webRTCManager.cleanup();
    }
});

