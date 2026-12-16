import { join } from 'node:path';

// Files that come with the app. This file and the bundle it ends up in are equally deep, so the
// same path works for the app and for tests.
export const resourcePath = (name: string): string => join(__dirname, '../../resources', name);
