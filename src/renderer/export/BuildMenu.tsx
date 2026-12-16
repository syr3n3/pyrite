import { useState } from 'react';
import { AppWindow, Blocks, ChevronDown, Globe, Hammer, Settings2, Terminal } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { ContextMenu, type MenuItem } from '../components/ui/ContextMenu';
import { useAppStore } from '../state/app-store';
import { generatorsOf, useExportStore } from '../state/export-store';
import { useProjectStore } from '../state/project-store';

export function BuildMenu() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const files = useProjectStore((s) => s.snapshot?.files);
  const python = useAppStore((s) => s.settings?.pythonPath);
  const generating = useExportStore((s) => s.generating);
  const { start, runGenerators, setSettingsOpen } = useExportStore.getState();

  const items: MenuItem[] = [
    { label: 'Export for Scratch (.sb3)', icon: <Blocks size={14} />, onSelect: () => void start('sb3') },
    { label: 'Export web page (.html)', icon: <Globe size={14} />, onSelect: () => void start('html') },
    { label: 'Export Windows game (.exe)', icon: <AppWindow size={14} />, onSelect: () => void start('exe') },
  ];
  if (generatorsOf((files ?? []).map((f) => f.path)).length) {
    items.push({
      label: python ? 'Run generator scripts' : 'Run generator scripts (set Python in Settings)',
      icon: <Terminal size={14} />,
      disabled: !python,
      onSelect: () => void runGenerators(),
    });
  }
  items.push({ label: 'Build settings', icon: <Settings2 size={14} />, onSelect: () => setSettingsOpen(true) });

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        icon={<Hammer size={14} />}
        aria-haspopup="menu"
        aria-expanded={!!at}
        disabled={generating}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt({ x: box.left, y: box.bottom + 4 });
        }}
      >
        Build
        <ChevronDown size={12} />
      </Button>
      {at && <ContextMenu {...at} label="Build" items={items} onClose={() => setAt(null)} />}
    </>
  );
}
