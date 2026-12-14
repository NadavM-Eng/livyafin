# Builds the Livyafin download for Windows, a zip with the built app and server, Node.js, the tray app Livyafin.exe, the settings template, README-Windows.txt and the licences, into dev\local\windows-release\.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\windows\package-release.ps1 [-Ref <commit>] [-AllowDirty] [-Icon <png>] [-NodeLicense <file>]
#   npm run native:package-release -- -Icon <png>
#
# The app and its server come from build-release.ps1 (git archive of the commit, so uncommitted edits stay out unless
# -AllowDirty), run with a scratch home under dev\local\windows-release\ (WW_NATIVE_HOME): dev\native\ is never read or
# written. The tray app and the supervisor scripts are taken from the working tree's tools\windows\, which must equal
# the commit's unless -AllowDirty. -Icon: a square PNG for the exe and its tray icon (default public\icons\icon-512.png);
# the web app's own icons are the commit's public\icons.
# node.exe is the one on PATH (Node 24, x64), shipped with Node's own licence for that exact version: -NodeLicense,
# else LICENSE beside node.exe (the zip from nodejs.org has one; the installer does not), else
# dev\local\windows-release\node-<version>-LICENSE.txt. Nothing is downloaded.
# The new zip replaces any earlier one there, so at most one is kept; the build folder is deleted. It refuses a node.exe
# that is not signed by the OpenJS Foundation, and before zipping, settings files and any file that names this
# checkout's folder, this account's profile folder or a host name of this PC's own settings (dev\native\server.env,
# .env.local; read here, never printed).
param(
  [string]$Ref = 'HEAD',
  [switch]$AllowDirty,
  [string]$Icon,
  [string]$NodeLicense
)
. (Join-Path $PSScriptRoot 'common.ps1')

$name = 'Livyafin'
$outRoot = Join-Path $script:RepoRoot 'dev\local\windows-release'
$version = (Get-Content -LiteralPath (Join-Path $script:RepoRoot 'package.json') -Raw | ConvertFrom-Json).version

# The runtime the server bundle is built for (server/vite.config.ts: target node24).
$node = Get-NodeForScripts
$nodeVersion = "$(& $node --version)".Trim()
$nodeArch = "$(& $node -p 'process.arch')".Trim()
if ($nodeVersion -notmatch '^v24\.' -or $nodeArch -ne 'x64') { throw "node.exe on PATH is $nodeVersion $nodeArch; the download needs Node 24, x64" }
# Node's own file, unchanged: then the scans below may skip it.
$signature = Get-AuthenticodeSignature -FilePath $node
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=OpenJS Foundation, O=OpenJS Foundation,*') {
  throw "$node is not signed by the OpenJS Foundation (signature: $($signature.Status)): install Node.js from nodejs.org"
}
$cached = Join-Path $outRoot "node-$nodeVersion-LICENSE.txt"
if ($NodeLicense) {
  if (-not (Test-Path -LiteralPath $NodeLicense -PathType Leaf)) { throw "-NodeLicense: $NodeLicense not found" }
  $nodeLicenseFile = $NodeLicense
} else {
  $nodeLicenseFile = @((Join-Path (Split-Path -Parent $node) 'LICENSE'), $cached) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
  if (-not $nodeLicenseFile) { throw "Node.js's licence for $nodeVersion was not found: copy LICENSE from node-$nodeVersion-win-x64.zip (nodejs.org) to $cached, or pass -NodeLicense <file>" }
}
if ((Get-Content -LiteralPath $nodeLicenseFile -TotalCount 1) -notmatch '^Node\.js is licensed') { throw "$nodeLicenseFile is not the LICENSE file of Node.js" }

