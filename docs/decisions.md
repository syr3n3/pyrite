# Decisions

Calls made while building Pyrite that someone reading the code might wonder about. Newest at the bottom.

## TypeScript 6.0, not 7

TypeScript 7 (the native port) is out, but typescript-eslint supports `<6.1`. Lint in CI matters more than compile speed here, so the repo pins `typescript@~6.0`. Revisit when typescript-eslint supports 7.

## React 18

The brief asks for React 18. React 19 is current; nothing in Pyrite needs it, and Blockly and Monaco wrappers are tested most against 18.

## One window, two views

The Hub and the Editor are two views of one `BrowserWindow` rather than two windows. Opening a project swaps the view; closing it returns to the Hub. It keeps window-state persistence, the title bar and IPC simple, and it is how VS Code's welcome page and Godot's project manager feel to the user anyway.

## Native caption buttons through the window controls overlay

The window is frameless (`titleBarStyle: 'hidden'`) with Electron's `titleBarOverlay`. Windows draws the minimise, maximise and close buttons in our colours, and we repaint them when the theme changes. Hand-drawn HTML buttons cannot show the Windows 11 Snap Layouts flyout on the maximise button, so the overlay gives correct snap behaviour for free.

## Typed IPC contract

All main/renderer calls go through one interface in `src/shared/ipc.ts`. The preload exposes a two-method bridge (`invoke`, `on`), and the main process registers handlers through a typed `handle()` helper. Adding a channel means adding one line to the interface; the compiler then flags both ends until they agree.

## Resizable regions instead of full drag-to-dock

The editor layout has fixed regions (project tree, editors, bottom panel, preview, inspector) with resizable splitters whose sizes persist per user. True drag-anywhere docking is a large feature that few people use day to day; it's tracked in the roadmap.

## Plain `tsc -p` per environment

There are three tsconfigs (Node side, renderer, compiler package) checked with `tsc -p` each, instead of project references with `tsc -b`. Project references need `composite`, which fights with path aliases into another package's source. Three short checks are simpler and just as strict.
