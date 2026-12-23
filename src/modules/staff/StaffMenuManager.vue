<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'
import { fetchModuleAuditSummary } from '@/services/programService'

const program = useProgramStore()
const ui = useUiStore()
const { t, locale, dateLocale } = useI18n()

const subTab = ref('features') // 'features' | 'tabs' | 'attendance'

const TOP_MODULES = computed(() => [
  {
    key: 'yaka-karti',
    label: t('pivot.yaka-karti'),
    desc: locale.value === 'en' ? 'Attendee entrance QR code and profile details.' : 'katılımcı profil bilgileri ve giriş QR kodu'
  },
  {
    key: 'program',
    label: t('pivot.program'),
    desc: locale.value === 'en' ? 'Live session indicator and event schedule.' : 'canlı oturum ve etkinlik akışı'
  },
  {
    key: 'anket',
    label: t('pivot.anket'),
    desc: locale.value === 'en' ? 'Live voting and real-time poll results.' : 'canlı oylama ve anlık sonuçlar'
  },
  {
    key: 'soru-cevap',
    label: t('pivot.soru-cevap'),
    desc: locale.value === 'en' ? 'Submit questions for speakers and upvote.' : 'sahneye soru gönderme ve oylama'
  },
  {
    key: 'yemek',
    label: t('pivot.yemek'),
    desc: locale.value === 'en' ? 'Single-use meal QR pass.' : 'tek kullanımlık yemek QR kuponu'
  }
])

const MENU_MODULES = computed(() => [
  {
    key: 'destek',
    label: t('pivot.destek'),
    desc: locale.value === 'en' ? 'Lost & found, audio/projection issues, and desk ping.' : 'kayıp eşya, ses/projeksiyon ve masa ping'
  },
  {
    key: 'nabiz',
    label: program.pulseConfig.certificate_enabled ? t('pivot.nabizWithCert') : t('pivot.nabiz'),
    desc: locale.value === 'en'
      ? 'Attendance status, session ratings, and attendee feedback.'
      : 'katılım durumu, oturum puanlama ve geri bildirim'
  }
])

const FEATURE_TOGGLES = computed(() => [
  {
    key: 'certificate_enabled',
    label: t('staff.featCert'),
    desc: t('staff.featCertDesc')
  },
  {
    key: 'feedback_enabled',
    label: t('staff.featFeedback'),
    desc: t('staff.featFeedbackDesc')
  },
  {
    key: 'profile_qr_enabled',
    label: t('staff.featProfileQr'),
    desc: t('staff.featProfileQrDesc')
  },
  {
    key: 'allow_guest_interactions',
    label: t('staff.featGuestInteract'),
    desc: t('staff.featGuestInteractDesc')
  }
])

const savingKey = ref(null)
const savingFeatureKey = ref(null)
const savingAttendance = ref(false)
const latestChange = ref(null)
const auditByModule = ref({})
const attendanceDraft = ref({ ...program.pulseConfig })

const mealEnabled = computed(() => program.isModuleEnabled('yemek'))

watch(
  () => program.pulseConfig,
  (val) => {
    attendanceDraft.value = { ...val }
  },
  { deep: true }
)

function isFeatureEnabled(key) {
  if (key === 'certificate_enabled' || key === 'allow_guest_interactions') {
    return Boolean(program.pulseConfig[key])
  }
  return program.pulseConfig[key] !== false
}

function moduleLabel(key) {
  if (key === 'nabiz' && program.pulseConfig.certificate_enabled) {
    return t('pivot.nabizWithCert')
  }
  const k = `pivot.${key}`
  const val = t(k)
  return val === k ? key : val
}

function formatTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString(dateLocale.value, {
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

function formatAuditEntry(entry) {
  if (!entry?.actor_name) return ''
  return t('staff.menusBy', {
    actor: entry.actor_name,
    action: entry.enabled ? t('staff.menusOpened') : t('staff.menusClosed'),
    time: formatTime(entry.created_at)
  })
}

async function loadAudit() {
  try {
    const summary = await fetchModuleAuditSummary(program.event?.id)
    latestChange.value = summary.latest
    auditByModule.value = summary.by_module || {}
  } catch {
    // ignore audit fetch errors
  }
}

onMounted(async () => {
  await program.loadProgram({ silent: true }).catch(() => {})
  await loadAudit()
})

watch(
  () => program.lastUpdatedAt,
  () => {
    loadAudit()
  }
)

async function toggleFeature(item) {
  if (savingFeatureKey.value) return
  savingFeatureKey.value = item.key
  const wasOn = isFeatureEnabled(item.key)
  const nextVal = !wasOn
  try {
    await program.savePulseConfig({
      ...program.pulseConfig,
      [item.key]: nextVal
    })
    ui.showToast(
      wasOn ? `"${item.label}" kapatıldı` : `"${item.label}" açıldı`,
      'success',
      2400
    )
  } catch (err) {
    ui.showToast(err?.message || 'özellik ayarı kaydedilemedi', 'error')
  } finally {
    savingFeatureKey.value = null
  }
}

async function toggleModule(key) {
  if (savingKey.value) return
  savingKey.value = key

  const wasEnabled = program.isModuleEnabled(key)
  const nextEnabled = !wasEnabled

  try {
    const updated = await program.setModuleEnabled(key, nextEnabled)
    if (updated?.last_change) {
      latestChange.value = updated.last_change
      auditByModule.value = {
        ...auditByModule.value,
        [key]: {
          enabled: updated.last_change.enabled,
          actor_name: updated.last_change.actor_name,
          created_at: updated.last_change.created_at
        }
      }
    }
    const label = moduleLabel(key)
    ui.showToast(
      wasEnabled ? `"${label}" katılımcı ekranından gizlendi` : `"${label}" katılımcı ekranında açıldı`,
      'success',
      2400
    )
  } catch (err) {
    ui.showToast(err?.message || 'menü ayarı kaydedilemedi', 'error')
  } finally {
    savingKey.value = null
  }
}

function stepNumber(field, delta) {
  const current = Number(attendanceDraft.value[field] || 0)
  attendanceDraft.value[field] = Math.max(0, Math.min(10, current + delta))
}

async function saveAttendanceRules() {
  if (savingAttendance.value) return
  savingAttendance.value = true
  try {
    await program.savePulseConfig({
      ...program.pulseConfig,
      show_certificate_card: attendanceDraft.value.show_certificate_card,
      require_checkin: attendanceDraft.value.require_checkin,
      require_meal: attendanceDraft.value.require_meal,
      min_session_ratings: attendanceDraft.value.min_session_ratings,
      min_custom_responses: attendanceDraft.value.min_custom_responses
    })
    ui.showToast('katılım koşulları güncellendi', 'success')
  } catch (err) {
    ui.showToast(err?.message || 'katılım koşulları kaydedilemedi', 'error')
  } finally {
    savingAttendance.value = false
  }
}
</script>

<template>
  <section class="staff-menus">
    <!-- 3 sade Metro alt sekmesi: Özellikler | Sekmeler | Katılım -->
    <div class="zune-tabs">
      <button
        type="button"
        class="zune-tab"
        :class="{ 'is-active': subTab === 'features' }"
        @click="subTab = 'features'"
      >
        {{ t('staff.menusTabFeatures') }}
      </button>
      <button
        type="button"
        class="zune-tab"
        :class="{ 'is-active': subTab === 'tabs' }"
        @click="subTab = 'tabs'"
      >
        {{ t('staff.menusTabTabs') }}
      </button>
      <button
        type="button"
        class="zune-tab"
        :class="{ 'is-active': subTab === 'attendance' }"
        @click="subTab = 'attendance'"
      >
        {{ t('staff.menusTabAttendance') }}
      </button>
    </div>

    <!-- 1. ÖZELLİKLER (Sertifika, Geri Bildirim, Profilde QR) -->
    <div v-if="subTab === 'features'" class="menu-section">
      <p class="staff-menus__intro">
        {{ t('staff.menusIntro') }}
      </p>

      <div class="menu-rows">
        <button
          v-for="feat in FEATURE_TOGGLES"
          :key="feat.key"
          type="button"
          class="menu-toggle-row"
          :disabled="savingFeatureKey === feat.key"
          @click="toggleFeature(feat)"
        >
          <span>
            <strong>{{ feat.label }}</strong>
            <small>{{ feat.desc }}</small>
          </span>
          <span
            class="zune-switch"
            :class="{ 'is-on': isFeatureEnabled(feat.key) }"
          >
            <span class="zune-switch__thumb" />
          </span>
        </button>
      </div>
    </div>

    <!-- 2. KATILIMCI SEKMELERİ (Üst Sekmeler + Ek Araçlar + Son Değişiklik) -->
    <div v-else-if="subTab === 'tabs'" class="menu-section">
      <div v-if="latestChange" class="zune-note staff-menus__last">
        <strong>{{ t('staff.menusLastChange') }}</strong>
        <span>
          {{ moduleLabel(latestChange.module_key) }} · {{ formatAuditEntry(latestChange) }}
        </span>
      </div>

      <h3 class="zune-subhead">{{ t('staff.menusTop') }}</h3>
      <div class="menu-rows">
        <button
          v-for="mod in TOP_MODULES"
          :key="mod.key"
          type="button"
          class="menu-toggle-row"
          :disabled="savingKey === mod.key"
          @click="toggleModule(mod.key)"
        >
          <span>
            <strong>{{ mod.label }}</strong>
            <small>{{ mod.desc }}</small>
            <small v-if="auditByModule[mod.key]" class="menu-audit-line zune-num">
              {{ formatAuditEntry(auditByModule[mod.key]) }}
            </small>
          </span>
          <span
            class="zune-switch"
            :class="{ 'is-on': program.isModuleEnabled(mod.key) }"
          >
            <span class="zune-switch__thumb" />
          </span>
        </button>
      </div>

      <div class="zune-rule" />

      <h3 class="zune-subhead">{{ t('staff.menusSide') }}</h3>
      <div class="menu-rows">
        <button
          v-for="mod in MENU_MODULES"
          :key="mod.key"
          type="button"
          class="menu-toggle-row"
          :disabled="savingKey === mod.key"
          @click="toggleModule(mod.key)"
        >
          <span>
            <strong>{{ mod.label }}</strong>
            <small>{{ mod.desc }}</small>
            <small v-if="auditByModule[mod.key]" class="menu-audit-line zune-num">
              {{ formatAuditEntry(auditByModule[mod.key]) }}
            </small>
          </span>
          <span
            class="zune-switch"
            :class="{ 'is-on': program.isModuleEnabled(mod.key) }"
          >
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <div class="menu-toggle-row menu-toggle-row--locked">
          <span>
            <strong>{{ t('pivot.ayarlar') }}</strong>
            <small>{{ t('staff.menusSettingsDesc') }}</small>
          </span>
          <span class="zune-label">{{ t('staff.alwaysOn') }}</span>
        </div>
      </div>
    </div>

    <!-- 3. KATILIM KOŞULLARI (Tek kaynak — Moderasyon'dan taşındı) -->
    <div v-else class="menu-section">
      <div class="attendance-head">
        <p class="staff-menus__intro">
          {{ locale === 'en'
            ? 'Choose which steps count toward attendee completion status.'
            : 'Katılımcının katılım adımlarının hangi koşullarla tamamlanacağını belirleyin.' }}
        </p>
        <button
          type="button"
          class="zune-btn zune-btn--primary zune-btn--sm"
          :disabled="savingAttendance"
          @click="saveAttendanceRules"
        >
          {{ savingAttendance ? '...' : t('common.save') }}
        </button>
      </div>

      <div class="menu-rows">
        <button
          type="button"
          class="menu-toggle-row"
          @click="attendanceDraft.show_certificate_card = !attendanceDraft.show_certificate_card"
        >
          <span>
            <strong>{{ locale === 'en' ? 'show attendance status card' : 'katılım durumu kartını göster' }}</strong>
            <small>{{ locale === 'en' ? 'Displays completion progress at the top of the feedback screen.' : 'Geri bildirim ekranının en üstünde katılım yüzdesini gösterir.' }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': attendanceDraft.show_certificate_card }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button
          type="button"
          class="menu-toggle-row"
          @click="attendanceDraft.require_checkin = !attendanceDraft.require_checkin"
        >
          <span>
            <strong>{{ locale === 'en' ? 'entrance QR check-in' : 'kapı qr giriş yoklaması' }}</strong>
            <small>{{ locale === 'en' ? 'Completed when check-in is approved at the door.' : 'Kapıda yoklama onaylandığında bu adım tamamlanmış sayılır.' }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': attendanceDraft.require_checkin }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button
          v-if="mealEnabled || attendanceDraft.require_meal"
          type="button"
          class="menu-toggle-row"
          @click="attendanceDraft.require_meal = !attendanceDraft.require_meal"
        >
          <span>
            <strong>{{ locale === 'en' ? 'meal / refreshment check-in' : 'yemek / ikram yoklaması' }}</strong>
            <small>{{ locale === 'en' ? 'Includes meal pass redemption in attendance progress.' : 'Yemek kuponu kullanımı da katılım adımlarına eklenir.' }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': attendanceDraft.require_meal }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <div class="menu-toggle-row menu-toggle-row--static">
          <span>
            <strong>{{ locale === 'en' ? 'minimum session ratings' : 'en az oturum değerlendirmesi' }}</strong>
            <small>{{ locale === 'en' ? 'Number of sessions to rate (0 = not required).' : 'Kaç oturumun puanlanması gerektiğini seçin (0 ise aranmaz).' }}</small>
          </span>
          <div class="stepper">
            <button type="button" class="stepper-btn" @click="stepNumber('min_session_ratings', -1)">−</button>
            <span class="stepper-val zune-num">{{ attendanceDraft.min_session_ratings }}</span>
            <button type="button" class="stepper-btn" @click="stepNumber('min_session_ratings', 1)">+</button>
          </div>
        </div>

        <div class="menu-toggle-row menu-toggle-row--static">
          <span>
            <strong>{{ locale === 'en' ? 'minimum feedback question answers' : 'en az geri bildirim sorusu yanıtı' }}</strong>
            <small>{{ locale === 'en' ? 'Number of custom questions to answer (0 = optional).' : 'Özel sorulardan kaçının yanıtlanması gerektiğini seçin (0 ise isteğe bağlı).' }}</small>
          </span>
          <div class="stepper">
            <button type="button" class="stepper-btn" @click="stepNumber('min_custom_responses', -1)">−</button>
            <span class="stepper-val zune-num">{{ attendanceDraft.min_custom_responses }}</span>
            <button type="button" class="stepper-btn" @click="stepNumber('min_custom_responses', 1)">+</button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-menus {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 680px;
}

.staff-menus__intro {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-body);
}

.staff-menus__last {
  font-size: 0.84rem;
}

.menu-section {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.attendance-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.menu-rows {
  display: flex;
  flex-direction: column;
}

.menu-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.8rem 0;
  text-align: left;
  border-bottom: 1px solid var(--hairline-soft);

  strong {
    display: block;
    font-size: 1.08rem;
    font-weight: 300;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.82rem;
    color: var(--text-secondary);
  }

  &:disabled {
    opacity: 0.5;
  }

  &--locked {
    cursor: default;
    opacity: 0.72;
  }

  &--static {
    cursor: default;
  }
}

.menu-audit-line {
  margin-top: 0.22rem;
  font-size: 0.75rem !important;
  color: var(--accent-light) !important;
}

.zune-switch {
  flex-shrink: 0;
  width: 46px;
  height: 22px;
  border: 1.5px solid var(--text-secondary);
  padding: 2px;
  display: flex;
  align-items: center;
  transition: border-color 0.16s ease, background-color 0.16s ease;

  &.is-on {
    border-color: var(--accent-bright);
    background: var(--accent);
    justify-content: flex-end;
  }
}

.zune-switch__thumb {
  width: 14px;
  height: 14px;
  background: #ffffff;
}

.stepper {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
}

.stepper-btn {
  width: 32px;
  height: 32px;
  border: 1.5px solid var(--hairline);
  color: var(--text-primary);
  font-size: 1.05rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  &:hover {
    border-color: var(--accent-bright);
    color: var(--accent-bright);
  }
}

.stepper-val {
  min-width: 24px;
  text-align: center;
  font-size: 1.15rem;
  font-weight: 300;
  color: var(--text-primary);
}
</style>