# The host names in this PC's own settings (the live server's, the tests'), to make sure none travels. Never printed.
function Get-PrivateHostPatterns {
  foreach ($file in (Join-Path $script:RepoRoot 'dev\native\server.env'), (Join-Path $script:RepoRoot '.env.local')) {
    if (-not (Test-Path -LiteralPath $file)) { continue }
    foreach ($line in [IO.File]::ReadAllLines($file)) {
      if ($line -notmatch '^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*(.*?)\s*$') { continue }
      foreach ($value in ($Matches[1].Trim('"', "'") -split '[\s,@]+')) {
        $uri = $null
        $name = $(if ([Uri]::TryCreate($value, 'Absolute', [ref]$uri) -and $uri.Host) { $uri.Host }
          elseif ($value -match '^([A-Za-z0-9-]+\.)+[A-Za-z][A-Za-z0-9-]*$|^\d{1,3}(\.\d{1,3}){3}$') { $value })
        # this PC, and the names reserved for examples and tests
        if (-not $name -or $name -match '^(localhost|127\.[\d.]+|0\.0\.0\.0|\[?::1\]?)$|(^|\.)(example\.(com|net|org)|example|invalid|test|localhost)$') { continue }
        '(?<![a-z0-9-])' + [regex]::Escape($name.ToLowerInvariant()) + '(?![a-z0-9-])'
      }
    }
  }
}

$commit = (& git -C $script:RepoRoot rev-parse --verify "$Ref^{commit}") | Select-Object -First 1
if ($LASTEXITCODE -ne 0 -or -not $commit) { throw "$Ref is not a commit" }
if (-not $AllowDirty) {
  $root = $script:RepoRoot
  $untracked = @(& git -C $root ls-files --others --exclude-standard -- tools/windows)
  # git diff names the files the index knows that differ from the commit; a file the index does not know shows as
  # deleted there, so those are compared by content.
  $differs = @(& git -C $root diff --name-only $commit -- tools/windows | Where-Object { $_ -notin $untracked }) +
    @($untracked | Where-Object { "$(& git -C $root hash-object -- $_)" -ne "$(& git -C $root rev-parse --verify --quiet "${commit}:$_")" })
  if ($differs.Count) {
    throw "tools\windows in the working tree differs from ${Ref} ($($differs -join ', ')), and the tray app and the supervisor scripts are built from it: commit it, or pass -AllowDirty"
  }
}

