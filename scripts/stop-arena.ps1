$ErrorActionPreference = 'Stop'
$binary = Join-Path (Split-Path $PSScriptRoot -Parent) 'tools\cloudflared.exe'
$found = $false
foreach ($tunnel in (Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'")) {
    if ($tunnel.ExecutablePath -ne $binary) { continue }
    $launcher = Get-CimInstance Win32_Process -Filter "ProcessId=$($tunnel.ParentProcessId)"
    if ($launcher.Name -ne 'node.exe' -or $launcher.CommandLine -notlike '*scripts/public-launcher.mjs --publish-arena*') { continue }
    $found = $true
    if ($env:ARENA_CHECK_ONLY -eq '1') { Write-Output "Arena ativa: $($tunnel.ProcessId)"; continue }
    # The launcher shuts down its own Node server when this tunnel exits.
    Stop-Process -Id $tunnel.ProcessId
    Write-Output 'Tunel da arena encerrado.'
}
if (!$found) { Write-Output 'Nenhuma arena oficial ativa nesta pasta.' }
