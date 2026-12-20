<script setup>
import { ref, computed } from 'vue'
import { useI18n } from '@/i18n'
import { useUiStore } from '@/stores/uiStore'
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
  sending: {
    type: Boolean,
    default: false
  },
  pushSupported: {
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
  }
})

const emit = defineEmits([
  'change-station',
  'toggle-sound',
  'test-sound',
  'toggle-push',
  'send-ping',
  'ack-ping',
  'clear-history'
])

const { t, dateLocale } = useI18n()
const ui = useUiStore()

const STATIONS = ['genel', 'kapi', 'salon', 'fuaye', 'yemekhane', 'sahne']

const PRESETS = [
  { key: 'door', urgency: 'normal' },
  { key: 'tech', urgency: 'normal' },
  { key: 'meal', urgency: 'normal' },
  { key: 'urgent', urgency: 'urgent' }
]

const selectedPreset = ref('door')
const selectedTargetId = ref('all')
const note = ref('')
const cooldownUntil = ref(0)

const activePresetObj = computed(
  () => PRESETS.find((p) => p.key === selectedPreset.value) || PRESETS[0]
)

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
    <!-- Üst satır: Görev noktam + ses kontrolü -->
    <div class="ping-top">
      <div class="ping-station-wrap">
        <div class="ping-section-head">
          <span class="zune-label">{{ t('ping.myStation') }}</span>
          <span class="ping-quota">{{ t('ping.quotaHint') }}</span>
        </div>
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

      <div class="ping-audio-controls">
        <button
          type="button"
          class="zune-action"
          :class="{ 'zune-action--muted': !soundEnabled }"
          @click="emit('toggle-sound')"
        >
          {{ soundEnabled ? t('ping.soundOn') : t('ping.soundOff') }}
        </button>
        <button
          type="button"
          class="zune-action zune-action--muted"
          @click="emit('test-sound')"
        >
          {{ t('ping.testSound') }}
        </button>
      </div>
    </div>

    <!-- Arka plan sistem bildirimi (Web Push) kontrol satırı -->
    <div class="ping-push-bar">
      <div class="ping-push-bar__copy">
        <span
          class="zune-tag"
          :class="
            pushSubscribed
              ? 'zune-tag--live'
              : pushPermission === 'denied'
                ? 'zune-tag--error'
                : ''
          "
        >
          <span v-if="pushSubscribed" class="zune-live-sq" />
          {{
            !pushSupported
              ? t('ping.pushUnsupported')
              : pushPermission === 'denied'
                ? t('ping.pushDenied')
                : pushSubscribed
                  ? t('ping.pushOn')
                  : t('ping.pushOff')
          }}
        </span>
        <span class="ping-push-bar__hint">
          {{ pushSubscribed ? t('ping.pushHintActive') : t('ping.pushHintOff') }}
        </span>
      </div>

      <button
        v-if="pushSupported && pushPermission !== 'denied'"
        type="button"
        class="zune-btn zune-btn--sm"
        :class="pushSubscribed ? '' : 'zune-btn--primary'"
        :disabled="pushBusy"
        @click="emit('toggle-push')"
      >
        {{
          pushBusy
            ? t('ping.pushBusy')
            : pushSubscribed
              ? t('ping.pushOn')
              : t('ping.pushOff')
        }}
      </button>
    </div>

    <AppleInstallPrompt mode="inline" staff-hint class="ping-ios-hint" />

    <div class="zune-rule" />

    <!-- Çevrimiçi görevliler (Presence) & Hedef seçimi -->
    <div class="ping-section">
      <div class="ping-section-head">
        <span class="zune-label">
          {{ t('ping.onlineTitle') }} · {{ onlineStaff.length }}
        </span>
        <span class="ping-target-summary">
          {{ t('ping.targetLabel') }}: <strong>{{ effectiveTargetLabel }}</strong>
        </span>
      </div>

      <div class="online-roster">
        <button
          type="button"
          class="roster-tile"
          :class="{ 'is-selected': effectiveTargetId === 'all' }"
          @click="selectedTargetId = 'all'"
        >
          <span class="zune-live-sq" />
          <span class="roster-tile__name">{{ t('ping.allStaff') }}</span>
          <span class="roster-tile__meta">{{ onlineStaff.length }}</span>
        </button>

        <button
          v-for="member in onlineStaff"
          :key="member.user_id"
          type="button"
          class="roster-tile"
          :class="{
            'is-selected': effectiveTargetId === member.user_id,
            'is-self': member.user_id === myUserId
          }"
          :disabled="member.user_id === myUserId"
          @click="selectTarget(member)"
        >
          <span class="zune-live-sq" />
          <span class="roster-tile__name">
            {{ member.name }}
            <span v-if="member.user_id === myUserId" class="roster-tile__self">
              ({{ t('ping.you') }})
            </span>
          </span>
          <span class="roster-tile__meta">{{ stationLabel(member.station) }}</span>
        </button>
      </div>
    </div>

    <div class="zune-rule" />

    <!-- Hızlı çağrı döşemeleri + tek satırlık not -->
    <form class="ping-composer" @submit.prevent="submitPing">
      <span class="zune-label">{{ t('ping.presetsTitle') }}</span>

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

    <div class="zune-rule" />

    <!-- Canlı telsiz akışı (geçici oturum belleği, 0 DB) -->
    <div class="ping-feed">
      <div class="ping-section-head">
        <span class="zune-label">{{ t('ping.feedTitle') }}</span>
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
  </section>
