import { EmptyState } from '../components/ui/EmptyState';
import { usePreviewStore } from '../state/preview-store';
import type { VariableValue } from './protocol';
import styles from './PreviewViews.module.css';

function byTarget(values: VariableValue[]): [string, VariableValue[]][] {
  const groups = new Map<string, VariableValue[]>();
  for (const v of values) groups.set(v.target, [...(groups.get(v.target) ?? []), v]);
  // Globals first, then sprites in name order.
  return [...groups.entries()].sort(([a], [b]) => (a === 'Stage' ? -1 : b === 'Stage' ? 1 : a.localeCompare(b)));
}

export function VariablesView() {
  const values = usePreviewStore((s) => s.variables);
  if (!values.length) return <EmptyState message="Variable values appear here while the game is running." />;

  return (
    <table className={styles['table']} data-testid="variables">
      <thead>
        <tr>
          <th>Name</th>
          <th>Value</th>
        </tr>
      </thead>
      {byTarget(values).map(([target, list]) => (
        <tbody key={target}>
          <tr>
            <th colSpan={2} className={styles['group']}>
              {target === 'Stage' ? 'Globals' : target}
            </th>
          </tr>
          {list.map((v) => (
            <tr key={v.name}>
              <td className={styles['name']}>
                {v.name}
                {v.length !== undefined && <span className={styles['length']}>{v.length}</span>}
              </td>
              <td className={`${styles['value']} tabular`} title={v.value}>
                {v.value}
              </td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
