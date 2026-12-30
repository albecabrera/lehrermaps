import ToolIcon from './ToolIcons';
import { presentationOwnsInput } from '../lib/workspaceSurface';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from '../lib/workspaceSurface';
import { BRAINSTORMING_BOARD_STORAGE_KEY, BRAINSTORMING_CARD_COLORS, brainstormingConnectionEndpoints, readBrainstormingBoard, topmostBrainstormingCardId } from '../lib/brainstormingBoard';
import { getBrainstormingBoard, saveBrainstormingBoard } from '../lib/api';
import { isOfflineFallback } from '../lib/offlineSnapshot';
import useIsOnline from '../hooks/useIsOnline';

function groupTone(groupId) {
  if (!groupId) return 'single';
  if (BRAINSTORMING_CARD_COLORS.includes(groupId)) return groupId;
  // Preserve the original automatic group colours for saved boards while
  // allowing the expanded palette to be selected explicitly.
  return ['violet', 'amber', 'rose', 'blue'][[...groupId].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 4];
}

function boardSnapshot(board) {
  return JSON.stringify(board);
}

function boardIsEmpty(board) {
  return !board.cards.length && !board.connections.length;
}

export default function BrainstormingBoard({ open, onClose }) {
  const online = useIsOnline();
  const [staleOfflineSnapshot, setStaleOfflineSnapshot] = useState(false);
  const readOnly = !online || staleOfflineSnapshot;
  const [board, setBoard] = useState(() => {
    try { return readBrainstormingBoard(window.localStorage); } catch { return { cards: [], connections: [] }; }
  });
  const { cards, connections } = board;
  const [input, setInput] = useState('');
  const [status, setStatus] = useState('');
  const [isBoardShown, setBoardShown] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [arrowMode, setArrowMode] = useState(false);
  const [removeMode, setRemoveMode] = useState(false);
  const [arrowSourceId, setArrowSourceId] = useState(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState(null);
  const [selectedCardIds, setSelectedCardIds] = useState(() => new Set());
  const [selectionRect, setSelectionRect] = useState(null);
  const [editingCardId, setEditingCardId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const dialogRef = useRef(null);
  const presentationRef = useRef(null);
  const inputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const layoutDragRef = useRef(null);
  const selectionDragRef = useRef(null);
  const cardElementsRef = useRef(new Map());
  const [connectionLayout, setConnectionLayout] = useState({ width: 0, height: 0, connections: [] });
  const [reloadEpoch, setReloadEpoch] = useState(0);
  const syncReadyRef = useRef(false);
  const syncTimerRef = useRef(null);
  const syncPendingRef = useRef(false);
  const serverSnapshotRef = useRef('');
  const skipNextLocalWriteRef = useRef(false);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const snapshotCleared = () => {
      setStaleOfflineSnapshot(false);
      skipNextLocalWriteRef.current = true;
      setBoard({ cards: [], connections: [] });
      syncReadyRef.current = false;
      setStatus('Offline-Daten wurden gelöscht.');
      setReloadEpoch((epoch) => epoch + 1);
    };
    const connectionRestored = () => setStaleOfflineSnapshot(false);
    window.addEventListener('lm-offline-snapshot-cleared', snapshotCleared);
    window.addEventListener('online', connectionRestored);
    return () => {
      window.removeEventListener('lm-offline-snapshot-cleared', snapshotCleared);
      window.removeEventListener('online', connectionRestored);
    };
  }, []);

  useEffect(() => {
    if (!readOnly) return;
    setEditingCardId(null);
    setEditingText('');
    setContextMenu(null);
    setArrowMode(false);
    setRemoveMode(false);
    setArrowSourceId(null);
    layoutDragRef.current = null;
    selectionDragRef.current = null;
    setSelectionRect(null);
  }, [readOnly]);

  useEffect(() => {
    if (open) return;
    setBoardShown(false);
    setArrowMode(false);
    setRemoveMode(false);
    setArrowSourceId(null);
    setContextMenu(null);
  }, [open]);

  useEffect(() => {
    if (skipNextLocalWriteRef.current) {
      skipNextLocalWriteRef.current = false;
      return;
    }
    if (!readOnly) {
      try { window.localStorage.setItem(BRAINSTORMING_BOARD_STORAGE_KEY, JSON.stringify({ cards, connections })); } catch {}
    }
  }, [cards, connections, readOnly]);

  useEffect(() => {
    if (!open) {
      syncReadyRef.current = false;
      syncPendingRef.current = false;
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      return undefined;
    }

    let active = true;
    const localBoard = { cards, connections };
    if (readOnly) {
      syncReadyRef.current = false;
      getBrainstormingBoard().then((response) => {
        if (!active) return;
        const { board: offlineBoard } = response;
        setStaleOfflineSnapshot(isOfflineFallback(response));
        setBoard(offlineBoard);
        serverSnapshotRef.current = boardSnapshot(offlineBoard);
        setStatus('Offline-Kopie · schreibgeschützt.');
      }).catch(() => { if (active) setStatus('Keine Offline-Kopie für das Board verfügbar.'); });
      return () => { active = false; };
    }
    getBrainstormingBoard().then(async (response) => {
      if (!active) return;
      if (isOfflineFallback(response)) {
        setStaleOfflineSnapshot(true);
        setBoard(response.board);
        serverSnapshotRef.current = boardSnapshot(response.board);
        syncReadyRef.current = false;
        setStatus('Offline-Kopie · schreibgeschützt.');
        return;
      }
      setStaleOfflineSnapshot(false);
      const { board: remoteBoard, exists } = response;
      if (exists) {
        serverSnapshotRef.current = boardSnapshot(remoteBoard);
        setBoard(remoteBoard);
        setStatus('Board von deinen Geräten synchronisiert.');
      } else if (!boardIsEmpty(localBoard)) {
        const saved = await saveBrainstormingBoard(localBoard);
        if (!active) return;
        serverSnapshotRef.current = boardSnapshot(saved.board);
        setStatus('Lokales Board für deine Geräte synchronisiert.');
      } else {
        serverSnapshotRef.current = boardSnapshot(localBoard);
      }
      syncReadyRef.current = true;
    }).catch(() => {
      if (active) setStatus('Synchronisierung nicht verfügbar. Das Board bleibt auf diesem Gerät gespeichert.');
    });

    const poll = window.setInterval(() => {
      if (!syncReadyRef.current || syncPendingRef.current) return;
      getBrainstormingBoard().then((response) => {
        if (!active) return;
        if (isOfflineFallback(response)) {
          setStaleOfflineSnapshot(true);
          setBoard(response.board);
          syncReadyRef.current = false;
          setStatus('Offline-Kopie · schreibgeschützt.');
          return;
        }
        const { board: remoteBoard, exists } = response;
        if (!exists) return;
        setStaleOfflineSnapshot(false);
        const remoteSnapshot = boardSnapshot(remoteBoard);
        if (remoteSnapshot === serverSnapshotRef.current) return;
        serverSnapshotRef.current = remoteSnapshot;
        setBoard(remoteBoard);
        setStatus('Board von einem anderen Gerät aktualisiert.');
      }).catch(() => {});
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(poll);
    };
  // Synchronize only when the dialog opens; changes are handled separately.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, readOnly, reloadEpoch]);

  useEffect(() => {
    if (readOnly || !open || !syncReadyRef.current) return undefined;
    const nextBoard = { cards, connections };
    const nextSnapshot = boardSnapshot(nextBoard);
    if (nextSnapshot === serverSnapshotRef.current) return undefined;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncPendingRef.current = true;
      saveBrainstormingBoard(nextBoard).then(({ board: savedBoard }) => {
        serverSnapshotRef.current = boardSnapshot(savedBoard);
        setStatus('Auf allen Geräten synchronisiert.');
      }).catch(() => {
        setStatus('Synchronisierung fehlgeschlagen. Änderungen bleiben auf diesem Gerät erhalten.');
      }).finally(() => { syncPendingRef.current = false; });
    }, 450);
    return () => window.clearTimeout(syncTimerRef.current);
  }, [open, cards, connections, readOnly]);


  useLayoutEffect(() => {
    if (!isBoardShown || !presentationRef.current || !connections.length) {
      setConnectionLayout({ width: 0, height: 0, connections: [] });
      return undefined;
    }

    let frame = 0;
    const measure = () => {
      frame = 0;
      const presentation = presentationRef.current;
      if (!presentation) return;
      const presentationRect = presentation.getBoundingClientRect();
      const measuredConnections = connections.map((connection) => {
        const sourceElement = cardElementsRef.current.get(connection.from);
        const targetElement = cardElementsRef.current.get(connection.to);
        if (!sourceElement || !targetElement) return null;
        const sourceRect = sourceElement.getBoundingClientRect();
        const targetRect = targetElement.getBoundingClientRect();
        const endpoint = brainstormingConnectionEndpoints(
          { x: sourceRect.left - presentationRect.left, y: sourceRect.top - presentationRect.top, width: sourceRect.width, height: sourceRect.height },
          { x: targetRect.left - presentationRect.left, y: targetRect.top - presentationRect.top, width: targetRect.width, height: targetRect.height },
        );
        return endpoint ? { id: connection.id, endpoint } : null;
      }).filter(Boolean);
      setConnectionLayout({
        width: Math.max(1, presentationRect.width),
        height: Math.max(1, presentationRect.height),
        connections: measuredConnections,
      });
    };
    const scheduleMeasure = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    scheduleMeasure();
    window.addEventListener('resize', scheduleMeasure);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleMeasure) : null;
    observer?.observe(presentationRef.current);
    cardElementsRef.current.forEach((element) => observer?.observe(element));
    return () => {
      window.removeEventListener('resize', scheduleMeasure);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [isBoardShown, cards, connections]);

  useEffect(() => {
    if (selectedConnectionId && !connections.some((connection) => connection.id === selectedConnectionId)) {
      setSelectedConnectionId(null);
    }
    if (!connections.length) setRemoveMode(false);
  }, [connections, selectedConnectionId]);

  const removeConnection = (connectionId) => {
    if (readOnly || !connectionId) return;
    setBoard((current) => ({ ...current, connections: current.connections.filter((connection) => connection.id !== connectionId) }));
    setSelectedConnectionId(null);
    setStatus('Pfeilverbindung entfernt.');
  };

  const removeSelectedConnection = () => removeConnection(selectedConnectionId);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    inputRef.current?.focus();
    const onKeyDown = (event) => {
      if (presentationOwnsInput(event)) return;
      if (readOnly && event.key !== 'Escape' && event.key !== 'Tab') return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (isBoardShown) {
          setBoardShown(false);
          setArrowMode(false);
          setRemoveMode(false);
          setArrowSourceId(null);
          setContextMenu(null);
          return;
        }
        if (arrowMode || arrowSourceId) {
          setArrowMode(false); setArrowSourceId(null); setStatus('Pfeilverbindung abgebrochen.');
          return;
        }
        if (removeMode) {
          setRemoveMode(false); setStatus('Entfernenmodus beendet.');
          return;
        }
        onCloseRef.current();
      }
      if (selectedConnectionId && ['Enter', 'Delete', 'Backspace'].includes(event.key) && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(event.target?.tagName)) {
        event.preventDefault();
        removeSelectedConnection();
        return;
      }
      if (event.key.toLowerCase() === 'a' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(event.target?.tagName)) {
        if (!isBoardShown) return;
        event.preventDefault(); setArrowMode((active) => !active); setRemoveMode(false); setArrowSourceId(null);
        setStatus(arrowMode ? 'Pfeilmodus beendet.' : 'Pfeilmodus aktiv: Quelle und Ziel anklicken.');
      }
      if (event.key.toLowerCase() === 'r' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(event.target?.tagName)) {
        if (!isBoardShown || !connections.length) return;
        event.preventDefault(); setRemoveMode((active) => !active); setArrowMode(false); setArrowSourceId(null);
        setStatus(removeMode ? 'Entfernenmodus beendet.' : 'Entfernenmodus aktiv: Klicke auf einen Pfeil, um ihn zu löschen.');
      }
      if (event.key !== 'Tab') return;
      const controls = [...(dialogRef.current?.querySelectorAll('input, button:not(:disabled), [tabindex="0"]') || [])];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      previousFocus?.focus?.();
    };
  }, [open, arrowMode, arrowSourceId, removeMode, isBoardShown, selectedConnectionId, connections.length, readOnly]);

  if (!open) return null;

  const addTerm = (event) => {
    event.preventDefault();
    if (readOnly) return;
    const term = input.trim();
    if (!term) return;
    setBoard((current) => ({ ...current, cards: [...current.cards, {
      id: crypto.randomUUID?.() || `term-${Date.now()}`,
      text: term,
      groupId: null,
      color: null,
      position: defaultPosition(current.cards.length),
    }] }));
    setInput('');
    setStatus(`„${term}“ hinzugefügt.`);
  };

  const removeTerm = (id) => {
    if (readOnly) return;
    const removed = cards.find((card) => card.id === id);
    setSelectedConnectionId(null);
    setBoard((current) => ({
      cards: current.cards.filter((card) => card.id !== id),
      connections: current.connections.filter((connection) => connection.from !== id && connection.to !== id),
    }));
    setStatus(`„${removed?.text || 'Begriff'}“ entfernt.`);
  };

  const clearBoard = () => {
    if (readOnly) return;
    setBoardShown(false);
    setArrowMode(false);
    setRemoveMode(false);
    setArrowSourceId(null);
    setContextMenu(null);
    setSelectedConnectionId(null);
    setSelectedCardIds(new Set());
    setBoard({ cards: [], connections: [] });
    setStatus('Das Board wurde geleert.');
  };

  const defaultPosition = (index) => {
    const viewportWidth = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const columns = Math.max(1, Math.min(4, Math.floor((viewportWidth - 120) / 280)));
    return {
      x: 48 + (index % columns) * Math.max(220, Math.min(320, (viewportWidth - 96) / columns)),
      y: 120 + Math.floor(index / columns) * 150,
    };
  };

  const positionCard = (event, card, index) => {
    if (readOnly || !isBoardShown || event.button !== 0) return;
    if (event.target.closest('button')) return;
    if (arrowMode) {
      event.preventDefault(); event.stopPropagation();
      if (!arrowSourceId) {
        setArrowSourceId(card.id); setStatus(`„${card.text}“ als Pfeilquelle gewählt. Wähle jetzt das Ziel.`);
      } else if (arrowSourceId === card.id) {
        setArrowSourceId(null); setStatus('Pfeilquelle abgewählt.');
      } else {
        const existing = connections.find((connection) => connection.from === arrowSourceId && connection.to === card.id);
        setBoard((current) => ({ ...current, connections: existing
          ? current.connections.filter((connection) => connection.id !== existing.id)
          : [...current.connections, { id: `${arrowSourceId}->${card.id}`, from: arrowSourceId, to: card.id }] }));
        setArrowSourceId(null);
        setStatus(existing ? 'Pfeilverbindung entfernt.' : 'Pfeilverbindung erstellt.');
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const position = card.position || defaultPosition(index);
    layoutDragRef.current = { id: card.id, startX: event.clientX, startY: event.clientY, position };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const movePositionedCard = (event) => {
    const drag = layoutDragRef.current;
    if (!drag) return;
    event.preventDefault();
    const maxX = Math.max(16, window.innerWidth - 120);
    const maxY = Math.max(80, window.innerHeight - 80);
    const position = {
      x: Math.round(Math.max(16, Math.min(maxX, drag.position.x + event.clientX - drag.startX))),
      y: Math.round(Math.max(80, Math.min(maxY, drag.position.y + event.clientY - drag.startY))),
    };
    setBoard((current) => ({ ...current, cards: current.cards.map((card) => (card.id === drag.id ? { ...card, position } : card)) }));
  };

  const finishPositioning = (event) => {
    if (!layoutDragRef.current) return;
    event.preventDefault();
    layoutDragRef.current = null;
    setStatus('Position gespeichert. Mit Rechtsklick kannst du Farbe oder Gruppe festlegen.');
  };

  const setCardColor = (color) => {
    if (readOnly || !contextMenu) return;
    const cardIds = new Set(contextMenu.cardIds);
    setBoard((current) => ({ ...current, cards: current.cards.map((card) => (cardIds.has(card.id) ? { ...card, color } : card)) }));
    setContextMenu(null);
    setStatus(color ? `Farbe für ${cardIds.size} Begriff${cardIds.size === 1 ? '' : 'e'} zugeordnet.` : 'Eigene Farbe entfernt.');
  };

  const setCardGroup = (groupId) => {
    if (readOnly || !contextMenu) return;
    const cardIds = new Set(contextMenu.cardIds);
    setBoard((current) => ({ ...current, cards: current.cards.map((card) => (cardIds.has(card.id) ? { ...card, groupId } : card)) }));
    setContextMenu(null);
    setStatus(groupId ? `Gruppe „${groupId}“ für ${cardIds.size} Begriff${cardIds.size === 1 ? '' : 'e'} zugeordnet.` : 'Gruppenzuordnung entfernt.');
  };

  const startEditingCard = (card) => {
    if (readOnly || !isBoardShown || arrowMode) return;
    setEditingCardId(card.id);
    setEditingText(card.text);
  };

  const saveCardText = () => {
    const text = editingText.trim();
    if (readOnly || !editingCardId) return;
    if (text) {
      setBoard((current) => ({ ...current, cards: current.cards.map((card) => (card.id === editingCardId ? { ...card, text } : card)) }));
      setStatus('Begriff aktualisiert.');
    }
    setEditingCardId(null);
    setEditingText('');
  };

  const createGroup = () => {
    if (readOnly) return;
    const name = window.prompt('Name der neuen Gruppe:')?.trim();
    if (!name) return;
    setCardGroup(name.slice(0, 60));
  };

  const openContextMenu = (event, card) => {
    if (readOnly) return;
    event.preventDefault();
    layoutDragRef.current = null;
    const bounds = presentationRef.current?.getBoundingClientRect();
    const cardIds = selectedCardIds.has(card.id) ? [...selectedCardIds] : [card.id];
    if (!selectedCardIds.has(card.id)) setSelectedCardIds(new Set(cardIds));
    setContextMenu({
      cardId: card.id,
      cardIds,
      x: isBoardShown ? event.clientX : event.clientX - (bounds?.left || 0),
      y: isBoardShown ? event.clientY : event.clientY - (bounds?.top || 0),
    });
  };

  const selectedCardsInRect = (rect) => new Set(cards.flatMap((card) => {
    const element = cardElementsRef.current.get(card.id);
    const presentation = presentationRef.current;
    if (!element || !presentation) return [];
    const cardRect = element.getBoundingClientRect();
    const presentationRect = presentation.getBoundingClientRect();
    const left = cardRect.left - presentationRect.left;
    const top = cardRect.top - presentationRect.top;
    const intersects = left < rect.x + rect.width && left + cardRect.width > rect.x
      && top < rect.y + rect.height && top + cardRect.height > rect.y;
    return intersects ? [card.id] : [];
  }));

  const startSelection = (event) => {
    if (!isBoardShown || arrowMode || removeMode || event.button !== 0
      || event.target.closest('.lm-brainstorm-chip, .lm-brainstorm-connections, button, input, .lm-brainstorm-context-menu')) return;
    const bounds = presentationRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const start = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    selectionDragRef.current = { start, selectedIds: new Set() };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setSelectedCardIds(new Set());
    setSelectionRect({ x: start.x, y: start.y, width: 0, height: 0 });
  };

  const moveSelection = (event) => {
    const drag = selectionDragRef.current;
    const bounds = presentationRef.current?.getBoundingClientRect();
    if (!drag || !bounds) return;
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const rect = { x: Math.min(drag.start.x, x), y: Math.min(drag.start.y, y), width: Math.abs(x - drag.start.x), height: Math.abs(y - drag.start.y) };
    const selectedIds = selectedCardsInRect(rect);
    drag.selectedIds = selectedIds;
    setSelectedCardIds(selectedIds);
    setSelectionRect(rect);
  };

  const finishSelection = () => {
    const drag = selectionDragRef.current;
    selectionDragRef.current = null;
    setSelectionRect(null);
    if (readOnly || !drag || drag.selectedIds.size < 2) return;
    const name = window.prompt(`Name für die Gruppe mit ${drag.selectedIds.size} Begriffen:`)?.trim();
    if (!name) {
      setStatus(`${drag.selectedIds.size} Begriffe ausgewählt. Rechtsklick für Farbe oder Gruppe.`);
      return;
    }
    const groupId = name.slice(0, 60);
    setBoard((current) => ({ ...current, cards: current.cards.map((card) => (drag.selectedIds.has(card.id) ? { ...card, groupId } : card)) }));
    setStatus(`Gruppe „${groupId}“ erstellt.`);
  };

  const menuGroups = [...new Set(cards.map((card) => card.groupId).filter(Boolean))];
  const topmostCardId = topmostBrainstormingCardId(cards, defaultPosition);
  const cardById = new Map(cards.map((card, index) => [card.id, { card, position: card.position || defaultPosition(index) }]));
  const boardWidth = connectionLayout.width || (typeof window === 'undefined' ? 1280 : window.innerWidth);
  const boardHeight = connectionLayout.height || (typeof window === 'undefined' ? 720 : Math.max(window.innerHeight, ...cards.map((card, index) => (card.position || defaultPosition(index)).y + 180)));

  const showBoard = () => {
    setBoardShown(true);
    setContextMenu(null);
  };

  const closeBoard = () => {
    setBoardShown(false);
    setArrowMode(false);
    setRemoveMode(false);
    setArrowSourceId(null);
    setContextMenu(null);
    setSelectedCardIds(new Set());
  };

  const toggleArrowMode = () => {
    if (readOnly || !isBoardShown) return;
    setArrowMode((active) => !active);
    setRemoveMode(false);
    setArrowSourceId(null);
    setStatus(arrowMode ? 'Pfeilmodus beendet.' : 'Pfeilmodus aktiv: Quelle und Ziel anklicken.');
  };

  const toggleRemoveMode = () => {
    if (readOnly || !isBoardShown || !connections.length) return;
    setRemoveMode((active) => !active);
    setArrowMode(false);
    setArrowSourceId(null);
    setStatus(removeMode ? 'Entfernenmodus beendet.' : 'Entfernenmodus aktiv: Klicke auf einen Pfeil, um ihn zu löschen.');
  };

  return createPortal(
    <div className="lm-qr-tool-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className="lm-qr-tool lm-brainstorm-board" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="lm-qr-tool-header">
          <div>
            <span className="lm-qr-tool-eyebrow">Unterrichtstool</span>
            <h2 id={titleId}>Brainstorming-Board</h2>
          </div>
          <button className="lm-icon-host lm-tool-button" type="button" onClick={onClose} aria-label="Brainstorming-Board schließen" title="Schließen"><ToolIcon name="close" /></button>
        </header>
        <div className="lm-qr-tool-content lm-brainstorm-board-content">
          <p className="lm-brainstorm-board-intro">Sammle Begriffe und Ideen auf einem Board. Deine Einträge bleiben auf diesem Gerät gespeichert.</p>
          {readOnly && <p className="lm-brainstorm-board-status" role="status">Offline-Kopie · schreibgeschützt. Änderungen sind erst wieder online möglich.</p>}
          <form className="lm-brainstorm-board-form" onSubmit={addTerm}>
            <label htmlFor="lm-brainstorm-board-term">Begriff hinzufügen</label>
            <div className="lm-brainstorm-board-entry">
              <input
                ref={inputRef}
                id="lm-brainstorm-board-term"
                type="text"
                disabled={readOnly}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="z. B. Nachhaltigkeit"
                autoComplete="off"
                maxLength={120}
              />
              <button className="lm-icon-host lm-tool-button" type="submit" disabled={readOnly || !input.trim()}><ToolIcon name="plus" plain />Hinzufügen</button>
            </div>
          </form>
          <div className="lm-brainstorm-board-heading">
            <h3>Gesammelte Begriffe</h3>
            <div className="lm-brainstorm-board-actions">
              <button type="button" className="lm-brainstorm-fullscreen lm-icon-host lm-tool-button" onClick={showBoard} disabled={!cards.length}><ToolIcon name="board" />Tafel zeigen</button>
              <button className="lm-icon-host lm-tool-button" type="button" aria-pressed={arrowMode} onClick={toggleArrowMode} disabled={readOnly || !isBoardShown}><ToolIcon name="connect" />Pfeile (A)</button>
              <button className="lm-icon-host lm-tool-button" type="button" aria-pressed={removeMode} onClick={toggleRemoveMode} disabled={readOnly || !isBoardShown || !connections.length}><ToolIcon name="disconnect" />Entfernen (R)</button>
              <button type="button" className="lm-brainstorm-clear lm-icon-host lm-tool-button" onClick={clearBoard} disabled={readOnly || !cards.length}><ToolIcon name="trash" />Board leeren</button>
            </div>
          </div>
          {cards.length ? (
            <div ref={presentationRef} className={`lm-brainstorm-presentation${isBoardShown ? ' is-board-display' : ''}`} aria-label="Gesammelte Begriffe" onPointerDown={(event) => { setContextMenu(null); startSelection(event); }} onPointerMove={moveSelection} onPointerUp={finishSelection} onPointerCancel={finishSelection}>
              {isBoardShown && <header className="lm-brainstorm-board-display-header">
                <div>
                  <span>Brainstorming-Board</span>
                  <strong>Tafelansicht</strong>
                </div>
                <div className="lm-brainstorm-board-display-actions">
                  <button className="lm-icon-host lm-tool-button" type="button" aria-pressed={arrowMode} onClick={toggleArrowMode} disabled={readOnly}><ToolIcon name="connect" />Pfeile (A)</button>
                  <button className="lm-icon-host lm-tool-button" type="button" aria-pressed={removeMode} onClick={toggleRemoveMode} disabled={readOnly || !connections.length}><ToolIcon name="disconnect" />Entfernen (R)</button>
                  <button className="lm-icon-host lm-tool-button" type="button" onClick={clearBoard} disabled={readOnly || !cards.length}><ToolIcon name="trash" />Board leeren</button>
                  <button type="button" className="lm-brainstorm-board-display-close lm-icon-host lm-tool-button" onClick={closeBoard}><ToolIcon name="shrink" plain />Tafel schließen</button>
                </div>
              </header>}
              <p className="lm-brainstorm-grouping-hint">
                {isBoardShown
                  ? (readOnly ? 'Offline-Kopie: Die Tafel kann angesehen, aber nicht verändert werden.' : 'Ziehe Begriffe frei über die Tafel. Ziehe auf einer freien Fläche einen Rahmen über mehrere Begriffe, um sie zu gruppieren. Rechtsklick auf die Auswahl vergibt Gruppe oder Farbe. Mit A verbindest du Begriffe per Pfeil; mit R löschst du Pfeile per Klick.')
                  : (readOnly ? 'Offline-Kopie: Gespeicherte Begriffe sind schreibgeschützt.' : 'Öffne „Tafel zeigen“ für die interaktive Tafel. Mit Rechtsklick kannst du Farbe und Gruppe festlegen.')}
              </p>
              {isBoardShown && connections.length > 0 && connectionLayout.connections.length > 0 && <svg className="lm-brainstorm-connections" viewBox={`0 0 ${boardWidth} ${boardHeight}`} aria-label="Pfeilverbindungen">
                <defs><marker id="lm-brainstorm-arrowhead" markerWidth="10" markerHeight="8" refX="8" refY="4" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L10,4 L0,8 z" /></marker></defs>
                {connectionLayout.connections.map(({ id, endpoint }) => {
                  const connection = connections.find((item) => item.id === id);
                  const source = cardById.get(connection?.from)?.card.text || 'Quelle';
                  const target = cardById.get(connection?.to)?.card.text || 'Ziel';
                  return <g key={id}>
                    <line
                      className={id === selectedConnectionId ? 'lm-brainstorm-connection--selected' : undefined}
                      x1={endpoint.x1}
                      y1={endpoint.y1}
                      x2={endpoint.x2}
                      y2={endpoint.y2}
                      markerEnd="url(#lm-brainstorm-arrowhead)"
                    />
                    <line
                      className="lm-brainstorm-connection-hitbox"
                      x1={endpoint.x1}
                      y1={endpoint.y1}
                      x2={endpoint.x2}
                      y2={endpoint.y2}
                      role="button"
                      tabIndex={0}
                      aria-label={`Pfeil von ${source} nach ${target}. Mit Enter, Entf oder Rücktaste entfernen.`}
                      aria-pressed={id === selectedConnectionId || removeMode}
                      onClick={(event) => {
                        if (readOnly) {
                          event.currentTarget.focus({ preventScroll: true });
                          setSelectedConnectionId(id);
                          return;
                        }
                        if (removeMode) {
                          event.preventDefault();
                          event.stopPropagation();
                          removeConnection(id);
                          return;
                        }
                        event.currentTarget.focus({ preventScroll: true });
                        setSelectedConnectionId(id);
                        setStatus('Pfeilverbindung ausgewählt. Mit „Pfeil entfernen“ oder Enter, Entf bzw. Rücktaste löschen.');
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        removeConnection(id);
                      }}
                      onKeyDown={(event) => {
                        if (!['Enter', 'Delete', 'Backspace'].includes(event.key)) return;
                        event.preventDefault();
                        event.stopPropagation();
                        removeSelectedConnection();
                      }}
                    />
                  </g>;
                })}
              </svg>}
              {isBoardShown && selectedConnectionId && <button type="button" className="lm-brainstorm-remove-connection lm-icon-host lm-tool-button" disabled={readOnly} onClick={removeSelectedConnection}><ToolIcon name="disconnect" />Pfeil entfernen</button>}
              {isBoardShown && selectionRect && <div className="lm-brainstorm-selection" style={{ left: `${selectionRect.x}px`, top: `${selectionRect.y}px`, width: `${selectionRect.width}px`, height: `${selectionRect.height}px` }} aria-hidden="true" />}
              <ul className="lm-brainstorm-chips">
              {cards.map((card, index) => {
                const position = card.position || defaultPosition(index);
                return (
                <li
                  className={`lm-brainstorm-chip lm-brainstorm-chip--${groupTone(card.color || card.groupId)}${card.id === topmostCardId ? ' lm-brainstorm-chip--topmost' : ''}${card.id === arrowSourceId ? ' lm-brainstorm-chip--arrow-source' : ''}${selectedCardIds.has(card.id) ? ' lm-brainstorm-chip--selected' : ''}`}
                  data-group={card.groupId || 'single'}
                  key={card.id}
                  ref={(element) => {
                    if (element) cardElementsRef.current.set(card.id, element);
                    else cardElementsRef.current.delete(card.id);
                  }}
                  style={isBoardShown ? { '--brainstorm-x': `${position.x}px`, '--brainstorm-y': `${position.y}px` } : undefined}
                  onContextMenu={(event) => openContextMenu(event, card)}
                  onPointerDown={(event) => positionCard(event, card, index)}
                  onPointerMove={movePositionedCard}
                  onPointerUp={finishPositioning}
                  onPointerCancel={finishPositioning}
                >
                  {editingCardId === card.id ? (
                    <input
                      className="lm-brainstorm-card-editor"
                      disabled={readOnly}
                      value={editingText}
                      onChange={(event) => setEditingText(event.target.value)}
                      onPointerDown={(event) => event.stopPropagation()}
                      onBlur={saveCardText}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') { event.preventDefault(); saveCardText(); }
                        if (event.key === 'Escape') { event.preventDefault(); setEditingCardId(null); setEditingText(''); }
                      }}
                      aria-label="Begriff bearbeiten"
                      autoFocus
                    />
                  ) : <span onDoubleClick={() => startEditingCard(card)} title={readOnly ? undefined : 'Doppelklick zum Bearbeiten'}>{card.text}</span>}
                  <button className="lm-icon-host lm-tool-button" type="button" disabled={readOnly} onPointerDown={(event) => event.stopPropagation()} onClick={() => removeTerm(card.id)} aria-label={`„${card.text}“ entfernen`} title="Begriff entfernen"><ToolIcon name="close" /></button>
                </li>
                );
              })}
              </ul>
              {contextMenu && (
                <div
                  className="lm-brainstorm-context-menu"
                  role="menu"
                  aria-label="Begriff zuordnen"
                  style={{ left: `${Math.min(contextMenu.x, window.innerWidth - 260)}px`, top: `${Math.min(contextMenu.y, window.innerHeight - 380)}px` }}
                  onPointerDown={(event) => event.stopPropagation()}
                >
                  <strong>{contextMenu.cardIds.length > 1 ? `${contextMenu.cardIds.length} Begriffe auswählen` : 'Begriff zuordnen'}</strong>
                  <strong>Farbe</strong>
                  <div className="lm-brainstorm-color-options">
                    <button type="button" disabled={readOnly} className="lm-brainstorm-color-option lm-brainstorm-color-option--none lm-icon-host lm-tool-button" onClick={() => setCardColor(null)}><ToolIcon name="none" />Keine</button>
                    {BRAINSTORMING_CARD_COLORS.map((color) => (
                      <button type="button" disabled={readOnly} className={`lm-brainstorm-color-option lm-brainstorm-color-option--${color}`} onClick={() => setCardColor(color)} key={color}>{color}</button>
                    ))}
                  </div>
                  <strong>Gruppe</strong>
                  <button type="button" disabled={readOnly} className="lm-brainstorm-context-action lm-icon-host lm-tool-button" onClick={createGroup}><ToolIcon name="group" />Neue Gruppe…</button>
                  {menuGroups.map((groupId) => <button type="button" disabled={readOnly} className="lm-brainstorm-context-action" onClick={() => setCardGroup(groupId)} key={groupId}>{groupId}</button>)}
                  <button type="button" disabled={readOnly} className="lm-brainstorm-context-action lm-icon-host lm-tool-button" onClick={() => setCardGroup(null)}><ToolIcon name="ungroup" />Keine Gruppe</button>
                  <button type="button" disabled={readOnly} className="lm-brainstorm-context-action lm-brainstorm-context-action--danger lm-icon-host lm-tool-button" onClick={() => { const { cardId } = contextMenu; setContextMenu(null); removeTerm(cardId); }}><ToolIcon name="trash" />Begriff entfernen</button>
                </div>
              )}
            </div>
          ) : (
            <p className="lm-brainstorm-empty">Noch keine Begriffe. Ergänze deine ersten Ideen oben.</p>
          )}
          <p className="lm-qr-tool-status" role="status" aria-live="polite">{status}</p>
        </div>
      </section>
    </div>,
    document.body,
  );
}
