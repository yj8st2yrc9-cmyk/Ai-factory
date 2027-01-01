// UI-only state: what the person is looking at and their accessibility/perf
// preferences. Market data itself lives in the adapter (contract/adapter.ts) —
// this store never holds a snapshot, only the UI's reaction to one.

export type ConsoleSection = "empire" | "mercato" | "bot" | "portafoglio" | "rischio" | "journal" | "impostazioni";
export type CameraMode = "isometric" | "detail";

export interface UiState {
  section: ConsoleSection;
  cameraMode: CameraMode;
  selectedSymbol: string | null;
  selectedBotId: string | null;
  animationsPaused: boolean;
  reducedMode: boolean; // "modalità ridotta" — fewer particles/effects, spec §2
  sectorFilter: string | null;
  tickerSearch: string;
}

type Listener = (s: UiState) => void;

const initialState: UiState = {
  section: "empire",
  cameraMode: "isometric",
  selectedSymbol: null,
  selectedBotId: null,
  animationsPaused: false,
  reducedMode: false,
  sectorFilter: null,
  tickerSearch: "",
};

export class UiStore {
  private state: UiState = { ...initialState };
  private listeners = new Set<Listener>();

  getState(): UiState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private set(patch: Partial<UiState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  setSection(section: ConsoleSection): void {
    this.set({ section });
  }

  selectBuilding(symbol: string | null): void {
    this.set({ selectedSymbol: symbol, cameraMode: symbol ? "detail" : "isometric" });
  }

  selectBot(botId: string | null): void {
    this.set({ selectedBotId: botId });
  }

  resetCamera(): void {
    this.set({ cameraMode: "isometric", selectedSymbol: null });
  }

  toggleAnimationsPaused(): void {
    this.set({ animationsPaused: !this.state.animationsPaused });
  }

  toggleReducedMode(): void {
    this.set({ reducedMode: !this.state.reducedMode });
  }

  setSectorFilter(sector: string | null): void {
    this.set({ sectorFilter: sector });
  }

  setTickerSearch(query: string): void {
    this.set({ tickerSearch: query });
  }
}
