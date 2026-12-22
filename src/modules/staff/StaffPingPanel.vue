<script setup>
import { ref, computed } from 'vue'
import { useI18n } from '@/i18n'
import { useUiStore } from '@/stores/uiStore'
import { useProgramStore } from '@/stores/programStore'
import AppleInstallPrompt from '@/components/AppleInstallPrompt.vue'

const props = defineProps({
  onlineStaff: {
    type: Array,
    default: () => []
  },
  pings: {
    type: Array,
    default: () => []
  },
  myUserId: {
    type: String,
    default: ''
  },
  myStation: {
    type: String,
    default: 'genel'
  },
  soundEnabled: {
    type: Boolean,
    default: true
  },
  vibrateEnabled: {
    type: Boolean,
    default: true
  },
  sending: {
    type: Boolean,
    default: false
  },
  pushSupported: {
    type: Boolean,
    default: false
  },
  pushIosNeedsHome: {
    type: Boolean,
    default: false
  },
  pushPermission: {
    type: String,
    default: 'default'
  },
  pushSubscribed: {
    type: Boolean,
    default: false
  },
  pushBusy: {
    type: Boolean,
    default: false
  },
  testingPush: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'change-station',
  'toggle-sound',
  'toggle-vibrate',
  'test-sound',
  'test-push',
  'toggle-push',
  'send-ping',
  'ack-ping',
  'clear-history'
])

const { t, dateLocale } = useI18n()
const ui = useUiStore()
const program = useProgramStore()

const mealEnabled = computed(() => program.isModuleEnabled('yemek'))
const subTab = ref('call') // 'call' | 'feed' | 'settings'

const STATIONS = computed(() =>
  mealEnabled.value
    ? ['genel', 'kapi', 'salon', 'fuaye', 'yemekhane', 'sahne']
    : ['genel', 'kapi', 'salon', 'fuaye', 'sahne']
)

const PRESETS = computed(() => {
  const list = [
    { key: 'door', urgency: 'normal' },
    { key: 'tech', urgency: 'normal' }
  ]
  if (mealEnabled.value) {
    list.push({ key: 'meal', urgency: 'normal' })
  }
  list.push({ key: 'urgent', urgency: 'urgent' })
  return list
})

const selectedPreset = ref('door')
const selectedTargetId = ref('all')
const note = ref('')
const cooldownUntil = ref(0)

const activePresetObj = computed(
  () => PRESETS.value.find((p) => p.key === selectedPreset.value) || PRESETS.value[0]
)

const recentPings = computed(() => props.pings.slice(0, 3))

const isUrgent = computed(() => activePresetObj.value.urgency === 'urgent')

const selectedTargetMember = computed(() => {
  if (selectedTargetId.value === 'all') return null
  return props.onlineStaff.find((m) => m.user_id === selectedTargetId.value) || null
})

// Seçili kişi çevrimdışı olduysa hedefi otomatik olarak 'all' yap
const effectiveTargetId = computed(() =>
  selectedTargetMember.value ? selectedTargetMember.value.user_id : 'all'
)

const effectiveTargetLabel = computed(() => {
  if (!selectedTargetMember.value) return t('ping.allStaff')
  return `${selectedTargetMember.value.name} · ${stationLabel(selectedTargetMember.value.station)}`
})

function stationLabel(code) {
  const key = `ping.station.${code}`
  const val = t(key)
  return val === key ? code : val
}

function presetLabel(code) {
  const key = `ping.preset.${code}`
  const val = t(key)
  return val === key ? t('ping.preset.custom') : val
}

function selectTarget(member) {
  if (!member || member.user_id === props.myUserId) return
  if (selectedTargetId.value === member.user_id) {
    selectedTargetId.value = 'all'
  } else {
    selectedTargetId.value = member.user_id
  }
}

function submitPing() {
  const now = Date.now()
  if (now < cooldownUntil.value) {
    ui.showToast(t('ping.toastCooldown'), 'info')
    return
  }

  cooldownUntil.value = now + 2500
  emit('send-ping', {
    targetId: effectiveTargetId.value,
    targetName: selectedTargetMember.value ? selectedTargetMember.value.name : '',
    preset: selectedPreset.value,
    urgency: activePresetObj.value.urgency,
    note: note.value.trim()
  })
  note.value = ''
}

