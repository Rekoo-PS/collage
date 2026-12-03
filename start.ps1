$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if ($nodeCommand) { $nodePath = $nodeCommand.Source }
else {
    $runtime = Get-AppxPackage -Name OpenAI.CodexPrimaryRuntime* | Sort-Object Version -Descending | Select-Object -First 1
    if ($runtime) { $nodePath = Join-Path $runtime.InstallLocation 'dependencies\node\bin\node.exe' }
}
if (!$nodePath -or !(Test-Path -LiteralPath $nodePath)) { throw 'Node.js is required. Install Node.js LTS, then open Start.bat again.' }
& $nodePath (Join-Path $PSScriptRoot 'server.cjs')
