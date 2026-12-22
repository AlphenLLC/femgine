<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUiStore } from '@/stores/uiStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useI18n } from '@/i18n'
import { navigateToAttendee } from '@/config/domains'
import AppleInstallPrompt from '@/components/AppleInstallPrompt.vue'

const emit = defineEmits(['open-tutorial'])

const router = useRouter()
const ui = useUiStore()
const session = useSessionStore()
const { t, locale, setLocale } = useI18n()

const FEMGINE_VERSION = 'v0.13-beta'
const ADN_VERSION = 'v0.14-beta'

const PALETTES = computed(() => [
  { key: 'crimson', label: t('settings.palCrimson'), desc: t('settings.palCrimsonDesc'), swatch: '#e51400' },
  { key: 'medab', label: t('settings.palMedab'), desc: t('settings.palMedabDesc'), swatch: '#1d6fe8' },
  { key: 'cyan', label: t('settings.palCyan'), desc: t('settings.palCyanDesc'), swatch: '#38bdf8' },
  { key: 'contrast', label: t('settings.palContrast'), desc: t('settings.palContrastDesc'), swatch: '#bae6fd' }
])

function goToAttendeeApp() {
  navigateToAttendee(router)
}

async function handleSignOut() {
  try {
    await session.logoutStaff()
    ui.showToast('görevli oturumu kapatıldı', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'oturum kapatılırken hata oluştu', 'error')
  }
}
</script>

