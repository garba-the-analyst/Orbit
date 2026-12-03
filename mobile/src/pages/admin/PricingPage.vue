<script setup lang="ts">
import { IonContent, IonPage, IonToggle, onIonViewWillEnter } from '@ionic/vue';
import { ref } from 'vue';
import { api } from '../../api/endpoints';
import type { FuelPrice } from '../../api/types';
import Skeleton from '../../components/Skeleton.vue';
import { money, when } from '../../lib/format';
import { errorMessage, showError, toast } from '../../lib/ui';

const fuel = ref<FuelPrice | null>(null);
const price = ref('');
const loading = ref(true);
const busy = ref(false);
const error = ref('');

async function load() {
  try {
    fuel.value = await api.admin.pricing();
    price.value = String(fuel.value.price);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onIonViewWillEnter(load);

async function run(fn: () => Promise<FuelPrice>, ok: string) {
  busy.value = true;
  try {
    fuel.value = await fn();
    price.value = String(fuel.value.price);
    toast(ok);
  } catch (e) {
    showError(e);
  } finally {
    busy.value = false;
  }
}
const pin = () => run(() => api.admin.setPricing({ price: Number(price.value) }), 'Petrol price saved. Automatic updates are off.');
const refresh = () => run(() => api.admin.refreshPricing(), 'Checked for the latest price.');
const setAuto = (on: boolean) => run(() => api.admin.setPricing({ auto: on }), on ? 'Automatic updates are on.' : 'Automatic updates are off.');
const sourceLabel = (s: FuelPrice['source']) => (s === 'auto' ? 'Updated automatically' : s === 'manual' ? 'Set by an admin' : 'Built-in starting price');
</script>

<template>
  <ion-page>
    <ion-content :fullscreen="true">
      <main class="screen root">
        <h1 class="title">Fuel & fares</h1>
        <p class="lede">Trip and delivery fares follow the pump price of petrol. ORBIT checks it every few hours by itself. Pin a price here only if you want to override it.</p>
        <Skeleton v-if="loading" :lines="4" />
        <p v-else-if="error" class="notice bad">{{ error }}</p>
        <template v-else-if="fuel">
          <section class="card stack" style="--stack: 6px; margin-top: 20px">
            <span class="small muted">Petrol used in fares now</span>
            <strong class="big">{{ money(fuel.price, 'NGN') }} <small>per litre</small></strong>
            <span class="small muted">{{ sourceLabel(fuel.source) }}<template v-if="fuel.updatedAt"> · {{ when(fuel.updatedAt) }}</template></span>
            <span class="xsmall muted">Fares are tuned for {{ money(fuel.refPrice, 'NGN') }} per litre and move up or down from there.</span>
            <p v-if="fuel.lastCheckError" class="notice warn" style="margin-top: 8px">Last automatic check failed ({{ fuel.lastCheckError }}). The last good price is being used.</p>
          </section>
          <label class="row" style="margin-top: 18px; justify-content: space-between">
            <span><strong>Update automatically</strong><span class="small muted block">Fetch the latest price every few hours.</span></span>
            <ion-toggle :checked="fuel.auto" :disabled="busy" aria-label="Update the petrol price automatically" @ion-change="setAuto($event.detail.checked)" />
          </label>
          <button type="button" class="btn ghost" style="margin-top: 12px" :disabled="busy" @click="refresh">Check for the latest price now</button>
          <form class="stack" style="--stack: 12px; margin-top: 20px" novalidate @submit.prevent="pin">
            <label class="field"><span class="label">Set the price by hand (naira per litre)</span><input v-model="price" class="input" inputmode="numeric" placeholder="e.g. 1000" /></label>
            <button type="submit" class="btn" :disabled="busy || !(Number(price) >= 300)">Save this price</button>
          </form>
        </template>
      </main>
    </ion-content>
  </ion-page>
</template>

<style scoped>
.big {
  font-family: var(--font-display);
  font-size: 1.8rem;
}
.big small {
  font-size: 0.9rem;
  font-weight: 400;
}
.block {
  display: block;
}
</style>
