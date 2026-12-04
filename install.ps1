$ErrorActionPreference = 'Stop'
$source = if ($env:VIBE_LEARNING_SOURCE) { $env:VIBE_LEARNING_SOURCE } else { $PSScriptRoot }
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$destination = if ($env:VIBE_LEARNING_DIR) { $env:VIBE_LEARNING_DIR } else { Join-Path $codexHome 'skills\vibe-learning' }
if (-not (Get-Command node.exe -ErrorAction SilentlyContinue)) { throw '请先安装 Node.js 18 或更新版本，再运行安装脚本。' }
if (-not (Get-Command codex -ErrorAction SilentlyContinue)) { throw '请先安装 Codex 命令行并登录，再运行安装脚本。' }
$major = [int]((& node -v).TrimStart('v').Split('.')[0])
if ($major -lt 18) { throw '请先安装 Node.js 18 或更新版本。' }
$source = [IO.Path]::GetFullPath($source).TrimEnd('\')
$destination = [IO.Path]::GetFullPath($destination).TrimEnd('\')
if (-not (Test-Path -LiteralPath (Join-Path $source 'serve.mjs'))) { throw '找不到 Vibe Learning 程序文件。' }
if ((Test-Path -LiteralPath $destination) -and -not (Test-Path -LiteralPath (Join-Path $destination 'serve.mjs'))) { throw "$destination 已有其他文件，没有覆盖。" }
if ($source -ne $destination) {
  if ($destination.StartsWith($source + '\', [StringComparison]::OrdinalIgnoreCase)) { throw '安装目录不能在源文件夹里面。' }
  New-Item -ItemType Directory -Force -Path $destination | Out-Null
  Get-ChildItem -LiteralPath $source -Force | Where-Object { $_.Name -notin @('.git', 'local', 'node_modules') } | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $destination -Recurse -Force }
}
& node (Join-Path $destination 'setup.mjs')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