New-Item -ItemType Directory -Force -Path $outRoot | Out-Null
$work = Join-Path $outRoot "work-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
$buildHome = Join-Path $work 'home'
$stage = Join-Path $work $name
$app = Join-Path $stage 'app'
$powershell = Join-Path $PSHOME 'powershell.exe'
$savedHome = $env:WW_NATIVE_HOME
$savedPath = $env:Path
try {
  # Child processes: common.ps1 reads WW_NATIVE_HOME when it is loaded, and build-release.ps1 ends with exit.
  $env:WW_NATIVE_HOME = $buildHome
  # build-release.ps1 runs tar.exe: Windows' own, not the GNU tar of Git Bash when npm was started from there.
  $env:Path = "$(Join-Path $env:WINDIR 'System32');$env:Path"
  $buildArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'build-release.ps1'), '-Ref', $Ref)
  if ($AllowDirty) { $buildArgs += '-AllowDirty' }
  & $powershell @buildArgs
  if ($LASTEXITCODE -ne 0) { throw "build-release.ps1 failed (exit $LASTEXITCODE)" }
  $packageArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'package.ps1'), '-AppName', $name, '-ExeName', $name, '-Portable', '-OutDir', $stage)
  if ($Icon) { $packageArgs += @('-Icon', (Resolve-Path -LiteralPath $Icon).Path) }
  & $powershell @packageArgs
  if ($LASTEXITCODE -ne 0) { throw "package.ps1 failed (exit $LASTEXITCODE)" }
  $env:WW_NATIVE_HOME = $savedHome
  $env:Path = $savedPath

  # The layout Livyafin.exe expects (Program.cs, Build.Portable): the supervisor's home in app\, its scripts and node.exe in app\bin\.
  $release = (Get-Content -LiteralPath (Join-Path $buildHome 'current') -Raw).Trim()
  $releaseDir = Join-Path $app "releases\$release"
  New-Item -ItemType Directory -Force -Path (Join-Path $app 'releases'), (Join-Path $app 'bin') | Out-Null
  [IO.Directory]::Move((Join-Path $buildHome "releases\$release"), $releaseDir)
  [IO.File]::WriteAllText((Join-Path $app 'current'), $release)
  Move-Item -LiteralPath (Join-Path $releaseDir 'LICENSE') -Destination (Join-Path $stage 'LICENSE.txt')
  foreach ($f in 'LICENSE-EXCEPTION.md', 'THIRD-PARTY-NOTICES.md') { Move-Item -LiteralPath (Join-Path $releaseDir $f) -Destination $stage }
  foreach ($f in 'supervise.mjs', 'native-lib.mjs', 'native-cli.mjs') { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $f) -Destination (Join-Path $app 'bin') }
  Copy-Item -LiteralPath $node -Destination (Join-Path $app 'bin\node.exe')
  Copy-Item -LiteralPath $nodeLicenseFile -Destination (Join-Path $stage 'NODE-LICENSE.txt')
  # Windows line ends for Notepad; the version goes into the README.
  $utf8 = New-Object Text.UTF8Encoding($false)
  foreach ($f in 'server.example.env', 'README-Windows.txt') {
    $text = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "release\$f")) -replace "`r?`n", "`r`n"
    [IO.File]::WriteAllText((Join-Path $stage $f), $text.Replace('{{VERSION}}', $version), $utf8)
  }

  # Nothing of this PC may travel: no settings file, no path of this checkout or of this account.
  $files = @(Get-ChildItem -LiteralPath $stage -Recurse -File -Force)
  $settings = @($files | Where-Object { $_.Name -like '*.env*' -and $_.Name -ne 'server.example.env' })
  if ($settings.Count) { throw "the package would contain settings files: $(($settings | ForEach-Object { $_.Name }) -join ', ')" }
  # Each path also as JavaScript and JSON write it: with / or with doubled \.
  $needles = @($script:RepoRoot, $env:USERPROFILE) | Where-Object { $_ } | ForEach-Object { (($_.TrimEnd('\') -split '\\') | ForEach-Object { [regex]::Escape($_) }) -join '[\\/]+' }
  $leaks = @($files | Where-Object { $_.Name -ne 'node.exe' } | Select-String -Pattern $needles -List | ForEach-Object { $_.Path.Substring($stage.Length + 1) })
  if ($leaks.Count) { throw "these files name this PC's folders: $($leaks -join ', ')" }
  $hostPatterns = @(Get-PrivateHostPatterns | Sort-Object -Unique)
  if ($hostPatterns.Count) {
    $leaks = @($files | Where-Object { $_.Name -ne 'node.exe' } | Select-String -Pattern $hostPatterns -List | ForEach-Object { $_.Path.Substring($stage.Length + 1) })
    if ($leaks.Count) { throw "a private host name was found in: $($leaks -join ', ')" }
  }

  Get-ChildItem -LiteralPath $outRoot -Filter "$name-*-windows-x64.zip" | Remove-Item
  $zip = Join-Path $outRoot "$name-$version-windows-x64.zip"
  & (Join-Path $env:WINDIR 'System32\tar.exe') -a -c -f $zip -C $work $name
  if ($LASTEXITCODE -ne 0) { throw "zipping failed (exit $LASTEXITCODE)" }
} finally {
  $env:WW_NATIVE_HOME = $savedHome
  $env:Path = $savedPath
  if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}
$size = (Get-Item -LiteralPath $zip).Length
$sha = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
Write-Host ("Built {0} ({1:N1} MB) from {2}{3}, with Node {4}. SHA-256 {5}" -f $zip, ($size / 1MB), $release, $(if ($AllowDirty) { ' (-AllowDirty)' } else { '' }), $nodeVersion, $sha)
