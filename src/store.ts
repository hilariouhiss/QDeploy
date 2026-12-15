import { createStore, flush } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  STAGE_NAMES,
  type Config,
  type Kit,
  type LogEvent,
  type ProductConfig,
  type ProductRunEvent,
  type RunRecord,
  type StageRun,
  type Stages,
} from "./types";

export interface Live {
  status: string;
  stage: number;
}

export type PageName = "products" | "history" | "scripts" | "settings";

export interface AppState {
  cfg: Config;
  /** 工作目录留空时后端解析的默认位置，仅用于 placeholder/侧栏显示 */
  defaultWorkRoot: string;
  history: RunRecord[];
  kits: Kit[];
  page: PageName;
  /** 脚本页记住上次选中的产品；空串表示内置模板 */
  scriptApp: string;
  detail: boolean;
  current: number;
  checked: Record<string, boolean>;
  live: Record<string, Live>;
  logs: Record<string, string[]>;
  running: boolean;
  message: string;
}

const [state, setState] = createStore<AppState>({
  cfg: {
    schemaVersion: 1,
    machine: { qtRoot: "", isccExe: "", workRoot: "" },
    products: [],
  },
  defaultWorkRoot: "",
  history: [],
  kits: [],
  page: "products",
  scriptApp: "",
  detail: false,
  current: -1,
  checked: {},
  live: {},
  logs: {},
  running: false,
  message: "",
});

/** 只读视图：组件直接读它，Solid 的细粒度依赖会自己接上。 */
export const store = state;

/**
 * 唯一写入口。Solid 2 去掉了按键路径的 store setter，只剩 draft 形式，
 * 所有写入都走这里，免得各视图各写一套。
 *
 * Solid 2 的写入默认是排队的：setState 之后立刻读 store 还是旧值，要等一次 flush。
 * 从 Vue 迁过来的代码到处是「写完马上读」（比如改完路径立刻重新探测），所以这里
 * 每次写完立刻 flush，把 store 变回同步语义，省得每个调用点自己记着。
 */
export function update(fn: (draft: AppState) => void) {
  setState((draft) => {
    fn(draft);
  });
  flush();
}

export function setPage(page: PageName) {
  update((d) => {
    d.page = page;
    d.detail = false;
  });
}

/** 只切换详情/列表，不动当前页。 */
export function setDetail(detail: boolean) {
  update((d) => {
    d.detail = detail;
  });
}

/** 脚本页记住选中的产品，页内切换时用。 */
export function setScriptApp(name: string) {
  update((d) => {
    d.scriptApp = name;
  });
}

export function setMessage(message: string) {
  update((d) => {
    d.message = message;
  });
}

export function currentProduct(): ProductConfig | null {
  return store.cfg.products[store.current] ?? null;
}

/** 打开安装脚本页；传了产品名就定位到它。 */
export function openScripts(appName?: string) {
  update((d) => {
    if (appName) d.scriptApp = appName;
    d.detail = false;
    d.page = "scripts";
  });
}

export function openProduct(index: number) {
  update((d) => {
    d.current = index;
    d.detail = true;
  });
}

/** 从发版记录直接跳到某个产品的详情。 */
export function gotoProduct(index: number) {
  update((d) => {
    d.current = index;
    d.detail = true;
    d.page = "products";
  });
}

export async function loadConfig() {
  const cfg = await invoke<Config>("load_config");
  const defaultWorkRoot = await invoke<string>("default_work_root");
  const warning = await invoke<string | null>("take_load_warning");
  update((d) => {
    d.cfg = cfg;
    d.defaultWorkRoot = defaultWorkRoot;
    if (warning) d.message = warning;
  });
}

export async function fetchHistory() {
  const history = await invoke<RunRecord[]>("load_history");
  update((d) => {
    d.history = history;
  });
}

export async function saveConfig(): Promise<boolean> {
  try {
    await invoke("save_config", { cfg: store.cfg });
  } catch (e) {
    setMessage("保存失败：" + String(e));
    return false;
  }
  // 改名时后端把历史记录迁到了新名字，界面要重新读一次才对得上。
  await fetchHistory().catch(() => {});
  setMessage("已保存");
  return true;
}

/** 复制文本；个别 WebView 不给 Clipboard API，退回临时 textarea。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export async function scanKits() {
  const kits = await invoke<Kit[]>("scan_kits", { qtRoot: store.cfg.machine.qtRoot });
  update((d) => {
    d.kits = kits;
  });
}

/* ---------- 产品字段写入 ---------- */

export function patchProduct(index: number, patch: Partial<ProductConfig>) {
  update((d) => {
    const p = d.cfg.products[index];
    if (p) Object.assign(p, patch);
  });
}

export function patchMachine(patch: Partial<Config["machine"]>) {
  update((d) => {
    Object.assign(d.cfg.machine, patch);
  });
}

export function addProduct(product: ProductConfig): number {
  const index = store.cfg.products.length;
  update((d) => {
    d.cfg.products.push(product);
    d.current = index;
    d.detail = true;
  });
  return index;
}

export function addInclude(index: number, entries: { source: string; target: string }[]) {
  update((d) => {
    d.cfg.products[index]?.include.push(...entries);
  });
}

export function setInclude(
  index: number,
  at: number,
  patch: Partial<{ source: string; target: string }>,
) {
  update((d) => {
    const row = d.cfg.products[index]?.include[at];
    if (row) Object.assign(row, patch);
  });
}

