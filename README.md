# MedAB Companion

Etkinlik günü için baştan tasarlandı.

**MedAB Companion**, 150 ile 400 arasındaki eşzamanlı katılımcının bulunduğu salon etkinlikleri için geliştirilmiş aşamalı web uygulamasıdır (PWA). Katılımcı deneyimini ve görevli operasyonunu tek kod tabanında, ancak birbirinden tamamen yalıtılmış iki ayrı yüzeyde çalıştırır.

- **Ön yüz motoru:** `femgine-frontend` (`v0.13-beta`)
- **Arka uç ve gerçek zamanlı katman:** `alphen-dueling-network` (`v0.14-beta`)
- **Üretim adresleri:** `comp.imumedab.com` (katılımcı) · `staff.imumedab.com` (görevli)

---

## Sistem ne yapar?

Bir konferans salonunda internet bağlantısı sık sık zayıflar, program saatleri kayar, kapıda yeni kayıtlar açılır ve aynı anda yüzlerce kişi anketlere oy verir. MedAB Companion bu gerçekler göz önünde bulundurularak kuruldu.

Katılımcı, telefon numarasını (başında `0` olmadan) veya kendisine verilen kodu tek bir kez girer. Giriş QR kodu, canlı program, anketler, soru-cevap, destek bildirimi ve geri bildirim araçları o cihazda oturum açık kalacak şekilde hazır bulunur. Görevli ekibi ise ayrı bir alan adından giriş yaparak kapı yoklamasını okutur, salon içi telsiz çağrısı gönderir, programı anlık kaydırır, anket ve soruları yönetir ve canlı telemetriyi izler.

Uygulama bir tarayıcı sekmesinde açılır; istendiğinde iOS ve Android cihazların ana ekranına eklenerek tam ekran çalışır.

---

## Katılımcılar için

Katılımcı uygulaması (`comp.imumedab.com`) yalnızca etkinlik günü gerekli araçları öne çıkarır. Kullanılmayan modüller görevli panelinden kapatıldığında katılımcının ekranından anında kalkar.

### Profilim ve QR
- Katılımcı, başında `0` olmadan 10 haneli telefon numarası veya `MEDAB-...` kodu ile profilini cihazına bağlar. Çıkış yapılmadığı sürece oturum cihazda kalır.
- Giriş QR kodu yerel olarak crisp SVG matris biçiminde üretilir; kapıda okutmayı kolaylaştıran tam parlaklıkta **Parlak QR** görünümü sunar.
- Görevli kapıda kodu okuttuğu anda katılımcı ekranındaki giriş durumu kendiliğinden güncellenir.
- Yemek/ikram kuponu etkinleştirilmişse tek kullanımlık yemek QR kodu ayrı sekmede yer alır; etkinlikte yemek yoksa sistem genelinde kapatılarak katılımcı arayüzünden gizlenir.

### Canlı program ve otomatik zaman takibi
- Oturum listesi `geçmiş`, `canlı` ve `yaklaşan` durumlarını takip eder.
- Etkinlik günü otomatik zaman takibi açıksa saat geldiğinde ilgili oturum ek veritabanı sorgusu üretmeden canlı görünümüne geçer. Görevli `+5`, `+10` veya `+15` dakika kaydırma uyguladığında tüm oturum saatleri katılımcı ekranında otomatik olarak güncellenir.
- Katılımcılar ilgilendikleri oturumları yer imlerine ekleyebilir.
- En üstteki durum çubuğuna dokunulduğunda açılan canlı akış çekmecesi, o anki ve sıradaki oturumu tek bakışta gösterir.

### Anketler
- Canlıya alınan anketler ekran yenilemeye gerek kalmadan katılımcı görünümüne düşer.
- Katılımcı oyunu verdikten sonra anket açık olduğu sürece seçimini değiştirebilir.
- **Gizli sonuç modu:** Görevli bir anketi gizli sonuçlu oluşturduğunda oy sayıları veritabanı katmanında maskelenir. Anket kapatılıp görevli **Sonuçları açıkla** komutunu verene kadar hiçbir katılımcı oranları göremez; açıklandığı anda sonuçlar tüm ekranlara düşer.

