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
    "pivot.yaka-karti": "profilim",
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
    "settings.appearance": "görünüm",
    "settings.palCrimson": "adli kırmızı",
    "settings.palCrimsonDesc": "bizi tanıdığınız renk",
    "settings.palMedab": "medab mavisi",
    "settings.palMedabDesc": "klasik medab mavisi görünümü",
    "settings.palCyan": "buzul",
    "settings.palCyanDesc": "the forbidden path began with ice magic",
    "settings.palContrast": "yüksek kontrast",
    "settings.palContrastDesc":
      "daha aydınlık salonlar için daha aydınlık tema",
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
    "settings.openTutorial": "yardım ve başlangıç rehberi",
    "settings.staffSignIn": "staff olarak oturum aç",
    "settings.aboutTitle": "uygulama hakkında",
    "settings.aboutFrontend": "femgine-frontend",
    "settings.aboutBackend": "alphen-dueling-network",
    "settings.aboutCopyright": "© 2026 alphen · commonworks",

    // Windows Yardım / Metro UI Başlangıç Rehberi
    "tutorial.ariaTitle": "MedAB Companion yardım ve başlangıç rehberi",
    "tutorial.kicker": "medab companion · yardım",
    "tutorial.skip": "atla",
    "tutorial.prev": "geri",
    "tutorial.next": "ileri",
    "tutorial.done": "tamam",
    "tutorial.tipLabel": "ipucu",
    "tutorial.welcome.title": "başlarken",
    "tutorial.welcome.body":
      "MedAB Companion, etkinlik günü boyunca ihtiyacınız olan tüm araçları tek ekranda toplar. Üstteki başlıklara dokunarak veya ekranı sola ve sağa kaydırarak bölümler arasında geçiş yapabilirsiniz.",
    "tutorial.welcome.tip":
      "En üstteki çubukta o anki canlı oturumu görürsünüz. Saate veya oturum adına dokunarak canlı akış panelini açabilirsiniz.",
    "tutorial.badge.title": "profilim ve yemek",
    "tutorial.badge.body":
      "Kayıt onayınızda size verilen katılımcı kodunu Profilim bölümüne bir kez girmeniz yeterlidir. Giriş QR kodunuz ve tek kullanımlık yemek kuponunuz bu cihaza kaydedilir.",
    "tutorial.badge.tip":
      "Kapı görevlisi QR kodunuzu okuttuğunda onay durumu sayfayı yenilemenize gerek kalmadan ekranınızda güncellenir.",
    "tutorial.live.title": "anket ve soru-cevap",
    "tutorial.live.body":
      "Yaka kartınızı bağladıktan sonra canlı anketlere oy verebilir, konuşmacılara adınızla veya anonim olarak soru gönderebilir ve diğer soruları destekleyebilirsiniz.",
    "tutorial.live.tip":
      "Salon bağlantısı zayıflasa bile verdiğiniz oylar ve sorular cihazda saklanır; bağlantı geri geldiğinde kendiliğinden iletilir.",
    "tutorial.menu.title": "menü ve ayarlar",
    "tutorial.menu.body":
      "Sağ üstteki menüden destek masasına bildirim gönderebilir, Nabız ekranından oturumları puanlayıp sertifika durumunuzu takip edebilir ve Ayarlar üzerinden tema veya dili değiştirebilirsiniz.",
    "tutorial.menu.tip":
      "Bu rehbere dilediğiniz zaman Menü veya Ayarlar altından yeniden ulaşabilirsiniz.",

    // Görevli Konsolu (/staff)
    "staff.tabProgram": "program",
    "staff.tabScanner": "qr okut",
    "staff.tabPing": "telsiz",
    "staff.tabAttendees": "katılımcılar",
    "staff.tabModeration": "moderasyon",
    "staff.tabMenus": "menüler",
    "staff.tabTelemetry": "telemetri",
    "staff.tabSettings": "ayarlar",
    "staff.descProgram": "oturum akışı ve canlı oturum yönetimi",
    "staff.descAttendees": "kayıt arama, manuel giriş ve yemek onayı",
    "staff.descModeration": "soru-cevap, anket, destek ve nabız kontrolü",
    "staff.descMenus": "katılımcı sekmelerini etkinleştir veya gizle",
    "staff.descTelemetry": "anlık giriş, yemek sayıları ve işlem kayıtları",
    "staff.descSettings": "görünüm, dil, animasyonlar ve uygulama hakkında",
    "staff.goAttendee": "katılımcı ekranına dön",
    "staff.menuAccount": "görevli oturumu",
    "staff.pinToHome": "staff ekranıma ekle",
    "staff.pinnedOnHome": "staff ekranımda",
    "staff.unpinFromHome": "staff ekranımdan kaldır",
    "staff.toastPinned": '"{name}" staff ekranına eklendi',
    "staff.toastUnpinned": '"{name}" staff ekranından kaldırıldı',
    "staff.openTutorial": "görevli yardım rehberi",

    // Görevli Yardım Rehberi
    "staffTutorial.ariaTitle": "MedAB Staff görevli yardım rehberi",
    "staffTutorial.kicker": "medab staff · yardım",
    "staffTutorial.qr.title": "qr okut ve hızlı erişim",
    "staffTutorial.qr.body": "Panel doğrudan QR Okut ekranıyla açılır. Kapı yoklama veya yemek kuponu modunu seçip kamerayla okutabilir ya da katılımcı kodunu elle girebilirsiniz.",
    "staffTutorial.qr.tip": "Başka bir sekmedeyken sağ alttaki QR düğmesine dokunarak veya klavyede Q tuşuna basarak tarayıcıyı anında açabilirsiniz.",
    "staffTutorial.ping.title": "telsiz ve ekip bildirimleri",
    "staffTutorial.ping.body": "Telsiz sekmesinden bulunduğunuz görev noktasını seçin, tüm ekibe veya tek bir görevliye çağrı gönderin ve gelen çağrılara tek dokunuşla Geliyorum yanıtı verin.",
    "staffTutorial.ping.tip": "Telefon kilitliyken bile bildirim almak için Telsiz altından bildirimleri açın. iPhone kullanıyorsanız önce bu sayfayı Ana Ekrana Ekle yapın.",
    "staffTutorial.menu.title": "menü ve kendi ekranın",
    "staffTutorial.menu.body": "Sağ üstteki menüden program, katılımcılar, moderasyon, menüler, telemetri ve ayarlar araçlarına ulaşabilirsiniz.",
    "staffTutorial.menu.tip": "Sık kullandığınız araçların yanındaki \"staff ekranıma ekle\" düğmesiyle onları yalnızca kendi ana çubuğunuza ekleyebilirsiniz.",
    "staffTutorial.live.title": "anlık yönetim",
    "staffTutorial.live.body": "Program bölümünde bir oturumu canlıya aldığınızda veya Menüler ekranında katılımcı sekmelerini açıp kapattığınızda değişiklikler tüm katılımcılara anında yansır.",
    "staffTutorial.live.tip": "Bu rehbere dilediğiniz zaman Menü > Ayarlar altından yeniden ulaşabilirsiniz.",
    "staff.loginTitle": "OTURUM AÇ",
    "staff.loginDesc": "companion yönetim panelinde oturum aç.",
    "staff.email": "e-posta",
    "staff.password": "şifre",
    "staff.signIn": "oturum aç",
    "staff.verifying": "doğrulanıyor...",
    "staff.forgot": "şifremi unuttum",
    "staff.attendeeSignIn": "katılımcı olarak oturum aç",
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
    "staff.menusLastChange": "son işlem",
    "staff.menusOpened": "açtı",
    "staff.menusClosed": "kapattı",
    "staff.menusBy": "{actor} {action} · {time}",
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

    // Görevli Telsiz / Ping (Sıfır DB, İzole Broadcast + Presence)
    "ping.myStation": "görev noktam",
    "ping.station.genel": "genel",
    "ping.station.kapi": "kapı",
    "ping.station.salon": "ana salon",
    "ping.station.fuaye": "fuaye",
    "ping.station.yemekhane": "yemekhane",
    "ping.station.sahne": "sahne",
    "ping.soundOn": "ses: açık",
    "ping.soundOff": "ses: kapalı",
    "ping.pushOn": "bildirimler: açık",
    "ping.pushOff": "bildirimleri aç",
    "ping.pushBusy": "ayarlanıyor...",
    "ping.pushUnsupported": "cihaz desteklemiyor",
    "ping.pushDenied": "bildirim izni tarayıcıda engelli",
    "ping.pushHintActive":
      "ekran kilitliyken bile çağrılar bildirim olarak düşer.",
    "ping.pushHintOff":
      "telefon kilitliyken çağrı almak için bildirimleri açın.",
    "ping.pushLocalOnly":
      "sekme içi bildirim açıldı (arka plan push için VAPID anahtarı bekleniyor)",
    "ping.toastPushEnabled": "arka plan bildirimleri etkinleştirildi",
    "ping.toastPushDisabled": "arka plan bildirimleri kapatıldı",
    "ping.toastPushDenied":
      "tarayıcı ayarlarından bildirim izni vermeniz gerekiyor",
    "ping.toastPushErr": "bildirim aboneliği başlatılamadı",
    "ping.testSound": "sesi test et",
    "ping.onlineTitle": "çevrimiçi ekip",
    "ping.allStaff": "tüm ekip",
    "ping.you": "sen",
    "ping.targetLabel": "hedef",
    "ping.presetsTitle": "hızlı çağrı",
    "ping.preset.door": "kapıya destek",
    "ping.preset.doorSub": "giriş yoğunluğu / qr",
    "ping.preset.tech": "ses / teknik",
    "ping.preset.techSub": "mikrofon veya projeksiyon",
    "ping.preset.meal": "yemekhane",
    "ping.preset.mealSub": "dağıtım veya kupon",
    "ping.preset.urgent": "acil çağrı",
    "ping.preset.urgentSub": "yüksek öncelikli uyarı",
    "ping.preset.custom": "özel mesaj",
    "ping.notePlaceholder": "kısa not ekleyin (isteğe bağlı)...",
    "ping.sendBtn": "ping gönder",
    "ping.sendUrgentBtn": "acil ping gönder",
    "ping.feedTitle": "canlı telsiz akışı",
    "ping.clear": "temizle",
    "ping.emptyTitle": "henüz çağrı yok",
    "ping.emptyDesc":
      "Gönderilen ve gelen ekip çağrıları burada anlık olarak görünür.",
    "ping.ackBtn": "geliyorum",
    "ping.ackedLabel": "yolda",
    "ping.ackedSelf": "onaylandı",
    "ping.urgentBadge": "acil",
    "ping.directBadge": "sana özel",
    "ping.sentTo": "→ {target}",
    "ping.bannerIncoming": "ekip çağrısı",
    "ping.bannerUrgent": "acil ekip çağrısı",
    "ping.toastSent": "ping iletildi",
    "ping.toastCooldown": "yeni ping göndermek için kısa bir an bekleyin",
    "ping.toastAcked": "{name}: geliyorum",
    "ping.toastSendErr": "ping gönderilemedi",

    // Apple / iOS Ana Ekrana Ekle
    "a2hs.title": "ana ekrana ekle (iphone / ipad)",
    "a2hs.desc":
      "Uygulamayı tam ekran açmak ve çevrimdışı hızlı erişmek için ana ekranınıza ekleyin.",
    "a2hs.staffDesc":
      "iPhone/iPad'de kilit ekranına bildirim düşmesi için uygulamayı ana ekranınıza eklemeniz gerekir.",
    "a2hs.openInSafari":
      "Ana ekrana eklemek için bu sayfayı Safari tarayıcısı ile açın.",
    "a2hs.step1": "Safari alt çubuğundaki Paylaş simgesine dokunun.",
    "a2hs.step2": 'Listeden "Ana Ekrana Ekle" seçeneğine dokunup Ekle deyin.',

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
    "pivot.yaka-karti": "profile",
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
    "settings.palCrimson": "medab red",
    "settings.palCrimsonDesc": "default metro crimson theme.",
    "settings.palMedab": "medab blue",
    "settings.palMedabDesc": "classic medab blue theme.",
    "settings.palCyan": "glacier",
    "settings.palCyanDesc": "the forbidden path began with ice magic.",
    "settings.palContrast": "high contrast",
    "settings.palContrastDesc":
      "stronger borders and text contrast for brighter halls.",
    "settings.parallaxTitle": "parallax header",
    "settings.parallaxDesc":
      "shows the large scrolling Zune header text at the top.",
    "settings.glowTitle": "touch ambient glow",
    "settings.glowDesc":
      "moves a subtle blue radial glow toward where you tap.",
    "settings.animTitle": "transition animations",
    "settings.animDesc": "enables slide and turnstile transitions.",
    "settings.queueTitle": "offline queue",
    "settings.queueStatus": "status",
    "settings.queuePending": "pending",
    "settings.syncNow": "sync now",
    "settings.queueEmptyTitle": "no pending actions",
    "settings.queueEmptyDesc":
      "votes, questions, and requests made offline are stored here and sent automatically when reconnected.",
    "settings.waitingConn": "waiting for connection",
    "settings.clearQueue": "clear queue",
    "settings.deviceTitle": "device session",
    "settings.activeCode": "active attendee code",
    "settings.notBound": "not connected",
    "settings.unlinkBadge": "disconnect badge from this device",
    "settings.openTutorial": "help & getting started",
    "settings.staffSignIn": "sign in as staff",
    "settings.aboutTitle": "about",
    "settings.aboutFrontend": "femgine (front-end)",
    "settings.aboutBackend": "alphen dueling network (back-end)",
    "settings.aboutCopyright":
      "© 2026 Alphen · Commonworks. All rights reserved.",

    // Windows Help / Metro UI Getting Started Guide
    "tutorial.ariaTitle": "MedAB Companion help and getting started",
    "tutorial.kicker": "medab companion · help",
    "tutorial.skip": "skip",
    "tutorial.prev": "back",
    "tutorial.next": "next",
    "tutorial.done": "done",
    "tutorial.tipLabel": "tip",
    "tutorial.welcome.title": "getting started",
    "tutorial.welcome.body":
      "MedAB Companion keeps all your event-day tools in one place. Tap any heading at the top or swipe left and right to move between sections.",
    "tutorial.welcome.tip":
      "The top bar shows the current live session. Tap the session title or the clock to open the live session drawer.",
    "tutorial.badge.title": "profile & meal pass",
    "tutorial.badge.body":
      "Enter the attendee code from your registration once on the Profile screen. Your entrance QR code and single-use meal pass stay saved on this device.",
    "tutorial.badge.tip":
      "When staff scan your QR code, your check-in and meal status update automatically without refreshing.",
    "tutorial.live.title": "polls & q&a",
    "tutorial.live.body":
      "Once your badge is connected, you can vote in live polls, submit questions to speakers anonymously or by name, and upvote other questions.",
    "tutorial.live.tip":
      "If the venue connection drops, your votes and questions are queued locally and sent automatically when you reconnect.",
    "tutorial.menu.title": "menu & settings",
    "tutorial.menu.body":
      "Open the top-right menu to contact the support desk, rate sessions and track certificate requirements in Pulse, or switch themes and language in Settings.",
    "tutorial.menu.tip":
      "You can open this guide again anytime from Menu or Settings.",

    // Staff Console (/staff)
    "staff.tabProgram": "schedule",
    "staff.tabScanner": "scan qr",
    "staff.tabPing": "ping",
    "staff.tabAttendees": "attendees",
    "staff.tabModeration": "moderation",
    "staff.tabMenus": "menus",
    "staff.tabTelemetry": "telemetry",
    "staff.tabSettings": "settings",
    "staff.descProgram": "manage schedule slots and switch live session",
    "staff.descAttendees": "search attendees and approve check-in or meal",
    "staff.descModeration": "q&a, polls, support tickets, and pulse settings",
    "staff.descMenus": "enable or hide attendee navigation tabs",
    "staff.descTelemetry": "live check-in counts, meal stats, and audit logs",
    "staff.descSettings": "appearance, language, animations, and about",
    "staff.goAttendee": "return to attendee view",
    "staff.menuAccount": "staff session",
    "staff.pinToHome": "add to my staff screen",
    "staff.pinnedOnHome": "on my screen",
    "staff.unpinFromHome": "remove from my staff screen",
    "staff.toastPinned": '"{name}" added to your staff screen',
    "staff.toastUnpinned": '"{name}" removed from your staff screen',
    "staff.openTutorial": "staff help guide",

    // Staff Help Guide
    "staffTutorial.ariaTitle": "MedAB Staff help guide",
    "staffTutorial.kicker": "medab staff · help",
    "staffTutorial.qr.title": "scan qr & quick access",
    "staffTutorial.qr.body": "The console opens directly on Scan QR. Choose entrance check-in or meal pass mode, then scan with the camera or enter a code manually.",
    "staffTutorial.qr.tip": "From any other screen, tap the circular QR button in the bottom-right corner or press Q to open the scanner right away.",
    "staffTutorial.ping.title": "ping & team alerts",
    "staffTutorial.ping.body": "Set your current station in Ping, send quick alerts to all staff or a specific teammate, and tap On My Way to acknowledge incoming pings.",
    "staffTutorial.ping.tip": "Enable notifications under Ping to receive alerts while locked. On iPhone, add this page to your Home Screen first.",
    "staffTutorial.menu.title": "menu & your staff screen",
    "staffTutorial.menu.body": "Use the top-right menu to open schedule, attendees, moderation, menus, telemetry, and settings.",
    "staffTutorial.menu.tip": "Tap \"add to my staff screen\" next to any tool to pin it to your own top bar without affecting other staff accounts.",
    "staffTutorial.live.title": "live event control",
    "staffTutorial.live.body": "Switching a live session in Schedule or toggling attendee modules in Menus updates all attendee devices immediately.",
    "staffTutorial.live.tip": "You can reopen this guide anytime under Menu > Settings.",
    "staff.loginTitle": "SIGN IN",
    "staff.loginDesc":
      "Staff console access is restricted to authorized MedAB staff accounts.",
    "staff.email": "email",
    "staff.password": "password",
    "staff.signIn": "sign in",
    "staff.verifying": "verifying...",
    "staff.forgot": "forgot password",
    "staff.attendeeSignIn": "sign in as attendee",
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
    "staff.menusLastChange": "last change",
    "staff.menusOpened": "enabled",
    "staff.menusClosed": "disabled",
    "staff.menusBy": "{actor} {action} · {time}",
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

    // Staff Ping (Zero-DB Isolated Broadcast + Presence)
    "ping.myStation": "my station",
    "ping.station.genel": "general",
    "ping.station.kapi": "entrance",
    "ping.station.salon": "main hall",
    "ping.station.fuaye": "foyer",
    "ping.station.yemekhane": "cafeteria",
    "ping.station.sahne": "stage",
    "ping.soundOn": "sound: on",
    "ping.soundOff": "sound: off",
    "ping.pushOn": "notifications: on",
    "ping.pushOff": "enable notifications",
    "ping.pushBusy": "updating...",
    "ping.pushUnsupported": "not supported",
    "ping.pushDenied": "notifications blocked in browser",
    "ping.pushHintActive":
      "pings arrive as system notifications even when the screen is locked.",
    "ping.pushHintOff":
      "enable notifications to receive pings while locked or in the background.",
    "ping.pushLocalOnly":
      "browser notifications enabled (waiting for VAPID server keys for background push)",
    "ping.toastPushEnabled": "background push notifications enabled",
    "ping.toastPushDisabled": "background push notifications disabled",
    "ping.toastPushDenied":
      "allow notifications in browser settings to continue",
    "ping.toastPushErr": "could not update push subscription",
    "ping.testSound": "test sound",
    "ping.onlineTitle": "online staff",
    "ping.allStaff": "all staff",
    "ping.you": "you",
    "ping.targetLabel": "target",
    "ping.presetsTitle": "quick ping",
    "ping.preset.door": "door backup",
    "ping.preset.doorSub": "entrance queue / qr",
    "ping.preset.tech": "audio / tech",
    "ping.preset.techSub": "mic or projection",
    "ping.preset.meal": "cafeteria",
    "ping.preset.mealSub": "service or pass",
    "ping.preset.urgent": "urgent alert",
    "ping.preset.urgentSub": "high priority alert",
    "ping.preset.custom": "custom note",
    "ping.notePlaceholder": "add a short note (optional)...",
    "ping.sendBtn": "send ping",
    "ping.sendUrgentBtn": "send urgent ping",
    "ping.feedTitle": "live ping feed",
    "ping.clear": "clear",
    "ping.emptyTitle": "no pings yet",
    "ping.emptyDesc": "Incoming and outgoing staff pings appear here live.",
    "ping.ackBtn": "on my way",
    "ping.ackedLabel": "on the way",
    "ping.ackedSelf": "acknowledged",
    "ping.urgentBadge": "urgent",
    "ping.directBadge": "direct",
    "ping.sentTo": "→ {target}",
    "ping.bannerIncoming": "staff ping",
    "ping.bannerUrgent": "urgent staff ping",
    "ping.toastSent": "ping sent",
    "ping.toastCooldown": "wait a moment before sending another ping",
    "ping.toastAcked": "{name}: on my way",
    "ping.toastSendErr": "could not send ping",

    // Apple / iOS Add to Home Screen
    "a2hs.title": "add to home screen (iphone / ipad)",
    "a2hs.desc":
      "Add this app to your Home Screen for full-screen access and faster offline launch.",
    "a2hs.staffDesc":
      "Add this app to your Home Screen on iPhone/iPad to receive background push notifications.",
    "a2hs.openInSafari":
      "Open this page in Safari to add it to your Home Screen.",
    "a2hs.step1": "Tap the Share icon in the Safari toolbar.",
    "a2hs.step2": 'Choose "Add to Home Screen" and tap Add.',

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
