import { For, Show, createMemo, createSignal } from "solid-js";
import { Tabs } from "@kobalte/core/tabs";
import { store, formatWhen, formatMs, gotoProduct } from "../store";

export default function HistoryView() {
  const [onlyFailed, setOnlyFailed] = createSignal(false);

  const failedCount = createMemo(() => store.history.filter((r) => !r.ok).length);
  const rows = createMemo(() =>
    (onlyFailed() ? store.history.filter((r) => !r.ok) : store.history).slice(-80).reverse(),
  );
  const lastAt = createMemo(() => {
    const h = store.history;
    return h.length ? h[h.length - 1].at : 0;
  });

  function openProduct(name: string) {
    const i = store.cfg.products.findIndex((p) => p.appName === name);
    if (i < 0) return;
    gotoProduct(i);
  }

  return (
    <>
      <div class="titlerow">
        <div>
          <h1>发版记录</h1>
          <div class="sub">
            {store.history.length} 次运行 · {failedCount()} 次失败
            <Show when={lastAt()}>
              <span> · 最近一次 {formatWhen(lastAt())}</span>
            </Show>
          </div>
        </div>
      </div>

      <Tabs value={onlyFailed() ? "failed" : "all"} onChange={(v) => setOnlyFailed(v === "failed")}>
        <Tabs.List class="tabs">
          <Tabs.Trigger value="all" class={["tab", { on: !onlyFailed() }]}>
            全部<span class="n">{store.history.length}</span>
          </Tabs.Trigger>
          <Tabs.Trigger value="failed" class={["tab", { on: onlyFailed() }]}>
            只看失败<span class="n">{failedCount()}</span>
          </Tabs.Trigger>
        </Tabs.List>
      </Tabs>

      <div class="toolbar">
        <div class="note">
          显示最近 {rows().length} 条，点一行打开对应产品
          <Show when={rows().length}>
            <span> · 最早 {formatWhen(rows()[rows().length - 1].at)}</span>
          </Show>
        </div>
      </div>

      <div class="table hist">
        <div class="thead">
          <div>时间</div>
          <div>产品</div>
          <div class="r">版本</div>
          <div class="r">用时</div>
          <div>结果 / 安装包</div>
        </div>
        <For each={rows()}>
          {(r) => (
            <div
              class="tr"
              tabindex="0"
              onClick={() => openProduct(r.appName)}
              onKeyDown={(e) => {
                if (e.key === "Enter") openProduct(r.appName);
              }}
            >
              <div class="cell c-time when">{formatWhen(r.at)}</div>
              <div class="cell c-name pname">{r.appName}</div>
              <div class="cell c-ver ver">
                <span class="k">版本</span>
                {r.version || "—"}
              </div>
              <div class="cell c-dur ver">
                <span class="k">用时</span>
                {formatMs(r.durationMs)}
              </div>
              <div class="cell c-detail">
                <span class={["res", { fail: !r.ok }]}>{r.ok ? "成功" : "失败"}</span>
                <div class="pex" title={r.ok ? r.installer : r.message}>
                  {r.ok ? r.installer : r.message}
                </div>
              </div>
            </div>
          )}
        </For>

        <Show when={rows().length === 0}>
          <div class="empty">
            <Show
              when={store.history.length === 0}
              fallback={
                <>
                  <div class="t">没有失败的记录</div>
                  <div class="d">最近 {store.history.length} 次运行都成功了。</div>
                  <div class="row">
                    <button class="btn" onClick={() => setOnlyFailed(false)}>
                      看全部记录
                    </button>
                  </div>
                </>
              }
            >
              <div class="t">还没有运行记录</div>
              <div class="d">在产品页勾选产品并运行后，每次运行都会在这里留一条记录。</div>
            </Show>
          </div>
        </Show>
      </div>
    </>
  );
}
