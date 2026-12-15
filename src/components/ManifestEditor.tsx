import { For, Show } from "solid-js";
import { open } from "@tauri-apps/plugin-dialog";
import {
  addInclude,
  setInclude,
  removeInclude,
  addExclude,
  setExclude,
  removeExclude,
} from "../store";
import type { ProductConfig } from "../types";

/**
 * 清单编辑器。索引是产品在自己数组里的位置，写入统一走 store 的 helper，
 * 因为 Solid 2 的 store 只能通过 setter 的 draft 改。
 */
export default function ManifestEditor(props: { index: number; product: ProductConfig }) {
  async function addFile(dir: boolean) {
    const picked = await open({ directory: dir, multiple: !dir });
    if (!picked) return;
    const rows = (Array.isArray(picked) ? picked : [picked]).map((p) => {
      const parts = p.split(/[\\/]/);
      return { source: p, target: parts[parts.length - 1] || "" };
    });
    addInclude(props.index, rows);
  }

  return (
    <div class="manifest">
      <div class="manifest-head">
        <span>添加（相对 exe 目录或绝对路径）</span>
        <span class="add">
          <button class="btn sm ghost" onClick={() => void addFile(false)}>
            + 文件
          </button>
          <button class="btn sm ghost" onClick={() => void addFile(true)}>
            + 目录
          </button>
          <button
            class="btn sm ghost"
            onClick={() => addInclude(props.index, [{ source: "", target: "" }])}
          >
            + 手填
          </button>
        </span>
      </div>
      <For each={props.product.include}>
        {(e, i) => (
          <div class="row-edit">
            <input
              class="input mono"
              value={e.source}
              title={e.source}
              placeholder="源路径"
              onInput={(ev) => setInclude(props.index, i(), { source: ev.currentTarget.value })}
            />
            <input
              class="input mono"
              value={e.target}
              title={e.target}
              placeholder="暂存目录内"
              onInput={(ev) => setInclude(props.index, i(), { target: ev.currentTarget.value })}
            />
            <button class="xbtn" title="删除这一条" onClick={() => removeInclude(props.index, i())}>
              ×
            </button>
          </div>
        )}
      </For>
      <Show when={props.product.include.length === 0}>
        <div class="empty-row">没有额外文件</div>
      </Show>

      <div class="manifest">
        <div class="manifest-head">
          <span>移除（相对暂存目录的通配）</span>
          <span class="add">
            <button class="btn sm ghost" onClick={() => addExclude(props.index)}>
              + 规则
            </button>
          </span>
        </div>
        <For each={props.product.exclude}>
          {(pat, i) => (
            <div class="row-edit one">
              <input
                class="input mono"
                value={pat}
                title={pat}
                placeholder="plugins\*"
                onInput={(ev) => setExclude(props.index, i(), ev.currentTarget.value)}
              />
              <button
                class="xbtn"
                title="删除这一条"
                onClick={() => removeExclude(props.index, i())}
              >
                ×
              </button>
            </div>
          )}
        </For>
        <Show when={props.product.exclude.length === 0}>
          <div class="empty-row">没有排除规则</div>
        </Show>
      </div>
    </div>
  );
}
