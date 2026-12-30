import { ink } from '../lib/ink';
import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from '../lib/workspaceSurface';
import FolderIcon from './FolderIcon';
import FileBadge from './FileBadge';
import { detectKind, compareFolderNames } from '../constants/structure';
import { useLang } from '../contexts/LangContext';

const INDENT = 20;   // px per depth level
const ROW_H = 30;    // approximate row height for tree line calculation

// ── Tree builder ───────────────────────────────────────────────────────────
function buildTree(folders, parentId = null) {
  const pid = parentId === null ? null : parentId;
  return folders
    .filter((f) => (f.parent_id ?? null) === pid)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || compareFolderNames(a, b))
    .map((f) => ({ ...f, children: buildTree(folders, f.id) }));
}

// ── Main Sidebar ───────────────────────────────────────────────────────────
const FOLDER_COLORS = [
  null,
  '#EF4444', '#F97316', '#EAB308', '#22C55E',
  '#14B8A6', '#3B82F6', '#8B5CF6', '#EC4899', '#6B7280',
];

export default function Sidebar({
  subject, subjects = [], groups, folders, loading = false, width = 260,
  showSubjects = true, showPrintReady = true,
  activeFolderId, onFolderSelect,
  activeSubjectId, onSubjectSelect,
  onNewFolder, onNewFolderInGroup, onNewSubfolder, onNewOrdner, onNewHauptordner,
  onRenameFolder, onDeleteFolder,
  onReorderFolders, onToggleFavorite,
  onSetFolderColor,
  onMoveFileToFolder,
  onPrintReady,
  onMoveFolder,
  appNavigation = null, showCustomApps = true,
  customApps = [], onAddCustomApp, onOpenCustomApp, onRemoveCustomApp, customAppsSyncStatus,

}) {
  const { t } = useLang();
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(null);
  const [fileDropTargetId, setFileDropTargetId] = useState(null);
  const [draggingFileName, setDraggingFileName] = useState('');
  const [folderDropTarget, setFolderDropTarget] = useState(null);
  const [draggingFolderId, setDraggingFolderId] = useState(null);
  const accent = subject.color;
  const subjectList = (subjects.length ? subjects : [subject]).filter(Boolean);

  const handleDragOver = (e, folderId) => {
    if (e.dataTransfer.types.includes('text/x-lm-file-id')) {
      e.preventDefault();
      setDraggingFileName(e.dataTransfer.getData('text/plain') || '');
      setFileDropTargetId(folderId);
    } else if (e.dataTransfer.types.includes('text/x-lm-folder-id')) {
      e.preventDefault();
      const sourceId = Number(e.dataTransfer.getData('text/x-lm-folder-id'));
      if (!sourceId || sourceId === folderId) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const relativeY = (e.clientY - rect.top) / Math.max(rect.height, 1);
      const placement = relativeY < 0.25 ? 'before' : relativeY > 0.75 ? 'after' : 'inside';
      setFolderDropTarget({ id: folderId, placement });
    }
  };

  const handleFileDrop = async (e, folderId) => {
    e.preventDefault();
    const fileId = Number(e.dataTransfer.getData('text/x-lm-file-id'));
    if (Number.isInteger(fileId) && fileId > 0 && folderId) {
      await onMoveFileToFolder?.(fileId, folderId);
    }
    setFileDropTargetId(null);
    setDraggingFileName('');
  };

  const handleFolderDrop = async (e, targetFolderId) => {
    e.preventDefault();
    const sourceFolderId = Number(e.dataTransfer.getData('text/x-lm-folder-id'));
    const target = folders.find((folder) => folder.id === targetFolderId);
    const source = folders.find((folder) => folder.id === sourceFolderId);
    const placement = folderDropTarget?.id === targetFolderId ? folderDropTarget.placement : 'inside';

    if (!source || !target || source.id === target.id) {
      setFolderDropTarget(null);
      setDraggingFolderId(null);
      return;
    }

    await onMoveFolder?.(source.id, target.id, placement);
    setFolderDropTarget(null);
    setDraggingFolderId(null);
  };

  const clearDrop = () => {
    setFileDropTargetId(null);
    setDraggingFileName('');
    setFolderDropTarget(null);
  };

  return (
    <div className="lm-sidebar" style={{
      width: collapsed ? 52 : width,
      height: '100%', minHeight: 0,
      background: 'var(--c-surface)',
      borderRight: '1px solid var(--c-border)',
      flexShrink: 0, display: 'flex', flexDirection: 'column',
      transition: collapsed ? 'width .22s cubic-bezier(.4,.7,.3,1)' : 'none',
      overflow: 'hidden',
    }}>
      {/* Subjects */}
      {showSubjects && <div style={{
        padding: collapsed ? '8px 4px 6px' : '10px 10px 8px',
        borderBottom: '1px solid var(--c-border)',
        flexShrink: 0,
      }}>
        {!collapsed && subject.id !== 'workspace' && (
          <div style={{
            fontSize: 10, fontWeight: 700, letterSpacing: 0.7,
            textTransform: 'uppercase', color: 'var(--c-text-3)',
            marginBottom: 8, padding: '0 6px',
          }}>
            Fächer
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {subjectList.map((s) => {
            const on = s.id === activeSubjectId;
            return (
              <button
                key={s.id}
                className="lm-sidebar-interactive-control"
                onClick={() => onSubjectSelect?.(s.id)}
                aria-current={on ? 'page' : undefined}
                title={t('subject.' + s.id)}
                style={{
                  height: collapsed ? 30 : 34,
                  width: '100%',
                  border: '1px solid',
                  borderColor: on ? `${s.color}66` : 'var(--c-border)',
                  borderRadius: 8,
                  background: on ? `${s.color}14` : 'transparent',
                  color: on ? 'var(--c-text)' : 'var(--c-text-2)',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  gap: collapsed ? 0 : 8,
                  padding: collapsed ? 0 : '0 10px',
                  fontSize: collapsed ? 11 : 12,
                  fontWeight: on ? 700 : 600,
                  transition: 'background .12s, border-color .12s, color .12s',
                }}
                onMouseEnter={(e) => {
                  if (!on) e.currentTarget.style.background = 'var(--c-hover-2)';
                }}
                onMouseLeave={(e) => {
                  if (!on) e.currentTarget.style.background = 'transparent';
                }}
              >
                <span style={{
                  width: 8, height: 8, borderRadius: 3, background: s.color,
                  flexShrink: 0,
                }} />
                {!collapsed && <span style={{ flex: 1, textAlign: 'left' }}>{t('subject.' + s.id)}</span>}
                {collapsed && <span style={{ fontSize: 10, letterSpacing: 0.2 }}>{s.short}</span>}
              </button>
            );
          })}
        </div>
      </div>}

      {showPrintReady && <button
        type="button"
        className="lm-sidebar-interactive-control"
        onClick={onPrintReady}
        title="Druckfertig"
        aria-label="Druckfertig"
        style={{
          margin: collapsed ? '8px 4px' : '10px 10px 2px', height: 34,
          border: '1px solid #0F766E88', borderRadius: 8,
          background: '#0F766E1F', color: ink('#0F766E'), cursor: 'pointer',
          fontFamily: 'inherit', fontSize: 12, fontWeight: 700,
          display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start',
          gap: 8, padding: collapsed ? 0 : '0 10px', flexShrink: 0,
        }}
      >
        <span aria-hidden="true" style={{ fontSize: 15 }}>▣</span>
        {!collapsed && <span>Druckfertig</span>}
      </button>}

      {appNavigation}
      {showCustomApps && <div style={{ padding: collapsed ? '8px 4px' : '10px', borderBottom: '1px solid var(--c-border)', flexShrink: 0 }}>
        {!collapsed && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--c-text-3)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: .7, marginBottom: 5 }}>
          <span>Meine Apps</span>
          <button type="button" onClick={onAddCustomApp} aria-label="App hinzufügen" title="App hinzufügen" style={{ border:  0, borderRadius: 6, background: 'var(--c-hover)', color: 'var(--c-text)', cursor: 'pointer', fontSize: 18, width: 26, height: 26 }}>+</button>
        </div>}
        {collapsed && <button type="button" onClick={onAddCustomApp} aria-label="App hinzufügen" title="App hinzufügen" style={{ width: 34, height: 30, border: 0, borderRadius: 6, background: 'transparent', color: 'var(--c-text-2)', cursor: 'pointer', fontSize: 18 }}>+</button>}
        {!collapsed && customAppsSyncStatus && customAppsSyncStatus !== 'saved' && <div role="status" style={{ fontSize: 11, color: 'var(--c-text-3)', padding: '4px 0' }}>
          {customAppsSyncStatus === 'pending' ? 'Synchronisierung ausstehend – erneuter Versuch automatisch.' : customAppsSyncStatus === 'loading' ? 'Apps werden synchronisiert …' : 'Synchronisierung nicht erreichbar – erneuter Versuch automatisch.'}
        </div>}
        {customApps.map((app) => <div key={app.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button type="button" onClick={() => onOpenCustomApp?.(app)} title={app.url} style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', border: 0, borderRadius: 6, padding: '7px 8px', textAlign: collapsed ? 'center' : 'left', background: 'transparent', color: 'var(--c-text-2)', cursor: 'pointer', font: 'inherit', fontSize: 12 }}>{collapsed ? '↗' : app.name}</button>
          {!collapsed && <button type="button" onClick={() => onRemoveCustomApp?.(app.id)} aria-label={`Remove ${app.name}`} title="Entfernen" style={{ border: 0, background: 'transparent', color: 'var(--c-text-3)', cursor: 'pointer' }}>×</button>}
        </div>)}
      </div>}


      {/* Header */}
      <div style={{
        height: 44, display: 'flex', alignItems: 'center',
        padding: collapsed ? '0' : '0 10px 0 16px',
        justifyContent: collapsed ? 'center' : 'space-between',
        borderBottom: '1px solid var(--c-border)', flexShrink: 0,
      }}>
        {!collapsed && subject.id !== 'workspace' && (
          <span style={{
            fontSize: 10, fontWeight: 600, letterSpacing: 0.7,
            textTransform: 'uppercase', color: 'var(--c-text-3)',
          }}>
            {t('subject.' + subject.id)}
          </span>
        )}
        <button
          className="lm-sidebar-interactive-control"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
          aria-label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
          style={{
            width: 26, height: 26, border: 'none', borderRadius: 6,
            background: 'transparent', color: 'var(--c-text-2)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--c-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path
              d={collapsed ? 'M4 3l4 4-4 4' : 'M10 3L6 7l4 4'}
              stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Tree area */}
      <div style={{
        flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden',
        overscrollBehavior: 'contain', scrollbarGutter: 'stable',
        padding: collapsed ? '8px 4px' : '8px 0',
      }}>

        {loading ? (
          <SidebarSkeleton collapsed={collapsed} accent={accent} />
        ) : (
          groups.map((g) => {
            const groupFolders = folders.filter((f) => f.group_name === g.name);
            const tree = buildTree(groupFolders);
            return (
              <div key={g.id} style={{ marginBottom: collapsed ? 6 : 14 }}>
                {!collapsed && (
                  <GroupHeader
                    group={g} accent={accent}
                    onAdd={() => onNewFolderInGroup?.(g.name)}
                    t={t}
                  />
                )}
                {tree.map((node) => (
                  <TreeNode
                    key={node.id}
                    node={node}
                    depth={0}
                    collapsed={collapsed}
                    accent={accent}
                    activeFolderId={activeFolderId}
                    onSelect={onFolderSelect}
                    onMenu={(folder, x, y) => setMenu({ folder, x, y })}
                    onToggleFavorite={onToggleFavorite}
                    fileDropTargetId={fileDropTargetId}
                    draggingFileName={draggingFileName}
                    folderDropTarget={folderDropTarget}
                    draggingFolderId={draggingFolderId}
                    onFolderDragStart={(id) => setDraggingFolderId(id)}
                    onFolderDragEnd={() => { setDraggingFolderId(null); setFolderDropTarget(null); }}
                    onDragOver={handleDragOver}
                    onFileDrop={handleFileDrop}
                    onFolderDrop={handleFolderDrop}
                    onDragLeave={clearDrop}
                    t={t}
                  />
                ))}
              </div>
            );
          })
        )}
      </div>

      {/* New folder button */}
      {!collapsed && onNewFolder && (
        <div style={{ padding: 10, borderTop: '1px solid var(--c-border)', flexShrink: 0 }}>
          <button
            className="lm-sidebar-interactive-control"
            onClick={onNewFolder}
            style={{
              width: '100%', height: 32, border: '1px dashed var(--c-border)',
              borderRadius: 7, background: 'transparent', cursor: 'pointer',
              fontSize: 12, color: 'var(--c-text-3)', fontFamily: 'inherit',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              transition: 'background .1s, color .1s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--c-hover)';
              e.currentTarget.style.color = 'var(--c-text)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--c-text-3)';
            }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
            {t('sidebar.new_folder')}
          </button>
        </div>
      )}

      {menu && (
        <FolderContextMenu
          folder={menu.folder}
          x={menu.x} y={menu.y}
          accent={accent}
          onClose={() => setMenu(null)}
          onRename={() => { onRenameFolder?.(menu.folder); setMenu(null); }}
          onDelete={() => { onDeleteFolder?.(menu.folder); setMenu(null); }}
          onNewHauptordner={() => { onNewHauptordner?.(menu.folder); setMenu(null); }}
          onNewOrdner={() => { onNewOrdner?.(menu.folder); setMenu(null); }}
          onNewSubfolder={() => { onNewSubfolder?.(menu.folder); setMenu(null); }}
          onSetColor={(color) => { onSetFolderColor?.(menu.folder.id, color); setMenu(null); }}
          t={t}
        />
      )}
    </div>
  );
}

// ── TreeNode ───────────────────────────────────────────────────────────────
function TreeNode({
  node, depth, collapsed, accent, activeFolderId,
  onSelect, onMenu, onToggleFavorite,
  fileDropTargetId, draggingFileName,
  folderDropTarget, draggingFolderId,
  onFolderDragStart, onFolderDragEnd,
  onDragOver, onFileDrop, onFolderDrop, onDragLeave,
  t,
}) {
  const [expanded, setExpanded] = useState(false);
  const [flyoutPosition, setFlyoutPosition] = useState(null);
  const [hovered, setHovered] = useState(false);
  const rowRef = useRef(null);

  const hasChildren = node.children?.length > 0;
  const isActive = node.id === activeFolderId;
  const isFileDrop = node.id === fileDropTargetId;
  const isFolderDrop = node.id === folderDropTarget?.id && draggingFolderId !== node.id;
  const folderDropPlacement = isFolderDrop ? folderDropTarget.placement : null;
  const isDragging = node.id === draggingFolderId;
  const isFav = !!node.is_favorite;
  const nodeAccent = node.color || accent;

  useEffect(() => {
    if (isActive) rowRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [isActive]);

  useLayoutEffect(() => {
    if (!expanded || !hasChildren || collapsed) return undefined;

    const updatePosition = () => {
      const rect = rowRef.current?.getBoundingClientRect();
      if (!rect) return;

      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const panelWidth = Math.min(280, Math.max(160, viewportWidth - 16));
      const estimatedHeight = Math.min(420, Math.max(ROW_H + 12, node.children.length * ROW_H + 12));
      const panelHeight = Math.min(estimatedHeight, viewportHeight - 16);
      const opensLeft = viewportWidth - rect.right < panelWidth + 8 && rect.left >= panelWidth + 8;
      const left = opensLeft ? rect.left - panelWidth - 4 : rect.right + 4;

      setFlyoutPosition({
        left: Math.max(8, Math.min(left, viewportWidth - panelWidth - 8)),
        top: Math.max(8, Math.min(rect.top, viewportHeight - panelHeight - 8)),
        width: panelWidth,
        maxHeight: panelHeight,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [collapsed, expanded, hasChildren, node.children.length]);

  const handleToggle = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setExpanded((v) => !v);
  };

  const handleClick = (e) => {
    onSelect(node, e.currentTarget.getBoundingClientRect());
    if (hasChildren) {
      setExpanded(true);
    }
  };

  return (
    <div className="lm-sidebar-tree-node">
      {/* Row */}
      <div
        ref={rowRef}
        style={{ position: 'relative' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Horizontal connector from parent's vertical line */}
        {!collapsed && depth > 0 && (
          <div
            style={{
              position: 'absolute',
              left: (depth - 1) * INDENT + 8,
              width: INDENT - 4,
              top: '50%',
              height: 1,
              background: 'var(--c-tree-line, var(--c-border))',
              pointerEvents: 'none',
            }}
          />
        )}

        {/* File drop highlight */}
        {isFileDrop && !collapsed && (
          <div className="lm-sidebar-drop-target lm-sidebar-file-drop-target" style={{
            position: 'absolute', inset: 0, borderRadius: 6,
            border: '2px solid var(--c-accent)', background: 'color-mix(in srgb, var(--c-accent) 13%, transparent)',
            pointerEvents: 'none', zIndex: 1,
          }}/>
        )}

        {/* Folder drop highlight */}
        {isFolderDrop && !collapsed && (
          <div className={`lm-sidebar-drop-target lm-sidebar-folder-drop-target is-${folderDropPlacement}`} style={{
            position: 'absolute',
            left: folderDropPlacement === 'inside' ? 0 : 4,
            right: folderDropPlacement === 'inside' ? 0 : 4,
            top: folderDropPlacement === 'after' ? 'auto' : folderDropPlacement === 'before' ? -1 : 0,
            bottom: folderDropPlacement === 'before' ? 'auto' : folderDropPlacement === 'after' ? -1 : 0,
            height: folderDropPlacement === 'inside' ? 'auto' : 3,
            borderRadius: folderDropPlacement === 'inside' ? 6 : 3,
            border: folderDropPlacement === 'inside' ? '2px solid var(--c-accent)' : 'none',
            background: folderDropPlacement === 'inside' ? 'color-mix(in srgb, var(--c-accent) 13%, transparent)' : 'var(--c-accent)',
            pointerEvents: 'none', zIndex: 1,
          }}/>
        )}

        <button
          onClick={handleClick}
          className={`lm-spring lm-sidebar-tree-button lm-sidebar-interactive-control${isDragging ? ' is-dragging' : ''}${isFileDrop || isFolderDrop ? ' is-drop-target' : ''}`}
          draggable={!collapsed}
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/x-lm-folder-id', String(node.id));
            e.dataTransfer.setData('text/plain', node.name);
            onFolderDragStart?.(node.id);
          }}
          onDragEnd={onFolderDragEnd}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && hasChildren) {
              setExpanded(false);
            } else if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
              e.preventDefault();
              handleClick(e);
            }
          }}
          onContextMenu={(e) => { e.preventDefault(); onMenu(node, e.clientX, e.clientY); }}
          style={{
            appearance: 'none', border: 'none', font: 'inherit', textAlign: 'left',
            width: collapsed ? 44 : '100%',
            paddingLeft: collapsed ? 0 : depth * INDENT + 4,
            paddingRight: collapsed ? 0 : 10,
            paddingTop: 5, paddingBottom: 5,
            margin: collapsed ? '2px auto' : 0,
            display: 'flex', alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            gap: 5, cursor: isDragging ? 'grabbing' : 'pointer',
            background: isActive ? `${nodeAccent}14` : 'transparent',
            borderLeft: !collapsed && isActive ? `3px solid ${nodeAccent}` : '3px solid transparent',
            borderRadius: collapsed ? 8 : 0,
            color: isActive ? 'var(--c-text)' : depth === 0 ? 'var(--c-text)' : 'var(--c-text-2)',
            fontSize: depth === 0 ? 13.5 : 12.5,
            fontWeight: isActive ? 700 : depth === 0 ? 600 : 400,
            transition: 'background .08s, color .08s, opacity .1s',
            minHeight: depth === 0 ? 34 : ROW_H,
            opacity: isDragging ? 0.4 : 1,
            userSelect: 'none',
          }}
          onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--c-hover-2)'; }}
          onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
          onDragOver={(e) => onDragOver(e, node.id)}
          onDrop={(e) => {
            e.stopPropagation();
            if (e.dataTransfer.getData('text/x-lm-folder-id')) {
              onFolderDrop(e, node.id);
            } else {
              onFileDrop(e, node.id);
            }
          }}
          onDragLeave={onDragLeave}
          aria-expanded={hasChildren ? expanded : undefined}
          aria-controls={hasChildren && expanded ? `lm-folder-flyout-${node.id}` : undefined}
          aria-current={isActive ? 'page' : undefined}
          aria-grabbed={isDragging}
        >
          {/* Expand toggle (only when not collapsed) */}
          {!collapsed && (
            <span
              onClick={hasChildren ? handleToggle : undefined}
              aria-label={hasChildren ? (expanded ? 'Ordner einklappen' : 'Ordner aufklappen') : undefined}
              aria-expanded={hasChildren ? expanded : undefined}
              style={{
                width: 14, height: 14, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: hasChildren ? 'pointer' : 'default',
                borderRadius: 3, color: 'var(--c-text-3)',
              }}
            >
              {hasChildren && (
                <svg
                  width="8" height="8" viewBox="0 0 8 8" fill="none"
                  style={{
                    transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
                    transition: 'transform .18s cubic-bezier(.4,.7,.3,1)',
                  }}
                >
                  <path d="M2 1.5l3.5 2.5L2 6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </span>
          )}

          <FolderIcon
            color={isFileDrop ? '#22C55E' : isFolderDrop ? accent : isActive ? nodeAccent : depth === 0 ? nodeAccent + 'dd' : hovered ? nodeAccent + 'cc' : (node.color ? node.color + '99' : 'var(--c-text-3)')}
            size={depth === 0 ? 16 : 14}
          />

          {!collapsed && (
            <span title={node.name} style={{
              flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              lineHeight: 1.35,
            }}>
              {node.name}
            </span>
          )}

          {!collapsed && !hovered && (
            <span style={{
              fontSize: 9, color: isFav ? '#F59E0B' : 'var(--c-text-3)',
              fontFamily: '"DM Mono", monospace', flexShrink: 0, marginLeft: 2,
            }}>
              {isFav ? '★' : (node.total_size_bytes > 0 ? fmtSize(node.total_size_bytes) : (node.file_count > 0 ? node.file_count : ''))}
            </span>
          )}
        </button>

        {/* Hover action buttons */}
        {!collapsed && hovered && (
          <div style={{
            position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)',
            display: 'flex', gap: 2,
          }}>
            <button
              onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); onToggleFavorite?.(node.id); }}
              title={isFav ? t('sidebar.unpin') : t('sidebar.pin')}
              aria-label={isFav ? t('sidebar.unpin') : t('sidebar.pin')}
              style={hoverBtnStyle(isFav ? 'rgba(245,158,11,0.15)' : undefined, isFav ? '#F59E0B' : undefined)}
            >
              {isFav ? '★' : '☆'}
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onMenu(node, e.clientX, e.clientY); }}
              style={hoverBtnStyle()}
            >⋯</button>
          </div>
        )}
      </div>

      {/* Children open in a viewport-aware flyout, so every level stays beside its parent. */}
      {!collapsed && hasChildren && expanded && flyoutPosition && createPortal(
        <FolderFlyout
          id={`lm-folder-flyout-${node.id}`}
          position={flyoutPosition}
          onClose={() => setExpanded(false)}
        >
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={0}
              collapsed={collapsed}
              accent={accent}
              activeFolderId={activeFolderId}
              onSelect={onSelect}
              onMenu={onMenu}
              onToggleFavorite={onToggleFavorite}
              fileDropTargetId={fileDropTargetId}
              draggingFileName={draggingFileName}
              folderDropTarget={folderDropTarget}
              draggingFolderId={draggingFolderId}
              onFolderDragStart={onFolderDragStart}
              onFolderDragEnd={onFolderDragEnd}
              onDragOver={onDragOver}
              onFileDrop={onFileDrop}
              onFolderDrop={onFolderDrop}
              onDragLeave={onDragLeave}
              t={t}
            />
          ))}
        </FolderFlyout>,
        document.body,
      )}
    </div>
  );
}

