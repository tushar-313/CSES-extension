import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import shadowCss from '../../styles/shadow.css?inline';
import { savePreferences } from '../../shared/preferences';
import type { Preferences } from '../../shared/types';
import { WorkspaceApp } from './WorkspaceApp';

export function mountSplitWorkspace(
  problemId: number,
  initialPreferences: Preferences,
): () => void {
  const wrapper = document.querySelector<HTMLElement>('.content-wrapper');
  const content = wrapper?.querySelector<HTMLElement>('.content');
  if (!wrapper || !content) return () => {};

  const skeleton = document.querySelector<HTMLElement>('.skeleton');
  const navigation = skeleton?.querySelector<HTMLElement>('.navigation');
  const sidebar = wrapper?.querySelector<HTMLElement>('.nav.sidebar');
  const originalBodyClass = document.body.className;
  const originalSkeletonCss = skeleton?.style.cssText ?? '';
  const originalWrapperCss = wrapper?.style.cssText ?? '';
  const originalSidebarDisplay = sidebar?.style.display ?? '';

  document.body.classList.remove('norm-width', 'with-sidebar');
  if (skeleton) {
    skeleton.style.cssText =
      'max-width:none !important;width:100% !important;margin:0 !important;padding:0 8px 8px 8px !important;';
  }
  wrapper.style.cssText =
    'max-width:none !important;width:100% !important;margin:0 !important;padding:0 !important;display:block !important;';
  if (sidebar) {
    sidebar.style.display = 'none';
  }

  const container = document.createElement('div');
  container.className = 'cses-enh-workspace';
  container.style.cssText =
    'display:flex;width:100%;height:calc(100vh - 54px);min-height:560px;gap:0;border:1px solid var(--cses-border, #262b36);border-radius:8px;overflow:hidden;';

  const leftPane = document.createElement('div');
  leftPane.className = 'cses-enh-left-pane';
  let ratio = initialPreferences.workspace.splitRatio;
  leftPane.style.cssText = `width:${ratio * 100}%;min-width:300px;overflow-y:auto;padding:14px 18px;`;

  const splitter = document.createElement('div');
  splitter.className = 'cses-enh-splitter';
  splitter.style.cssText =
    'width:6px;cursor:col-resize;background:var(--cses-border, #d0d7de);flex-shrink:0;transition:background 0.15s ease;';

  const rightPane = document.createElement('div');
  rightPane.className = 'cses-enh-right-pane';
  rightPane.style.cssText = 'flex:1;min-width:340px;height:100%;overflow:hidden;';

  // Move live .navigation and .content nodes into leftPane so the right editor aligns to the top
  if (navigation) {
    leftPane.appendChild(navigation);
  }
  leftPane.appendChild(content);

  const shadowHost = document.createElement('div');
  shadowHost.id = 'cses-enh-editor-host';
  shadowHost.style.cssText = 'width:100%;height:100%;';
  rightPane.appendChild(shadowHost);

  const shadowRoot = shadowHost.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = shadowCss;
  shadowRoot.appendChild(styleEl);

  const mountPoint = document.createElement('div');
  mountPoint.style.cssText = 'width:100%;height:100%;';
  shadowRoot.appendChild(mountPoint);

  container.appendChild(leftPane);
  container.appendChild(splitter);
  container.appendChild(rightPane);
  wrapper.insertBefore(container, wrapper.firstChild);

  let isFullscreen = false;
  let currentPrefs = initialPreferences;
  let root: Root | null = createRoot(mountPoint);

  const applyRatio = (nextRatio: number) => {
    ratio = Math.min(0.75, Math.max(0.25, nextRatio));
    if (!isFullscreen) {
      leftPane.style.width = `${ratio * 100}%`;
    }
  };

  const renderApp = () => {
    root?.render(
      createElement(WorkspaceApp, {
        problemId,
        initialPreferences: currentPrefs,
        shadowRoot,
        isFullscreen,
        onToggleFullscreen: () => {
          isFullscreen = !isFullscreen;
          leftPane.style.display = isFullscreen ? 'none' : 'block';
          splitter.style.display = isFullscreen ? 'none' : 'block';
          renderApp();
        },
        onSplitRatioChange: applyRatio,
      }),
    );
  };

  renderApp();

  let dragging = false;
  const onMouseDown = () => {
    dragging = true;
    document.body.style.userSelect = 'none';
  };
  const onMouseMove = (e: MouseEvent) => {
    if (!dragging) return;
    const rect = container.getBoundingClientRect();
    const next = (e.clientX - rect.left) / rect.width;
    applyRatio(next);
  };
  const onMouseUp = async () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.userSelect = '';
    currentPrefs = {
      ...currentPrefs,
      workspace: { ...currentPrefs.workspace, splitRatio: ratio },
    };
    await savePreferences(currentPrefs);
  };

  splitter.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  return () => {
    splitter.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    root?.unmount();
    root = null;
    if (navigation && skeleton) {
      skeleton.insertBefore(navigation, wrapper);
    }
    wrapper.insertBefore(content, container);
    container.remove();
    document.body.className = originalBodyClass;
    if (skeleton) skeleton.style.cssText = originalSkeletonCss;
    wrapper.style.cssText = originalWrapperCss;
    if (sidebar) sidebar.style.display = originalSidebarDisplay;
  };
}
