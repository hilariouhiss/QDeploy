import { For, Show, createMemo, createSignal, onSettled } from "solid-js";
import { open } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import {
  store,
  currentProduct,
  ledger,
  lastRun,
  formatWhen,
  formatMs,
  saveConfig,
  startRun,
  cancelRun,
  openDir,
  copyText,
  openScripts,
  setMessage,
  patchProduct,
  setDetail,
} from "../store";
import type { ProbeInfo } from "../types";
import ManifestEditor from "../components/ManifestEditor";

const COMMON_ARGS: [string, string][] = [
  ["--no-translations", "不打包翻译"],
  ["--no-opengl-sw", "不打包 OpenGL"],
  ["--no-system-d3d-compiler", "不打包 D3D"],
  ["--no-webkit2", "不打包 WebKit2"],
  ["--no-quick-import", "不打包 Quick"],
];

export default function ProductView() {
  const p = createMemo(() => currentProduct());
  const index = createMemo(() => store.current);
  const rec = createMemo(() => {
    const product = p();
    return product ? lastRun(product.appName) : null;
  });
  const live = createMemo(() => {
    const product = p();
    return product ? store.live[product.appName] : undefined;
  });
  const running = createMemo(() => !!live() && live()!.status === "running");

  const logText = createMemo(() => {
    const name = p()?.appName ?? "";
    const lines = store.logs[name] ?? [];
    if (lines.length) return lines.join("\n");
    const r = rec();
    return r ? (r.ok ? "成功：" + r.installer : r.message) : "还没跑过。";
  });

  const [copied, setCopied] = createSignal(false);
  const [probe, setProbe] = createSignal("");
  const [installerRoot, setInstallerRoot] = createSignal("");
  /** exe 里读到的完整版本号；切到「手动覆盖」时拿它当默认值。 */
  const [exeVersion, setExeVersion] = createSignal("");
  /**
   * 用户在当前产品上手动选过「版本覆盖」下拉时记下选择；没选过就按已保存的值推导。
   * exe 没版本资源时值是空的，但下拉仍要能停在「手动覆盖」，不能只看 versionOverride。
   * 记住 appId：切到别的产品自然回到它自己的实际值，不用 effect 反向写信号。
   */
  const [overrideChoice, setOverrideChoice] = createSignal<{ appId: string; on: boolean } | null>(
    null,
  );

  function overrideOn() {
    const cur = p();
    if (!cur) return false;
    const choice = overrideChoice();
    if (choice && choice.appId === cur.appId) return choice.on;
    return !!cur.versionOverride.trim();
  }

  function setOverride(on: boolean) {
    const cur = p();
    if (!cur) return;
    setOverrideChoice({ appId: cur.appId, on });
    if (!on) patchProduct(index(), { versionOverride: "" });
    else if (!cur.versionOverride.trim()) patchProduct(index(), { versionOverride: exeVersion() });
  }

  /** 在输入框里编辑（包括删空重输）就是手动覆盖，不能让下拉在删空时自动跳回「不覆盖」。 */
  function editOverride(value: string) {
    const cur = p();
    if (!cur) return;
    setOverrideChoice({ appId: cur.appId, on: true });
    patchProduct(index(), { versionOverride: value });
  }

  async function copyLog() {
    if (!(await copyText(logText()))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  async function refreshProbe() {
    const product = p();
    if (!product || !product.exePath) {
      setProbe("");
      setExeVersion("");
      return;
    }
    try {
      const info = await invoke<ProbeInfo>("probe_exe", { path: product.exePath });
      if (!info.ok) {
        setProbe("无法识别：" + info.error);
        setExeVersion("");
        return;
      }
      setExeVersion(info.versionFull);
      const kit = await invoke<{ id: string }>("resolve_kit", {
        exePath: product.exePath,
        kit: product.kit,
        qtRoot: store.cfg.machine.qtRoot,
      });
      setProbe(
        "Qt" + info.qtMajor + " / " + info.archBits + " 位 / " + info.compiler + " → " + kit.id,
      );
    } catch (e) {
      setProbe(String(e));
      setExeVersion("");
    }
  }

  onSettled(() => {
    void invoke<string>("installer_dir")
      .then(setInstallerRoot)
      .catch(() => setInstallerRoot(""));
    void refreshProbe();
  });

  async function browseExe() {
    const product = p();
    if (!product) return;
    const f = await open({
      multiple: false,
      filters: [{ name: "可执行文件", extensions: ["exe"] }],
    });
    if (typeof f === "string") {
      patchProduct(index(), { exePath: f });
      void refreshProbe();
    }
  }

  const failedStage = createMemo(() => {
    const r = rec();
    if (!r) return "";
    const s = r.stages.find((x) => x.state === "fail");
    return s ? s.name : "";
  });

  const history = createMemo(() =>
    store.history
      .filter((r) => r.appName === p()?.appName)
      .slice(-5)
      .reverse(),
  );

  /** Show 的访问器要拿到记录本身，不能是 `rec() && !running()` 这种布尔。 */
  const settledRec = createMemo(() => {
    const r = rec();
    return r && !running() ? r : undefined;
  });

  const argsText = createMemo(() => (p() ? p()!.windeployqtArgs.join("\n") : ""));

  function setArgs(v: string) {
    patchProduct(index(), {
      windeployqtArgs: v
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    });
  }

  function hasArg(a: string) {
    return p()?.windeployqtArgs.includes(a) ?? false;
  }

  function toggleArg(a: string) {
    const product = p();
    if (!product) return;
    const list = product.windeployqtArgs.slice();
    const i = list.indexOf(a);
    if (i >= 0) list.splice(i, 1);
    else list.push(a);
    patchProduct(index(), { windeployqtArgs: list });
  }

  return (
    <Show
      when={p()}
      fallback={
        <div class="empty">
          <div class="t">没有选中产品</div>
          <div class="d">从产品列表里点一行，或先新建一个产品。</div>
          <div class="row">
            <button class="btn" onClick={() => setDetail(false)}>
              回到产品列表
            </button>
          </div>
        </div>
      }
    >
      {(product) => (
        <>
          <div class="crumb">
            <button onClick={() => setDetail(false)}>产品</button>
            <span class="sep">/</span>
            <span>{product().appName || "(未命名)"}</span>
          </div>

          <div class="titlerow">
            <div>
              <h1>{product().appName || "(未命名)"}</h1>
              <div class="sub">
                {probe() || "未识别 exe"}
                <Show when={rec()} fallback={<span> · 还没跑过</span>}>
                  {(r) => (
                    <span>
                      {" "}
                      · 上次 {formatWhen(r().at)} {r().ok ? "成功" : "失败"} · 用时{" "}
                      {formatMs(r().durationMs)}
                    </span>
                  )}
                </Show>
              </div>
            </div>
            <div class="actions">
              <Show
                when={running() || store.running}
                fallback={
                  <>
                    <button
                      class="btn ghost"
                      onClick={() => void startRun("deploy", [product().appName])}
                    >
                      仅部署
                    </button>
                    <button
                      class="btn"
                      onClick={() => void startRun("package", [product().appName])}
                    >
                      仅打包
                    </button>
                    <button
                      class="btn primary"
                      onClick={() => void startRun("both", [product().appName])}
                    >
                      部署并打包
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

          <Show when={store.message}>
            <div class="notice">
              <span class="dot"></span>
              <span>{store.message}</span>
              <button class="close" title="清除提示" onClick={() => setMessage("")}>
                ×
              </button>
            </div>
          </Show>

          <div class="detail">
            <div class="main">
              <section class="panel">
                <div class="panel-head">
                  <h2>{running() ? "本次运行" : "最近一次运行"}</h2>
                  <span class="panel-note">
                    <Show when={settledRec()} fallback={running() ? <>进行中</> : <>还没跑过</>}>
                      {(r) => (
                        <>
                          {formatWhen(r().at)} · 用时 {formatMs(r().durationMs)}
                          {r().stagingKept ? " · 暂存保留" : ""}
                        </>
                      )}
                    </Show>
                  </span>
                  <button
                    class="btn sm"
                    style="margin-left: 10px"
                    title="查看这个产品打包时写出的 iss"
                    onClick={() => openScripts(product().appName)}
                  >
                    查看 iss
                  </button>
                </div>

                <div class="panel-body">
                  <div class="stages">
                    <For each={ledger(product().appName)}>
                      {(s) => (
                        <div
                          class={[
                            "stage",
                            {
                              run: s.state === "now",
                              done: s.state === "done",
                              fail: s.state === "fail",
                            },
                          ]}
                        >
                          <div class="bar"></div>
                          <div class="nm">{s.name}</div>
                          <div class="ms">
                            {s.state === "fail"
                              ? "失败"
                              : s.state === "skipped"
                                ? "跳过"
                                : s.ms
                                  ? formatMs(s.ms)
                                  : ""}
                          </div>
                        </div>
                      )}
                    </For>
                  </div>

                  <Show when={rec() && !rec()!.ok && !running()}>
                    <div class="fail-line">
                      <span class="msg">
                        {rec()!.message || failedStage() + " 阶段失败，下面日志里有原因"}
                      </span>
                      <Show when={rec()!.stagingKept}>
                        <button
                          class="btn"
                          title="暂存目录还在，跳过部署直接重跑 ISCC"
                          onClick={() => void startRun("package", [product().appName])}
                        >
                          仅打包重试
                        </button>
                      </Show>
                    </div>
                  </Show>

                  <Show when={rec() && !running()}>
                    <div class="outputs">
                      <Show
                        when={rec()!.installer}
                        fallback={
                          <Show when={installerRoot()}>
                            <div class="output">
                              <span class="k">安装包目录</span>
                              <span class="v" title={installerRoot()}>
                                {installerRoot()}
                              </span>
                              <button class="btn sm" onClick={() => void openDir(installerRoot())}>
                                打开目录
                              </button>
                            </div>
                          </Show>
                        }
                      >
                        {(path) => (
                          <div class="output">
                            <span class="k">安装包</span>
                            <span class="v" title={path()}>
                              {path()}
                            </span>
                            <button class="btn sm" onClick={() => void openDir(path())}>
                              打开目录
                            </button>
                          </div>
                        )}
                      </Show>
                      <Show when={rec()!.stagingKept}>
                        <div class="output">
                          <span class="k">暂存</span>
                          <span class="v" title={rec()!.stagingKept}>
                            {rec()!.stagingKept}
                          </span>
                          <button class="btn sm" onClick={() => void openDir(rec()!.stagingKept)}>
                            打开
                          </button>
                        </div>
                      </Show>
                    </div>
                  </Show>
                </div>
              </section>

              <section class="panel">
                <div class="panel-head">
                  <h2>日志</h2>
                  <span class="panel-note">最近一次运行</span>
                  <button class="btn sm" style="margin-left: 10px" onClick={() => void copyLog()}>
                    {copied() ? "已复制" : "复制"}
                  </button>
                </div>
                <div class="panel-body">
                  <pre class="log">{logText()}</pre>
                </div>
              </section>

              <section class="panel">
                <div class="panel-head">
                  <h2>发版记录</h2>
                  <span class="panel-note">最近 {history().length} 次</span>
                </div>
                <div class="panel-body">
                  <table class="mtable hist">
                    <thead>
                      <tr>
                        <th class="n">版本</th>
                        <th>时间</th>
                        <th class="n">用时</th>
                        <th>结果</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={history()}>
                        {(r) => (
                          <tr>
                            <td class="n p">{r.version || "—"}</td>
                            <td>{formatWhen(r.at)}</td>
                            <td class="n">{formatMs(r.durationMs)}</td>
                            <td class={["res", { fail: !r.ok }]}>
                              {r.ok
                                ? "成功"
                                : (r.stages.find((s) => s.state === "fail")?.name || "") + " 失败"}
                            </td>
                          </tr>
                        )}
                      </For>
                      <Show when={history().length === 0}>
                        <tr>
                          <td colspan="4" class="muted">
                            还没发过版
                          </td>
                        </tr>
                      </Show>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            <aside class="aside">
              <section class="railsec">
                <div class="panel-head">
                  <h2>配置</h2>
                  <span class="panel-note">保存后生效</span>
                </div>
                <div class="panel-body">
                  <label class="field">
                    <span class="lbl">应用名</span>
                    <input
                      class="input"
                      value={product().appName}
                      onInput={(e) => patchProduct(index(), { appName: e.currentTarget.value })}
                    />
                  </label>
                  <label class="field">
                    <span class="lbl">
                      GUID<span class="hint">不带花括号</span>
                    </span>
                    <input
                      class="input mono"
                      value={product().appId}
                      onInput={(e) => patchProduct(index(), { appId: e.currentTarget.value })}
                    />
                  </label>
                  <label class="field">
                    <span class="lbl">exe 路径</span>
                    <div class="with-btn">
                      <input
                        class="input mono"
                        value={product().exePath}
                        onInput={(e) => patchProduct(index(), { exePath: e.currentTarget.value })}
                      />
                      <button class="btn" onClick={() => void browseExe()}>
                        浏览
                      </button>
                    </div>
                  </label>
                  <label class="field">
                    <span class="lbl">
                      工具链<span class="hint">按 exe 识别或手动指定</span>
                    </span>
                    <select
                      class="select"
                      value={product().kit}
                      onChange={(e) => patchProduct(index(), { kit: e.currentTarget.value })}
                    >
                      <option value="auto">自动识别</option>
                      <For each={store.kits}>{(k) => <option value={k.id}>{k.id}</option>}</For>
                    </select>
                  </label>
                  <div class="field">
                    <span class="lbl">
                      版本覆盖<span class="hint">默认读 exe</span>
                    </span>
                    <select
                      class="select"
                      value={overrideOn() ? "on" : "off"}
                      onChange={(e) => setOverride(e.currentTarget.value === "on")}
                    >
                      <option value="off">不覆盖（读 exe）</option>
                      <option value="on">手动覆盖</option>
                    </select>
                    <Show when={overrideOn()}>
                      <input
                        class="input mono"
                        style="margin-top: 6px"
                        placeholder="完整版本号，如 2.3.4.5"
                        value={product().versionOverride}
                        onInput={(e) => editOverride(e.currentTarget.value)}
                      />
                    </Show>
                  </div>
                  <label class="field">
                    <span class="lbl">
                      安装方式
                      <span class="hint">
                        {product().installMode === "upgrade"
                          ? "卸旧版，固定目录"
                          : "每版一个版本目录"}
                      </span>
                    </span>
                    <select
                      class="select"
                      value={product().installMode}
                      onChange={(e) =>
                        patchProduct(index(), {
                          installMode: e.currentTarget.value as "upgrade" | "keep",
                        })
                      }
                    >
                      <option value="upgrade">升级 · 卸载旧版，装进固定目录</option>
                      <option value="keep">保留 · 每版一个版本目录并存</option>
                    </select>
                  </label>
                  <div class="field">
                    <span class="lbl">
                      windeployqt 额外参数<span class="hint">一行一个</span>
                    </span>
                    <div class="chips">
                      <For each={COMMON_ARGS}>
                        {([a, name]) => (
                          <button
                            class={["chip", { on: hasArg(a) }]}
                            title={a}
                            onClick={() => toggleArg(a)}
                          >
                            {name}
                          </button>
                        )}
                      </For>
                    </div>
                    <textarea
                      class="input mono"
                      rows="2"
                      placeholder="--no-translations"
                      value={argsText()}
                      onInput={(e) => setArgs(e.currentTarget.value)}
                    ></textarea>
                  </div>
                </div>
              </section>

              <section class="railsec">
                <div class="panel-head">
                  <h2>文件清单</h2>
                  <span class="panel-note">
                    添加 {product().include.length} · 移除 {product().exclude.length}
                  </span>
                </div>
                <div class="panel-body">
                  <ManifestEditor index={index()} product={product()} />
                </div>
              </section>

              <div class="form-foot">
                <button class="btn" onClick={() => void saveConfig()}>
                  保存配置
                </button>
                <span class="saved">{store.message === "已保存" ? "已保存" : ""}</span>
              </div>
            </aside>
          </div>
        </>
      )}
    </Show>
  );
}