// ── Folder flyout ─────────────────────────────────────────────────────────
function FolderFlyout({ id, position, onClose, children }) {
  return (
    <div
      id={id}
      role="group"
      aria-label="Unterordner"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      style={{
        position: 'fixed', left: position.left, top: position.top,
        width: position.width, maxHeight: position.maxHeight,
        overflowY: 'auto', overflowX: 'hidden', zIndex: 1000,
        padding: '6px 0', background: 'var(--c-surface)',
        border: '1px solid var(--c-border)', borderRadius: 8,
        boxShadow: '0 12px 28px rgba(0, 0, 0, 0.18)',
      }}
    >
      {children}
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────
function hoverBtnStyle(bg, color) {
  return {
    width: 20, height: 20, border: 'none', borderRadius: 4,
    background: bg || 'var(--c-hover)', color: color || 'var(--c-text-3)',
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 11, fontFamily: 'inherit',
  };
}

function fmtSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}K`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
}

// ── Sub-components ─────────────────────────────────────────────────────────
function SidebarSkeleton({ collapsed, accent }) {
  return (
    <div style={{ padding: collapsed ? '4px 0' : '0 0 8px' }}>
      {[1, 2, 3].map((group) => (
        <div key={group} style={{ marginBottom: collapsed ? 8 : 14 }}>
          {!collapsed && (
            <div style={{ padding: '0 8px 8px 16px' }}>
              <div style={{ height: 9, width: 80, borderRadius: 999, background: `${accent}18` }} />
            </div>
          )}
          {[1, 2, 3].map((row) => (
            <div key={row} className="lm-skeleton-shimmer" style={{
              height: collapsed ? 28 : ROW_H,
              margin: collapsed ? '4px auto' : `3px 12px 3px ${16 + row * 4}px`,
              borderRadius: 7, background: 'var(--c-surface-2)',
              border: '1px solid var(--c-border)',
              opacity: 1 - row * 0.18,
            }}/>
          ))}
        </div>
      ))}
    </div>
  );
}

function GroupHeader({ group, accent, onAdd, t }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{ padding: '0 8px 5px 16px', display: 'flex', alignItems: 'center', gap: 6 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span style={{ width: 4, height: 4, borderRadius: '50%', background: accent, opacity: 0.6, flexShrink: 0 }} />
      <span style={{
        flex: 1, fontSize: 9.5, fontWeight: 700, letterSpacing: 0.7,
        textTransform: 'uppercase', color: 'var(--c-text-3)',
      }}>
        {group.name}
      </span>
      <button
        className="lm-sidebar-interactive-control lm-sidebar-group-add"
        onClick={onAdd}
        title={t('sidebar.create_in', { group: group.name })}
        style={{
          width: 18, height: 18, border: 'none', borderRadius: 4, padding: 0,
          background: hovered ? `${accent}18` : 'transparent',
          color: hovered ? ink(accent) : 'transparent',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'background .1s, color .1s', flexShrink: 0,
        }}
      >
        <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
          <path d="M4.5 1v7M1 4.5h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      </button>
    </div>
  );
}

function FolderContextMenu({ folder, x, y, accent, onClose, onRename, onDelete, onNewHauptordner, onNewOrdner, onNewSubfolder, onSetColor, t }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y, visible: false });

  useLayoutEffect(() => {
    if (!ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const MARGIN = 8;
    setPos({
      left: Math.min(x, vw - width - MARGIN),
      top:  Math.min(y, vh - height - MARGIN),
      visible: true,
    });
  }, [x, y]);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return createPortal(
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 1050 }} onClick={onClose} />
      <div
        ref={ref}
        style={{
          position: 'fixed', left: pos.left, top: pos.top, zIndex: 1100,
          visibility: pos.visible ? 'visible' : 'hidden',
          background: 'var(--c-surface)', borderRadius: 9, padding: 4, minWidth: 190,
          boxShadow: 'var(--c-shadow-pop)',
          fontFamily: '"DM Sans", -apple-system, sans-serif',
          border: '1px solid var(--c-border-soft)',
          animation: pos.visible ? 'lmSlideUp .12s ease-out' : 'none',
        }}
      >
        <div style={{
          padding: '7px 10px 6px', borderBottom: '1px solid var(--c-border)',
          marginBottom: 4, display: 'flex', alignItems: 'center', gap: 7,
        }}>
          <FolderIcon color={accent} size={13} />
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--c-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {folder.name}
          </div>
        </div>
        <CMenuItem
          icon={
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M1.5 9.5h2l5.5-5.5-2-2-5.5 5.5v2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
            </svg>
          }
          label={t('rename')}
          onClick={onRename}
        />
        <CMenuItem
          icon={
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M1 3h1.5l.5 6h5l.5-6H10M2.5 3V2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          }
          label={t('delete')}
          danger
          onClick={onDelete}
        />
        <div style={{ height: 1, background: 'var(--c-border)', margin: '4px 2px' }} />
        <div style={{ padding: '5px 10px 3px', fontSize: 9.5, fontWeight: 600, letterSpacing: 0.5, textTransform: 'uppercase', color: 'var(--c-text-3)' }}>Neu erstellen</div>
        <CMenuItem
          icon={
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <rect x="1" y="3" width="9" height="7" rx="1.2" stroke="currentColor" strokeWidth="1.2"/>
              <path d="M1 5h9" stroke="currentColor" strokeWidth="1.2"/>
              <path d="M3.5 1.5h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
            </svg>
          }
          label="Hauptordner"
          onClick={onNewHauptordner}
          accent={accent}
        />
        <CMenuItem
          icon={
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M1 4h9v5.5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4z" stroke="currentColor" strokeWidth="1.2"/>
              <path d="M1 4V3a1 1 0 0 1 1-1h2.5l1 1.5H9a1 1 0 0 1 1 1" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
            </svg>
          }
          label="Ordner"
          onClick={onNewOrdner}
          accent={accent}
        />
        <CMenuItem
          icon={
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M3 2.5h6v7H3z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
              <path d="M1 1h4.5l1 1.5H10v7" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round"/>
              <path d="M5 5.5h2M5 7h2" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round"/>
            </svg>
          }
          label="Unterordner"
          onClick={onNewSubfolder}
          accent={accent}
        />
        <div style={{ height: 1, background: 'var(--c-border)', margin: '4px 2px' }} />
        <div style={{ padding: '6px 10px 4px' }}>
          <div style={{ fontSize: 9.5, fontWeight: 600, letterSpacing: 0.5, textTransform: 'uppercase', color: 'var(--c-text-3)', marginBottom: 6 }}>Farbe</div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {FOLDER_COLORS.map((c, i) => (
              <button
                key={i}
                onClick={() => onSetColor(c)}
                title={c || 'Standard'}
                style={{
                  width: 18, height: 18, borderRadius: 4, cursor: 'pointer',
                  border: (folder.color === c || (!folder.color && c === null))
                    ? '2px solid var(--c-text)'
                    : '1.5px solid var(--c-border)',
                  background: c || 'var(--c-surface-2)',
                  flexShrink: 0, position: 'relative',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                {c === null && (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M2 2l6 6M8 2L2 8" stroke="var(--c-text-3)" strokeWidth="1.4" strokeLinecap="round"/>
                  </svg>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}

function CMenuItem({ icon, label, danger, onClick, accent }) {
  return (
    <button
      onClick={onClick}
      style={{
        appearance: 'none', border: 'none', width: '100%', textAlign: 'left',
        padding: '7px 10px', borderRadius: 5, background: 'transparent',
        cursor: 'pointer', font: 'inherit', fontSize: 12,
        color: danger ? 'var(--c-danger-text)' : 'var(--c-text)',
        display: 'flex', alignItems: 'center', gap: 9,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = danger ? 'var(--c-danger-bg)' : accent ? `${accent}12` : 'var(--c-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <span style={{ width: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.7, color: accent ? ink(accent) : 'inherit' }}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
