import { formatArt, parseArt, type ArtDocument } from '@shared/art/document';
import { useDocument, type DocumentEditing } from '../state/use-document';

export type ArtEditing = DocumentEditing<ArtDocument>;

export const useArt = (path: string, text: string): ArtEditing => useDocument(path, text, parseArt, formatArt);