### Soru-cevap
- Katılımcılar konuşmacılara açık isimleriyle veya anonim olarak soru gönderebilir; onaylanan soruları popülerlik ya da yenilik sırasına göre inceleyebilir.
- Bir soruya verilen oy tekrar dokunularak geri çekilebilir.
- **Sorularım** sekmesi, katılımcının kendi gönderdiği soruları (onay bekleyenler ve anonim gönderilenler dahil) tek yerde listeler ve dilediğinde silmesine izin verir.
- Anonim gönderilen sorular genel ekranda `Anonim` olarak görünür; moderasyon güvenliği için gerçek gönderen bilgisi yalnızca görevli paneline iletilir.

### Destek, geri bildirim ve sertifika
- **Destek:** Kayıp eşya, ses/projeksiyon arızası veya görevli masasına çağrı notu tek dokunuşla ekibe iletilir.
- **Geri bildirim & sertifika:** Oturum puanlaması, serbest geri bildirim formları ve katılım adımları burada toplanır. Sertifika veya geri bildirim özelliği etkinlik gereksinimine göre görevli ekranından açılıp kapatılabilir.

### Kilit perdesi ve çevrimdışı kuyruk
- Ekran açık bırakıldığında 1 dakikalık hareketsizliğin ardından kilit perdesi iner ve o anki canlı oturumu gösterir. Perde yalnızca yukarı kaydırılarak açılır.
- Salon bağlantısı koptuğunda gönderilen oylar, sorular, destek talepleri ve geri bildirimler cihazdaki çevrimdışı kuyruğa alınır. Bağlantı geri geldiğinde kuyruk kendiliğinden eşitlenir.

---

## Görevliler için

Görevli konsolu (`staff.imumedab.com`) katılımcı uygulamasından kod ve yetki düzeyinde tamamen ayrıdır. Uygulama içi PIN kapısı kullanılmaz; erişim doğrudan Supabase kimlik doğrulaması ve veritabanı satır düzeyi güvenliği (RLS) ile korunur.

### Görevli oturumu ve yetki ayrımı
- Görevliler telefon numaraları (başında `0` olmadan) ve şifreleri ile oturum açar. Oturum çıkış yapılmadıkça cihazda yenilenerek açık kalır.
- Görevli rolleri iki düzeyde yönetilir: standart görevliler tarama, telsiz, program, katılımcı ve moderasyon araçlarını kullanır; `can_manage_menus` yetkisine sahip yöneticiler bunlara ek olarak tüm katılımcı ekranlarını etkileyen modül ve özellik anahtarlarını açıp kapatabilir.
- Her görevli, sağ üstteki menüden sık kullandığı araçları yalnızca kendi üst çubuğuna sabitleyebilir.

### QR okut ve kapıda kayıt
- Konsol doğrudan **QR Okut** ekranıyla açılır. Başka bir sekmedeyken sağ alttaki hızlı QR düğmesi veya klavyede `Q` kısayolu tarayıcıyı anında açar.
- Kamera ile okutma veya telefon/kod ile elle sorgulama desteklenir. İsteğe bağlı **otomatik onay** kapatıldığında görevli önce katılımcı bilgilerini görüp ardından onay verir.
- Tüm giriş ve yemek düşme işlemleri veritabanında atomik olarak çalışır; mükerrer okutmalar engellenir ve işlem kaydına işlenir.
- **Katılımcılar** bölümünden arama, `tümü` / `bekleyen` filtresi, manuel giriş onayı ve etkinlik anında kapıda yeni katılımcı kaydı (isteğe bağlı anında giriş onayı ile) yapılabilir.

### Telsiz ve arka plan bildirimleri
- Görevliler bulundukları görev noktasını seçer, tüm ekibe veya tek bir görevliye normal ya da acil çağrı gönderebilir ve gelen çağrılara tek dokunuşla **Geliyorum** yanıtı verebilir.
- Ön planda açık olan görevliler çağrıyı gerçek zamanlı yayın üzerinden ses (`nudge.mp3`) ve titreşimle anında alır.
- Sekmeden çıkmış, ekranı kilitli veya arka plandaki iOS (Ana Ekrana Ekle) ve Android görevlilerine bildirim, VAPID tabanlı Web Push ile cihaz seviyesinde iletilir.