export function removeInclude(index: number, at: number) {
  update((d) => {
    d.cfg.products[index]?.include.splice(at, 1);
  });
}

export function addExclude(index: number) {
  update((d) => {
    d.cfg.products[index]?.exclude.push("");
  });
}

export function setExclude(index: number, at: number, value: string) {
  update((d) => {
    const list = d.cfg.products[index]?.exclude;
    if (list && at < list.length) list[at] = value;
  });
}

export function removeExclude(index: number, at: number) {
  update((d) => {
    d.cfg.products[index]?.exclude.splice(at, 1);
  });
}

export function toggleChecked(name: string) {
  update((d) => {
    d.checked[name] = !d.checked[name];
  });
}

/* ---------- 运行历史与日志 ---------- */

/** history.json is appended oldest-first, so the newest run is the last match. */
export function lastRun(appName: string): RunRecord | null {
  for (let i = store.history.length - 1; i >= 0; i--) {
    if (store.history[i].appName === appName) return store.history[i];
  }
  return null;
}

/** Nine states for the ledger: none / done / now / fail. */
export function ledger(appName: string): StageRun[] {
  const live = store.live[appName];
  if (live && live.status === "running" && live.stage >= 0) {
    return STAGE_NAMES.map((name, i) => ({
      name,
      ms: 0,
      state: i < live.stage ? "done" : i === live.stage ? "now" : "none",
    }));
  }
  const rec = lastRun(appName);
  if (rec && rec.stages && rec.stages.length === STAGE_NAMES.length) return rec.stages;
  return STAGE_NAMES.map((name) => ({ name, ms: 0, state: "none" }));
}

export function ledgerLabel(appName: string): string {
  const live = store.live[appName];
  if (live && live.status === "running") return "运行中";
  const rec = lastRun(appName);
  if (!rec) return "从未发版";
  return rec.stagingKept ? "暂存保留" : "";
}

export function pad(n: number) {
  return n < 10 ? "0" + n : String(n);
}

export function formatWhen(unix: number): string {
  if (!unix) return "—";
  const d = new Date(unix * 1000);
  const now = new Date();
  const hm = pad(d.getHours()) + ":" + pad(d.getMinutes());
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (dd === day) return "今天 " + hm;
  if (dd === day - 86400000) return "昨天 " + hm;
  return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + hm;
}

export function formatMs(ms: number): string {
  if (!ms) return "";
  return ms >= 1000 ? (ms / 1000).toFixed(1) + " s" : ms + " ms";
}

export function checkedNames(): string[] {
  return store.cfg.products.filter((p) => store.checked[p.appName]).map((p) => p.appName);
}

export async function startRun(stage: Stages, names?: string[]) {
  const target = names && names.length ? names : checkedNames();
  if (target.length === 0) {
    setMessage("先勾选要跑的产品");
    return;
  }
  if (!(await saveConfig())) return;
  update((d) => {
    for (const n of target) d.logs[n] = [];
    d.running = true;
    d.message = "";
  });
  try {
    await invoke("start_run", { appNames: target, stage });
  } catch (e) {
    const running = await invoke<boolean>("is_running").catch(() => false);
    update((d) => {
      d.running = running;
      d.message = String(e);
    });
  }
}

/** 在资源管理器里打开目录；给安装包文件就打开它所在的那层。 */
export async function openDir(path: string) {
  if (!path.trim()) {
    setMessage("还没设置路径");
    return;
  }
  try {
    await invoke("open_dir", { path });
  } catch (e) {
    setMessage(String(e));
  }
}

/** 把安装包文件放进剪贴板，可直接粘贴到聊天窗口或资源管理器。 */
export async function copyInstaller(path: string): Promise<boolean> {
  try {
    await invoke("copy_installer", { path });
    return true;
  } catch (e) {
    setMessage(String(e));
    return false;
  }
}

export async function cancelRun() {
  await invoke("cancel_run");
  setMessage("已请求停止：当前产品结束后不再继续");
}

export async function clearStaging() {
  const names = store.cfg.products.map((p) => p.appName);
  const msgs = await invoke<string[]>("clear_staging", { appNames: names });
  setMessage(msgs.join("；"));
}

export async function wireEvents() {
  await listen<ProductRunEvent>("run://product", async (e) => {
    const p = e.payload;
    update((d) => {
      const prev = d.live[p.appName];
      d.live[p.appName] = {
        status: p.status,
        stage: p.stage >= 0 ? p.stage : p.status === "running" ? -1 : prev ? prev.stage : -1,
      };
    });
    if (p.status !== "running") await fetchHistory();
  });
  await listen<LogEvent>("run://log", (e) => {
    const p = e.payload;
    update((d) => {
      const lines = d.logs[p.appName];
      if (lines) lines.push(p.line);
      else d.logs[p.appName] = [p.line];
    });
  });
  await listen<{ ok: number; failed: number; cancelled: number }>("run://done", (e) => {
    const { ok, failed, cancelled } = e.payload;
    update((d) => {
      d.running = false;
      for (const [name, live] of Object.entries(d.live)) {
        if (live.status === "running") d.live[name] = { status: "failed", stage: live.stage };
      }
      d.message = cancelled
        ? `已停止：成功 ${ok}，失败 ${failed}，未运行 ${cancelled}`
        : `完成：成功 ${ok}，失败 ${failed}`;
    });
  });
}
