# Makes a new version of Pyrite and sends it to GitHub, which builds the installer and publishes it.
#   npm.cmd run release patch    0.1.0 -> 0.1.1, for fixes
#   npm.cmd run release minor    0.1.0 -> 0.2.0, for new features
#   npm.cmd run release 1.0.0    any exact number
# What's new comes from a section you wrote in CHANGELOG.md for the new number,
# or else from the commit messages since the last version.
param([Parameter(Mandatory = $true)][string]$Bump)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$utf8 = New-Object Text.UTF8Encoding $false

function Invoke-Native {
  param([string]$Exe, [string[]]$Arguments)
  & $Exe @Arguments
  if ($LASTEXITCODE -ne 0) { throw "'$Exe $($Arguments -join ' ')' failed." }
}

function Get-Version { (Get-Content -Raw package.json | ConvertFrom-Json).version }

if ((git rev-parse --abbrev-ref HEAD) -ne 'main') { throw 'Switch to the main branch first.' }
$changes = git status --porcelain | Where-Object { $_ -notmatch 'CHANGELOG\.md$' }
if ($changes) { throw "Commit or undo these changes first:`n$($changes -join "`n")" }

Write-Host 'Checking GitHub for newer work...'
Invoke-Native git @('fetch', '--quiet', 'origin')
$published = git rev-parse --verify --quiet origin/main
if ($published -and (git rev-list --count 'HEAD..origin/main') -gt 0) { throw 'GitHub has commits this copy lacks. Run "git pull" first.' }

$old = Get-Version
$saved = @{}
foreach ($file in 'package.json', 'package-lock.json', 'CHANGELOG.md') { $saved[$file] = [IO.File]::ReadAllText("$PWD\$file") }

try {
  Invoke-Native npm.cmd @('version', $Bump, '--no-git-tag-version', '--loglevel', 'error') | Out-Null
  $new = Get-Version
  if (git tag --list "v$new") { throw "Version $new already exists." }

  $changelog = $saved['CHANGELOG.md']
  if ($changelog -notmatch "(?m)^## $([regex]::Escape($new))\s*$") {
    $notes = @(git log "v$old..HEAD" --no-merges --format='- %s')
    if (-not $notes) { $notes = @('- Small fixes.') }
    $section = "## $new`n`n$($notes -join "`n")`n`n"
    $changelog = $changelog -replace '(?s)^(# Changelog\s*?\n\n)', "`$1$section"
    [IO.File]::WriteAllText("$PWD\CHANGELOG.md", $changelog, $utf8)
    Invoke-Native npx.cmd @('prettier', '--log-level', 'warn', '--write', 'CHANGELOG.md')
  }

  Invoke-Native git @('add', 'package.json', 'package-lock.json', 'CHANGELOG.md')
  Invoke-Native git @('commit', '--quiet', '-m', "Release v$new")
}
catch {
  git reset --quiet -- $saved.Keys
  foreach ($file in $saved.Keys) { [IO.File]::WriteAllText("$PWD\$file", $saved[$file], $utf8) }
  throw
}

Invoke-Native git @('tag', "v$new")
Write-Host "Sending v$new to GitHub..."
Invoke-Native git @('push', '--atomic', 'origin', 'main', "v$new")

$url = (git remote get-url origin) -replace '\.git$', ''
Write-Host "Done. GitHub is building Pyrite $new now, which takes about 10 minutes." -ForegroundColor Green
Write-Host "Watch it at $url/actions. When it finishes, installed copies update themselves and the install line gets $new."