function hasAcked(ping) {
  return Array.isArray(ping.acks) && ping.acks.some((a) => a.byId === props.myUserId)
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
</script>

<template>
  <section class="staff-ping">
    <!-- Sadeleştirilmiş Metro alt sekmeleri: Çağrı | Akış | Ayarlar -->
    <div class="ping-nav">
      <div class="zune-tabs">
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': subTab === 'call' }"
          @click="subTab = 'call'"
        >
          {{ t('ping.tabCall') }}
        </button>
        <button
          type="button"
          class="zune-tab zune-num"
          :class="{ 'is-active': subTab === 'feed' }"
          @click="subTab = 'feed'"
        >
          {{ t('ping.tabFeed') }} ({{ pings.length }})
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': subTab === 'settings' }"
          @click="subTab = 'settings'"
        >
          {{ t('ping.tabSettings') }}
        </button>
      </div>

      <button
        type="button"
        class="ping-status-pill"
        @click="subTab = 'settings'"
      >
        <span>{{ stationLabel(myStation) }}</span>
        <span class="zune-num">· {{ onlineStaff.length }}</span>
      </button>
    </div>

    <!-- SEKME 1: ÇAĞRI GÖNDER + SON ÇAĞRILAR -->
    <template v-if="subTab === 'call'">
      <div class="ping-group">
        <div class="ping-head">
          <span class="zune-label">{{ t('ping.targetLabel') }}</span>
          <span class="ping-target-summary">
            <strong>{{ effectiveTargetLabel }}</strong>
          </span>
        </div>

        <div class="roster-list">
          <button
            type="button"
            class="roster-item"
            :class="{ 'is-selected': effectiveTargetId === 'all' }"
            @click="selectedTargetId = 'all'"
          >
            <span class="roster-item__bar" />
            <span class="roster-item__text">
              <strong>{{ t('ping.allStaff') }}</strong>
              <small>{{ onlineStaff.length }}</small>
            </span>
          </button>

          <button
            v-for="member in onlineStaff"
            :key="member.user_id"
            type="button"
            class="roster-item"
            :class="{
              'is-selected': effectiveTargetId === member.user_id,
              'is-self': member.user_id === myUserId
            }"
            :disabled="member.user_id === myUserId"
            @click="selectTarget(member)"
          >
            <span class="roster-item__bar" />
            <span class="roster-item__text">
              <strong>
                {{ member.name }}
                <em v-if="member.user_id === myUserId">({{ t('ping.you') }})</em>
              </strong>
              <small>{{ stationLabel(member.station) }}</small>
            </span>
          </button>
        </div>
      </div>

      <form class="ping-group" @submit.prevent="submitPing">
        <div class="preset-grid">
          <button
            v-for="preset in PRESETS"
            :key="preset.key"
            type="button"
            class="preset-tile"
            :class="{
              'is-active': selectedPreset === preset.key,
              'preset-tile--urgent': preset.urgency === 'urgent'
            }"
            @click="selectedPreset = preset.key"
          >
            <span class="preset-tile__title">{{ t(`ping.preset.${preset.key}`) }}</span>
            <span class="preset-tile__sub">{{ t(`ping.preset.${preset.key}Sub`) }}</span>
          </button>
        </div>

        <div class="composer-row">
          <input
            v-model="note"
            type="text"
            maxlength="220"
            class="zune-input"
            :placeholder="t('ping.notePlaceholder')"
          />
          <button
            type="submit"
            class="zune-btn"
            :class="isUrgent ? 'ping-send-urgent' : 'zune-btn--primary'"
            :disabled="sending"
          >
            {{ isUrgent ? t('ping.sendUrgentBtn') : t('ping.sendBtn') }}
          </button>
        </div>
      </form>

      <template v-if="recentPings.length > 0">
        <div class="zune-rule" />
        <div class="ping-group">
          <div class="ping-head">
            <h3 class="zune-subhead">{{ t('ping.feedTitle') }}</h3>
            <button
              v-if="pings.length > 3"
              type="button"
              class="zune-action"
              @click="subTab = 'feed'"
            >
              {{ t('common.all') }} ({{ pings.length }})
            </button>
          </div>

          <ul class="feed-list">
            <li
              v-for="item in recentPings"
              :key="item.id"
              class="feed-row"
              :class="{
                'feed-row--urgent': item.urgency === 'urgent',
                'feed-row--direct': item.targetId === myUserId && item.urgency !== 'urgent',
                'feed-row--mine': item.fromId === myUserId
              }"
            >
              <div class="feed-row__meta">
                <span class="feed-row__from">
                  {{ item.fromName }}
                  <span class="feed-row__station">· {{ stationLabel(item.fromStation) }}</span>
                </span>
                <span class="feed-row__target">
                  {{
                    t('ping.sentTo', {
                      target: item.targetId === 'all' ? t('ping.allStaff') : item.targetName || t('ping.allStaff')
                    })
                  }}
                </span>
                <span class="feed-row__time">{{ formatTime(item.at) }}</span>
              </div>

              <div class="feed-row__body">
                <div class="feed-row__headline">
                  <span class="feed-row__preset">{{ presetLabel(item.preset) }}</span>
                  <span v-if="item.urgency === 'urgent'" class="zune-tag zune-tag--error">
                    {{ t('ping.urgentBadge') }}
                  </span>
                  <span v-if="item.targetId === myUserId" class="zune-tag zune-tag--live">
                    {{ t('ping.directBadge') }}
                  </span>
                </div>
                <p v-if="item.note" class="feed-row__note">{{ item.note }}</p>
              </div>

              <div class="feed-row__foot">
                <div v-if="item.acks?.length" class="feed-row__acks">
                  <span class="zune-tag zune-tag--ok">
                    {{ t('ping.ackedLabel') }}:
                    {{ item.acks.map((a) => a.byName).join(', ') }}
                  </span>
                </div>
                <span v-else />

                <template v-if="item.fromId !== myUserId">
                  <button
                    v-if="!hasAcked(item)"
                    type="button"
                    class="zune-btn zune-btn--sm zune-btn--primary"
                    @click="emit('ack-ping', item)"
                  >
                    {{ t('ping.ackBtn') }}
                  </button>
                  <span v-else class="zune-tag zune-tag--ok">
                    {{ t('ping.ackedSelf') }}
                  </span>
                </template>
              </div>
            </li>
          </ul>
        </div>
      </template>
    </template>

    <!-- SEKME 2: TÜM AKIŞ -->
    <div v-else-if="subTab === 'feed'" class="ping-group">
      <div class="ping-head">
        <h3 class="zune-subhead">{{ t('ping.feedTitle') }}</h3>
        <button
          v-if="pings.length"
          type="button"
          class="zune-action zune-action--muted"
          @click="emit('clear-history')"
        >
          {{ t('ping.clear') }}
        </button>
      </div>

      <div v-if="pings.length === 0" class="zune-empty">
        <strong>{{ t('ping.emptyTitle') }}</strong>
        {{ t('ping.emptyDesc') }}
      </div>

      <ul v-else class="feed-list">
        <li
          v-for="item in pings"
          :key="item.id"
          class="feed-row"
          :class="{
            'feed-row--urgent': item.urgency === 'urgent',
            'feed-row--direct': item.targetId === myUserId && item.urgency !== 'urgent',
            'feed-row--mine': item.fromId === myUserId
          }"
        >
          <div class="feed-row__meta">
            <span class="feed-row__from">
              {{ item.fromName }}
              <span class="feed-row__station">· {{ stationLabel(item.fromStation) }}</span>
            </span>
            <span class="feed-row__target">
              {{
                t('ping.sentTo', {
                  target: item.targetId === 'all' ? t('ping.allStaff') : item.targetName || t('ping.allStaff')
                })
              }}
            </span>
            <span class="feed-row__time">{{ formatTime(item.at) }}</span>
          </div>

          <div class="feed-row__body">
            <div class="feed-row__headline">
              <span class="feed-row__preset">{{ presetLabel(item.preset) }}</span>
              <span v-if="item.urgency === 'urgent'" class="zune-tag zune-tag--error">
                {{ t('ping.urgentBadge') }}
              </span>
              <span v-if="item.targetId === myUserId" class="zune-tag zune-tag--live">
                {{ t('ping.directBadge') }}
              </span>
            </div>
            <p v-if="item.note" class="feed-row__note">{{ item.note }}</p>
          </div>

          <div class="feed-row__foot">
            <div v-if="item.acks?.length" class="feed-row__acks">
              <span class="zune-tag zune-tag--ok">
                {{ t('ping.ackedLabel') }}:
                {{ item.acks.map((a) => a.byName).join(', ') }}
              </span>
            </div>
            <span v-else />

            <template v-if="item.fromId !== myUserId">
              <button
                v-if="!hasAcked(item)"
                type="button"
                class="zune-btn zune-btn--sm zune-btn--primary"
                @click="emit('ack-ping', item)"
              >
                {{ t('ping.ackBtn') }}
              </button>
              <span v-else class="zune-tag zune-tag--ok">
                {{ t('ping.ackedSelf') }}
              </span>
            </template>
          </div>
        </li>
      </ul>
    </div>

    <!-- SEKME 3: TELSİZ AYARLARI (Görev noktası, Ses, Bildirimler) -->
    <div v-else class="ping-group">
      <div>
        <h3 class="zune-subhead">{{ t('ping.myStation') }}</h3>
        <div class="zune-tabs ping-stations" role="radiogroup" :aria-label="t('ping.myStation')">
          <button
            v-for="st in STATIONS"
            :key="st"
            type="button"
            class="zune-tab"
            :class="{ 'is-active': myStation === st }"
            @click="emit('change-station', st)"
          >
            {{ stationLabel(st) }}
          </button>
        </div>
      </div>

      <div class="zune-rule" />

      <div class="zune-toggle-row">
        <button type="button" class="toggle-item" @click="emit('toggle-sound')">
          <span>
            <strong>{{ soundEnabled ? t('ping.soundOn') : t('ping.soundOff') }}</strong>
          </span>
          <span class="zune-switch" :class="{ 'is-on': soundEnabled }">
            <span class="zune-switch__thumb" />
          </span>
        </button>
        <button
          type="button"
          class="zune-action zune-action--muted"
          @click="emit('test-sound')"
        >
          {{ t('ping.testSound') }}
        </button>
      </div>

      <button type="button" class="toggle-item" @click="emit('toggle-vibrate')">
        <span>
          <strong>{{ vibrateEnabled ? t('ping.vibrateOn') : t('ping.vibrateOff') }}</strong>
          <small>{{ t('ping.vibrateHint') }}</small>
        </span>
        <span class="zune-switch" :class="{ 'is-on': vibrateEnabled }">
          <span class="zune-switch__thumb" />
        </span>
      </button>

      <button
        type="button"
        class="toggle-item"
        :disabled="!pushSupported || pushPermission === 'denied' || pushBusy"
        @click="emit('toggle-push')"
      >
        <span>
          <strong>
            {{
              pushIosNeedsHome
                ? t('ping.pushIosHomeRequired')
                : !pushSupported
                  ? t('ping.pushUnsupported')
                  : pushPermission === 'denied'
                    ? t('ping.pushDenied')
                    : pushBusy
                      ? t('ping.pushBusy')
                      : pushSubscribed
                        ? t('ping.pushOn')
                        : t('ping.pushOff')
            }}
          </strong>
          <small>
            {{
              pushIosNeedsHome
                ? t('ping.pushIosHomeHint')
                : pushSubscribed
                  ? t('ping.pushHintActive')
                  : t('ping.pushHintOff')
            }}
          </small>
        </span>
        <span
          v-if="pushSupported && pushPermission !== 'denied'"
          class="zune-switch"
          :class="{ 'is-on': pushSubscribed }"
        >
          <span class="zune-switch__thumb" />
        </span>
      </button>

      <div v-if="pushSupported && pushPermission === 'granted'" class="ping-test-row">
        <button
          type="button"
          class="zune-btn zune-btn--sm zune-btn--primary"
          :disabled="testingPush"
          @click="emit('test-push')"
        >
          {{ testingPush ? '...' : t('ping.testPushBtn') }}
        </button>
      </div>

      <AppleInstallPrompt mode="inline" staff-hint class="ping-ios-hint" />
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-ping {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 720px;
}

