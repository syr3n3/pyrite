import { useCallback, useRef, type CSSProperties } from 'react';
import { Bug, FastForward, Maximize, ShieldCheck, Zap } from 'lucide-react';
import { turboWarpOnly } from '@shared/project';
import { Panel } from '../components/layout/Panel';
import { IconButton } from '../components/ui/Button';
import { attachFrame, usePreviewStore } from '../state/preview-store';
import { useProjectStore } from '../state/project-store';
import styles from './PreviewPanel.module.css';

// Relative to index.html, so it resolves both under the dev server and from the packaged files.
const FRAME_URL = './preview/preview.html';

export function PreviewPanel() {
  const status = usePreviewStore((s) => s.status);
  const turbo = usePreviewStore((s) => s.turbo);
  const checks = usePreviewStore((s) => s.checks);
  const setTurbo = usePreviewStore((s) => s.setTurbo);
  const setChecks = usePreviewStore((s) => s.setChecks);
  const manifest = useProjectStore((s) => s.snapshot?.manifest);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  // A ref callback runs as soon as the element is in the document, before the frame's script
  // can post its "ready" message.
  const mountFrame = useCallback((el: HTMLIFrameElement | null) => {
    frameRef.current = el;
    attachFrame(el?.contentWindow ?? null);
  }, []);

  const width = manifest?.stage.width ?? 480;
  const height = manifest?.stage.height ?? 360;
  const reasons = manifest ? turboWarpOnly(manifest) : [];
  const badge = reasons.length ? (
    <span className={`${styles['badge']} ${styles['amber']}`} title={`Needs TurboWarp: ${reasons.join(', ')}`}>
      <Zap size={11} />
      TurboWarp
    </span>
  ) : (
    <span className={styles['badge']} title="Runs the same way on scratch.mit.edu">
      <ShieldCheck size={11} />
      Scratch-accurate
    </span>
  );

  return (
    <Panel
      title={
        <span className={styles['title']}>
          Preview
          {badge}
        </span>
      }
      testId="preview-panel"
      actions={
        <>
          <IconButton
            label={checks ? 'Runtime checks on: slower, reports bad states' : 'Runtime checks off: full speed'}
            icon={<Bug size={14} />}
            active={checks}
            onClick={() => setChecks(!checks)}
          />
          <IconButton
            label={turbo ? 'Turbo mode on' : 'Turbo mode off'}
            icon={<FastForward size={14} />}
            active={turbo}
            onClick={() => setTurbo(!turbo)}
          />
          <IconButton
            label="Fullscreen"
            icon={<Maximize size={14} />}
            onClick={() => void frameRef.current?.requestFullscreen()}
          />
        </>
      }
    >
      <div className={styles['frame']}>
        <div
          className={styles['stage']}
          style={{ aspectRatio: `${width} / ${height}`, '--ratio': width / height } as CSSProperties}
          data-status={status}
        >
          <iframe
            ref={mountFrame}
            src={FRAME_URL}
            title="Game preview"
            className={styles['iframe']}
            data-testid="preview-frame"
          />
          {status === 'idle' && <div className={styles['hint']}>Press Play (F5) to run the game.</div>}
        </div>
      </div>
    </Panel>
  );
}