### Program yönetimi
- Oturum ekleme, düzenleme, sıralama, silme ve tek dokunuşla **Şu an canlı yap** işlemleri doğrudan katılımcı ekranına ve kilit perdesine yansır.
- Etkinlik akışı sarktığında `+5`, `+10` veya `+15` dakika kaydırma uygulanabilir ya da sıfırlanabilir.

### Soru & anket moderasyonu, geri bildirim ve ekran yönetimi
- **Soru & anket:** Bekleyen soruları gerçek gönderen adı ve anonimlik bilgisiyle inceleyip onaylama, yanıtlandı olarak işaretleme veya gizleme; taslak anket oluşturma, canlıya alma, oylamayı kapatma, gizli sonuçları açıklama ve anket silme.
- **Geri bildirim:** Etkinlik sırasında katılımcılara özel geri bildirim soruları oluşturma ve gelen yanıtları izleme.
- **Ekran yönetimi:** Katılımcı üst sekmelerini, ek araçları, sertifika görünümünü, geri bildirim formunu, profil QR kodunu ve acil durumlar için **girişsiz anket ve soru-cevap** seçeneğini açıp kapatma. Yapılan son değişikliği kimin, ne zaman uyguladığı kayıt altında gösterilir.
- **Telemetri:** Anlık toplam giriş, yemek kuponu ve kapı işlem kayıtları (`audit_logs`) canlı izlenir.

---

## Tasarım dili

Arayüz, Zune HD ve Windows Phone / Windows 8 Metro tasarım ilkelerini esas alır: **içerik kromdan önce gelir.**

- **Geometri:** Kart yığınları, gölgeler ve yuvarlatılmış balonlar yoktur. Tüm yüzeyler keskin `0px` köşelidir (yalnızca komut simge çemberleri daireseldir).
- **Tipografi:** Arayüz ve pivot başlıklarında ince ağırlıklı `Segoe UI` / `Selawik` / `Open Sans` (`font-weight: 300`, küçük harf hiyerarşisi), arka plan paralaks filigranında sıkı aralıklı `Archivo Narrow` kullanılır.
- **Zemin ve paletler:** Saf OLED siyah (`#000000`) tuval üzerinde varsayılan **Metro Kırmızı** (`#e51400`) paleti ile birlikte **MedAB Mavisi** (`#1d6fe8`), **Buzul** (`#0284c7`) ve **Yüksek Kontrast** seçenekleri bulunur.
- **Hareket:** Sayfa ve menü geçişleri hızlı kalkış, yumuşak duruş (`cubic-bezier(0.1, 0.9, 0.2, 1)`) eğrileriyle çalışır; dokunulan noktada iz bırakan ortam ışığı (`ZuneGlow`), paralaks başlık ve animasyonlar Ayarlar üzerinden kapatılabilir.
- **Dil ve tercihler:** Tam Türkçe ve İngilizce arayüz desteği sunar. Tema, dil, animasyon tercihleri ve cihaz oturumu yerel depolama ve çerezler aracılığıyla saklanır; dosya sistemi erişim izni istenmez.

---

## Teknik mimari

### Uygulama yığını ve servis katmanı
- **Ön yüz:** Vue 3 (`<script setup>`), Vite 6, Vue Router 4, Pinia 2, SCSS, `qrcode`, `vite-plugin-pwa` (Workbox).
- **Veri erişim soyutlaması:** Hiçbir `.vue` bileşeni doğrudan `supabase.from(...)` veya `supabase.rpc(...)` çağırmaz. Tüm veri erişimi `src/services/` altındaki servis modülleri üzerinden geçer. Bu sınır, ileride farklı bir arka uç sağlayıcısına (ör. Microsoft Azure) geçişi bileşen koduna dokunmadan mümkün kılar.
- **Çevrimdışı önizleme modu:** Supabase ortam değişkenleri tanımlanmadığında servis katmanı otomatik olarak `src/services/demoData.js` üzerinden yerel önbellekle çalışır; kurulum ve arayüz testi arka uç olmadan da yapılabilir.