.ping-nav {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.ping-status-pill {
  display: inline-flex;
  align-items: baseline;
  gap: 0.25rem;
  font-size: 0.8rem;
  text-transform: lowercase;
  color: var(--text-secondary);
  transition: color 0.14s ease;

  &:hover {
    color: var(--accent-bright);
  }
}

.ping-group {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.ping-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.ping-count {
  margin-left: 0.35rem;
  font-size: 0.92rem;
  color: var(--accent-bright);
}

.ping-stations {
  gap: 1.15rem;
}

.ping-target-summary {
  font-size: 0.82rem;
  color: var(--text-secondary);
  text-transform: lowercase;

  strong {
    font-weight: 400;
    color: var(--accent-bright);
  }
}

// Kutusuz Zune HD çevrimiçi ekip seçicisi
.roster-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem 1.35rem;
}

.roster-item {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.35rem 0;
  text-align: left;
  transition: opacity 0.14s ease;

  &:hover:not(:disabled) .roster-item__text strong {
    color: var(--text-primary);
  }

  &.is-selected {
    .roster-item__bar {
      width: 6px;
      background: var(--accent-bright);
    }

    .roster-item__text strong {
      color: var(--text-primary);
    }
  }

  &.is-self {
    opacity: 0.45;
    cursor: default;
  }
}

.roster-item__bar {
  width: 3px;
  height: 26px;
  background: var(--hairline);
  flex-shrink: 0;
  transition: width 0.16s var(--ease-zune), background-color 0.16s ease;
}

.roster-item__text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;

  strong {
    font-size: 0.96rem;
    font-weight: 300;
    color: var(--text-body);
    transition: color 0.14s ease;

    em {
      font-style: normal;
      font-size: 0.76rem;
      color: var(--text-secondary);
      margin-left: 0.2rem;
    }
  }

  small {
    font-size: 0.74rem;
    color: var(--text-secondary);
    text-transform: lowercase;
  }
}

