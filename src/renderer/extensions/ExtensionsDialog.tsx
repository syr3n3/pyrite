import { FileMusic, Plus, Puzzle, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ExtensionInfo } from '@shared/extensions';
import type { TargetRef } from '@shared/project';
import { addReadyMade } from '../backpack/backpack';
import { Button, IconButton } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { errorText } from '../state/errors';
import { addCostume, addSound, costumesOf, soundsOf, uniqueName, useSelection } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import { extensionScripts, useExtensions } from './extensions-store';
import styles from './Extensions.module.css';

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const stem = (path: string) => baseName(path).replace(/\.[^.]*$/, '');

// Copies a picture or sound from an extension into the project, on the selected sprite.
async function addAsset(ext: ExtensionInfo, path: string, kind: 'image' | 'sound', target: TargetRef): Promise<string> {
  const project = useProjectStore.getState();
  const bytes = await window.pyrite.invoke('extensions:file', ext.manifest.id, path);
  const { file, width, height } = await window.pyrite.invoke('assets:import', { kind, name: baseName(path), bytes });
  await window.pyrite.invoke('extensions:keep', ext.manifest.id);
  await project.refresh();
  const snapshot = useProjectStore.getState().snapshot;
  if (!snapshot) return '';
  if (kind === 'image') {
    const name = uniqueName(
      stem(path),
      costumesOf(snapshot, target).map((c) => c.name),
    );
    addCostume(target, { name, file, rotationCenterX: (width ?? 0) / 2, rotationCenterY: (height ?? 0) / 2 });
    return name;
  }
  const name = uniqueName(
    stem(path),
    soundsOf(snapshot, target).map((s) => s.name),
  );
  addSound(target, { name, file });
  return name;
}

function Picture({ ext, path }: { ext: ExtensionInfo; path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null;
    void window.pyrite.invoke('extensions:file', ext.manifest.id, path).then((bytes) => {
      const type = /\.svg$/i.test(path) ? 'image/svg+xml' : 'image/png';
      made = URL.createObjectURL(new Blob([bytes.slice()], { type }));
      setUrl(made);
    });
    return () => {
      if (made) URL.revokeObjectURL(made);
    };
  }, [ext, path]);
  return <span className={styles['thumb']}>{url && <img src={url} alt="" />}</span>;
}

