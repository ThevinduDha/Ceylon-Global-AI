$ErrorActionPreference = 'Stop'
$demoRoot = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $demoRoot 'frontend'
$demoNext = [regex]::Escape((Join-Path $frontend 'node_modules/next').Replace('/', '\'))
$demoRunning = $false

# The old checkout can bind IPv6 while the demo binds IPv4 on the same port.
# Stop only a recognizable Next.js listener from this project's old checkout.
foreach ($listener in @(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    $command = $process.CommandLine.Replace('/', '\')
    if ($process.Name -ne 'node.exe' -or $command -notmatch 'next\\dist\\server\\lib\\start-server') {
        throw 'Another application owns port 3000. It was left unchanged.'
    }
    if ($command -match $demoNext) {
        $demoRunning = $true
    } elseif ($command -match 'Ceylon-Global-AI\\frontend\\node_modules\\next\\') {
        Stop-Process -Id $process.ProcessId
        Write-Host 'Stopped the older OTP frontend; its files and data were left unchanged.'
    } else {
        throw 'An unrelated Next.js application owns port 3000. It was left unchanged.'
    }
}

if ($demoRunning) {
    Write-Host 'Password demo frontend is already running: http://localhost:3000'
    return
}

Set-Location -LiteralPath $frontend
& npm.cmd run dev -- --hostname 127.0.0.1
exit $LASTEXITCODE
