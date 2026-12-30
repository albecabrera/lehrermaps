import { useEffect, useState } from 'react';
import { clearWorkspaceFullscreen } from '../../lib/workspaceSurface';
import Presentify from './Presentify';
import PasswordChangeModal from '../PasswordChangeModal';
import { suspendForCredentials, releaseCredentials } from '../../lib/securityModal';
import './presentify.css';

export default function WorkspaceSurfaceProvider({ children, userKey, recoveryToken, onRecoveryConsumed, onRotated }) {
  const [passwordOpen, setPasswordOpen] = useState(false);
  useEffect(() => {
    const open = () => { suspendForCredentials(); setPasswordOpen(true); };
    window.addEventListener('lm-password-open', open);
    if (recoveryToken) open();
    return () => { window.removeEventListener('lm-password-open', open); releaseCredentials(); };
  }, [recoveryToken]);
  const closePassword = () => { onRecoveryConsumed(); setPasswordOpen(false); releaseCredentials(); };
  const [host, setHost] = useState(null);
  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) clearWorkspaceFullscreen(); };
    document.addEventListener('fullscreenchange', onChange);
    return () => { document.removeEventListener('fullscreenchange', onChange); clearWorkspaceFullscreen(); };
  }, []);
  return <div id="lm-workspace-shell"><div id="lm-workspace-capture"><div id="lm-workspace-portals" ref={setHost} />{host && children}</div>{host && !passwordOpen && <Presentify userKey={userKey} />}{host && passwordOpen && <PasswordChangeModal recoveryToken={recoveryToken} onClose={closePassword} onRotated={onRotated} />}</div>;
}
