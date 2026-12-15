import { For, Show, createMemo, createSignal } from "solid-js";
import { Tabs } from "@kobalte/core/tabs";
import { Checkbox } from "@kobalte/core/checkbox";
import {
  store,
  ledger,
  lastRun,
  formatWhen,
  formatMs,
  checkedNames,
  copyInstaller,
  startRun,
  cancelRun,
  addProduct,
  openProduct,
  setMessage,
  setPage,
  toggleChecked,
} from "../store";
import { emptyProduct } from "../types";
import Ledger from "../components/Ledger";

type Filter = "all" | "todo" | "bad";

export default function ProductsView() {
  const [filter, setFilter] = createSignal<Filter>("all");

  const bad = createMemo(
    () => store.cfg.products.filter((p) => lastRun(p.appName)?.ok === false).length,
  );
  const checked = createMemo(() => checkedNames().length);
  const never = createMemo(() => store.cfg.products.filter((p) => !lastRun(p.appName)).length);
  const okCount = createMemo(
    () => store.cfg.products.filter((p) => lastRun(p.appName)?.ok === true).length,
  );

  const rows = createMemo(() =>
    store.cfg.products.filter((p) => {
      const r = lastRun(p.appName);
      if (filter() === "todo") return !!store.checked[p.appName];
      if (filter() === "bad") return r ? !r.ok : false;
      return true;
    }),
  );

  /** The one thing to notice: which product failed, at which stage, when. */
  const finding = createMemo(() => {
    for (const p of store.cfg.products) {
      const r = lastRun(p.appName);
      if (r && !r.ok) {
        const stage = r.stages.find((s) => s.state === "fail");
        return { name: p.appName, stage: stage ? stage.name : "", when: formatWhen(r.at) };
      }
    }
    return null;
  });

  const lastAt = createMemo(() => {
    let at = 0;
    for (const p of store.cfg.products) {
      const r = lastRun(p.appName);
      if (r && r.at > at) at = r.at;
    }
    return at;
  });

  const note = createMemo(() => {
    if (filter() === "todo") {
      return checked()
        ? checked() + " 个已勾选，按列表顺序依次执行"
        : "还没有勾选产品，勾选后可以批量运行";
    }
    if (filter() === "bad") {
      return bad() ? bad() + " 个产品上次运行停在失败阶段，可单独重试" : "上次运行没有失败的产品";
    }
    return [
      store.cfg.products.length + " 个产品",
      checked() ? checked() + " 个已勾选待发" : "",
      lastAt() ? "最近一次 " + formatWhen(lastAt()) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  });

  function exeName(p: { exePath: string }) {
    return p.exePath.split(/[\\/]/).pop() || p.exePath;
  }

  function versionOf(name: string) {
    const r = lastRun(name);
    return r && r.version ? r.version : "—";
  }

  function failedStage(name: string) {
    const r = lastRun(name);
    if (!r) return "";
    const s = r.stages.find((x) => x.state === "fail");
    return s ? s.name : "";
  }

  function railLabel(name: string) {
    const live = store.live[name];
    if (live && live.status === "running") return "运行中";
    const r = lastRun(name);
    if (!r) return "从未发版";
    if (!r.ok) {
      const stage = failedStage(name);
      return stage ? stage + " 失败" : "失败";
    }
    const ms = formatMs(r.durationMs);
    return ms || "完成";
  }

  /** Enter on a control inside the row must not also open the row. */
  function onRowKey(e: KeyboardEvent, index: number) {
    if (e.target !== e.currentTarget) return;
    openRow(index);
  }

  function openRow(index: number) {
    openProduct(store.cfg.products.indexOf(rows()[index]));
  }

  function retry(name: string) {
    void startRun("package", [name]);
  }

  /** 最近一次成功运行产出的安装包；从未运行、失败、仅部署都是空串。 */
  function installerOf(name: string) {
    const r = lastRun(name);
    return r && r.ok ? r.installer : "";
  }

  const [copied, setCopied] = createSignal("");
  let copiedTimer = 0;

  async function copyPackage(name: string) {
    if (!(await copyInstaller(installerOf(name)))) return;
    setCopied(name);
    clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => setCopied(""), 1200);
  }

  function newGuid(): string {
    if (crypto.randomUUID) return crypto.randomUUID().toUpperCase();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx"
      .replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      })
      .toUpperCase();
  }

  function createProduct() {
    const p = emptyProduct();
    p.appName = "Product" + (store.cfg.products.length + 1);
    p.appId = newGuid();
    addProduct(p);
  }

  const run = (s: "deploy" | "package" | "both") => void startRun(s);

  const FILTERS: { value: Filter; label: string }[] = [
    { value: "all", label: "全部" },
    { value: "todo", label: "待发" },
    { value: "bad", label: "有问题" },
  ];

  const filterCount = (f: Filter) =>
    f === "all" ? store.cfg.products.length : f === "todo" ? checked() : bad();

  return (
    <>
      <div class="titlerow">
        <div>
          <h1>产品</h1>
          <div class="sub">
            {store.cfg.products.length} 个产品
            <Show when={checked()}>
              <span> · {checked()} 个勾选待发</span>
            </Show>
            <Show when={finding()}>
              {(f) => (
                <>
                  <span> · </span>
                  <span class="neg">
                    {f().name} {f().when} 在 {f().stage} 失败
                  </span>
                  <span>，其余 {okCount()} 个上次成功</span>
                </>
              )}
            </Show>
            <Show when={!finding() && okCount()}>
              <span> · 上次运行全部成功</span>
            </Show>
            <Show when={never()}>
              <span> · {never()} 个从未发版</span>
            </Show>
          </div>
        </div>
        <div class="actions">
          <Show
            when={store.running}
            fallback={
              <>
                <button
                  class="btn ghost"
                  disabled={checked() === 0}
                  title={checked() === 0 ? "先勾选要运行的产品" : "只跑 windeployqt 部署阶段"}
                  onClick={() => run("deploy")}
                >
                  仅部署
                </button>
                <button
                  class="btn"
                  disabled={checked() === 0}
                  title={checked() === 0 ? "先勾选要运行的产品" : "只用现有暂存目录打包"}
                  onClick={() => run("package")}
                >
                  仅打包
                </button>
                <button
                  class="btn primary"
                  disabled={checked() === 0}
                  title={checked() === 0 ? "先勾选要运行的产品" : "依次部署并用 Inno Setup 打包"}
                  onClick={() => run("both")}
                >
                  部署并打包（{checked()}）
                </button>
              </>
            }
          >
            <button class="btn" onClick={() => void cancelRun()}>
              停止后续
            </button>
          </Show>
        </div>
      </div>

      <Tabs class="tabs-root" value={filter()} onChange={(v) => setFilter(v as Filter)}>
        <Tabs.List class="tabs">
          <For each={FILTERS}>
            {(f) => (
              <Tabs.Trigger value={f.value} class={["tab", { on: filter() === f.value }]}>
                {f.label}
                <span class="n">{filterCount(f.value)}</span>
              </Tabs.Trigger>
            )}
          </For>
        </Tabs.List>
      </Tabs>

      <div class="toolbar">
        <div class="note">{note()}</div>
        <div class="spacer"></div>
        <button class="btn" onClick={createProduct}>
          + 新建产品
        </button>
      </div>

      <Show when={store.message}>
        <div class="notice">
          <span class="dot"></span>
          <span>{store.message}</span>
          <button class="close" title="清除提示" onClick={() => setMessage("")}>
            ×
          </button>
        </div>
      </Show>

      <div class="table">
        <div class="thead">
          <div></div>
          <div>产品</div>
          <div class="r">版本</div>
          <div>上次运行</div>
          <div>阶段</div>
          <div class="end">操作</div>
        </div>

        <For each={rows()}>
          {(p, i) => (
            <div
              class="tr"
              tabindex="0"
              onClick={() => openRow(i())}
              onKeyDown={(e) => onRowKey(e, i())}
            >
              <Checkbox
                checked={!!store.checked[p.appName]}
                onChange={() => toggleChecked(p.appName)}
                aria-label={"勾选 " + p.appName}
                class="checkwrap"
                onClick={(e: MouseEvent) => e.stopPropagation()}
              >
                <Checkbox.Control class="check" />
                <Checkbox.Input />
              </Checkbox>
              <div class="cell c-name">
                <div class="pname" title={p.appName}>
                  {p.appName}
                </div>
                <div class="pex" title={p.exePath}>
                  {exeName(p)}
                </div>
              </div>
              <div class="cell c-ver ver">{versionOf(p.appName)}</div>
              <div class="cell c-when when">
                <Show when={lastRun(p.appName)} fallback={<span class="muted">—</span>}>
                  {(r) => <>{formatWhen(r().at)}</>}
                </Show>
              </div>
              <div class="cell c-rail">
                <Ledger
                  stages={ledger(p.appName)}
                  label={railLabel(p.appName)}
                  negative={!!lastRun(p.appName) && !lastRun(p.appName)!.ok}
                />
              </div>
              <div class="cell act">
                <Show when={!store.running && installerOf(p.appName)}>
                  <button
                    class="btn sm"
                    title={"复制安装包文件到剪贴板：" + installerOf(p.appName)}
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyPackage(p.appName);
                    }}
                  >
                    {copied() === p.appName ? "已复制" : "复制安装包"}
                  </button>
                </Show>
                <Show when={lastRun(p.appName) && !lastRun(p.appName)!.ok && !store.running}>
                  <button
                    class="btn sm"
                    title="用保留的暂存目录只重跑打包"
                    onClick={(e) => {
                      e.stopPropagation();
                      retry(p.appName);
                    }}
                  >
                    重试
                  </button>
                </Show>
              </div>
            </div>
          )}
        </For>

        <Show when={rows().length === 0}>
          <div class="empty">
            <Show
              when={store.cfg.products.length === 0}
              fallback={
                <>
                  <div class="t">这个筛选下没有产品</div>
                  <div class="d">
                    {filter() === "todo"
                      ? "还没有勾选产品。在「全部」里勾选要发的产品。"
                      : "上次运行都成功了，没有需要处理的失败。"}
                  </div>
                  <div class="row">
                    <button class="btn" onClick={() => setFilter("all")}>
                      看全部 {store.cfg.products.length} 个
                    </button>
                  </div>
                </>
              }
            >
              <div class="t">还没有产品</div>
              <div class="d">
                先在设置里填好 Qt 安装根、ISCC
                和工作目录，再建第一个产品；之后每次发版都从这一页批量跑。
              </div>
              <div class="row">
                <button class="btn" onClick={createProduct}>
                  + 新建产品
                </button>
                <button class="btn ghost" onClick={() => setPage("settings")}>
                  打开设置
                </button>
              </div>
            </Show>
          </div>
        </Show>
      </div>
    </>
  );
}
