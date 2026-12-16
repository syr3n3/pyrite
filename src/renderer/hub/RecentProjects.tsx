import { useCallback, useEffect, useState } from 'react';
import { Box, FolderOpen, FolderSearch, Square, Trash2 } from 'lucide-react';
import type { RecentProject } from '@shared/ipc';
import { ContextMenu } from '../components/ui/ContextMenu';
import { EmptyState } from '../components/ui/EmptyState';
import { formatAgo } from '../format';
import styles from './RecentProjects.module.css';

interface RecentProjectsProps {
  onOpen: (path: string) => void;
}

export function RecentProjects({ onOpen }: RecentProjectsProps) {
  const [projects, setProjects] = useState<RecentProject[] | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; project: RecentProject } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  useEffect(() => {
    void window.pyrite.invoke('recent:list').then(setProjects);
  }, []);

  const remove = async (path: string) => setProjects(await window.pyrite.invoke('recent:remove', path));

  if (!projects) return null;
  if (projects.length === 0)
    return <EmptyState message="No recent projects yet. Pick a template to make your first one." />;

  return (
    <>
      <ul className={styles['list']} aria-label="Recent projects">
        {projects.map((p) => {
          const Icon = p.kind === '3d' ? Box : Square;
          return (
            <li key={p.path}>
              <button
                type="button"
                className={styles['item']}
                disabled={p.missing}
                title={p.missing ? `${p.path} can't be found` : p.path}
                onClick={() => onOpen(p.path)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, project: p });
                }}
              >
                <span className={styles['thumb']} aria-hidden>
                  {p.picture ? <img src={p.picture} alt="" /> : <Icon size={20} strokeWidth={1.5} />}
                </span>
                <span className={styles['text']}>
                  <span className={styles['name']}>
                    {p.name}
                    <span className={styles['badge']}>{p.kind.toUpperCase()}</span>
                  </span>
                  <span className={styles['path']}>{p.missing ? `Missing: ${p.path}` : p.path}</span>
                </span>
                <span className={`${styles['when']} tabular`}>{formatAgo(p.lastOpened)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          label={`${menu.project.name} actions`}
          onClose={closeMenu}
          items={[
            {
              label: 'Open',
              icon: <FolderOpen size={14} />,
              disabled: menu.project.missing,
              onSelect: () => onOpen(menu.project.path),
            },
            {
              label: 'Show in Explorer',
              icon: <FolderSearch size={14} />,
              disabled: menu.project.missing,
              onSelect: () => void window.pyrite.invoke('shell:showInFolder', menu.project.path),
            },
            { label: 'Remove from list', icon: <Trash2 size={14} />, onSelect: () => void remove(menu.project.path) },
          ]}
        />
      )}
    </>
  );
}
