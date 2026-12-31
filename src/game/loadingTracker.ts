export type LoadAssetId = 'engine' | 'car' | 'city' | 'ruins' | 'trees' | 'shaders';

export interface LoadAssetStatus {
  id: LoadAssetId;
  label: string;
  shortLabel: string;
  loaded: number;
  total: number;
  done: boolean;
  failed: boolean;
}

export interface LoadingSnapshot {
  progressPct: number;
  stageLabel: string;
  downloadedMB: number;
  totalMB: number;
  allDone: boolean;
  hasError: boolean;
  assets: LoadAssetStatus[];
}

type Listener = (snapshot: LoadingSnapshot) => void;

const DEFAULT_ASSETS: Record<LoadAssetId, LoadAssetStatus> = {
  engine: {
    id: 'engine',
    label: 'Preparing World & Shaders',
    shortLabel: 'CORE',
    loaded: 0,
    total: 512 * 1024,
    done: false,
    failed: false,
  },
  car: {
    id: 'car',
    label: 'Streaming Aventador SVJ',
    shortLabel: 'CAR',
    loaded: 0,
    total: 2_866_000,
    done: false,
    failed: false,
  },
  city: {
    id: 'city',
    label: 'Streaming Cyberpunk City',
    shortLabel: 'CITY',
    loaded: 0,
    total: 8_598_000,
    done: false,
    failed: false,
  },
  ruins: {
    id: 'ruins',
    label: 'Streaming Ancient Ruins',
    shortLabel: 'RUINS',
    loaded: 0,
    total: 14_942_000,
    done: false,
    failed: false,
  },
  trees: {
    id: 'trees',
    label: 'Streaming Forest Foliage',
    shortLabel: 'TREES',
    loaded: 0,
    total: 9_594_000,
    done: false,
    failed: false,
  },
  shaders: {
    id: 'shaders',
    label: 'Compiling GPU Shaders',
    shortLabel: 'GPU',
    loaded: 0,
    total: 512 * 1024,
    done: false,
    failed: false,
  },
};

class LoadingTracker {
  private assets: Record<LoadAssetId, LoadAssetStatus> = this.cloneDefaults();
  private listeners = new Set<Listener>();
  private notifyTimer: number | null = null;
  private lastEmit = 0;

  private cloneDefaults(): Record<LoadAssetId, LoadAssetStatus> {
    return {
      engine: { ...DEFAULT_ASSETS.engine },
      car: { ...DEFAULT_ASSETS.car },
      city: { ...DEFAULT_ASSETS.city },
      ruins: { ...DEFAULT_ASSETS.ruins },
      trees: { ...DEFAULT_ASSETS.trees },
      shaders: { ...DEFAULT_ASSETS.shaders },
    };
  }

  reset() {
    this.assets = this.cloneDefaults();
    this.emitNow();
  }

  updateProgress(id: LoadAssetId, loaded: number, total?: number) {
    const item = this.assets[id];
    if (!item || item.done) return;
    if (total && total > 0) {
      item.total = Math.max(item.total, total);
    }
    item.loaded = Math.min(item.total, Math.max(item.loaded, loaded));
    this.scheduleEmit();
  }

  markDone(id: LoadAssetId, failed = false) {
    const item = this.assets[id];
    if (!item) return;
    item.loaded = item.total;
    item.done = true;
    item.failed = failed;
    this.emitNow();
  }

  getSnapshot(): LoadingSnapshot {
    const order: LoadAssetId[] = ['engine', 'car', 'city', 'ruins', 'trees', 'shaders'];
    const list = order.map((k) => ({ ...this.assets[k] }));
    let sumLoaded = 0;
    let sumTotal = 0;
    let allDone = true;
    let hasError = false;
    let activeLabel = 'Launching Multiverse GP';

    for (const a of list) {
      sumLoaded += a.loaded;
      sumTotal += a.total;
      if (!a.done) {
        allDone = false;
        if (activeLabel === 'Launching Multiverse GP') {
          activeLabel = a.label;
        }
      }
      if (a.failed) hasError = true;
    }

    const ratio = sumTotal > 0 ? Math.min(1, sumLoaded / sumTotal) : 1;
    const progressPct = allDone ? 100 : Math.min(99, Math.round(ratio * 100));

    return {
      progressPct,
      stageLabel: allDone ? 'Ready to Race' : activeLabel,
      downloadedMB: sumLoaded / (1024 * 1024),
      totalMB: sumTotal / (1024 * 1024),
      allDone,
      hasError,
      assets: list,
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private scheduleEmit() {
    const now = performance.now();
    if (now - this.lastEmit >= 45) {
      this.emitNow();
      return;
    }
    if (this.notifyTimer === null) {
      this.notifyTimer = window.setTimeout(() => {
        this.notifyTimer = null;
        this.emitNow();
      }, 45);
    }
  }

  private emitNow() {
    if (this.notifyTimer !== null) {
      window.clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
    }
    this.lastEmit = performance.now();
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }
}

export const loadingTracker = new LoadingTracker();
