import sharp from 'sharp';

const ICON_SIZES = [16, 32, 48, 64, 128, 256];
const ENGLISH_US = 1033;
const UNICODE = 1200;

// Gives the player's .exe the game's own icon and name, as Explorer and the taskbar show them.
export async function brandExe(exe: Uint8Array, title: string, icon: Uint8Array): Promise<Uint8Array> {
  const { NtExecutable, NtExecutableResource, Resource, Data } = await import('resedit');
  const file = NtExecutable.from(exe);
  const resources = NtExecutableResource.from(file);

  const images = await Promise.all(
    ICON_SIZES.map(async (size) => {
      const png = await sharp(icon).resize(size, size).png().toBuffer();
      return Data.RawIconItem.from(new Uint8Array(png).buffer, size, size, 32);
    }),
  );
  const group = Resource.IconGroupEntry.fromEntries(resources.entries)[0];
  Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group?.id ?? 1, group?.lang ?? ENGLISH_US, images);

  const version = Resource.VersionInfo.fromEntries(resources.entries)[0];
  if (version) {
    version.setStringValues(
      { lang: ENGLISH_US, codepage: UNICODE },
      { ProductName: title, FileDescription: title, InternalName: title, OriginalFilename: '', CompanyName: '' },
    );
    version.outputToResourceEntries(resources.entries);
  }
  resources.outputResource(file);
  return new Uint8Array(file.generate());
}
