<script setup>
import { ref } from 'vue'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'

const TOP_MODULES = [
  { key: 'yaka-karti', label: 'yaka kartı', desc: 'katılımcı giriş QR kodu ve koltuk bilgisi' },
  { key: 'program', label: 'program', desc: 'canlı oturum ve etkinlik akışı' },
  { key: 'anket', label: 'anket', desc: 'canlı oylama ve anlık sonuçlar' },
  { key: 'soru-cevap', label: 'soru-cevap', desc: 'sahneye soru gönderme ve oylama' },
  { key: 'yemek', label: 'yemek', desc: 'tek kullanımlık yemek QR' }
]

const MENU_MODULES = [
  { key: 'destek', label: 'destek', desc: 'kayıp eşya, ses/projeksiyon ve masa ping' },
  { key: 'nabiz', label: 'nabız', desc: 'oturum sonu puanlama ve sertifika durumu' }
]

const program = useProgramStore()
const ui = useUiStore()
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
      bu etkinlikte katılımcıların göreceği sekmeleri buradan açıp kapatabilirsiniz. yaptığınız değişiklikler tüm katılımcılara anında yansır.
    </p>

    <div class="menu-section">
      <h3 class="zune-subhead">üst menü</h3>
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
      <h3 class="zune-subhead">ek araçlar</h3>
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
            <strong>ayarlar</strong>
            <small>lütfen insanların ayarları ile oynamayınız.</small>
          </span>
          <span class="zune-label">her zaman açık</span>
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
