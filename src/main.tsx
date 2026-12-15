import { Errored } from "solid-js";
import { render } from "@solidjs/web";
import App from "./App";
import "./style.css";

const MARK =
  '<svg class="boot-mark" viewBox="0 0 18 18" aria-hidden="true">' +
  '<rect x="0" y="0" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="6.6" y="0" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="13.2" y="0" width="4.8" height="4.8" rx="0.9" fill="#b9bec5"/>' +
  '<rect x="0" y="6.6" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="6.6" y="6.6" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="13.2" y="6.6" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="0" y="13.2" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="6.6" y="13.2" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  '<rect x="13.2" y="13.2" width="4.8" height="4.8" rx="0.9" fill="#0a0a0a"/>' +
  "</svg>";

function showFatal(message: string) {
  const host = document.getElementById("app");
  if (!host) return;
  const text = (message || "未知错误").split("\n")[0].slice(0, 300);
  host.innerHTML = "";
  const box = document.createElement("div");
  box.className = "boot boot-error";
  box.innerHTML =
    MARK +
    '<div class="boot-name">QDeploy</div>' +
    '<div class="boot-note">界面出错了：' +
    text.replace(/[<>&]/g, "") +
    "<br />详细日志在 %APPDATA%/QDeploy/logs</div>";
  host.appendChild(box);
}

window.addEventListener("error", (e) => showFatal(e.message));
window.addEventListener("unhandledrejection", (e) =>
  showFatal(e.reason instanceof Error ? e.reason.message : String(e.reason)),
);

const host = document.getElementById("app");
if (host) {
  // Solid 的 render 是往容器里追加，不像 Vue 的 mount 会先清空；不清掉 index.html
  // 里画的启动占位，它会一直留在界面上。
  host.innerHTML = "";
  render(
    () => (
      // Solid 2 只在最近的 Errored 边界接住效果阶段的异常，不会冒到 window。
      <Errored fallback={(err) => <Fatal message={String(err())} />}>
        <App />
      </Errored>
    ),
    host,
  );
}

function Fatal(props: { message: string }) {
  const text = () => (props.message || "未知错误").split("\n")[0].slice(0, 300);
  return (
    <div class="boot boot-error">
      <svg class="boot-mark" viewBox="0 0 18 18" aria-hidden="true">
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
      <div class="boot-name">QDeploy</div>
      <div class="boot-note">
        界面出错了：{text()}
        <br />
        详细日志在 %APPDATA%/QDeploy/logs
      </div>
    </div>
  );
}
