import { ResizeHandle } from '../components/layout/ResizeHandle';
import { PreviewPanel } from '../preview/PreviewPanel';
import { useLayoutStore } from '../state/layout-store';
import { BottomPanel } from './BottomPanel';
import { EditorArea } from './EditorArea';
import { Inspector } from './Inspector';
import { ProjectPanel } from './ProjectPanel';
import { StatusBar } from './StatusBar';
import styles from './Workbench.module.css';

export function Workbench() {
  const sizes = useLayoutStore((s) => s.sizes);

  return (
    <>
      <div className={styles['workbench']}>
        <div className={styles['side']} style={{ width: sizes.left }}>
          <ProjectPanel />
        </div>
        <ResizeHandle panel="left" orientation="vertical" direction={1} />

        <div className={styles['center']}>
          <EditorArea />
          <ResizeHandle panel="bottom" orientation="horizontal" direction={-1} />
          <div style={{ height: sizes.bottom }} className={styles['bottom']}>
            <BottomPanel />
          </div>
        </div>

        <ResizeHandle panel="right" orientation="vertical" direction={-1} />
        <div className={styles['side']} style={{ width: sizes.right }}>
          <div style={{ height: sizes.preview }} className={styles['previewSlot']}>
            <PreviewPanel />
          </div>
          <ResizeHandle panel="preview" orientation="horizontal" direction={1} />
          <Inspector />
        </div>
      </div>
      <StatusBar />
    </>
  );
}