// Zune Metro hızlı çağrı döşemeleri (düz, keskin, çerçevesiz)
.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.45rem;

  @media (min-width: 640px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.preset-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 0.14rem;
  min-height: 74px;
  padding: 0.75rem 0.85rem;
  background: var(--surface-1);
  border-left: 3px solid var(--hairline);
  border-radius: 0;
  text-align: left;
  transition: background-color 0.14s ease, border-color 0.14s ease;

  &:hover {
    background: var(--surface-2);
    border-left-color: var(--accent-bright);
  }

  &.is-active {
    background: var(--accent);
    border-left-color: #ffffff;

    .preset-tile__title,
    .preset-tile__sub {
      color: #ffffff;
    }
  }

  &--urgent {
    border-left-color: #dc2626;

    &:hover {
      background: rgba(185, 28, 28, 0.28);
      border-left-color: #ef4444;
    }

    &.is-active {
      background: #b91c1c;
      border-left-color: #ffffff;
    }
  }
}

.preset-tile__title {
  font-size: 1rem;
  font-weight: 300;
  text-transform: lowercase;
  color: var(--text-primary);
}

.preset-tile__sub {
  font-size: 0.76rem;
  color: var(--text-secondary);
  text-transform: lowercase;
}

.composer-row {
  display: flex;
  align-items: flex-end;
  gap: 0.85rem;
  flex-wrap: wrap;

  .zune-input {
    flex: 1 1 240px;
  }
}