<template>
  <section class="settings-pivot">
    <!-- Dil / Language -->
    <div class="metro-section">
      <h3 class="zune-subhead">{{ t('settings.language') }}</h3>
      <div class="zune-tabs metro-lang-tabs">
        <button
          type="button"
          class="metro-choice"
          :class="{ 'is-active': locale === 'tr' }"
          @click="setLocale('tr')"
        >
          türkçe
        </button>
        <button
          type="button"
          class="metro-choice"
          :class="{ 'is-active': locale === 'en' }"
          @click="setLocale('en')"
        >
          english
        </button>
      </div>
    </div>

    <!-- Görünüm ve Palet -->
    <div class="metro-section">
      <h3 class="zune-subhead">{{ t('settings.appearance') }}</h3>

      <div class="palette-list">
        <button
          v-for="p in PALETTES"
          :key="p.key"
          type="button"
          class="palette-row"
          :class="{ 'is-active': ui.palette === p.key }"
          @click="ui.setPalette(p.key)"
        >
          <span class="palette-bar" :style="{ background: p.swatch }" />
          <span class="palette-text">
            <strong>{{ p.label }}</strong>
            <small>{{ p.desc }}</small>
          </span>
        </button>
      </div>

      <div class="toggle-list">
        <button type="button" class="toggle-item" @click="ui.toggleWatermark()">
          <span>
            <strong>{{ t('settings.parallaxTitle') }}</strong>
            <small>{{ t('settings.parallaxDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.showWatermark }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button type="button" class="toggle-item" @click="ui.toggleGlow()">
          <span>
            <strong>{{ t('settings.glowTitle') }}</strong>
            <small>{{ t('settings.glowDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.enableGlow }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button type="button" class="toggle-item" @click="ui.toggleAnimations()">
          <span>
            <strong>{{ t('settings.animTitle') }}</strong>
            <small>{{ t('settings.animDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.enableAnimations }">
            <span class="zune-switch__thumb" />
          </span>
        </button>
      </div>
    </div>

    <!-- Görevli Oturumu -->
    <div class="metro-section">
      <h3 class="zune-subhead">{{ t('staff.menuAccount') }}</h3>

      <div class="metro-nav-list">
        <button type="button" class="metro-nav-item" @click="emit('open-tutorial')">
          <strong>{{ t('staff.openTutorial') }}</strong>
        </button>

        <button type="button" class="metro-nav-item" @click="goToAttendeeApp">
          <strong>{{ t('staff.goAttendee') }}</strong>
        </button>

        <button type="button" class="metro-nav-item" @click="handleSignOut">
          <strong>{{ t('common.signOut') }}</strong>
          <small>
            {{ session.staffProfile?.full_name || session.staffUser?.email }}
          </small>
        </button>
      </div>
    </div>

    <AppleInstallPrompt mode="inline" staff-hint />

    <!-- Uygulama Hakkında -->
    <footer class="metro-section metro-about">
      <h3 class="zune-subhead">{{ t('settings.aboutTitle') }}</h3>

      <div class="metro-about__grid">
        <div class="metro-about__item">
          <span>{{ t('settings.aboutFrontend') }}</span>
          <strong class="zune-num">{{ FEMGINE_VERSION }}</strong>
        </div>
        <div class="metro-about__item">
          <span>{{ t('settings.aboutBackend') }}</span>
          <strong class="zune-num">{{ ADN_VERSION }}</strong>
        </div>
        <div class="metro-about__item">
          <span>{{ t('settings.aboutLicenseLabel') }}</span>
          <strong class="metro-about__license">{{ t('settings.aboutLicenseVal') }}</strong>
        </div>
      </div>

      <p class="metro-about__copy">{{ t('settings.aboutCopyright') }}</p>
      <p class="metro-about__contact">
        {{ t('settings.aboutContactPrefix') }}<a href="mailto:alphen@imumedab.com" class="metro-about__mail">alphen@imumedab.com</a>{{ t('settings.aboutContactSuffix') }}
      </p>
    </footer>
  </section>
</template>

<style scoped lang="scss">
.settings-pivot {
  display: flex;
  flex-direction: column;
  gap: 2.35rem;
  max-width: var(--content-max-width);
  padding-bottom: 1.5rem;
}

.metro-section {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.metro-lang-tabs {
  gap: 1.5rem;
}

.metro-choice {
  font-size: 1.38rem;
  font-weight: 300;
  text-transform: lowercase;
  color: var(--text-dim);
  transition: color 0.14s var(--ease-metro-in);

  &:hover {
    color: var(--text-body);
  }

  &.is-active {
    color: var(--text-primary);
  }
}

.palette-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.palette-row {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.45rem 0;
  text-align: left;

  strong {
    display: block;
    font-size: 1.04rem;
    font-weight: 300;
    color: var(--text-body);
    transition: color 0.14s var(--ease-metro-in);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }

  &.is-active strong,
  &:hover strong {
    color: var(--text-primary);
  }

  &.is-active .palette-bar {
    width: 10px;
  }
}

.palette-bar {
  width: 4px;
  height: 32px;
  flex-shrink: 0;
  transition: width 0.16s var(--ease-metro-in);
}

.toggle-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-top: 0.4rem;
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.42rem 0;
  text-align: left;

  strong {
    display: block;
    font-size: 1.04rem;
    font-weight: 300;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }
}

.zune-switch {
  flex-shrink: 0;
  width: 44px;
  height: 20px;
  border: 1.5px solid var(--text-secondary);
  padding: 2px;
  display: flex;
  align-items: center;
  transition: border-color 0.16s var(--ease-metro-in), background-color 0.16s var(--ease-metro-in);

  &.is-on {
    border-color: var(--accent-bright);
    background: var(--accent);
    justify-content: flex-end;
  }
}

.zune-switch__thumb {
  width: 12px;
  height: 12px;
  background: #ffffff;
}

.metro-nav-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.72rem;
}

.metro-nav-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.1rem;
  text-align: left;
  transition: transform 0.12s var(--ease-metro-in);

  strong {
    font-size: 0.98rem;
    font-weight: 400;
    line-height: 1.25;
    text-transform: lowercase;
    color: var(--text-secondary);
    transition: color 0.14s var(--ease-metro-in);
  }

  small {
    font-size: 0.76rem;
    color: var(--text-secondary);
    opacity: 0.72;
  }

  &:hover strong {
    color: var(--text-primary);
  }

  &:active {
    transform: translate3d(2px, 0, 0);
  }
}

.metro-about {
  gap: 0.75rem;
}

.metro-about__grid {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.metro-about__item {
  display: flex;
  flex-direction: column;
  gap: 0.04rem;

  span {
    font-size: 0.76rem;
    color: var(--text-secondary);
    text-transform: lowercase;
  }

  strong {
    font-size: 0.92rem;
    font-weight: 400;
    color: var(--text-body);
  }
}

.metro-about__license {
  font-size: 0.82rem !important;
  font-weight: 300 !important;
  color: var(--text-secondary) !important;
  line-height: 1.4;
}

.metro-about__copy {
  margin: 0.45rem 0 0;
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.metro-about__contact {
  margin: 0.15rem 0 0;
  font-size: 0.78rem;
  line-height: 1.45;
  color: var(--text-secondary);
}

.metro-about__mail {
  color: var(--accent-light);
  text-decoration: none;

  &:hover {
    color: var(--accent-bright);
    text-decoration: underline;
  }
}
</style>