### Çift alan adı ve kod yalıtımı
- Tek bir üretim derlemesi hem `comp.imumedab.com` hem de `staff.imumedab.com` alan adlarını besler (`src/config/domains.js` ve `src/router/index.js`).
- `staff.imumedab.com` kök adreste (`/`) doğrudan Görevli Konsolunu açar ve görevli PWA manifest'ini (`public/staff-manifest.webmanifest`) bağlar.
- `comp.imumedab.com` üzerinde `/staff` veya `?entry=staff` istendiğinde tarayıcı doğrudan `staff.imumedab.com` adresine yönlendirilir.
- Görevli konsolu ayrı lazy-loaded bir chunk (`StaffShell`) olarak derlenir; katılımcı cihazı görevli kodunu indirmez ve katılımcı DOM'unda görevli arayüzüne ait hiçbir öğe yer almaz.

### Tekil Realtime hattı ve kota yönetimi
150–400 eşzamanlı kullanıcının bulunduğu bir etkinlikte veritabanı ve ücretsiz plan sınırlarını korumak için `src/services/realtimeBus.js` özel bir yayın mimarisi uygular:

1. **Tek WebSocket kanalı:** Her istemci, her tablo için ayrı dinleyici açmak yerine yalnızca tek bir `medab-live:<eventId>` Broadcast kanalı kullanır. `postgres_changes` akışı yerine hafif ping olayları taşınır.
2. **Coalesced Jitter:** Aynı konu (`program`, `polls`, `qa`, `feedback`) için art arda gelen olaylar rastgele gecikmeli tek bir yenilemede birleştirilir ve her zaman en güncel geri çağırım çalıştırılır. Bu sayede 300 cihaz aynı milisaniyede veritabanına yüklenmez.
3. **Sıfır sorgulu anlık güncellemeler:** Anket silme, soru silme ve oy sayısı artışı gibi hafif olaylar ping yüküyle doğrudan istemci belleğine uygulanır; gereksiz tekrar okuma yapılmaz.
4. **Boşta bağlantı kesme ve geri bağlanma:** Sekme 60 saniyeden uzun süre arka planda kaldığında genel WebSocket bağlantısı kapatılarak eşzamanlı bağlantı kotası korunur. Kullanıcı sekmeye döndüğünde bağlantı otomatik yenilenir ve güncel veri çekilir.
5. **REST yedeği:** WebSocket geçici olarak hazır değilse yayın `channel.httpSend(...)` üzerinden iletilerek güncelleme kaybı önlenir.

### Hibrit telsiz ve Web Push mimarisi
`src/services/staffPingService.js` ve `supabase/functions/send-staff-push/index.ts` birlikte çalışır:

- Çağrı geçmişi veritabanına yazılmaz (0 satır, 0 yoklama).
- Telsiz Presence durumu üzerinden o an ekranı açık olan görevliler tespit edilir; bu görevlilere çağrı yalnızca Realtime Broadcast ile gider ve Edge Function çağrısı yapılmaz.
- `send-staff-push` Edge Function yalnızca çevrimdışı veya sekmesi arka planda/kilitli olan görevliler için tetiklenir.
- Edge Function içinde görevli kimliği doğrulanır (`app_metadata.role = 'staff'` veya `staff_profiles`), kullanıcı başına dakika başı 15 çağrı sınırı uygulanır, Android Doze ve iOS APNs uyandırması için `urgency: "high"` başlığı kullanılır ve `404`/`410` dönen süresi dolmuş abonelikler otomatik silinir.

---

## Veritabanı, güvenlik ve atomik işlemler

Arka uç Supabase PostgreSQL üzerinde çalışır. Şema dosyası `supabase/schema.sql`, örnek başlangıç verisi `supabase/seed.sql` içindedir.

### Çekirdek tablolar
Tüm tablolarda Row Level Security (RLS) zorunludur:

| Tablo | Görev |
| --- | --- |
| `events` | Aktif etkinlik bilgisi, `enabled_modules` ve `pulse_config` ayarları |
| `program_slots` | Oturum sırası, saat etiketi, salon, konuşmacı ve canlı durum |
| `registrations` | Katılımcı kayıtları, tekil `checkin_token` / `meal_token`, giriş ve yemek zamanları |
| `polls`, `poll_options`, `poll_votes` | Anketler, seçenek oy sayaçları, gizli sonuç bayrağı ve mükerrer oy kontrolü |
| `qa_messages`, `qa_votes` | Sorular, anonimlik/gönderen ayrımı, moderasyon durumu ve oy kayıtları |
| `support_tickets` | Salon destek, ses/projeksiyon ve kayıp eşya bildirimleri |
| `staff_profiles` | Görevli rolü (`staff`) ve ekran yönetim yetkisi (`can_manage_menus`) |
| `staff_push_subscriptions` | Görevli cihazlarına ait Web Push VAPID abonelikleri |
| `audit_logs` | Kapı girişi, yemek kuponu, canlı oturum ve ekran yönetimi işlem kayıtları |

