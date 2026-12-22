// Yerel önbellek & çevrimdışı / demo veri deposu (Supabase yapılandırılmadığında veya ağ kesildiğinde)
const DEMO_STORAGE_KEY = "medab_companion_local_state_v1";
const CHANNEL_NAME = "medab_companion_local_realtime";

const broadcast =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

function createInitialState() {
  return {
    event: {
      id: "demo-event-medab-2026",
      slug: "medab-2026",
      title: "Adli Tıp Söyleşisi",
      starts_at: "2026-12-20T09:00:00+03:00",
      venue: "İMÜ Güney Yerleşke Konferans Salonu",
      is_active: true,
      enabled_modules: [
        "yaka-karti",
        "program",
        "anket",
        "soru-cevap",
        "destek",
        "nabiz",
      ],
      pulse_config: {
        show_certificate_card: true,
        certificate_enabled: false,
        require_checkin: true,
        require_meal: false,
        min_session_ratings: 0,
        min_custom_responses: 0,
      },
    },
    programSlots: [
      {
        id: "slot-1",
        event_id: "demo-event-medab-2026",
        sort_order: 1,
        time_label: "09:00 – 09:45",
        title: "Kayıt & Karşılama Kahvesi",
        room: "Fuaye Alanı",
        speaker: "MedAB Karşılama Ekibi",
        status: "past",
      },
      {
        id: "slot-2",
        event_id: "demo-event-medab-2026",
        sort_order: 2,
        time_label: "09:45 – 10:30",
        title: "Açılış Konuşması: Klinik Araştırmalarda Yapay Zeka",
        room: "Ana Salon",
        speaker: "Prof. Dr. Selin Karahan",
        status: "live",
      },
      {
        id: "slot-3",
        event_id: "demo-event-medab-2026",
        sort_order: 3,
        time_label: "10:45 – 11:45",
        title: "Genomik Tıp ve Kişiselleştirilmiş Tedavi Protokolleri",
        room: "Ana Salon",
        speaker: "Doç. Dr. Emre Aydın",
        status: "upcoming",
      },
      {
        id: "slot-4",
        event_id: "demo-event-medab-2026",
        sort_order: 4,
        time_label: "12:00 – 13:15",
        title: "Öğle Yemeği & Poster Turu",
        room: "Yemekhane / Fuaye",
        speaker: "Tüm Katılımcılar",
        status: "upcoming",
      },
      {
        id: "slot-5",
        event_id: "demo-event-medab-2026",
        sort_order: 5,
        time_label: "13:30 – 14:45",
        title: "Atölye: Biyoistatistik ve Açık Veri Analizi",
        room: "Salon B",
        speaker: "Dr. Öğr. Üyesi Zeynep Demir",
        status: "upcoming",
      },
      {
        id: "slot-6",
        event_id: "demo-event-medab-2026",
        sort_order: 6,
        time_label: "15:00 – 16:30",
        title: "Kapanış Paneli & Sertifika Dağıtımı",
        room: "Ana Salon",
        speaker: "MedAB Bilim Kurulu",
        status: "upcoming",
      },
    ],
    registrations: [
      {
        id: "reg-1",
        event_id: "demo-event-medab-2026",
        full_name: "Elif Urtaç",
        group_label: "Dönem 3 · Klinik",
        seat_label: "A-14",
        checkin_token: "MEDAB-CHK-1001",
        meal_token: "MEDAB-MEAL-1001",
        checked_in_at: "2026-12-20T09:14:00+03:00",
        meal_claimed_at: null,
      },
      {
        id: "reg-2",
        event_id: "demo-event-medab-2026",
        full_name: "Mehmet Kaya",
        group_label: "Dönem 4 · Stajyer",
        seat_label: "A-15",
        checkin_token: "MEDAB-CHK-1002",
        meal_token: "MEDAB-MEAL-1002",
        checked_in_at: null,
        meal_claimed_at: null,
      },
      {
        id: "reg-3",
        event_id: "demo-event-medab-2026",
        full_name: "Elif Demir",
        group_label: "Dönem 2 · Araştırma",
        seat_label: "B-08",
        checkin_token: "MEDAB-CHK-1003",
        meal_token: "MEDAB-MEAL-1003",
        checked_in_at: "2026-12-20T09:22:00+03:00",
        meal_claimed_at: "2026-12-20T12:08:00+03:00",
      },
      {
        id: "reg-4",
        event_id: "demo-event-medab-2026",
        full_name: "Can Öztürk",
        group_label: "Dönem 5 · İntörn",
        seat_label: "C-02",
        checkin_token: "MEDAB-CHK-1004",
        meal_token: "MEDAB-MEAL-1004",
        checked_in_at: null,
        meal_claimed_at: null,
      },
    ],
    polls: [
      {
        id: "poll-1",
        event_id: "demo-event-medab-2026",
        question:
          "Klinik pratikte yapay zeka destekli karar sistemlerini en çok hangi alanda kritik görüyorsunuz?",
        is_active: true,
        is_closed: false,
        options: [
          {
            id: "opt-1",
            poll_id: "poll-1",
            label: "Radyoloji & tıbbi görüntüleme triyajı",
            vote_count: 42,
            sort_order: 1,
          },
          {
            id: "opt-2",
            poll_id: "poll-1",
            label: "Erken sepsis ve yoğun bakım uyarı sistemleri",
            vote_count: 31,
            sort_order: 2,
          },
          {
            id: "opt-3",
            poll_id: "poll-1",
            label: "Genomik veri & ilaç etkileşimi analizi",
            vote_count: 19,
            sort_order: 3,
          },
          {
            id: "opt-4",
            poll_id: "poll-1",
            label: "Hasta dokümantasyonu ve klinik özetleme",
            vote_count: 14,
            sort_order: 4,
          },
        ],
      },
    ],
    pollVotes: {},
    qaMessages: [
      {
        id: "qa-1",
        event_id: "demo-event-medab-2026",
        body: "Türkiye’deki üniversite hastanelerinde çok merkezli açık klinik veri setleri için etik kurul süreci nasıl hızlandırılabilir?",
        author_label: "Anonim",
        vote_count: 27,
        status: "approved",
        created_at: "2026-12-20T09:56:00+03:00",
      },
      {
        id: "qa-2",
        event_id: "demo-event-medab-2026",
        body: "Klinik karar destek modellerinde halüsinasyon ve yanlış negatif risklerini azaltmak için hangi doğrulama protokolü öneriliyor?",
        author_label: "Dönem 4 · Stajyer",
        vote_count: 18,
        status: "approved",
        created_at: "2026-12-20T10:04:00+03:00",
      },
      {
        id: "qa-3",
        event_id: "demo-event-medab-2026",
        body: "Atölye materyalleri etkinlik sonrasında paylaşılacak mı?",
        author_label: "Anonim",
        vote_count: 11,
        status: "answered",
        created_at: "2026-12-20T09:30:00+03:00",
      },
    ],
    qaVotes: {},
    supportTickets: [],
    pulseRatings: {},
    pulseQuestions: [],
    pulseAnswers: [],
    eventFeedback: [],
    auditLogs: [
      {
        id: "log-1",
        event_id: "demo-event-medab-2026",
        actor_id: "staff-local",
        action: "checkin_verify",
        target_token: "MEDAB-CHK-1001",
        result: "success",
        created_at: "2026-12-20T09:14:00+03:00",
      },
      {
        id: "log-2",
        event_id: "demo-event-medab-2026",
        actor_id: "staff-local",
        action: "set_live_slot",
        target_token: "Açılış Konuşması: Klinik Araştırmalarda Yapay Zeka",
        result: "live",
        created_at: "2026-12-20T09:45:00+03:00",
      },
    ],
  };
}

export function readDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return createInitialState();
  }
}

export function writeDemoState(nextState, topic = "all") {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Depolama kotası aşılırsa bellek üzerinden devam et
  }
  if (broadcast) {
    broadcast.postMessage({ topic, at: Date.now() });
  }
}

export function subscribeDemoTopic(topic, handler) {
  if (!broadcast) return () => {};
  const listener = (event) => {
    if (
      !event.data ||
      event.data.topic === "all" ||
      event.data.topic === topic
    ) {
      handler();
    }
  };
  broadcast.addEventListener("message", listener);
  return () => broadcast.removeEventListener("message", listener);
}
