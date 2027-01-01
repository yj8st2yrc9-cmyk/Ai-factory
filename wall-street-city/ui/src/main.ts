import "./style.css";
import { MarketCityAdapter, type AdapterState } from "./contract/adapter";
import { UiStore } from "./state/store";
import { detectWebglSupport } from "./utils/webgl-detect";
import { renderAccessibleValues } from "./ui/accessible-values";
import { renderLegend, renderSettingsPanel, renderSideMenu, renderTopBar } from "./ui/console";
import { renderPanels, type PanelCallbacks } from "./ui/panels";
import { renderFallback2d } from "./ui/fallback-2d";

const app = document.getElementById("app")!;
const topBarEl = document.getElementById("top-bar")!;
const sideMenuEl = document.getElementById("side-menu")!;
const sceneMountEl = document.getElementById("scene-mount")!;
const accessibleValuesEl = document.getElementById("accessible-values")!;
const fallback2dEl = document.getElementById("fallback-2d")!;
const panelRootEl = document.getElementById("panel-root")!;
const legendEl = document.getElementById("legend")!;
const toastRootEl = document.getElementById("toast-root")!;

const uiStore = new UiStore();
const adapter = new MarketCityAdapter({ mode: "demo", demoVariant: "positive" });
// Set only when bootstrap3d() has actually created the 3D scene (never, in 2D-fallback mode).
let cashflowRef: { reset: () => void } | null = null;

let lastToastKey = "";
function showToastForStatus(state: AdapterState): void {
  const key = `${state.status}:${state.errors.join("|")}`;
  if (key === lastToastKey || state.status === "ok" || state.status === "loading") {
    if (state.status === "ok") lastToastKey = "";
    return;
  }
  lastToastKey = key;
  const messages: Record<string, string> = {
    offline: "Rete assente: ultimo snapshot valido mantenuto a schermo.",
    session_closed: "Sessione scaduta: ricollega la fonte dati.",
    invalid: "Lo snapshot ricevuto non rispetta il contratto market-city.v1 — ignorato.",
    error: "Errore nel recupero dei dati.",
  };
  const text = messages[state.status];
  if (!text) return;
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = text;
  toastRootEl.appendChild(toast);
  setTimeout(() => toast.remove(), 6000);
}

function renderConsoleChrome(adapterState: AdapterState): void {
  renderTopBar(topBarEl, adapterState.snapshot, adapterState.status);
  renderSideMenu(sideMenuEl, uiStore.getState(), (section) => uiStore.setSection(section));
  renderLegend(legendEl);
  renderAccessibleValues(accessibleValuesEl, adapterState.snapshot);

  const panelCallbacks: PanelCallbacks = {
    onCloseSelection: () => {
      uiStore.selectBuilding(null);
      uiStore.selectBot(null);
    },
    onSelectSector: (sector) => uiStore.setSectorFilter(sector),
    onSearchChange: (q) => uiStore.setTickerSearch(q),
    onSelectBot: (botId) => uiStore.selectBot(botId),
  };
  renderPanels(panelRootEl, uiStore.getState(), adapterState, panelCallbacks);

  if (uiStore.getState().section === "impostazioni") {
    renderSettingsPanel(panelRootEl, uiStore.getState(), {
      onTogglePause: () => uiStore.toggleAnimationsPaused(),
      onToggleReduced: () => uiStore.toggleReducedMode(),
      onResetCamera: () => uiStore.resetCamera(),
      onDemoVariantChange: (variant) => {
        // Reset cashflow's "already animated" memory first: flow ids are deterministic
        // per (variant, tick), so without this a scenario switch could be mistaken for
        // a replay of already-seen ids and silently animate nothing.
        cashflowRef?.reset();
        adapter.setDemoVariant(variant);
      },
    });
  }
}

window.addEventListener("mehy:select-building", ((e: CustomEvent<string>) => {
  uiStore.selectBuilding(e.detail);
}) as EventListener);

async function bootstrap3d(): Promise<void> {
  const { CityScene } = await import("./scene/city-scene");
  const { MehyTower } = await import("./scene/mehy-tower");
  const { SectorDistrict } = await import("./scene/sector-district");
  const { CashflowSystem } = await import("./scene/cashflow");
  const { TradingFloor } = await import("./scene/trading-floor");
  const THREE = await import("three");

  const cityScene = new CityScene(sceneMountEl);
  const tower = new MehyTower(cityScene.scene);
  const district = new SectorDistrict(cityScene.scene);
  const tradingFloor = new TradingFloor(cityScene.scene, () => uiStore.getState().animationsPaused);
  const cashflow = new CashflowSystem(
    cityScene.scene,
    (symbol) => {
      const placement = district.getPlacement(symbol);
      return placement ? new THREE.Vector3(placement.x, placement.height, placement.z) : null;
    },
    () => uiStore.getState().animationsPaused,
    () => uiStore.getState().reducedMode,
  );

  cityScene.register(tower);
  cityScene.register(district);
  cityScene.register(tradingFloor);
  cityScene.register(cashflow);
  cityScene.start();

  cashflowRef = cashflow;

  // Tap-to-select: a single pointerdown raycast against buildings and trading-floor stations.
  sceneMountEl.addEventListener("pointerdown", (ev) => {
    const rect = sceneMountEl.getBoundingClientRect();
    const ndcX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

    const buildingHits = cityScene.pick(ndcX, ndcY, district.getPickTargets());
    if (buildingHits.length > 0 && buildingHits[0].instanceId !== undefined) {
      const position = district.resolveInstanceId(buildingHits[0].instanceId);
      if (position) {
        uiStore.selectBuilding(position.symbol);
        return;
      }
    }

    const floorHits = cityScene.pick(ndcX, ndcY, tradingFloor.getPickTargets());
    if (floorHits.length > 0) {
      const role = tradingFloor.resolveRoleFromObject(floorHits[0].object);
      if (role) {
        uiStore.selectBot(role);
        return;
      }
    }
  });

  uiStore.subscribe((state) => {
    if (state.cameraMode === "detail" && state.selectedSymbol) {
      const placement = district.getPlacement(state.selectedSymbol);
      if (placement) {
        cityScene.cameraController.focusOn(new THREE.Vector3(placement.x, placement.height / 2, placement.z));
      }
    }
  });

  const unsubscribeReset = (() => {
    let prevSelected: string | null = null;
    return uiStore.subscribe((state) => {
      if (prevSelected !== null && state.selectedSymbol === null && state.selectedBotId === null) {
        cityScene.cameraController.resetView();
      }
      prevSelected = state.selectedSymbol;
    });
  })();
  void unsubscribeReset;

  adapter.subscribe((state) => {
    if (!state.snapshot) return;
    tower.setPortfolio(state.snapshot.portfolio.equity, state.snapshot.portfolio.initialEquity);
    district.setPositions(state.snapshot.positions);
    tradingFloor.setBots(state.snapshot.bots);
    cashflow.ingestFlows(state.snapshot.flows);
  });
}

function bootstrap(): void {
  const support = detectWebglSupport();
  const usable3d = support !== "none";
  app.dataset.sceneState = usable3d ? "ready" : "fallback-2d";
  fallback2dEl.hidden = usable3d;
  sceneMountEl.hidden = !usable3d;

  adapter.subscribe((state) => {
    showToastForStatus(state);
    renderConsoleChrome(state);
    if (!usable3d) renderFallback2d(fallback2dEl, state);
  });
  uiStore.subscribe(() => renderConsoleChrome(adapter.getState()));

  adapter.start();
  if (usable3d) void bootstrap3d();
}

bootstrap();
