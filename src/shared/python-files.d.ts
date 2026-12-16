// Pyrite's own libraries are bundled into the app as text.
declare module '*.py?raw' {
  const source: string;
  export default source;
}