.ping-send-urgent {
  background: #b91c1c;
  border-color: #b91c1c;
  color: #ffffff;

  &:hover:not(:disabled) {
    background: #dc2626;
    border-color: #dc2626;
    color: #ffffff;
  }
}

// Canlı telsiz akışı
.feed-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.feed-row {
  padding: 0.85rem 0 0.85rem 0.85rem;
  border-bottom: 1px solid var(--hairline-soft);
  border-left: 3px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;

  &--urgent {
    border-left-color: #dc2626;
  }

  &--direct {
    border-left-color: var(--accent-bright);
  }

  &--mine {
    border-left-color: var(--accent);
  }
}

.feed-row__meta {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  flex-wrap: wrap;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.feed-row__from {
  color: var(--text-primary);
  font-weight: 400;
}

.feed-row__station {
  color: var(--text-secondary);
  text-transform: lowercase;
}

.feed-row__target {
  color: var(--accent-light);
  text-transform: lowercase;
}

.feed-row__time {
  margin-left: auto;
  font-size: 0.76rem;
  color: var(--text-secondary);
}

.feed-row__headline {
  display: flex;
  align-items: baseline;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.feed-row__preset {
  font-size: 1.08rem;
  font-weight: 300;
  text-transform: lowercase;
  color: var(--text-primary);
}

.feed-row__note {
  margin: 0.15rem 0 0;
  font-size: 0.9rem;
  color: var(--text-body);
  line-height: 1.4;
}

.feed-row__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.2rem;
  flex-wrap: wrap;
}

.feed-row__acks {
  font-size: 0.82rem;
}

// Zune Metro anahtar satırları (SettingsPivot ile aynı dil)
.zune-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;

  .toggle-item {
    flex: 1 1 auto;
  }
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.45rem 0;
  text-align: left;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  strong {
    display: block;
    font-size: 1.02rem;
    font-weight: 300;
    text-transform: lowercase;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
    margin-top: 0.1rem;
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
  transition: border-color 0.16s ease, background-color 0.16s ease;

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

.ping-ios-hint {
  margin-top: 0.35rem;
}
</style>
