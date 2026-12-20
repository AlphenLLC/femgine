# AGENTS.md — MedAB Companion

> **Amaç:** Bu dosya, Google Antigravity ve diğer kodlama ajanlarının **MedAB Companion** (`companion.imumedab.com`) projesini tek bir standartta, hatasız ve modüler olarak geliştirmesi için kesin teknik spesifikasyondur.

---

## 1. Proje Özeti & Hedef
- **Ürün:** MedAB etkinlik günü eşlik uygulaması (PWA).
- **Ölçek:** 150–400 eşzamanlı kullanıcı (düşük gecikme, zayıf salon Wi-Fi'ına dayanıklı).
- **Frontend:** Vue 3 (`<script setup>`), Vite, Vue Router, Pinia, SCSS.
- **Backend:** Supabase (PostgreSQL, Auth, Realtime, RPC Functions).
- **Dağıtım:** GitHub Pages (`companion.imumedab.com`).
- **Gelecek Uyumluluğu:** İleride Microsoft Azure'a geçiş ihtimali nedeniyle hiçbir Vue bileşeni doğrudan `supabase.from(...)` çağırmaz; tüm veri erişimi `src/services/` soyutlama katmanı üzerinden yürür.

---

## 2. Kesin Ürün ve Rol Ayrımı Kuralları
1. **Katılımcı Uygulaması (`/`):**
   - `yaka kartı` (QR giriş kodu + salon/koltuk bilgisi + parlak QR modu)
   - `yemek` (tek kullanımlık yemek/ikram QR kuponu + dağıtım bilgisi)
   - `program` (canlı oturum vurgusu + yer imi/kaydetme + konuşmacılar)
   - `anket` (canlı anket oy verme + anlık yüzdelik sonuçlar)
   - `soru-cevap` (popüler/yeni sıralama, oy verme, anonim soru gönderme)
   - `destek` (kayıp eşya, ses/projeksiyon, masa ping bildirimi)
   - `nabız` (oturum sonu puanlama + katılım/sertifika durumu)
   - `ayarlar` (görünüm/palet + çevrimdışı kuyruk yönetimi)
   - **Canlı Kilit Perdesi:** Sabit metin göstermez; `programStore` içindeki `status = 'live'` olan oturum slotunu anlık yansıtır.
2. **Görevli Uygulaması (`/staff`):**
   - Ayrı lazy-loaded route chunk olarak yüklenir.
   - **Katı İzolasyon:** Görevli olmayan kullanıcı (`role !== 'staff'`), görevli arayüzüne ait hiçbir DOM öğesini, butonunu, menü satırını veya route linkini **görmez**.
   - **PIN Kapısı Yoktur:** Uygulama içi 4 haneli PIN ekranı **yapılmaz**. Erişim doğrudan **Supabase Auth + RLS (`role = 'staff'`)** ile korunur.
   - **Görevli Modülleri:**
     - `program yönetimi`: Oturum ekle, düzenle, sırala, sil, `şu an canlı yap` (katılımcı programına ve kilit perdesine Realtime yansır).
     - `tarayıcı`: Kapı yoklama QR ve yemek kuponu QR okutma (atomik RPC çağrısı).
     - `katılımcılar`: Arama + `tümü` / `bekleyen` filtresi + manuel giriş onaylama.
     - `moderasyon`: Anketleri canlıya alma/kapatma, soruları onaylama/yanıtlandı/gizleme.
     - `telemetri`: Anlık giriş/yemek sayıları ve işlem kayıtları (audit log).

---

## 3. Tasarım Sistemi (Zune HD — MedAB Mavisi)
`src/styles/_tokens.scss` içinde aşağıdaki değerler kaynak alınır:
- **Arka Plan (OLED):** `#000000`
- **Yüzeyler:** `--surface-1: #091d3d`, `--surface-2: #0c2d5c`
- **Çizgiler (Hairline):** `--hairline: #18273d`, `--hairline-soft: #101b2c`
- **Metin:** `#ffffff` (ana), `#b8c6dc` (gövde), `#6c7f9d` (ikincil)
- **Vurgu Paleti (MedAB Mavisi):**
  - Ana: `#1d6fe8`
  - Parlak: `#38bdf8`
  - Açık: `#60a5fa`
  - Gradyan: `linear-gradient(90deg, #1d6fe8 0%, #38bdf8 100%)`
- **Tipografi:**
  - UI & Pivot Başlıkları: `'Segoe UI', 'Selawik', 'Open Sans', sans-serif` (küçük harf, `font-weight: 300`).
  - Arka Plan Filigranı (Ghost Watermark): `'Archivo Narrow'`, büyük harf, sıkı `letter-spacing: -0.055em`, düşük opaklık (`rgba(96, 165, 250, 0.085)`).
- **Etkileşimli Glow:** Başlığa/pivot alanına tıklandığında `--glow-x` ve `--glow-y` koordinatlarına kayan mavi radial ambient glow (`ZuneGlow`).
- **Köşeler & Kartlar:** Keskin `0px` köşe (yuvarlatılmış balon kart yok, dairesel ikon butonlar hariç).

---

## 4. Hedef Dizin Yapısı
```text
src/
├── main.js
├── App.vue
├── router/
│   └── index.js                  # '/' (attendee) ve lazy '/staff' (auth + role guard)
├── styles/
│   ├── _tokens.scss              # MedAB Mavisi & Zune HD token'ları
│   ├── _typography.scss          # Segoe UI/Open Sans + Archivo Narrow filigran
│   └── main.scss
├── services/
│   ├── supabaseClient.js         # Tekil Supabase istemcisi (env doğrulamalı)
│   ├── authService.js            # Staff oturum açma/kapama, rol okuma
│   ├── programService.js         # program_slots CRUD + Realtime abonelik
│   ├── qrService.js              # verify_qr_checkin & claim_meal_coupon RPC
│   ├── pollService.js            # Anket okuma, vote_poll RPC, Realtime
│   ├── qaService.js              # Soru listeleme, ekleme, oy verme, moderasyon
│   └── supportService.js         # Kayıp-eşya / destek bildirimi
├── stores/
│   ├── programStore.js           # Canlı slot (getLiveSlot) & kilit ekranı kaynağı
│   ├── sessionStore.js           # Kullanıcı token'ı veya staff auth oturumu
│   ├── offlineQueueStore.js      # IndexedDB/localStorage işlem kuyruğu + senkron
│   └── uiStore.js                # Zune glow koordinatı, tema, toast, çekmece
├── components/
│   ├── StatusBar.vue             # Saat, bağlantı noktası, çevrimdışı kuyruk sayacı
│   ├── LockScreen.vue            # programStore.liveSlot ile beslenen kilit perdesi
│   ├── MediaDrawer.vue           # Saat çubuğundan açılan canlı oturum paneli
│   ├── ZuneWatermark.vue         # Archivo Narrow paralaks filigran
│   ├── ZuneGlow.vue              # Tıklamaya duyarlı radial glow katmanı
│   └── QrMatrix.vue              # Deterministik / crisp SVG QR bileşeni
└── modules/
    ├── attendee/                 # Katılımcı pivot modülleri
    └── staff/                    # Görevli konsolu modülleri (ayrı chunk)
```

---

## 5. Supabase Veritabanı & RPC Sözleşmesi
Ajan backend/SQL oluştururken şu çekirdek tabloları ve RPC'leri kurar:

- **Tablolar (hepsinde RLS zorunlu):**
  - `events`: `id`, `slug`, `title`, `starts_at`, `venue`, `is_active`
  - `program_slots`: `id`, `event_id`, `sort_order`, `time_label`, `title`, `room`, `speaker`, `status` (`past` | `live` | `upcoming`)
  - `registrations`: `id`, `event_id`, `full_name`, `group_label`, `seat_label`, `checkin_token` (unique), `meal_token` (unique), `checked_in_at`, `meal_claimed_at`
  - `polls`: `id`, `event_id`, `question`, `is_active`, `is_closed`
  - `poll_options`: `id`, `poll_id`, `label`, `vote_count`
  - `qa_messages`: `id`, `event_id`, `body`, `author_label`, `vote_count`, `status` (`pending` | `approved` | `answered` | `hidden`)
  - `support_tickets`: `id`, `event_id`, `category`, `note`, `status`, `created_at`
  - `audit_logs`: `id`, `event_id`, `actor_id`, `action`, `target_token`, `result`, `created_at`

- **Atomik RPC Fonksiyonları (`SECURITY DEFINER`, staff veya token kontrollü):**
  - `verify_qr_checkin(p_token text)` → Tek kullanımlık giriş onayı + `audit_logs` kaydı.
  - `claim_meal_coupon(p_token text)` → Tek kullanımlık yemek düşme + `audit_logs` kaydı.
  - `cast_poll_vote(p_poll_id uuid, p_option_id uuid, p_voter_token text)` → Mükerrer oyu engelleyen atomik oy.
  - `set_live_program_slot(p_slot_id uuid)` → Önceki `live` slotu `past` yapıp seçileni `live` yapar.

---

## 6. Güvenlik ve Çevresel Değişkenler
- İstemcide **sadece** `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` kullanılır.
- `SUPABASE_SERVICE_ROLE_KEY` asla frontend koduna yazılmaz veya `.env.example` dışında paylaşılmaz.
- `.env` dosyaları `.gitignore` içindedir.
- Görevli işlemleri RLS üzerinden `auth.jwt() ->> 'role' = 'staff'` veya `staff_profiles` tablosu ile doğrulanır.

---

## 7. Çalışma & Doğrulama Kuralları (Ajan İçin)
1. **Küçük ve Hedefli Adımlar:** Tek seferde sadece istenen modülü veya SQL dosyasını üret/değiştir.
2. **Servis Katmanı Zorunluluğu:** `.vue` dosyalarında doğrudan Supabase sorgusu yazma.
3. **Türkçe Hata & Boş Durum Yönetimi:** Her `async` işlemde `try/catch`, anlaşılır Türkçe toast mesajı ve offline fallback bulundur.
4. **Build Doğrulaması:** Değişiklik sonrası `npm run build` çalıştırmadan ve hata olmadığını doğrulamadan görevi bitirme.