# Installs or updates Pyrite for the current Windows user.
#   irm https://raw.githubusercontent.com/syr3n3/pyrite/main/install.ps1 | iex

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$releases = 'https://github.com/syr3n3/pyrite/releases/latest/download'
$work = Join-Path $env:TEMP "pyrite-install-$PID"
New-Item -ItemType Directory -Force $work | Out-Null

try {
  Write-Host 'Finding the latest Pyrite...'
  $manifestFile = Join-Path $work 'latest.yml'
  Invoke-WebRequest "$releases/latest.yml" -OutFile $manifestFile -UseBasicParsing
  $manifest = Get-Content -Raw $manifestFile
  if ([string]$manifest -notmatch '(?m)^path:\s*(\S+)') { throw 'The release has no installer listed.' }
  $name = $Matches[1]
  if ([string]$manifest -notmatch '(?m)^sha512:\s*(\S+)') { throw 'The release has no checksum listed.' }
  $expected = $Matches[1]
  if ([string]$manifest -match '(?m)^version:\s*(\S+)') { $version = $Matches[1] } else { $version = '' }

  Write-Host "Downloading Pyrite $version (about 150 MB)..."
  $setup = Join-Path $work $name
  Invoke-WebRequest "$releases/$name" -OutFile $setup -UseBasicParsing

  $bytes = [IO.File]::ReadAllBytes($setup)
  $actual = [Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash($bytes))
  if ($actual -ne $expected) { throw 'The download was damaged or changed. Nothing was installed.' }

  Write-Host 'Installing...'
  $install = Start-Process $setup -ArgumentList '/S' -Wait -PassThru
  if ($install.ExitCode -ne 0) { throw "The installer stopped with code $($install.ExitCode)." }

  $exe = Join-Path $env:LOCALAPPDATA 'Programs\Pyrite\Pyrite.exe'
  Write-Host 'Pyrite is installed. Find it in the Start menu or on your desktop.' -ForegroundColor Green
  if (Test-Path $exe) { Start-Process $exe }
}
catch {
  Write-Host "Pyrite could not be installed: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
  Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
