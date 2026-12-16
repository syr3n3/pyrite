import { ResizeHandle } from '../components/layout/ResizeHandle';
import { PreviewPanel } from '../preview/PreviewPanel';
import { useLayoutStore } from '../state/layout-store';
import { BottomPanel } from './BottomPanel';
import { EditorArea } from './EditorArea';
import { Inspector } from './Inspector';
import { ProjectPanel } from './ProjectPanel';
import { StatusBar } from './StatusBar';
import styles from './Workbench.module.css';

// Closed sides are hidden rather than removed: the preview keeps its game running, and the
// project tree keeps what was expanded.
export function Workbench() {
  const sizes = useLayoutStore((s) => s.sizes);
  const closed = useLayoutStore((s) => s.closed);

  return (
    <>
      <div className={styles['workbench']}>
        <div className={styles['left']} style={{ flexBasis: sizes.left }} data-closed={closed.left}>
          <ProjectPanel />
        </div>
        <ResizeHandle panel="left" orientation="vertical" direction={1} />

        <div className={styles['center']}>
          <div className={styles['editors']}>
            <EditorArea />
          </div>
          <ResizeHandle panel="bottom" orientation="horizontal" direction={-1} />
          <div className={styles['bottom']} style={{ flexBasis: sizes.bottom }} data-closed={closed.bottom}>
            <BottomPanel />
          </div>
        </div>

        <ResizeHandle panel="right" orientation="vertical" direction={-1} />
        <div className={styles['right']} style={{ flexBasis: sizes.right }} data-closed={closed.right}>
          <div className={styles['preview']} style={{ flexBasis: sizes.preview }}>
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
