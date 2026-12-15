import { For, Show } from "solid-js";
import { formatMs } from "../store";
import type { StageRun } from "../types";

export default function Ledger(props: { stages: StageRun[]; label?: string; negative?: boolean }) {
  return (
    <div class="railwrap">
      <div class="rail" aria-hidden="true">
        <For each={props.stages}>
          {(s) => <i class={s.state} title={s.name + (s.ms ? " · " + formatMs(s.ms) : "")} />}
        </For>
      </div>
      <Show when={props.label}>
        <span class={["rail-label", { neg: !!props.negative }]}>{props.label}</span>
      </Show>
    </div>
  );
}
