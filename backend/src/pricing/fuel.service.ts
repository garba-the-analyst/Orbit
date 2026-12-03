import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { config } from '../config/config';
import { AppSetting } from './app-setting.entity';

export interface FuelPrice {
  /** Petrol (PMS), naira per litre. */
  price: number;
  /** The price the vehicle tariffs were calibrated at. */
  refPrice: number;
  /** Where the current number came from. */
  source: 'default' | 'auto' | 'manual';
  /** When it was last set, ISO. Null for the built-in default. */
  updatedAt: string | null;
  /** When true the price is refreshed automatically; a manual override turns this off until it is switched back on. */
  auto: boolean;
  lastCheckAt: string | null;
  lastCheckError: string | null;
}

const KEY = 'fuel';
/** A price outside this range is a scraping mistake, not petrol. */
const SANE = { min: 300, max: 5000 };

/**
 * The live petrol price. Fares depend on it (see common/fare.ts), so it is kept fresh without anyone touching it:
 * every FUEL_REFRESH_HOURS the service asks the configured sources for the current Nigerian pump price and stores
 * it. If a source is down it keeps the last good price and tries the next one. An admin can pin a price by hand
 * (source "manual"), which pauses the automatic refresh until they switch it back on.
 */
@Injectable()
export class FuelService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('Fuel');
  private state: FuelPrice = {
    price: config.fuel.defaultPrice, refPrice: config.fuel.referencePrice, source: 'default',
    updatedAt: null, auto: config.fuel.autoUpdate, lastCheckAt: null, lastCheckError: null,
  };
  private timer?: NodeJS.Timeout;

  constructor(@InjectRepository(AppSetting) private readonly settings: Repository<AppSetting>) {}

  async onApplicationBootstrap() {
    const row = await this.settings.findOne({ where: { key: KEY } });
    if (row) {
      try { this.state = { ...this.state, ...JSON.parse(row.value), refPrice: config.fuel.referencePrice }; } catch { /* keep default */ }
    }
    if (config.isTest || config.fuel.refreshHours <= 0) return;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), config.fuel.refreshHours * 3_600_000);
    this.timer.unref();
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  current(): FuelPrice { return { ...this.state }; }

  private async save() {
    await this.settings.save(this.settings.create({ key: KEY, value: JSON.stringify(this.state) }));
  }

  /** Admin: pin a price by hand and/or switch automatic updates on or off. */
  async set(input: { price?: number; auto?: boolean }): Promise<FuelPrice> {
    if (input.price !== undefined) {
      this.state = { ...this.state, price: Math.round(input.price), source: 'manual', updatedAt: new Date().toISOString(), auto: false };
    }
    if (input.auto !== undefined) this.state = { ...this.state, auto: input.auto };
    await this.save();
    if (input.auto) await this.refresh();
    return this.current();
  }

  /** Reads the price from the first source that answers with a believable number. Returns the new state. */
  async refresh(force = false): Promise<FuelPrice> {
    if (!force && !this.state.auto) return this.current();
    const errors: string[] = [];
    for (const src of config.fuel.sources) {
      try {
        const price = await this.read(src);
        if (!(price >= SANE.min && price <= SANE.max)) throw new Error(`implausible price ${price}`);
        this.state = { ...this.state, price: Math.round(price), source: 'auto', updatedAt: new Date().toISOString(), lastCheckAt: new Date().toISOString(), lastCheckError: null };
        await this.save();
        this.log.log(`Petrol price updated to ${this.state.price}/L from ${new URL(src).host}`);
        return this.current();
      } catch (e) {
        errors.push(`${new URL(src).host}: ${(e as Error).message}`);
      }
    }
    this.state = { ...this.state, lastCheckAt: new Date().toISOString(), lastCheckError: errors.join('; ') || 'no sources configured' };
    await this.save().catch(() => undefined);
    this.log.warn(`Could not refresh the petrol price (${this.state.lastCheckError}). Keeping ${this.state.price}/L.`);
    return this.current();
  }

  /** Fetches one source. JSON sources return {price} (or {data:{price}}); anything else is read as a web page. */
  private async read(url: string): Promise<number> {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0 ORBIT-fuel-sync' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    try {
      const j = JSON.parse(text) as { price?: number; data?: { price?: number } };
      const n = Number(j.price ?? j.data?.price);
      if (Number.isFinite(n)) return n;
    } catch { /* not JSON: read it as a page */ }
    // Page: look for a naira price per litre, e.g. "NGN 1,031" or "₦1,031.50 per litre".
    const m = text.match(/(?:NGN|₦|N)\s?([0-9]{3,4}(?:,[0-9]{3})?(?:\.[0-9]+)?)\s*(?:\/\s*(?:L|litre|liter)|per\s*(?:litre|liter))?/i)
      ?? text.match(/([0-9]{3,4}(?:\.[0-9]+)?)\s*(?:NGN|Naira)/i);
    if (!m) throw new Error('no price found on the page');
    return Number(m[1].replace(/,/g, ''));
  }
}