### Güvenlik sınırları
- İstemci paketinde yalnızca `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` (veya `VITE_SUPABASE_PUBLISHABLE_KEY`) bulunur. `SUPABASE_SERVICE_ROLE_KEY` hiçbir zaman ön yüz koduna girmez.
- Görevli doğrulaması veritabanı tarafında `private.is_staff()` yardımcı fonksiyonu ile yapılır; kullanıcı tarafından değiştirilebilen `user_metadata` alanına güvenilmez.
- Anket gizli sonuç modundayken katılımcı ekranı `poll_options` tablosunu doğrudan okumak yerine `get_public_polls` RPC'sini çağırır; oy sayıları sunucu tarafında `null` olarak maskelenir.

### Atomik RPC fonksiyonları (`SECURITY DEFINER`)

| Fonksiyon | Açıklama |
| --- | --- |
| `get_registration_by_token(p_token)` | Telefon numarası veya kod ile tek katılımcı kaydını döner |
| `verify_qr_checkin(p_token)` | Tek kullanımlık kapı giriş onayı verir ve `audit_logs` kaydı açar |
| `claim_meal_coupon(p_token)` | Tek kullanımlık yemek kuponunu düşer ve `audit_logs` kaydı açar |
| `create_registration_staff(...)` | Görevli tarafından kapıda dinamik katılımcı kaydı ve isteğe bağlı anında onay oluşturur |
| `get_public_polls(p_event_id)` | Aktif/kapalı anketleri döner; gizli sonuçlu anketlerde `vote_count` alanını maskeler |
| `cast_poll_vote(p_poll_id, p_option_id, p_voter_token)` | Mükerrer oyu önleyen, açık ankette oy değiştirmeye izin veren atomik oylama |
| `submit_qa_question(...)` | Soruyu moderasyon kuyruğuna kaydeder; anonim soruda gerçek göndereni yalnızca görevli katmanına ayırır |
| `upvote_qa_message(p_message_id, p_voter_token)` | Soru oyunu ekler veya mevcut oyu atomik olarak geri çeker |
| `get_staff_qa_messages(p_event_id)` | Moderasyon paneli için tüm soruları gönderen adı ve anonimlik bayrağı ile döner |
| `get_my_qa_messages(p_event_id, p_sender_token)` | Katılımcının kendi sorduğu soruları (onay bekleyenler dahil) listeler |
| `delete_my_qa_message(p_message_id, p_sender_token)` | Katılımcının yalnızca kendi sorusunu silmesine izin verir |
| `set_live_program_slot(p_slot_id)` | Önceki `live` oturumu `past` durumuna çekip seçili oturumu `live` yapar |

---

## Dizin yapısı

