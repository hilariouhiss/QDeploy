import { For, Show, createMemo, createSignal, onSettled } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { store, copyText, setScriptApp } from "../store";
import type { IssScript } from "../types";
import { gotoProduct } from "../store";

export default function ScriptsView() {
  const [selected, setSelected] = createSignal(store.scriptApp);
  const [script, setScript] = createSignal<IssScript | null>(null);
  const [error, setError] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  let codeEl: HTMLPreElement | undefined;

  const selectedProduct = createMemo(
    () => store.cfg.products.find((p) => p.appName === selected()) ?? null,
  );
  const workRoot = createMemo(
    () => store.cfg.machine.workRoot || store.defaultWorkRoot || "未设置",
  );

  async function load(name = selected()) {
    setBusy(true);
    setError("");
    setScript(null);
    try {
      const result = await invoke<IssScript>("iss_script", {
        cfg: store.cfg,
        appName: name || null,
      });
      setScript(result);
      if (codeEl) codeEl.scrollTop = 0;
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Solid 2 的 signal 写入要到下一次更新才对外可见，所以这里不能先 setSelected
   * 再读 selected()；名字直接作为参数传给 load。
   */
  function pick(name: string) {
    setSelected(name);
    setScriptApp(name);
    void load(name);
  }

  /** The fix lives on the product detail: select it there and let the form show the gap. */
  function fixProduct() {
    const i = store.cfg.products.findIndex((p) => p.appName === selected());
    if (i < 0) return;
    gotoProduct(i);
  }

  async function copy() {
    const current = script();
    if (!current) return;
    if (await copyText(current.text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    }
  }

  onSettled(() => {
    void load();
  });

  return (
    <>
      <div class="titlerow">
        <div>
          <h1>安装脚本</h1>
          <div class="sub">
            内置模板和每个产品的 iss。产品脚本按当前配置生成，打包时写到工作目录的 .iss 下。
          </div>
        </div>
      </div>

      <div class="scripts">
        <div class="scriptlist">
          <div class="sgroup">
            <div class="group-label">内置模板</div>
            <button
              class={["scriptitem", { on: selected() === "" }]}
              aria-current={selected() === "" ? "true" : undefined}
              onClick={() => pick("")}
            >
              <span class="sn">common_setup.iss</span>
              <span class="sd">安装行为模板</span>
            </button>
          </div>
          <div class="sgroup">
            <div class="group-label">产品脚本</div>
            <For each={store.cfg.products}>
              {(p) => (
                <button
                  class={["scriptitem", { on: selected() === p.appName }]}
                  aria-current={selected() === p.appName ? "true" : undefined}
                  onClick={() => pick(p.appName)}
                >
                  <span class="sn">{p.appName}</span>
                  <span class="sd mono">{p.appName}.iss</span>
                </button>
              )}
            </For>
            <Show when={store.cfg.products.length === 0}>
              <div class="empty-row">还没有产品</div>
            </Show>
          </div>
        </div>

        <section class="scriptpane" aria-busy={busy() ? "true" : "false"}>
          <div class="script-head">
            <div class="sh-main" aria-live="polite">
              <h2>{script()?.title || (selected() ? selected() + ".iss" : "common_setup.iss")}</h2>
              <Show
                when={selected()}
                fallback={<div class="script-path">内置在 exe 里，打包时原样写到工作目录</div>}
              >
                <div class="script-path">
                  <Show
                    when={script()}
                    fallback={
                      <Show when={busy()} fallback={<>配置修好后才能生成路径</>}>
                        正在生成…
                      </Show>
                    }
                  >
                    {(s) => (
                      <>
                        打包时写入 <span class="mono">{s().path}</span>
                      </>
                    )}
                  </Show>
                </div>
              </Show>
            </div>
            <button class="btn sm" disabled={!script() || busy()} onClick={() => void copy()}>
              {copied() ? "已复制" : "复制"}
            </button>
          </div>

          <Show
            when={error()}
            fallback={
              <>
                <pre ref={(el) => (codeEl = el)} class="code">
                  {script()?.text ?? (busy() ? "正在生成…" : "")}
                </pre>
                <Show when={script() && selected() && !error()}>
                  <div class="script-help">
                    <h3>脚本里的 6 个 define</h3>
                    <dl class="kv">
                      <dt>AppName</dt>
                      <dd>应用名，决定 exe 名和暂存目录名</dd>
                      <dt>AppGuid</dt>
                      <dd>安装、卸载与同版本检测用的 GUID</dd>
                      <dt>AppVersion</dt>
                      <dd>短版本号，决定安装包文件名</dd>
                      <dt>SourceDir</dt>
                      <dd>要打包的暂存目录</dd>
                      <dt>OutputDir</dt>
                      <dd>安装包输出目录</dd>
                      <dt>IsUpgrade</dt>
                      <dd>
                        1 = 升级模式（卸旧版、固定安装目录），0 = 保留模式（每版一个版本目录）
                      </dd>
                    </dl>
                  </div>
                </Show>
              </>
            }
          >
            <div class="script-error">
              <p class="err">{error()}</p>
              <p class="hint">
                生成 iss 需要能读到 exe，并从 exe 的版本资源或产品的版本覆盖里拿到版本号。
              </p>
              <Show when={selectedProduct()}>
                {(p) => (
                  <dl class="kv diag">
                    <dt>应用名</dt>
                    <dd>{p().appName}</dd>
                    <dt>GUID</dt>
                    <dd class="mono">{p().appId}</dd>
                    <dt>exe</dt>
                    <dd class="mono" title={p().exePath}>
                      {p().exePath || "未设置"}
                    </dd>
                    <dt>工具链</dt>
                    <dd>{p().kit === "auto" ? "自动识别" : p().kit}</dd>
                    <dt>版本覆盖</dt>
                    <dd>{p().versionOverride || "未填"}</dd>
                    <dt>安装方式</dt>
                    <dd>
                      {p().installMode === "upgrade" ? "升级（固定目录）" : "保留（版本目录）"}
                    </dd>
                    <dt>工作目录</dt>
                    <dd class="mono" title={workRoot()}>
                      {workRoot()}
                    </dd>
                  </dl>
                )}
              </Show>
              <div class="err-actions">
                <button class="btn sm" onClick={fixProduct}>
                  去产品页改
                </button>
                <button class="btn sm ghost" onClick={() => pick("")}>
                  看内置模板
                </button>
                <button class="btn sm ghost" onClick={() => void load()}>
                  重新生成
                </button>
              </div>
            </div>
          </Show>
        </section>
      </div>
    </>
  );
}
