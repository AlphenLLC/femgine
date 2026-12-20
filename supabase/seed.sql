-- ============================================================================
-- MedAB Companion — Örnek Etkinlik Tohum Verisi (Seed)
-- ============================================================================

with ev as (
  insert into public.events (slug, title, starts_at, venue, is_active)
  values (
    'medab-2026',
    'MedAB 2026 Tıp & Bilim Sempozyumu',
    '2026-12-20T09:00:00+03:00',
    'İMÜ Güney Yerleşke Konferans Salonu',
    true
  )
  on conflict (slug) do update set title = excluded.title
  returning id
),
slots as (
  insert into public.program_slots (event_id, sort_order, time_label, title, room, speaker, status)
  select ev.id, v.sort_order, v.time_label, v.title, v.room, v.speaker, v.status
  from ev
  cross join (
    values
      (1, '09:00 – 09:45', 'Kayıt & Karşılama Kahvesi', 'Fuaye Alanı', 'MedAB Karşılama Ekibi', 'past'),
      (2, '09:45 – 10:30', 'Açılış Konuşması: Klinik Araştırmalarda Yapay Zeka', 'Ana Salon', 'Prof. Dr. Selin Karahan', 'live'),
      (3, '10:45 – 11:45', 'Genomik Tıp ve Kişiselleştirilmiş Tedavi Protokolleri', 'Ana Salon', 'Doç. Dr. Emre Aydın', 'upcoming'),
      (4, '12:00 – 13:15', 'Öğle Yemeği & Poster Turu', 'Yemekhane / Fuaye', 'Tüm Katılımcılar', 'upcoming'),
      (5, '13:30 – 14:45', 'Atölye: Biyoistatistik ve Açık Veri Analizi', 'Salon B', 'Dr. Öğr. Üyesi Zeynep Demir', 'upcoming'),
      (6, '15:00 – 16:30', 'Kapanış Paneli & Sertifika Dağıtımı', 'Ana Salon', 'MedAB Bilim Kurulu', 'upcoming')
  ) as v(sort_order, time_label, title, room, speaker, status)
  where not exists (select 1 from public.program_slots ps where ps.event_id = ev.id)
),
regs as (
  insert into public.registrations (event_id, full_name, group_label, seat_label, checkin_token, meal_token)
  select ev.id, v.full_name, v.group_label, v.seat_label, v.checkin_token, v.meal_token
  from ev
  cross join (
    values
      ('Elif Urtaç', 'Dönem 3 · Klinik', 'A-14', 'MEDAB-CHK-1001', 'MEDAB-MEAL-1001'),
      ('Mehmet Kaya', 'Dönem 4 · Stajyer', 'A-15', 'MEDAB-CHK-1002', 'MEDAB-MEAL-1002'),
      ('Elif Demir', 'Dönem 2 · Araştırma', 'B-08', 'MEDAB-CHK-1003', 'MEDAB-MEAL-1003'),
      ('Can Öztürk', 'Dönem 5 · İntörn', 'C-02', 'MEDAB-CHK-1004', 'MEDAB-MEAL-1004')
  ) as v(full_name, group_label, seat_label, checkin_token, meal_token)
  on conflict (checkin_token) do nothing
),
p as (
  insert into public.polls (event_id, question, is_active, is_closed)
  select ev.id, 'Klinik pratikte yapay zeka destekli karar sistemlerini en çok hangi alanda kritik görüyorsunuz?', true, false
  from ev
  where not exists (select 1 from public.polls po where po.event_id = ev.id)
  returning id
)
insert into public.poll_options (poll_id, label, vote_count, sort_order)
select p.id, v.label, v.vote_count, v.sort_order
from p
cross join (
  values
    ('Radyoloji & tıbbi görüntüleme triyajı', 42, 1),
    ('Erken sepsis ve yoğun bakım uyarı sistemleri', 31, 2),
    ('Genomik veri & ilaç etkileşimi analizi', 19, 3),
    ('Hasta dokümantasyonu ve klinik özetleme', 14, 4)
) as v(label, vote_count, sort_order);
