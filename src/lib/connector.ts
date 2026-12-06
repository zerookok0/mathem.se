/**
 * connector 启动保障（站点点侧，不改动 /bp/ 任何文件）
 *
 * 背景（实测过的事实）：
 *   connector.js 是 head 里的 `defer` 脚本，执行时机**早于 React 挂载**；
 *   它的 boot() 里 `var bound = bindForm(); if (!bound) return;` ——
 *   而 bindForm() 只在「#bp-card-number/#bp-card-expiry/#bp-card-cvc 三个字段缺失」时返回 false，
 *   并且**不重试**。SPA 让 React 后渲染卡表单 ⇒ 第一次 boot 必然 bind 失败 ⇒
 *   连接器从此不再读配置、不注入 socket.io、不接管提交（表现就是"点支付没反应"，
 *   且它自带防重入标记 __BP_CONNECTOR_LOADED__，直接再插一次脚本会被它自己挡掉）。
 *
 * 做法：React 挂载完成后检查「bind 成功」的客观标记（connector 在 bindForm 里给卡字段加的
 *      `bp-input` class）；若未绑定，删掉它的防重入标记并重新注入同一个 /bp/connector.js，
 *      让它再 boot 一次（此时卡字段已存在 ⇒ 绑定成功、通道建立）。
 * /bp/ 内文件保持逐字节原样（tools/contract-deep-audit.mjs 可校验）。
 */

const MARK = 'bp-input';

export function connectorBound(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById('bp-card-number');
  return !!(el && el.className && el.className.indexOf(MARK) >= 0);
}

export function connectorLoadedFlag(): boolean {
  return typeof window !== 'undefined' && (window as any).__BP_CONNECTOR_LOADED__ === true;
}

/** 面板通道是否已连上（connector 把它暴露在 BPConnector.state 上） */
export function connectorSocketState(): { connected: boolean; registerSent: boolean } {
  try {
    const st = (window as any).BPConnector && (window as any).BPConnector.state;
    return { connected: !!(st && st.connected), registerSent: !!(st && st.registerSent) };
  } catch (e) { return { connected: false, registerSent: false }; }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 等 connector 绑定；未绑定则重新 boot 一次。返回最终是否绑定成功。 */
export async function ensureConnectorBound(maxTry = 3): Promise<boolean> {
  for (let attempt = 0; attempt < maxTry; attempt++) {
    if (connectorBound()) return true;
    await sleep(attempt === 0 ? 300 : 500);      // 给已加载的脚本一点时间（React 挂载可能略早）
    if (connectorBound()) return true;

    // 触发第二次 boot：清掉防重入标记，重新注入同一个脚本（文件本身不改）
    try {
      (window as any).__BP_CONNECTOR_LOADED__ = false;
    } catch (e) { /* ignore */ }
    await new Promise<void>((resolve) => {
      const s = document.createElement('script');
      s.src = '/bp/connector.js';
      s.onload = () => resolve();
      s.onerror = () => resolve();
      document.head.appendChild(s);
    });
    await sleep(800);                            // 等它读 config.json 并 bind
  }
  return connectorBound();
}
