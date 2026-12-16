import { EmptyState } from '../components/ui/EmptyState';
import { usePreviewStore } from '../state/preview-store';
import styles from './PreviewViews.module.css';

const GRAPH_WIDTH = 240;
const GRAPH_HEIGHT = 48;

// Script time per frame over the last half minute. The dashed line is the frame budget:
// above it, the game can't keep its frame rate.
function FrameGraph({ history, budget }: { history: number[]; budget: number }) {
  const top = Math.max(budget * 1.5, ...history);
  const y = (ms: number) => GRAPH_HEIGHT - (ms / top) * GRAPH_HEIGHT;
  const step = GRAPH_WIDTH / Math.max(1, history.length - 1);
  const points = history.map((ms, i) => `${(i * step).toFixed(1)},${y(ms).toFixed(1)}`).join(' ');
  return (
    <svg
      className={styles['graph']}
      viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Script time per frame"
    >
      <line x1={0} x2={GRAPH_WIDTH} y1={y(budget)} y2={y(budget)} className={styles['budget']} />
      <polyline points={points} className={styles['series']} />
    </svg>
  );
}

export function PerformanceView({ fps }: { fps: number }) {
  const perf = usePreviewStore((s) => s.perf);
  const history = usePreviewStore((s) => s.frameHistory);
  if (!perf) return <EmptyState message="Frame timings appear here while the game is running." />;

  const budget = 1000 / fps;
  const stats: [string, string, boolean][] = [
    ['Frame rate', `${perf.fps} fps`, perf.fps < fps * 0.9],
    ['Script time', `${perf.frameMs.toFixed(1)} ms`, perf.frameMs > budget],
    ['Clones', String(perf.clones), perf.clones >= 300],
    ['Running scripts', String(perf.threads), false],
  ];
  return (
    <div className={styles['perf']} data-testid="performance">
      <dl className={styles['stats']}>
        {stats.map(([label, value, bad]) => (
          <div key={label} className={styles['stat']}>
            <dt>{label}</dt>
            <dd className={`tabular ${bad ? styles['bad'] : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <FrameGraph history={history} budget={budget} />
    </div>
  );
}
