# Contributing

Thanks for helping. Small fixes can go straight to a pull request. For something bigger, open an issue first, so nobody builds the same thing twice.

## Reporting a bug

Use the bug report form. The most useful thing to attach is the smallest project that shows the problem.

## Setting up

```sh
npm install
npm run dev
```

Before you send a change, run what the checks on GitHub run:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:e2e
```

[Architecture](docs/architecture.md) is a map of the code, and [decisions](docs/decisions.md) says why some things are the way they are.

## What we look for

- A test that fails without your change.
- Code that reads like the code around it. Comments say why, not what.
- Colours come from `src/renderer/theme/tokens.css`, and both themes work.
- Everything can be done with the keyboard.
- Commit messages start with the part of the app: `compiler: lower chained comparisons`.

If you change a block or a library, run `npm run docs:api` to update the reference. If you add or update a package, run `npm run docs:notices`.

## Making a release

For maintainers:

1. Commit your work.
2. Optionally, write what's new under a heading for the new number at the top of `CHANGELOG.md`, such as `## 0.1.1`. If you don't, the commit messages since the last version are used. It becomes the release notes, and the app shows it under What's new.
3. In PowerShell, run one of these:

```powershell
npm.cmd run release patch   # 0.1.0 -> 0.1.1, for fixes
npm.cmd run release minor   # 0.1.0 -> 0.2.0, for new features
npm.cmd run release 1.0.0   # any exact number
```

It changes the version, commits, tags and pushes. GitHub then tests it, builds the installer and publishes the release, which takes about 10 minutes. Installed copies find it the next time they start or within a few hours, and the install line in the README always gets the newest one. If the build fails, fix the problem and release the next number.