function Details({ ext }: { ext: ExtensionInfo }) {
  const { setEnabled, remove } = useExtensions.getState();
  const hasProject = useProjectStore((s) => s.snapshot !== null);
  const target = useSelection((s) => s.target) ?? { kind: 'stage' };
  const where = target.kind === 'stage' ? 'the Stage' : target.name;
  const sprite = target.kind === 'sprite' ? target.name : null;
  const [note, setNote] = useState<string | null>(null);
  const { manifest: m } = ext;
  const scripts = extensionScripts([{ ...ext, enabled: true }]);

  const run = (action: () => Promise<string>) =>
    void action().then(setNote, (err: unknown) => setNote(`Couldn't add it: ${errorText(err)}`));

  const section = (title: string, count: number, body: React.ReactNode) =>
    count > 0 && (
      <section className={styles['adds']}>
        <h4>
          {title} <span className={styles['muted']}>{count}</span>
        </h4>
        {body}
      </section>
    );

  return (
    <div className={styles['details']} data-testid="extension-details">
      <div className={styles['title']}>
        <h3>{m.name}</h3>
        <span className={styles['muted']}>
          {m.version}
          {m.author && ` by ${m.author}`}
          {m.licence && `, ${m.licence}`}
        </span>
      </div>
      {m.description && <p className={styles['description']}>{m.description}</p>}
      <div className={styles['actions']}>
        {ext.installed && (
          <label className={styles['toggle']}>
            <input type="checkbox" checked={ext.enabled} onChange={(e) => void setEnabled(m.id, e.target.checked)} />
            On in every project
          </label>
        )}
        {!ext.installed && (
          <span className={styles['muted']}>Only in this project. Install it to use it elsewhere.</span>
        )}
        {ext.inProject && <span className={styles['badge']}>Kept in this project</span>}
        <span className={styles['spacer']} />
        {ext.installed && (
          <Button size="sm" icon={<Trash2 size={13} />} onClick={() => void remove(m.id)}>
            Remove
          </Button>
        )}
      </div>

      {section(
        'Libraries',
        m.libraries.length,
        <ul className={styles['list']}>
          {m.libraries.map((p) => (
            <li key={p}>
              <code>import {stem(p)}</code>
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Blocks',
        m.blocks.length,
        <ul className={styles['list']}>
          {m.blocks.map((b) => (
            <li key={b.function}>
              {b.label} <span className={styles['muted']}>{b.function}()</span>
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Templates',
        m.templates.length,
        <ul className={styles['list']}>
          {m.templates.map((t) => (
            <li key={t.id}>
              {t.name} <span className={styles['muted']}>on the main page, under New project</span>
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Scripts',
        scripts.length,
        <ul className={styles['list']}>
          {scripts.map((s) => (
            <li key={s.id}>
              <span className={styles['grow']}>
                {s.title} <span className={styles['muted']}>{s.description}</span>
              </span>
              <IconButton
                label={
                  s.kind === 'sprite' ? `Add ${s.title} to ${sprite ?? 'a sprite'}` : `Add ${s.title} to the project`
                }
                icon={<Plus size={13} />}
                disabled={!hasProject || (s.kind === 'sprite' && !sprite)}
                onClick={() =>
                  run(async () => {
                    await addReadyMade(s, sprite);
                    await window.pyrite.invoke('extensions:keep', m.id);
                    return `Added ${s.title}.`;
                  })
                }
              />
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Palettes',
        m.palettes.length,
        <ul className={styles['list']}>
          {m.palettes.map((p) => (
            <li key={p}>
              {stem(p)} <span className={styles['muted']}>in the pixel art editor&rsquo;s palette menu</span>
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Tilesets',
        m.tilesets.length,
        <ul className={styles['list']}>
          {m.tilesets.map((p) => (
            <li key={p}>
              {stem(p)} <span className={styles['muted']}>when making a tilemap</span>
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Pictures',
        m.pictures.length,
        <ul className={styles['grid']}>
          {m.pictures.map((p) => (
            <li key={p}>
              <Picture ext={ext} path={p} />
              <span className={styles['grow']}>{stem(p)}</span>
              <IconButton
                label={`Add ${stem(p)} to ${where}`}
                icon={<Plus size={13} />}
                disabled={!hasProject}
                onClick={() =>
                  run(async () => `Added the costume ${await addAsset(ext, p, 'image', target)} to ${where}.`)
                }
              />
            </li>
          ))}
        </ul>,
      )}
      {section(
        'Sounds',
        m.sounds.length,
        <ul className={styles['grid']}>
          {m.sounds.map((p) => (
            <li key={p}>
              <FileMusic size={16} className={styles['muted']} aria-hidden="true" />
              <span className={styles['grow']}>{stem(p)}</span>
              <IconButton
                label={`Add ${stem(p)} to ${where}`}
                icon={<Plus size={13} />}
                disabled={!hasProject}
                onClick={() =>
                  run(async () => `Added the sound ${await addAsset(ext, p, 'sound', target)} to ${where}.`)
                }
              />
            </li>
          ))}
        </ul>,
      )}
      <p className={styles['note']} role="status">
        {note}
      </p>
    </div>
  );
}

export function ExtensionsDialog() {
  const list = useExtensions((s) => s.list);
  const message = useExtensions((s) => s.message);
  const { load, install, setOpen } = useExtensions.getState();
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = list.find((e) => e.manifest.id === chosen) ?? list[0];

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Dialog
      title="Extensions"
      wide
      onClose={() => setOpen(false)}
      testId="extensions-dialog"
      footer={
        <>
          <span className={styles['message']} role="status">
            {message}
          </span>
          <Button icon={<Upload size={14} />} onClick={() => void install()}>
            Install from a file...
          </Button>
          <Button variant="primary" onClick={() => setOpen(false)}>
            Done
          </Button>
        </>
      }
    >
      {list.length && shown ? (
        <div className={styles['layout']}>
          <ul className={styles['extensions']} aria-label="Extensions">
            {list.map((e) => (
              <li key={e.manifest.id}>
                <button
                  type="button"
                  aria-pressed={e === shown}
                  className={styles['extension']}
                  onClick={() => setChosen(e.manifest.id)}
                >
                  <Puzzle size={16} aria-hidden="true" />
                  <span className={styles['grow']}>
                    {e.manifest.name}
                    <span className={styles['muted']}> {e.manifest.version}</span>
                  </span>
                  {e.installed && !e.enabled && <span className={styles['badge']}>Off</span>}
                </button>
              </li>
            ))}
          </ul>
          <Details key={shown.manifest.id} ext={shown} />
        </div>
      ) : (
        <div className={styles['empty']}>
          <Puzzle size={28} aria-hidden="true" />
          <p>
            Extensions add libraries, blocks, templates, scripts, palettes, tilesets, pictures and sounds. They come as
            .pyrext files. None of them can run JavaScript, in Pyrite or in your games.
          </p>
        </div>
      )}
    </Dialog>
  );
}
