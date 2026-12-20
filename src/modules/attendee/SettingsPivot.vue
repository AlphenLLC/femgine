<script setup>
import { useUiStore } from '@/stores/uiStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useSessionStore } from '@/stores/sessionStore'

const PALETTES = [
  { key: 'medab', label: 'medab mavisi', desc: 'Varsayılan Zune siyah ve MedAB mavisi görünümü.', swatch: '#1d6fe8' },
  { key: 'cyan', label: 'buzul', desc: 'Daha açık ve serin mavi vurgular kullanır.', swatch: '#38bdf8' },
  { key: 'contrast', label: 'yüksek kontrast', desc: 'Aydınlık salonlarda okunabilirliği artırır.', swatch: '#bae6fd' }
]

const ui = useUiStore()
const queue = useOfflineQueueStore()
const session = useSessionStore()

async function handleSyncNow() {
  if (!queue.isOnline) {
    ui.showToast('internet bağlantısı yok, bağlantı gelince otomatik gönderilecek', 'warn')
    return
  }
  const res = await queue.syncQueue()
  if (res.synced > 0) {
    ui.showToast(`${res.synced} işlem senkronize edildi`, 'success')
  } else if (res.failed > 0) {
    ui.showToast(`${res.failed} işlem gönderilemedi, kuyrukta bekliyor`, 'warn')
  } else {
    ui.showToast('gönderilecek bekleyen işlem yok', 'info')
  }
}

function handleClearQueue() {
  queue.clearQueue()
  ui.showToast('çevrimdışı kuyruk temizlendi', 'info')
}

function handleResetBadge() {
  session.clearAttendeeSession()
  ui.showToast('yaka kartı bağlantısı sıfırlandı', 'info')
}
</script>

<template>
  <section class="settings-pivot">
    <!-- Görünüm -->
    <div class="settings-group">
      <h3 class="zune-subhead">görünüm ve palet</h3>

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
            <strong>paralaks başlık</strong>
            <small>Üstteki büyük Zune başlığını ve kayma efektini gösterir.</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.showWatermark }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button type="button" class="toggle-item" @click="ui.toggleGlow()">
          <span>
            <strong>dokunma ışığı</strong>
            <small>Ekrana dokunduğunuz noktaya doğru yumuşak mavi ışık kayar.</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.enableGlow }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button type="button" class="toggle-item" @click="ui.toggleAnimations()">
          <span>
            <strong>geçiş animasyonları</strong>
            <small>Sekme kaymaları ve menü dönüşlerini açar. Kapattığınızda ekranlar anında açılır.</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.enableAnimations }">
            <span class="zune-switch__thumb" />
          </span>
        </button>
      </div>
    </div>

    <div class="zune-rule" />

    <!-- Çevrimdışı Kuyruk -->
    <div class="settings-group">
      <div class="group-head">
        <div>
          <h3 class="zune-subhead">çevrimdışı kuyruk</h3>
          <p class="group-desc zune-num">
            durum:
            <span :class="queue.isOnline ? 'zune-tag--ok' : 'zune-tag--warn'">
              {{ queue.isOnline ? 'çevrimiçi' : 'çevrimdışı' }}
            </span>
            · bekleyen: {{ queue.pendingCount }}
          </p>
        </div>

        <button
          type="button"
          class="zune-action"
          :disabled="queue.isSyncing || queue.pendingCount === 0"
          @click="handleSyncNow"
        >
          {{ queue.isSyncing ? 'gönderiliyor...' : 'şimdi eşitle' }}
        </button>
      </div>

      <div v-if="queue.items.length === 0" class="zune-empty">
        <strong>bekleyen işlem yok</strong>
        İnternet kesildiğinde gönderdiğiniz oylar, sorular ve bildirimler burada saklanır; bağlantı gelince kendiliğinden iletilir.
      </div>

      <div v-else class="queue-list">
        <div v-for="item in queue.items" :key="item.id" class="queue-row">
          <div>
            <div class="queue-row__label">{{ item.label }}</div>
            <div class="zune-label">{{ item.lastError || 'bağlantı bekleniyor' }}</div>
          </div>
          <button
            type="button"
            class="zune-action zune-action--muted"
            @click="queue.removeItem(item.id)"
          >
            sil
          </button>
        </div>

        <div class="queue-clear">
          <button type="button" class="zune-action zune-action--danger" @click="handleClearQueue">
            tüm kuyruğu temizle
          </button>
        </div>
      </div>
    </div>

    <div class="zune-rule" />

    <!-- Cihaz Oturumu -->
    <div class="settings-group">
      <h3 class="zune-subhead">cihaz oturumu</h3>
      <p class="group-desc zune-num">
        aktif katılımcı kodu: {{ session.attendeeToken || 'bağlı değil' }}
      </p>
      <div>
        <button type="button" class="zune-action zune-action--muted" @click="handleResetBadge">
          yaka kartı bağlantısını kaldır
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.settings-pivot {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.settings-group {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.palette-list {
  display: flex;
  flex-direction: column;
}

.palette-row {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.65rem 0;
  text-align: left;
  border-bottom: 1px solid var(--hairline-soft);

  strong {
    display: block;
    font-size: 1.06rem;
    font-weight: 300;
    color: var(--text-body);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }

  &.is-active strong {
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
  transition: width 0.16s ease;
}

.toggle-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.65rem 0;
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

// Metro / Zune düz 0px anahtar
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

.group-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.group-desc {
  margin: 0.25rem 0 0;
  font-size: 0.88rem;
  color: var(--text-body);
}

.queue-list {
  display: flex;
  flex-direction: column;
}

.queue-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  padding: 0.7rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.queue-row__label {
  font-size: 0.94rem;
  color: var(--text-primary);
}

.queue-clear {
  margin-top: 0.65rem;
}
</style>
