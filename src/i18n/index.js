import { computed } from "vue";
import { useUiStore } from "@/stores/uiStore";

export const MESSAGES = {
  tr: {
    // Genel
    "common.menu": "menü",
    "common.close": "kapat",
    "common.cancel": "vazgeç",
    "common.save": "kaydet",
    "common.delete": "sil",
    "common.confirmDelete": "onayla: sil",
    "common.refresh": "yenile",
    "common.send": "gönder",
    "common.sending": "gönderiliyor...",
    "common.all": "tümü",
    "common.offline": "çevrimdışı",
    "common.online": "çevrimiçi",
    "common.queueCount": "kuyruk {n}",
    "common.goLogin": "giriş ekranına git",
    "common.loginRequired": "önce giriş yapın",
    "common.back": "geri dön",
    "common.yes": "evet",
    "common.no": "hayır",
    "common.signOut": "çıkış yap",
    "common.edit": "düzenle",

    // Durum çubuğu & Çekmece & Kilit ekranı
    "status.lock": "kilit ekranı",
    "status.liveDrawer": "canlı oturum bilgisi",
    "drawer.liveNow": "şu an canlı",
    "drawer.noLive": "şu an canlı oturum yok",
    "drawer.noLiveDesc":
      "Yeni bir oturum başladığında bu alan kendiliğinden güncellenir.",
    "drawer.upNext": "sıradaki",
    "drawer.openProgram": "programı aç",
    "drawer.lockScreen": "kilit ekranı",
    "lock.liveNow": "şu an canlı",
    "lock.upNext": "sıradaki oturum",
    "lock.waiting": "program akışı bekleniyor",
    "lock.unlockHint": "kilidi açmak için yukarı kaydırın ↑",

    // Katılımcı pivotları & menü
    "pivot.yaka-karti": "yaka kartı",
    "pivot.program": "program",
    "pivot.anket": "anket",
    "pivot.soru-cevap": "soru-cevap",
    "pivot.yemek": "yemek",
    "pivot.destek": "destek",
    "pivot.nabiz": "nabız",
    "pivot.ayarlar": "ayarlar",
    "pivot.destekDesc": "kayıp eşya, ses sorunu ve masa bildirimi",
    "pivot.nabizDesc": "oturum puanlama ve sertifika görüntüleme",
    "pivot.ayarlarDesc": "medab companion ayarları",
    "pivot.noActiveTitle": "aktif üst menü bulunmuyor",
    "pivot.noActiveDesc":
      "Etkinlik görevlisi modülleri aktifleştirdiğinde burada görünecektir.",
    "panorama.menu": "menü",
    "panorama.main": "medab companion",

    // Yaka kartı
    "badge.defaultGroup": "medab katılımcısı",
    "badge.checkedInAt": "giriş onaylandı · {time}",
    "badge.pendingCheckin": "kapı onayı bekliyor",
    "badge.seatLabel": "salon / koltuk",
    "badge.codeLabel": "giriş kodu",
    "badge.qrHint":
      "etkinlik kapısında yaka kartınızı okutmak için bu qr kodu kullanın.",
    "badge.brightQr": "parlak qr",
    "badge.changeCode": "kod değiştir",
    "badge.switchLabel": "farklı katılımcı kodu",
    "badge.bindTitle": "yaka kartınızı bağlayın",
    "badge.bindDesc":
      "Kayıt onayında size verilen katılımcı kodunu girin. Yaka kartınız, yemek kuponunuz ve etkinlik araçlarınız bu cihazda hazırlanır.",
    "badge.bindPlaceholder": "Katılımcı kodu (ör. MEDAB-CHK-1001)",
    "badge.checking": "kontrol ediliyor...",
    "badge.continue": "devam et",
    "badge.brightSub": "{seat} · kapı girişi",
    "badge.toastBound": "yaka kartı doğrulandı ve kaydedildi",
    "badge.toastRefreshed": "yaka kartı durumu güncellendi",
    "badge.toastOfflineCache": "bağlantı yok, yerel kayıt gösteriliyor",

    // Yemek
    "meal.title": "öğle yemeği",
    "meal.usedAt": "kullanıldı · {time}",
    "meal.ready": "tek kullanımlık · hazır",
    "meal.stamped": "teslim alındı",
    "meal.notBoundTitle": "yaka kartınız henüz bağlı değil",
    "meal.notBoundDesc":
      "Yemek kuponunuzu görebilmek için önce katılımcı kodunuzla giriş yapmanız gerekiyor.",
    "meal.hoursLabel": "servis saati",
    "meal.locationLabel": "dağıtım noktası",
    "meal.locationVal": "Zemin Kat Yemekhane",
    "meal.usageLabel": "kullanım",
    "meal.usageVal": "bu QR kodunu okutarak yemekhaneye giriş yapabilirsiniz.",
    "meal.brightTitle": "yemek kuponu",
    "meal.toastRefreshed": "kupon durumu güncellendi",

    // Program
    "program.liveAndUpcoming": "canlı ve gelecek",
    "program.saved": "kaydedilenler ({n})",
    "program.statusLive": "şu an canlı",
    "program.statusPast": "tamamlandı",
    "program.emptySavedTitle": "henüz kayıtlı oturumunuz yok",
    "program.emptySavedDesc":
      "İlgilendiğiniz oturumların yanındaki yer imi simgesine dokunarak kendi programınızı oluşturabilirsiniz.",
    "program.emptyAllTitle": "bu görünümde oturum yok",
    "program.emptyAllDesc":
      "Etkinlik akışı paylaşıldığında bu ekran kendiliğinden güncellenir.",
    "program.toastSaved": "oturum kaydedildi",
    "program.toastUnsaved": "oturum kaydedilenlerden kaldırıldı",
    "program.toastUpdated": "program güncellendi",

    // Anket
    "poll.gateDesc":
      "Canlı anketleri görmek ve oy vermek için önce yaka kartı kodunuzu girmeniz gerekiyor.",
    "poll.loading": "anketler hazırlanıyor",
    "poll.emptyTitle": "şu an açık anket yok",
    "poll.emptyDesc":
      "Yeni bir anket başlatıldığında sayfayı yenilemeden burada göreceksiniz.",
    "poll.closed": "sonuçlandı",
    "poll.live": "canlı anket",
    "poll.votes": "{n} oy",
    "poll.votedFoot":
      "Oyunuz alındı. Yeni oylar geldikçe sonuçlar kendiliğinden güncellenir.",
    "poll.toastClosed": "bu anket oylamaya kapalı",
    "poll.toastAlready": "bu ankette daha önce oy kullandınız",
    "poll.toastQueued": "çevrimdışı mod: oyunuz kuyruğa alındı",
    "poll.toastSaved": "oyunuz kaydedildi",

    // Soru-Cevap
    "qa.gateDesc":
      "konuşmacılara soru göndermek ve diğer soruları oylamak için önce yaka kartı kodunuzu girmeniz gerekiyor.",
    "qa.placeholder": "konuşmacıya sormak istediğiniz soruyu buraya yazın...",
    "qa.anonOn": "anonim: açık",
    "qa.anonOff": "anonim: kapalı",
    "qa.popular": "popüler",
    "qa.newest": "en yeni",
    "qa.count": "{n} soru",
    "qa.loading": "sorular yükleniyor",
    "qa.emptyTitle": "henüz soru paylaşılmadı",
    "qa.emptyDesc":
      "ilk soruyu yukarıdan gönderebilirsiniz. görevli onayından sonra burada görünür.",
    "qa.voteUnit": "oy",
    "qa.answered": "yanıtlandı",
    "qa.toastSent":
      "sorunuz iletildi. görevli onayından sonra listede görünecektir.",
    "qa.toastMinLen": "lütfen en az 3 karakterlik bir soru yazın",
    "qa.toastAlreadyUpvoted": "bu soruyu zaten desteklediniz",

    // Destek
    "support.catLost": "kayıp eşya",
    "support.catLostHint": "kaybettiğiniz veya bulduğunuz eşyayı bildirin",
    "support.catAv": "ses / projeksiyon",
    "support.catAvHint": "salondaki ses veya görüntü sorununu iletin",
    "support.catPing": "masa ping",
    "support.catPingHint": "bulunduğunuz noktaya görevli çağırın",
    "support.catOther": "diğer",
    "support.catOtherHint": "diğer her türlü destek talebinizi yazın",
    "support.placeholder":
      "bulunduğunuz salonu ve kısaca neye ihtiyacınız olduğunu yazın...",
    "support.submit": "görevli masasına bildir",
    "support.sentTitle": "gönderilen bildirimler",
    "support.queued": "kuyrukta",
    "support.delivered": "iletildi",
    "support.toastSent": "destek bildiriminiz görevli ekibine iletildi.",

    // Nabız
    "pulse.gateDesc":
      "Oturumları puanlamak ve katılım durumunuzu takip etmek için önce yaka kartı kodunuzu girmeniz gerekiyor.",
    "pulse.certLabel": "katılım ve sertifika durumu",
    "pulse.certReady": "sertifikanız için tüm adımlar tamam",
    "pulse.certProgress": "katılım adımlarınız devam ediyor",
    "pulse.noCriteria": "Bu etkinlik için ek katılım koşulu tanımlanmamış.",
    "pulse.critCheckin": "kapı qr giriş yoklaması",
    "pulse.critMeal": "yemek / ikram yoklaması",
    "pulse.critSessions": "oturum sonu değerlendirme",
    "pulse.critCustom": "nabız sorusu yanıtı",
    "pulse.done": "tamamlandı",
    "pulse.approved": "onaylandı",
    "pulse.waiting": "bekliyor",
    "pulse.customTitle": "etkinlik nabız soruları",
    "pulse.requiredQ": "zorunlu soru",
    "pulse.feedbackQ": "geri bildirim",
    "pulse.answered": "yanıtlandı",
    "pulse.optionalNote": "kısa not (isteğe bağlı)",
    "pulse.openPlaceholder": "görüşünüzü yazın...",
    "pulse.sendAnswer": "yanıtı gönder",
    "pulse.sendChoice": "seçimi gönder",
    "pulse.sessionsTitle": "oturum sonu puanlama",
    "pulse.sessionsEmptyTitle": "henüz puanlanacak oturum yok",
    "pulse.sessionsEmptyDesc":
      "Oturumlar başladığında veya sona erdiğinde değerlendirme alanı burada açılır.",
    "pulse.rated": "puanlandı",

    // Ayarlar (Türkçe özel ifadeler korunur!)
    "settings.language": "dil / language",
    "settings.appearance": "görünüm ve palet",
    "settings.palMedab": "medab mavisi",
    "settings.palMedabDesc": "varsayılan medab mavisi görünümü.",
    "settings.palCyan": "glacier",
    "settings.palCyanDesc": "the forbidden path began with ice magic.",
    "settings.palContrast": "yüksek kontrast",
    "settings.palContrastDesc": "aydınlık salonlarda okunabilirliği artırır.",
    "settings.parallaxTitle": "paralaks başlık",
    "settings.parallaxDesc":
      "sekmelerin arkasındaki hareketli başlık yazısını gösterir.",
    "settings.glowTitle": "dokunma ışığı",
    "settings.glowDesc": "dokunduğunuz noktada ışık parlar.",
    "settings.animTitle": "geçiş animasyonları",
    "settings.animDesc": "sekme kaymaları ve menü animasyonlarını açar.",
    "settings.queueTitle": "çevrimdışı kuyruk",
    "settings.queueStatus": "durum",
    "settings.queuePending": "bekleyen",
    "settings.syncNow": "şimdi eşitle",
    "settings.queueEmptyTitle": "bekleyen işlem yok",
    "settings.queueEmptyDesc":
      "internet kesildiğinde gönderdiğiniz oylar, sorular ve bildirimler burada saklanır; bağlantı gelince kendiliğinden iletilir.",
    "settings.waitingConn": "bağlantı bekleniyor",
    "settings.clearQueue": "tüm kuyruğu temizle",
    "settings.deviceTitle": "cihaz oturumu",
    "settings.activeCode": "aktif katılımcı kodu",
    "settings.notBound": "bağlı değil",
    "settings.unlinkBadge": "yaka kartı bağlantısını kaldır",

    // Görevli Konsolu (/staff)
    "staff.tabProgram": "program",
    "staff.tabScanner": "tarayıcı",
    "staff.tabAttendees": "katılımcılar",
    "staff.tabModeration": "moderasyon",
    "staff.tabMenus": "menüler",
    "staff.tabTelemetry": "telemetri",
    "staff.loginTitle": "OTURUM AÇ",
    "staff.loginDesc": "companion yönetim panelinde oturum aç.",
    "staff.email": "e-posta",
    "staff.password": "şifre",
    "staff.signIn": "oturum aç",
    "staff.verifying": "doğrulanıyor...",
    "staff.forgot": "şifremi unuttum",
    "staff.newPassTitle": "YENİ ŞİFRE BELİRLE",
    "staff.newPassDesc":
      "hesabınız için yeni bir şifre belirleyin. kaydettiğinizde doğrudan görevli paneline yönlendirileceksiniz.",
    "staff.newPass": "yeni şifre",
    "staff.confirmPass": "yeni şifre (tekrar)",
    "staff.updatePass": "şifreyi güncelle",
    "staff.quickQrTitle": "QR OKUT",
    "staff.quickQrDesc":
      "tarama bittiğinde kapatıp kaldığınız ekrandan devam edebilirsiniz.",
    "staff.scanCheckin": "kapı yoklama qr",
    "staff.scanCheckinSub": "giriş kontrolü",
    "staff.scanMeal": "yemek qr",
    "staff.scanMealSub": "tek kullanımlık",
    "staff.autoApprove": "otomatik onay",
    "staff.autoApproveOn": "okutulan QR kodları doğrudan onaylanır.",
    "staff.autoApproveOff":
      "okuttuğunuzda önce katılımcının bilgilerini görüp onaylarsınız.",
    "staff.startCam": "kamerayı başlat",
    "staff.stopCam": "kamerayı durdur",
    "staff.lookup": "sorgula",
    "staff.approve": "onayla",
    "staff.confirmYes": "evet, onayla",
    "staff.confirmCancel": "iptal",
    "staff.confirmCheckinQ":
      "Bilgiler doğruysa kapı girişini onaylayın. Katılımcının ekranı anında güncellenir.",
    "staff.confirmMealQ":
      "Bilgiler doğruysa yemek kuponunu onaylayın. Katılımcının ekranı anında güncellenir.",
    "staff.menusIntro":
      "bu etkinlikte katılımcıların göreceği sekmeleri buradan açıp kapatabilirsiniz. yaptığınız değişiklikler tüm katılımcılara anında yansır.",
    "staff.menusTop": "üst menü",
    "staff.menusSide": "ek araçlar",
    "staff.menusSettingsDesc": "lütfen insanların ayarları ile oynamayınız.",
    "staff.alwaysOn": "her zaman açık",
    "staff.modQa": "sorular",
    "staff.modPolls": "anketler",
    "staff.modSupport": "destek",
    "staff.modPulse": "nabız ve katılım",
    "staff.setLive": "şu an canlı yap",
    "staff.isLive": "canlıda",
    "staff.addSlot": "yeni oturum ekle",
    "staff.editSlot": "oturumu düzenle",
    "staff.saveSlot": "oturumu ekle",
    "staff.saveChanges": "değişiklikleri kaydet",
    "staff.searchPlaceholder": "ad, grup, koltuk veya kod ara...",
    "staff.pending": "bekleyen",
    "staff.approveCheckin": "girişi onayla",
    "staff.checkedInBadge": "giriş onaylı",
    "staff.claimMeal": "yemek düş",
    "staff.mealClaimedBadge": "yemek aldı",
    "staff.telemetryCheckin": "giriş yoklaması",
    "staff.telemetryMeal": "yemek dağıtımı",
    "staff.telemetryLive": "canlı oturum",
    "staff.telemetryLogs": "işlem kayıtları",

    // Genel toastlar
    "toast.synced": "{n} bekleyen işlem gönderildi.",
    "toast.checkinLive": "kapı girişiniz onaylandı",
    "toast.mealLive": "yemek kuponunuz teslim alındı",
    "toast.offlineWait":
      "İnternet bağlantısı bekleniyor. Bağlantı geldiğinde bekleyen işlemler kendiliğinden gönderilir.",
    "toast.programCache":
      "Program sunucudan alınamadı, yerel önbellek kullanılıyor.",
  },

  en: {
    // Common
    "common.menu": "menu",
    "common.close": "close",
    "common.cancel": "cancel",
    "common.save": "save",
    "common.delete": "delete",
    "common.confirmDelete": "confirm delete",
    "common.refresh": "refresh",
    "common.send": "send",
    "common.sending": "sending...",
    "common.all": "all",
    "common.offline": "offline",
    "common.online": "online",
    "common.queueCount": "queue {n}",
    "common.goLogin": "go to sign in",
    "common.loginRequired": "sign in first",
    "common.back": "back",
    "common.yes": "yes",
    "common.no": "no",
    "common.signOut": "sign out",
    "common.edit": "edit",

    // Status bar, Drawer & Lock screen
    "status.lock": "lock screen",
    "status.liveDrawer": "live session info",
    "drawer.liveNow": "live now",
    "drawer.noLive": "no live session right now",
    "drawer.noLiveDesc":
      "This panel updates automatically when a session goes live.",
    "drawer.upNext": "up next",
    "drawer.openProgram": "open schedule",
    "drawer.lockScreen": "lock screen",
    "lock.liveNow": "live now",
    "lock.upNext": "up next",
    "lock.waiting": "waiting for schedule",
    "lock.unlockHint": "slide up to unlock ↑",

    // Attendee pivots & menu
    "pivot.yaka-karti": "badge",
    "pivot.program": "schedule",
    "pivot.anket": "polls",
    "pivot.soru-cevap": "q&a",
    "pivot.yemek": "meal",
    "pivot.destek": "support",
    "pivot.nabiz": "pulse",
    "pivot.ayarlar": "settings",
    "pivot.destekDesc": "lost & found, audio/video issues, and desk assistance",
    "pivot.nabizDesc": "session ratings and attendance certificate tracking",
    "pivot.ayarlarDesc": "appearance, language, and offline queue settings",
    "pivot.noActiveTitle": "no active modules",
    "pivot.noActiveDesc":
      "Modules will appear here once enabled by event staff.",
    "panorama.menu": "menu",
    "panorama.main": "medab companion",

    // Badge
    "badge.defaultGroup": "medab attendee",
    "badge.checkedInAt": "checked in · {time}",
    "badge.pendingCheckin": "awaiting check-in",
    "badge.seatLabel": "hall / seat",
    "badge.codeLabel": "check-in code",
    "badge.qrHint":
      "Show this QR code to staff at the entrance. Use bright QR mode in dim lighting.",
    "badge.brightQr": "bright qr",
    "badge.changeCode": "switch code",
    "badge.switchLabel": "enter another attendee code",
    "badge.bindTitle": "connect your badge",
    "badge.bindDesc":
      "Enter the attendee code from your registration confirmation. Your badge, meal pass, and live tools will load on this device.",
    "badge.bindPlaceholder": "Attendee code (e.g. MEDAB-CHK-1001)",
    "badge.checking": "checking...",
    "badge.continue": "continue",
    "badge.brightSub": "{seat} · entrance check-in",
    "badge.toastBound": "badge verified and saved",
    "badge.toastRefreshed": "badge status updated",
    "badge.toastOfflineCache": "offline — showing saved badge",

    // Meal
    "meal.title": "lunch",
    "meal.usedAt": "redeemed · {time}",
    "meal.ready": "single-use · ready",
    "meal.stamped": "redeemed",
    "meal.notBoundTitle": "no badge connected",
    "meal.notBoundDesc":
      "Sign in with your attendee code first to access your meal QR pass.",
    "meal.hoursLabel": "serving hours",
    "meal.locationLabel": "location",
    "meal.locationVal": "Ground Floor Cafeteria",
    "meal.usageLabel": "usage",
    "meal.usageVal":
      "Scan this single-use QR pass at the cafeteria desk. Your screen updates automatically once scanned.",
    "meal.brightTitle": "meal pass",
    "meal.toastRefreshed": "meal pass status updated",

    // Schedule
    "program.liveAndUpcoming": "live & upcoming",
    "program.saved": "saved ({n})",
    "program.statusLive": "live now",
    "program.statusPast": "completed",
    "program.emptySavedTitle": "no saved sessions yet",
    "program.emptySavedDesc":
      "Tap the bookmark icon next to any session to build your personal schedule.",
    "program.emptyAllTitle": "no sessions in this view",
    "program.emptyAllDesc":
      "This list updates automatically as the schedule is published.",
    "program.toastSaved": "session bookmarked",
    "program.toastUnsaved": "removed from saved sessions",
    "program.toastUpdated": "schedule updated",

    // Polls
    "poll.gateDesc":
      "Sign in with your badge code first to view live polls and vote.",
    "poll.loading": "loading polls",
    "poll.emptyTitle": "no open polls right now",
    "poll.emptyDesc": "New polls appear here automatically without refreshing.",
    "poll.closed": "closed",
    "poll.live": "live poll",
    "poll.votes": "{n} votes",
    "poll.votedFoot":
      "Vote recorded. Results update automatically as new votes arrive.",
    "poll.toastClosed": "this poll is closed",
    "poll.toastAlready": "you have already voted in this poll",
    "poll.toastQueued": "offline — your vote was queued",
    "poll.toastSaved": "vote recorded",

    // Q&A
    "qa.gateDesc":
      "Sign in with your badge code first to submit questions and upvote.",
    "qa.placeholder": "Type your question for the speaker...",
    "qa.anonOn": "anonymous: on",
    "qa.anonOff": "anonymous: off",
    "qa.popular": "popular",
    "qa.newest": "newest",
    "qa.count": "{n} questions",
    "qa.loading": "loading questions",
    "qa.emptyTitle": "no questions published yet",
    "qa.emptyDesc":
      "Submit the first question above. It appears here once approved by staff.",
    "qa.voteUnit": "votes",
    "qa.answered": "answered",
    "qa.toastSent":
      "Question submitted. It will appear once approved by staff.",
    "qa.toastMinLen": "please enter at least 3 characters",
    "qa.toastAlreadyUpvoted": "you already upvoted this question",

    // Support
    "support.catLost": "lost & found",
    "support.catLostHint": "Report a lost or found item",
    "support.catAv": "audio / projection",
    "support.catAvHint": "Report sound or screen issues in a hall",
    "support.catPing": "desk ping",
    "support.catPingHint": "Request staff assistance at your location",
    "support.catOther": "other",
    "support.catOtherHint": "Any other event support request",
    "support.placeholder":
      "Enter your hall/location and briefly describe what you need...",
    "support.submit": "send to staff desk",
    "support.sentTitle": "sent requests",
    "support.queued": "queued",
    "support.delivered": "sent",
    "support.toastSent": "Support request sent to event staff.",

    // Pulse
    "pulse.gateDesc":
      "Sign in with your badge code first to rate sessions and track attendance.",
    "pulse.certLabel": "attendance & certificate status",
    "pulse.certReady": "all certificate requirements met",
    "pulse.certProgress": "attendance tracking in progress",
    "pulse.noCriteria":
      "No extra attendance requirements configured for this event.",
    "pulse.critCheckin": "entrance QR check-in",
    "pulse.critMeal": "meal / refreshment check-in",
    "pulse.critSessions": "session ratings completed",
    "pulse.critCustom": "pulse questions answered",
    "pulse.done": "completed",
    "pulse.approved": "verified",
    "pulse.waiting": "pending",
    "pulse.customTitle": "event pulse questions",
    "pulse.requiredQ": "required question",
    "pulse.feedbackQ": "feedback",
    "pulse.answered": "answered",
    "pulse.optionalNote": "short note (optional)",
    "pulse.openPlaceholder": "Write your response...",
    "pulse.sendAnswer": "submit response",
    "pulse.sendChoice": "submit selection",
    "pulse.sessionsTitle": "session ratings",
    "pulse.sessionsEmptyTitle": "no sessions to rate yet",
    "pulse.sessionsEmptyDesc":
      "Rating cards appear here as sessions start or finish.",
    "pulse.rated": "rated",

    // Settings (Straightforward, functional English descriptions only!)
    "settings.language": "language / dil",
    "settings.appearance": "appearance & palette",
    "settings.palMedab": "medab blue",
    "settings.palMedabDesc":
      "Default black OLED and MedAB blue accent palette.",
    "settings.palCyan": "glacier",
    "settings.palCyanDesc": "Lighter cyan accent colors.",
    "settings.palContrast": "high contrast",
    "settings.palContrastDesc":
      "Stronger borders and text contrast for bright halls.",
    "settings.parallaxTitle": "parallax header",
    "settings.parallaxDesc":
      "Shows the large scrolling Zune header text at the top.",
    "settings.glowTitle": "touch ambient glow",
    "settings.glowDesc":
      "Moves a subtle blue radial glow toward where you tap.",
    "settings.animTitle": "transition animations",
    "settings.animDesc":
      "Enables slide and turnstile transitions. Turn off for instant switching.",
    "settings.queueTitle": "offline queue",
    "settings.queueStatus": "status",
    "settings.queuePending": "pending",
    "settings.syncNow": "sync now",
    "settings.queueEmptyTitle": "no pending actions",
    "settings.queueEmptyDesc":
      "Votes, questions, and requests made offline are stored here and sent automatically when reconnected.",
    "settings.waitingConn": "waiting for connection",
    "settings.clearQueue": "clear queue",
    "settings.deviceTitle": "device session",
    "settings.activeCode": "active attendee code",
    "settings.notBound": "not connected",
    "settings.unlinkBadge": "disconnect badge from this device",

    // Staff Console (/staff)
    "staff.tabProgram": "schedule",
    "staff.tabScanner": "scanner",
    "staff.tabAttendees": "attendees",
    "staff.tabModeration": "moderation",
    "staff.tabMenus": "menus",
    "staff.tabTelemetry": "telemetry",
    "staff.loginTitle": "SIGN IN",
    "staff.loginDesc":
      "Staff console access is restricted to authorized MedAB staff accounts.",
    "staff.email": "email",
    "staff.password": "password",
    "staff.signIn": "sign in",
    "staff.verifying": "verifying...",
    "staff.forgot": "forgot password",
    "staff.newPassTitle": "SET NEW PASSWORD",
    "staff.newPassDesc":
      "Choose a new password for your staff account. You will be signed in after saving.",
    "staff.newPass": "new password",
    "staff.confirmPass": "confirm password",
    "staff.updatePass": "update password",
    "staff.quickQrTitle": "SCAN QR",
    "staff.quickQrDesc":
      "Close when finished to return right where you left off.",
    "staff.scanCheckin": "entrance check-in qr",
    "staff.scanCheckinSub": "verify badge arrival",
    "staff.scanMeal": "meal pass qr",
    "staff.scanMealSub": "redeem single-use pass",
    "staff.autoApprove": "auto-approve",
    "staff.autoApproveOn": "Scanned QR codes are approved immediately.",
    "staff.autoApproveOff":
      "Shows attendee details for confirmation before approving.",
    "staff.startCam": "start camera",
    "staff.stopCam": "stop camera",
    "staff.lookup": "check",
    "staff.approve": "approve",
    "staff.confirmYes": "yes, approve",
    "staff.confirmCancel": "cancel",
    "staff.confirmCheckinQ":
      "Confirm entrance check-in if details match. The attendee screen updates immediately.",
    "staff.confirmMealQ":
      "Confirm meal redemption if details match. The attendee screen updates immediately.",
    "staff.menusIntro":
      "Enable or hide attendee tabs for this event. Changes sync immediately to all devices.",
    "staff.menusTop": "top menu",
    "staff.menusSide": "extra tools",
    "staff.menusSettingsDesc":
      "Always enabled for appearance, language, and offline queue management.",
    "staff.alwaysOn": "always on",
    "staff.modQa": "questions",
    "staff.modPolls": "polls",
    "staff.modSupport": "support",
    "staff.modPulse": "pulse & attendance",
    "staff.setLive": "set live now",
    "staff.isLive": "live",
    "staff.addSlot": "add session",
    "staff.editSlot": "edit session",
    "staff.saveSlot": "add session",
    "staff.saveChanges": "save changes",
    "staff.searchPlaceholder": "search name, group, seat, or code...",
    "staff.pending": "pending",
    "staff.approveCheckin": "approve check-in",
    "staff.checkedInBadge": "checked in",
    "staff.claimMeal": "redeem meal",
    "staff.mealClaimedBadge": "meal redeemed",
    "staff.telemetryCheckin": "entrance check-ins",
    "staff.telemetryMeal": "meal passes redeemed",
    "staff.telemetryLive": "live session",
    "staff.telemetryLogs": "audit logs",

    // Common toasts
    "toast.synced": "{n} pending actions synced.",
    "toast.checkinLive": "entrance check-in confirmed",
    "toast.mealLive": "meal pass redeemed",
    "toast.offlineWait":
      "Waiting for connection. Pending actions will send automatically when back online.",
    "toast.programCache": "Could not reach server; showing cached schedule.",
  },
};

export function useI18n() {
  const ui = useUiStore();
  const locale = computed(() => (ui.locale === "en" ? "en" : "tr"));
  const dateLocale = computed(() =>
    locale.value === "en" ? "en-US" : "tr-TR",
  );

  function t(key, params = {}) {
    const dict = MESSAGES[locale.value] || MESSAGES.tr;
    let text = dict[key] ?? MESSAGES.tr[key] ?? key;
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
    return text;
  }

  function setLocale(next) {
    ui.setLocale(next);
  }

  return { t, locale, dateLocale, setLocale };
}
