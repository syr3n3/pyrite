import { useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import styles from './Tree.module.css';

export interface TreeNode {
  id: string;
  label: string;
  icon?: ReactNode;
  // Small text after the label, such as an owner or a count.
  detail?: string;
  children?: TreeNode[];
  // Called on double-click or Enter.
  onOpen?: () => void;
  onContextMenu?: (e: MouseEvent) => void;
  // F2 and Delete.
  onRename?: () => void;
  onDelete?: () => void;
  // Set to make the row draggable: called to fill the drag's data.
  onDragStart?: (data: DataTransfer) => void;
  // Says where a drag over this row would land, or null if it can't be dropped here.
  // "before" and "after" are for reordering; "into" drops onto the row itself.
  dropMode?: (data: DataTransfer) => 'reorder' | 'into' | null;
  onDrop?: (data: DataTransfer, where: DropPosition) => void;
  dirty?: boolean;
}

export type DropPosition = 'before' | 'after' | 'into';

interface TreeProps {
  nodes: TreeNode[];
  label: string;
  defaultExpanded?: string[];
  selected?: string | null;
  onSelect?: (id: string) => void;
}

interface Row {
  node: TreeNode;
  depth: number;
  parent: string | null;
}

function dropPosition(node: TreeNode, e: DragEvent<HTMLElement>): DropPosition | null {
  const mode = node.dropMode?.(e.dataTransfer);
  if (!mode) return null;
  if (mode === 'into') return 'into';
  const box = e.currentTarget.getBoundingClientRect();
  return e.clientY < box.top + box.height / 2 ? 'before' : 'after';
}

// A keyboard-navigable tree following the WAI-ARIA tree pattern: arrows move and expand,
// Enter opens, Home and End jump. Only one row is in the tab order at a time.
export function Tree({ nodes, label, defaultExpanded = [], selected = null, onSelect }: TreeProps) {
  const [expanded, setExpanded] = useState(() => new Set(defaultExpanded));
  const [focused, setFocused] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; where: DropPosition } | null>(null);
  const ref = useRef<HTMLUListElement>(null);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const walk = (list: TreeNode[], depth: number, parent: string | null) => {
      for (const node of list) {
        out.push({ node, depth, parent });
        if (node.children && expanded.has(node.id)) walk(node.children, depth + 1, node.id);
      }
    };
    walk(nodes, 0, null);
    return out;
  }, [nodes, expanded]);

  const toggle = (id: string, open?: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open ?? !next.has(id)) next.add(id);
      else next.delete(id);
      return next;
    });

  const focusRow = (id: string) => {
    setFocused(id);
    onSelect?.(id);
    ref.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
  };

  const current = focused ?? selected ?? rows[0]?.node.id ?? null;

  const onKeyDown = (e: KeyboardEvent) => {
    const index = rows.findIndex((r) => r.node.id === current);
    const row = rows[index];
    if (!row) return;
    const hasChildren = !!row.node.children?.length;
    const isOpen = expanded.has(row.node.id);
    const next = rows[index + 1];
    const prev = rows[index - 1];
    const first = rows[0];
    const last = rows[rows.length - 1];
    switch (e.key) {
      case 'ArrowDown':
        if (next) focusRow(next.node.id);
        break;
      case 'ArrowUp':
        if (prev) focusRow(prev.node.id);
        break;
      case 'ArrowRight':
        if (hasChildren && !isOpen) toggle(row.node.id, true);
        else if (hasChildren && next) focusRow(next.node.id);
        break;
      case 'ArrowLeft':
        if (hasChildren && isOpen) toggle(row.node.id, false);
        else if (row.parent) focusRow(row.parent);
        break;
      case 'Home':
        if (first) focusRow(first.node.id);
        break;
      case 'End':
        if (last) focusRow(last.node.id);
        break;
      case 'Enter':
        if (row.node.onOpen) row.node.onOpen();
        else if (hasChildren) toggle(row.node.id);
        break;
      case 'F2':
        if (!row.node.onRename) return;
        row.node.onRename();
        break;
      case 'Delete':
        if (!row.node.onDelete) return;
        row.node.onDelete();
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <ul ref={ref} role="tree" aria-label={label} className={styles['tree']} onKeyDown={onKeyDown}>
      {rows.map(({ node, depth }) => {
        const hasChildren = !!node.children?.length;
        const isOpen = expanded.has(node.id);
        return (
          <li
            key={node.id}
            role="treeitem"
            data-id={node.id}
            aria-level={depth + 1}
            aria-expanded={hasChildren ? isOpen : undefined}
            aria-selected={selected === node.id}
            tabIndex={node.id === current ? 0 : -1}
            className={[
              styles['row'],
              selected === node.id ? styles['selected'] : '',
              drop?.id === node.id ? styles[`drop-${drop.where}`] : '',
            ].join(' ')}
            style={{ paddingLeft: `calc(${depth} * var(--space-4) + var(--space-1))` }}
            draggable={!!node.onDragStart}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'copyMove';
              node.onDragStart?.(e.dataTransfer);
            }}
            onDragOver={(e) => {
              const where = dropPosition(node, e);
              if (!where) return;
              e.preventDefault();
              if (drop?.id !== node.id || drop.where !== where) setDrop({ id: node.id, where });
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null);
            }}
            onDrop={(e) => {
              setDrop(null);
              // Worked out again here: a quick drop can arrive before the last drag over has rendered.
              const where = dropPosition(node, e);
              if (!where) return;
              e.preventDefault();
              node.onDrop?.(e.dataTransfer, where);
            }}
            onDragEnd={() => setDrop(null)}
            onFocus={() => setFocused(node.id)}
            onClick={() => {
              onSelect?.(node.id);
              if (hasChildren && !node.onOpen) toggle(node.id);
            }}
            onDoubleClick={() => node.onOpen?.()}
            onContextMenu={node.onContextMenu}
          >
            <span
              className={`${styles['chevron']} ${isOpen ? styles['open'] : ''}`}
              aria-hidden
              onClick={(e) => {
                if (!hasChildren) return;
                e.stopPropagation();
                toggle(node.id);
              }}
            >
              {hasChildren && <ChevronRight size={12} />}
            </span>
            {node.icon && <span className={styles['icon']}>{node.icon}</span>}
            <span className={styles['label']}>{node.label}</span>
            {node.dirty && <span className={styles['dirty']} aria-label="unsaved changes" />}
            {node.detail && <span className={styles['detail']}>{node.detail}</span>}
          </li>
        );
      })}
    </ul>
  );
}
