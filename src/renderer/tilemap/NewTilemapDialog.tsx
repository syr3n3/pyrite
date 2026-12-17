import { useRef, useState } from 'react';
import { TILE_SIZES, formatTilemap, formatTileset, newTilemap, newTileset } from '@shared/tilemap/format';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { errorText } from '../state/errors';
import { usable, useExtensions } from '../extensions/extensions-store';
import { useProjectStore } from '../state/project-store';
import styles from './NewTilemapDialog.module.css';

const NEW = '';

const slug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'map';

function freePath(folder: string, base: string, ending: string, taken: Set<string>): string {
  for (let n = 1; ; n++) {
    const path = `${folder}${n === 1 ? base : `${base}-${n}`}${ending}`;
    if (!taken.has(path.toLowerCase())) return path;
  }
}

const project = () => useProjectStore.getState();

// Asks for a new tilemap's name, size and tileset, making the tileset from a picture if needed.
export function NewTilemapDialog({ onClose }: { onClose: () => void }) {
  const files = useProjectStore((s) => s.snapshot?.files) ?? [];
  const tilesets = files.filter((f) => f.kind === 'tileset').map((f) => f.path);
  const pictures = files.filter((f) => f.kind === 'image' && !/\.svg$/i.test(f.path)).map((f) => f.path);
  const count = files.filter((f) => f.kind === 'tilemap').length;
  const [name, setName] = useState(`level-${count + 1}`);
  const [tileset, setTileset] = useState(tilesets[0] ?? NEW);
  const [picture, setPicture] = useState(pictures.find((p) => p.startsWith('assets/tiles/')) ?? pictures[0] ?? '');
  const [tileSize, setTileSize] = useState(16);
  const [columns, setColumns] = useState(40);
  const [rows, setRows] = useState(15);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const extensions = useExtensions((s) => s.list);
  const fromExtensions = usable(extensions).flatMap((e) =>
    e.manifest.tilesets.map((path) => ({
      value: `ext:${e.manifest.id}/${path}`,
      id: e.manifest.id,
      path,
      name: e.manifest.name,
    })),
  );

  const problem = !name.trim()
    ? 'The map needs a name.'
    : tileset === NEW && !picture
      ? 'Choose or import a picture of tiles.'
      : null;

  const importPicture = async (file: File) => {
    try {
      const taken = new Set(files.map((f) => f.path.toLowerCase()));
      const path = freePath('assets/tiles/', slug(file.name.replace(/\.[^.]*$/, '')), '.png', taken);
      await window.pyrite.invoke('project:writeBytes', path, new Uint8Array(await file.arrayBuffer()));
      await project().refresh();
      setPicture(path);
    } catch (err) {
      setError(`That picture couldn't be imported: ${errorText(err)}`);
    }
  };

  // Copies a tileset picture from an extension into the project.
  const importFromExtension = async (value: string) => {
    const chosen = fromExtensions.find((t) => t.value === value);
    if (!chosen) return;
    try {
      const bytes = await window.pyrite.invoke('extensions:file', chosen.id, chosen.path);
      const taken = new Set(files.map((f) => f.path.toLowerCase()));
      const path = freePath(
        'assets/tiles/',
        slug(chosen.path.slice(chosen.path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '')),
        '.png',
        taken,
      );
      await window.pyrite.invoke('project:writeBytes', path, bytes);
      await window.pyrite.invoke('extensions:keep', chosen.id);
      await project().refresh();
      setPicture(path);
    } catch (err) {
      setError(`That picture couldn't be copied: ${errorText(err)}`);
    }
  };

  const create = async () => {
    if (problem || busy) return;
    setBusy(true);
    try {
      const taken = new Set(files.map((f) => f.path.toLowerCase()));
      let setPath = tileset;
      if (setPath === NEW) {
        const base = slug(picture.slice(picture.lastIndexOf('/') + 1).replace(/\.[^.]*$/, ''));
        setPath = freePath('tilesets/', base, '.tileset.json', taken);
        await window.pyrite.invoke('project:writeText', setPath, formatTileset(newTileset(picture, tileSize)));
      }
      const path = freePath('levels/', slug(name), '.tilemap.json', taken);
      await window.pyrite.invoke('project:writeText', path, formatTilemap(newTilemap(setPath, columns, rows)));
      await project().refresh();
      await project().openFile(path);
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="New tilemap"
      onClose={onClose}
      testId="new-tilemap-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!!problem || busy} onClick={() => void create()}>
            Create
          </Button>
        </>
      }
    >
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".png,.gif,.bmp"
        data-testid="tiles-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void importPicture(file);
        }}
      />
      <form
        className={styles['form']}
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Field label="Name" error={error ?? (name.trim() ? null : problem)} hint="Games load it by this name.">
          {(id, describedBy) => (
            <TextInput
              id={id}
              data-autofocus
              value={name}
              aria-describedby={describedBy}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field label="Tileset">
          {(id) => (
            <Select id={id} value={tileset} onChange={(e) => setTileset(e.target.value)}>
              {tilesets.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/^tilesets\//, '').replace(/\.tileset\.json$/, '')}
                </option>
              ))}
              <option value={NEW}>A new tileset from a picture</option>
            </Select>
          )}
        </Field>
        {tileset === NEW && (
          <div className={styles['group']}>
            <div className={styles['picture']}>
              <Field label="Picture of tiles">
                {(id) => (
                  <Select
                    id={id}
                    value={picture}
                    onChange={(e) =>
                      e.target.value.startsWith('ext:')
                        ? void importFromExtension(e.target.value)
                        : setPicture(e.target.value)
                    }
                  >
                    {!picture && <option value="">None yet</option>}
                    {pictures.map((p) => (
                      <option key={p} value={p}>
                        {p.replace(/^assets\//, '')}
                      </option>
                    ))}
                    {fromExtensions.length > 0 && (
                      <optgroup label="From extensions">
                        {fromExtensions.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.name}: {t.path.slice(t.path.lastIndexOf('/') + 1)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </Select>
                )}
              </Field>
              <Button onClick={() => fileInput.current?.click()}>Import...</Button>
            </div>
            <Field label="Tile size">
              {(id) => (
                <Select id={id} value={tileSize} onChange={(e) => setTileSize(Number(e.target.value))}>
                  {TILE_SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s} × {s} pixels
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}
        <div className={styles['pair']}>
          <Field label="Columns">
            {(id) => (
              <NumberInput id={id} min={1} max={512} value={columns} onChange={(v) => setColumns(Math.round(v))} />
            )}
          </Field>
          <Field label="Rows">
            {(id) => <NumberInput id={id} min={1} max={512} value={rows} onChange={(v) => setRows(Math.round(v))} />}
          </Field>
        </div>
        {tileset === NEW && problem && name.trim() && <p className={styles['error']}>{problem}</p>}
      </form>
    </Dialog>
  );
}
