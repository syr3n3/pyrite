# Roadmap

Work that is planned but not done yet, with the reason. Each item should become a GitHub issue once the repository is public.

- **Drag-to-dock panels.** The editor has resizable fixed regions today. Moving panels between regions, tabbing them together and floating them out is planned.
- **Recursion with locals.** A function that calls itself shares its locals between calls, because Scratch has no call stack, and the compiler warns about it. An opt-in `@recursive` decorator could keep locals in a list used as a stack instead.