```text
.
├── index.html
├── vite.config.js                   # Vite 6, Workbox PWA ve chunk ayrımı
├── public/
│   ├── favicon.svg                  # Metro tarza uygun vektörel simge
│   ├── og-preview.png               # Paylaşım önizleme görseli
│   ├── push-sw.js                   # Web Push bildirim dinleyicisi
│   └── staff-manifest.webmanifest   # Görevli konsolu için ayrı PWA manifest'i
├── supabase/
│   ├── schema.sql                   # PostgreSQL tabloları, RLS politikaları ve RPC'ler
│   ├── seed.sql                     # Örnek başlangıç verisi
│   └── functions/
│       └── send-staff-push/
│           └── index.ts             # VAPID Web Push Edge Function
└── src/
    ├── main.js
    ├── App.vue
    ├── assets/nudge.mp3             # Telsiz bildirim sesi
    ├── config/domains.js            # Dual-domain yönlendirme kuralları
    ├── i18n/index.js                # Türkçe ve İngilizce metin sözlüğü
    ├── router/index.js              # '/' ve lazy-loaded '/staff' yönlendirmesi
    ├── styles/
    │   ├── _tokens.scss             # OLED siyah ve 4 renk paleti değişkenleri
    │   ├── _typography.scss         # Segoe UI Light ve Archivo Narrow kuralları
    │   ├── _motion.scss             # Metro geçiş animasyonları
    │   └── main.scss
    ├── services/                    # Tekil veri erişim katmanı
    │   ├── supabaseClient.js
    │   ├── realtimeBus.js
    │   ├── authService.js
    │   ├── programService.js
    │   ├── qrService.js
    │   ├── pollService.js
    │   ├── qaService.js
    │   ├── supportService.js
    │   ├── staffPingService.js
    │   └── demoData.js
    ├── stores/                      # Pinia durum depoları
    │   ├── programStore.js
    │   ├── sessionStore.js
    │   ├── offlineQueueStore.js
    │   └── uiStore.js
    ├── components/                  # Ortak Metro UI bileşenleri
    │   ├── StatusBar.vue
    │   ├── LockScreen.vue
    │   ├── MediaDrawer.vue
    │   ├── MetroPivotBar.vue
    │   ├── MetroTutorial.vue
    │   ├── AppleInstallPrompt.vue
    │   ├── ZuneWatermark.vue
    │   ├── ZuneGlow.vue
    │   ├── QrMatrix.vue
    │   └── ToastHost.vue
    └── modules/
        ├── attendee/                # Katılımcı pivot modülleri
        └── staff/                   # Görevli konsolu modülleri (ayrı chunk)
```

---

## Kurulum ve geliştirme

### Gereksinimler
- Node.js 20 veya üzeri
- npm
- Canlı veri ve görevli girişi için bir Supabase projesi (yerel önizleme modu Supabase olmadan da çalışır)

### 1. Bağımlılıkları yükleyin

```bash
npm install
```

### 2. Ortam değişkenlerini tanımlayın

`.env.example` dosyasını `.env.local` olarak kopyalayıp kendi değerlerinizi girin:

| Değişken | Zorunlu | Açıklama |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Canlı için | Supabase proje adresi (`https://<ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Canlı için | Supabase istemci anonim anahtarı (`VITE_SUPABASE_PUBLISHABLE_KEY` de desteklenir) |
| `VITE_EVENT_SLUG` | Hayır | Etkinlik kısa adı (varsayılan: `medab-2026`) |
| `VITE_COMP_ORIGIN` | Hayır | Katılımcı alan adı (varsayılan: `https://comp.imumedab.com`) |
| `VITE_STAFF_ORIGIN` | Hayır | Görevli alan adı (varsayılan: `https://staff.imumedab.com`) |
| `VITE_BASE_PATH` | Hayır | Özel alan adları için `/` (alt yol dağıtımlarında ör. `/femgine/`) |

### 3. Yerel geliştirme sunucusunu başlatın

```bash
npm run dev
```

Yerel ortamda katılımcı uygulaması `/`, görevli konsolu `/staff` yolundan açılır.

### 4. Supabase şeması ve arka plan bildirimleri

1. `supabase/schema.sql` dosyasını Supabase SQL Editor veya CLI üzerinden çalıştırın.
2. Test verisi gerekirse `supabase/seed.sql` dosyasını uygulayın.
3. Görevli telsizinde arka plan Web Push bildirimlerini etkinleştirmek için `supabase/functions/send-staff-push` fonksiyonunu dağıtın ve Edge Function gizli değişkenlerini tanımlayın:
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` (ör. `mailto:staff@imumedab.com`)

### 5. Üretim derlemesi ve dağıtım

```bash
npm run build
npm run preview
```

Üretimde `dist/` çıktısı Cloudflare Workers / Static Assets üzerinden tek depo ile hem `comp.imumedab.com` hem de `staff.imumedab.com` alan adlarına bağlanır; `main` dalına yapılan her gönderimde otomatik olarak yeniden derlenir.

---

## Sürüm ve lisans

- **Ön yüz:** `femgine-frontend v0.13-beta`
- **Arka uç:** `alphen-dueling-network v0.14-beta`
- **Açık kaynak bileşenler:** Vue 3, Vite, Pinia, Vue Router, Supabase JS, `qrcode` (MIT Lisansı)

© 2026 Alphen Bilgisayar. Öneri ve sorularınız için `alphen@imumedab.com` adresine e-posta gönderebilirsiniz.