</template>

<style scoped lang="scss">
.staff-ping {
  display: flex;
  flex-direction: column;
}

.ping-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.ping-station-wrap {
  flex: 1 1 280px;
  min-width: 0;
}

.ping-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.55rem;
}

.ping-quota {
  font-size: 0.76rem;
  color: var(--text-secondary);
  text-transform: lowercase;
}

.ping-stations {
  gap: 1rem;
}

.ping-audio-controls {
  display: inline-flex;
  align-items: center;
  gap: 0.9rem;
}

.ping-push-bar {
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--hairline-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.ping-push-bar__copy {
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
  min-width: 0;
  flex: 1 1 220px;
}

.ping-push-bar__hint {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.ping-ios-hint {
  margin-top: 0.85rem;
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

.online-roster {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.roster-tile {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.42rem 0.75rem;
  background: transparent;
  border: 1px solid var(--hairline);
  border-radius: 0;
  color: var(--text-body);
  font-size: 0.86rem;
  transition: border-color 0.14s ease, background-color 0.14s ease, color 0.14s ease;

  &:hover:not(:disabled) {
    border-color: var(--accent-light);
    color: var(--text-primary);
  }

  &.is-selected {
    background: var(--accent);
    border-color: var(--accent);
    color: #ffffff;

    .zune-live-sq {
      background: #ffffff;
    }

    .roster-tile__meta {
      color: rgba(255, 255, 255, 0.85);
    }
  }

  &.is-self {
    opacity: 0.6;
    cursor: default;
  }
}

.roster-tile__name {
  font-weight: 400;
}

.roster-tile__self {
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.roster-tile__meta {
  font-size: 0.76rem;
  color: var(--text-secondary);
  text-transform: lowercase;
}

.ping-composer {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;

  @media (min-width: 640px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.preset-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 0.18rem;
  min-height: 70px;
  padding: 0.72rem 0.85rem;
  background: var(--surface-1);
  border: 1px solid var(--hairline);
  border-radius: 0;
  text-align: left;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;

  &:hover {
    border-color: var(--accent-light);
  }

  &.is-active {
    background: var(--accent);
    border-color: var(--accent);

    .preset-tile__title,
    .preset-tile__sub {
      color: #ffffff;
    }
  }

  &--urgent {
    border-color: rgba(220, 38, 38, 0.45);

    &:hover {
      border-color: #dc2626;
    }

    &.is-active {
      background: #b91c1c;
      border-color: #b91c1c;
    }
  }
}

.preset-tile__title {
  font-size: 0.96rem;
  font-weight: 400;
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

.feed-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.feed-row {
  padding: 0.9rem 0 0.9rem 0.85rem;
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
  font-size: 1.06rem;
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
</style>
