param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$liveUrl = 'http://127.0.0.1:17643'
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $root 'logs'
[System.IO.Directory]::CreateDirectory($logs) | Out-Null
function Test-Checklist {
    try {
        $health = Invoke-RestMethod -Uri "$liveUrl/api/health" -TimeoutSec 2
    } catch { return $false }
    if ($health.app -ne 'witcher3-checklist') { throw 'Port 17643 is in use by another application.' }
    $savedPid = Get-Content -LiteralPath (Join-Path $logs 'server.pid') -ErrorAction SilentlyContinue
    if (!$savedPid -or $health.pid -ne [int]$savedPid) {
        throw 'Открыта другая версия чек-листа. Перезагрузите компьютер и запустите start.cmd из новой папки.'
    }
    if ($health.version -in 2,3,4,5,6,7,8) {
        $service = Get-CimInstance Win32_Process -Filter "ProcessId=$($health.pid)"
        $expected = Join-Path $root 'server\server.cjs'
        if ($service.Name -ne 'node.exe' -or !$service.CommandLine.Contains($expected)) {
            throw 'Cannot verify the checklist server path.'
        }
        Stop-Process -Id $health.pid -ErrorAction Stop
        Wait-Process -Id $health.pid -Timeout 5 -ErrorAction SilentlyContinue
        return $false
    }
    if ($health.version -ne 9) { throw 'Unsupported checklist version.' }
    return $true
}
try {
    if (-not (Test-Checklist)) {
        $nodePath = (Join-Path $root 'node.exe')
        if (-not (Test-Path -LiteralPath $nodePath)) {
            $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
            if (-not $nodeCommand) { throw 'Node.js was not found. Install Node.js LTS from https://nodejs.org/ and retry.' }
            $nodePath = $nodeCommand.Source
        }
        $serverPath = Join-Path $root 'server\server.cjs'
        $serverProcess = Start-Process -FilePath $nodePath -ArgumentList @('"' + $serverPath + '"') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'server.log') -RedirectStandardError (Join-Path $logs 'server-error.log') -PassThru
        $serverProcess.Id | Set-Content -LiteralPath (Join-Path $logs 'server.pid')
        for ($attempt=0; $attempt -lt 20; $attempt++) {
            if (Test-Checklist) { break }
            if ($serverProcess.HasExited) { throw 'The checklist service exited. See logs/server-error.log.' }
            Start-Sleep -Milliseconds 250
        }
        if (-not (Test-Checklist)) { throw 'The checklist service did not start. Port 17643 may already be in use.' }
    }
    if (-not $NoBrowser) { Start-Process $liveUrl }
    Write-Output $liveUrl
} catch {
    $_ | Out-String | Set-Content -LiteralPath (Join-Path $logs 'startup-error.log')
    if (-not $NoBrowser) {
        Add-Type -AssemblyName System.Windows.Forms
        [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Witcher 3 checklist') | Out-Null
    }
    throw
}
