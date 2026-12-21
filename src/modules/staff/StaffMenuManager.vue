<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'
import { fetchModuleAuditSummary } from '@/services/programService'

const program = useProgramStore()
const ui = useUiStore()
const { t, locale, dateLocale } = useI18n()

const TOP_MODULES = computed(() => [
  {
    key: 'yaka-karti',
    label: t('pivot.yaka-karti'),
    desc: locale.value === 'en' ? 'Attendee entrance QR code and seat assignment.' : 'katılımcı giriş QR kodu ve koltuk bilgisi'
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
    desc: locale.value === 'en' ? 'Single-use meal QR pass.' : 'tek kullanımlık yemek QR'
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
    label: t('pivot.nabiz'),
    desc: locale.value === 'en' ? 'Session ratings, pulse questions, and certificate status.' : 'oturum sonu puanlama ve sertifika durumu'
  }
])

const savingKey = ref(null)
const latestChange = ref(null)
const auditByModule = ref({})

function moduleLabel(key) {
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
  // Açılışta her zaman sunucudaki güncel enabled_modules ve son düzenleyen bilgisini çek
  await program.loadProgram({ silent: true }).catch(() => {})
  await loadAudit()
})

// Başka bir görevli menü değiştirdiğinde son düzenleyen bilgisi de canlı yenilensin
watch(
  () => program.lastUpdatedAt,
  () => {
    loadAudit()
  }
)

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
</script>

<template>
  <section class="staff-menus">
    <p class="staff-menus__intro">
      {{ t('staff.menusIntro') }}
    </p>

    <!-- Son değişiklik özeti (kimin hangi sekmeyi açıp kapattığı) -->
    <div v-if="latestChange" class="zune-note staff-menus__last">
      <strong>{{ t('staff.menusLastChange') }}</strong>
      <span>
        {{ moduleLabel(latestChange.module_key) }} · {{ formatAuditEntry(latestChange) }}
      </span>
    </div>

    <div class="menu-section">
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
    </div>

    <div class="zune-rule" />

    <div class="menu-section">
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
  font-size: 0.92rem;
  color: var(--text-body);
}

.staff-menus__last {
  font-size: 0.84rem;
}

.menu-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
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
    font-size: 1.12rem;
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
</style>
