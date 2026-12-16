import { useMemo, useState } from 'react';
import {
  Clapperboard,
  FileCode2,
  FileImage,
  FileMusic,
  File,
  Folder,
  FolderOpen,
  Image,
  Plus,
  Shapes,
} from 'lucide-react';
import { Panel } from '../components/layout/Panel';
import { IconButton } from '../components/ui/Button';
import { Tree, type TreeNode } from '../components/ui/Tree';
import { isDirty, useProjectStore } from '../state/project-store';
import { NewScriptDialog } from './NewScriptDialog';
import { buildProjectTree, type ProjectNode } from './project-tree';

const ICONS: Record<ProjectNode['kind'], typeof File> = {
  section: Folder,
  stage: Clapperboard,
  sprite: Shapes,
  group: FolderOpen,
  script: FileCode2,
  costume: FileImage,
  sound: FileMusic,
  file: File,
};

export function ProjectPanel() {
  const snapshot = useProjectStore((s) => s.snapshot);
  const buffers = useProjectStore((s) => s.buffers);
  const openFile = useProjectStore((s) => s.openFile);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const nodes = useMemo(() => {
    if (!snapshot) return [];
    const toTree = (n: ProjectNode): TreeNode => {
      const Icon = n.kind === 'stage' ? Image : ICONS[n.kind];
      const path = n.path;
      return {
        id: n.id,
        label: n.label,
        detail: n.detail,
        icon: <Icon size={14} strokeWidth={1.75} />,
        dirty: path ? isDirty(buffers[path]) : false,
        onOpen: n.kind === 'script' && path ? () => void openFile(path) : undefined,
        children: n.children?.map(toTree),
      };
    };
    return buildProjectTree(snapshot).map(toTree);
  }, [snapshot, buffers, openFile]);

  if (!snapshot) return null;

  return (
    <Panel
      title="Project"
      testId="project-panel"
      actions={<IconButton label="New script" icon={<Plus size={14} />} onClick={() => setCreating(true)} />}
    >
      <Tree
        label="Project"
        nodes={nodes}
        selected={selected}
        onSelect={setSelected}
        defaultExpanded={['stage', 'sprites', 'scripts', ...snapshot.sprites.map((s) => `sprite:${s.name}`)]}
      />
      {creating && <NewScriptDialog onClose={() => setCreating(false)} />}
    </Panel>
  );
}
