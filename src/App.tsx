import { createSignal, onSettled } from "solid-js";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  store,
  setPage,
  loadConfig,
  fetchHistory,
  wireEvents,
  scanKits,
  type PageName,
} from "./store";
import ProductsView from "./views/ProductsView";
import ProductView from "./views/ProductView";
import HistoryView from "./views/HistoryView";
import ScriptsView from "./views/ScriptsView";
import SettingsView from "./views/SettingsView";

const win = getCurrentWindow();
const [maximized, setMaximized] = createSignal(false);

onSettled(() => {
  void (async () => {
    await loadConfig();
    await fetchHistory();
    await wireEvents();
    if (store.cfg.machine.qtRoot) await scanKits();
    setMaximized(await win.isMaximized());
    await win.onResized(async () => {
      setMaximized(await win.isMaximized());
    });
  })();
});

async function toggleMax() {
  await win.toggleMaximize();
  setMaximized(await win.isMaximized());
}

/** Sidebar switch must also leave the product detail, or "产品" looks dead there. */
function go(page: PageName) {
  setPage(page);
}

const workRoot = () => store.cfg.machine.workRoot || store.defaultWorkRoot || "工作目录未设置";
const iscc = () => (store.cfg.machine.isccExe ? "已设置" : "未设置");

const NAV: { page: PageName; label: string }[] = [
  { page: "products", label: "产品" },
  { page: "history", label: "发版记录" },
  { page: "scripts", label: "安装脚本" },
  { page: "settings", label: "设置" },
];

export default function App() {
  return (
    <div class="frame">
      <header class="strip" data-tauri-drag-region>
        <svg class="mark" viewBox="0 0 18 18" aria-hidden="true" data-tauri-drag-region>
          <rect x="0" y="0" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="6.6" y="0" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="13.2" y="0" width="4.8" height="4.8" rx="0.9" fill="#b9bec5" />
          <rect x="0" y="6.6" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="6.6" y="6.6" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="13.2" y="6.6" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="0" y="13.2" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="6.6" y="13.2" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
          <rect x="13.2" y="13.2" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a" />
        </svg>
        <span class="brand" data-tauri-drag-region>
          QDeploy
        </span>
        <div class="wincontrols">
          <button class="winbtn" title="最小化" onClick={() => void win.minimize()}>
            <svg viewBox="0 0 16 16">
              <path d="M4 8.5h8" stroke="currentColor" stroke-width="1.2" />
            </svg>
          </button>
          <button class="winbtn" title={maximized() ? "还原" : "最大化"} onClick={toggleMax}>
            {maximized() ? (
              <svg viewBox="0 0 16 16">
                <rect
                  x="3.6"
                  y="5.6"
                  width="6.8"
                  height="6.8"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.2"
                />
                <path d="M5.6 3.6h6.8v6.8" fill="none" stroke="currentColor" stroke-width="1.2" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16">
                <rect
                  x="4.6"
                  y="4.6"
                  width="6.8"
                  height="6.8"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.2"
                />
              </svg>
            )}
          </button>
          <button class="winbtn close" title="关闭" onClick={() => void win.close()}>
            <svg viewBox="0 0 16 16">
              <path
                d="M4.8 4.8l6.4 6.4M11.2 4.8l-6.4 6.4"
                stroke="currentColor"
                stroke-width="1.2"
              />
            </svg>
          </button>
        </div>
      </header>

      <nav class="side" aria-label="主导航">
        <div class="scope">
          <div class="scope-label">本机</div>
          <div class="scope-path" title={workRoot()}>
            {workRoot()}
          </div>
          <div class="scope-meta">
            {store.kits.length} 个套件 · ISCC {iscc()}
          </div>
        </div>
        <div class="nav">
          {NAV.map((item) => (
            <button
              class={["navitem", { on: store.page === item.page }]}
              aria-current={store.page === item.page ? "page" : undefined}
              onClick={() => go(item.page)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div class="side-foot">
          模板 <span class="mono">common_setup.iss</span>
        </div>
      </nav>

      <main class="canvas">
        {store.page === "products" ? store.detail ? <ProductView /> : <ProductsView /> : null}
        {store.page === "history" ? <HistoryView /> : null}
        {store.page === "scripts" ? <ScriptsView /> : null}
        {store.page === "settings" ? <SettingsView /> : null}
      </main>
    </div>
  );
}
