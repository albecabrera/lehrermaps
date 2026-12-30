import { createPortal as reactPortal } from 'react-dom';

// App portals share the capture subtree. No body fallback: rendering before the
// authenticated surface exists would silently escape capture and fullscreen.
export function createPortal(children, _legacyTarget, key) {
  const host = document.getElementById('lm-workspace-portals');
  if (!host) throw new Error('Workspace portal used outside WorkspaceSurfaceProvider');
  return reactPortal(children, host, key);
}
let owner = null;
export function isWorkspaceFullscreen(element) {
  if (!element) return false;
  return document.fullscreenElement === element || (owner === element && document.fullscreenElement === document.getElementById('lm-workspace-shell'));
}
export function requestWorkspaceFullscreen(element) {
  const shell = document.getElementById('lm-workspace-shell');
  if (!shell) return element?.requestFullscreen?.();
  owner?.classList.remove('lm-workspace-fullscreen-owner');
  owner = element;
  element?.classList.add('lm-workspace-fullscreen-owner');
  if (!shell.requestFullscreen) { clearWorkspaceFullscreen(); return Promise.reject(new Error('Fullscreen unavailable')); }
  try {
    return Promise.resolve(shell.requestFullscreen()).catch((error) => { if (owner === element) clearWorkspaceFullscreen(); throw error; });
  } catch (error) { if (owner === element) clearWorkspaceFullscreen(); return Promise.reject(error); }
}
export function clearWorkspaceFullscreen() {
  owner?.classList.remove('lm-workspace-fullscreen-owner'); owner = null;
}

// Existing app keyboard handlers yield to the overlay's explicit ownership,
// including toolbar focus. Editable app controls and Cmd+S keep their behavior.
export function presentationOwnsInput(event) {
  if (event.defaultPrevented) return true;
  if (event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && event.key?.toLowerCase() === 's') return false;
  const overlay = document.getElementById('lm-presentify-overlay');
  if (!overlay) return false;
  if (event.target?.closest?.('#lm-presentify-overlay')) return true;
  if (event.target?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]')) return false;
  return overlay.dataset.drawing === 'true';
}
