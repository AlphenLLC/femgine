<script setup>
import { ref, computed } from 'vue'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { t, locale } = useI18n()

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

async function toggleModule(key) {
  if (savingKey.value) return
  savingKey.value = key

  const current = [...program.enabledModules]
  const exists = current.includes(key)
  const next = exists ? current.filter((k) => k !== key) : [...current, key]

  try {
    await program.saveEnabledModules(next)
    ui.showToast(
      exists ? `"${key}" katılımcı ekranından gizlendi` : `"${key}" katılımcı ekranında açıldı`,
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
