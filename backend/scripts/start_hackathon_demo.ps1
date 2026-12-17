param(
    [ValidateSet('Start', 'Check', 'Api', 'Frontend')]
    [string]$Mode = 'Start',
    [switch]$ActorRuntime,
    [switch]$EnableActorSwitching,
    [switch]$PromptPublicationReader
)

$ErrorActionPreference = 'Stop'
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$python = Join-Path $backend '.venv314/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
    throw 'Set up backend/.venv314 before launching the demo.'
}
if ($EnableActorSwitching -and $Mode -notin 'Start', 'Frontend') {
    throw 'Actor switching requires Start or Frontend mode.'
}
if ($PromptPublicationReader -and $Mode -notin 'Start', 'Api') {
    throw 'The publication reader prompt requires Start or Api mode.'
}

function Get-LocalPage($Uri) {
    $ProgressPreference = 'SilentlyContinue'
    try {
        Invoke-WebRequest -UseBasicParsing -Uri $Uri -TimeoutSec 4 -MaximumRedirection 0 -ErrorAction Stop
    } catch {
        # Return status only for error responses. Avoid displaying headers or bodies.
        if ($_.Exception.Response) {
            [pscustomobject]@{ StatusCode = [int]$_.Exception.Response.StatusCode }
        }
    }
}

function Get-PortListeners($Port) {
    [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object Port -eq $Port
}

function Test-DemoListener($Service) {
    $response = Get-LocalPage $Service.Url
    if ($response.StatusCode -ne 200) { return $false }
    if ($Service.Mode -eq 'Api') {
        $health = $response.Content | ConvertFrom-Json -ErrorAction SilentlyContinue
        return $health.service -eq 'ceylon-global-ai-api' -and $health.status -eq 'ok'
    }
    return $response.Content -match 'class="portal-chooser"' -and
        (-not $EnableActorSwitching -or $response.Content -match 'aria-label="Try the [^"]+ demo"')
}

function Read-PublicationPassword {
    Read-Host 'Existing local publication reader password (Enter to keep current configuration)' -AsSecureString
}

function Get-ApiCredentialStatus {
    $state = & $python -B -c "import json; from app.core.config import Settings; s = Settings(); print(json.dumps({n: bool(getattr(s,n).get_secret_value()) for n in ('profile_db_password','market_db_password','retrieval_db_password','publication_db_password','publication_signing_key')}))"
    if ($LASTEXITCODE -ne 0) { throw 'The API settings could not be loaded. Check the ignored backend environment files.' }
    $configured = $state | ConvertFrom-Json
    if ($ActorRuntime -and -not $configured.profile_db_password) {
        throw 'Configure the existing CEYLON_PROFILE_DB_PASSWORD in backend/.env.'
    }
    return $configured
}

function Start-DemoListener($Service, $LogDirectory) {
    $arguments = "-NoProfile -ExecutionPolicy RemoteSigned -File `"$PSCommandPath`" -Mode $($Service.Mode) -ActorRuntime"
    if ($Service.Mode -eq 'Frontend' -and $EnableActorSwitching) { $arguments += ' -EnableActorSwitching' }
    $password = $null
    $previousPassword = $env:CEYLON_PUBLICATION_DB_PASSWORD
    try {
        if ($Service.Mode -eq 'Api' -and $PromptPublicationReader) {
            $password = Read-PublicationPassword
            if ($password.Length -gt 0) {
                $env:CEYLON_PUBLICATION_DB_PASSWORD = [Net.NetworkCredential]::new('', $password).Password
            }
        }
        if ($Service.Mode -eq 'Frontend') { $env:CEYLON_PUBLICATION_DB_PASSWORD = $null }
        $log = Join-Path $LogDirectory $Service.Mode.ToLowerInvariant()
        Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $arguments `
            -WorkingDirectory $backend -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput "$log.out.log" -RedirectStandardError "$log.err.log"
    } finally {
        $env:CEYLON_PUBLICATION_DB_PASSWORD = $previousPassword
        if ($password) { $password.Dispose() }
    }
}

function Start-DemoStack {
    if (@(Get-Command docker, npm.cmd -ErrorAction SilentlyContinue).Count -ne 2) {
        throw 'Docker Desktop and npm.cmd are required. See the demo runbook.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $backend '../frontend/node_modules/next/package.json'))) {
        throw 'Install the frontend dependencies with npm.cmd ci. See the README.'
    }
    foreach ($route in 'auth/v1/health', 'storage/v1/status') {
        if ((Get-LocalPage "http://127.0.0.1:54321/$route").StatusCode -ne 200) {
            throw "Local Supabase check failed for /$route. Start the existing Docker Desktop project. See the demo runbook."
        }
    }
    if (-not (Get-PortListeners 54322)) {
        throw 'Local PostgreSQL is unavailable on port 54322. Start the existing Supabase project.'
    }
    if ((Get-LocalPage 'http://127.0.0.1:54324/').StatusCode -ne 200) {
        Write-Warning 'Mailpit is unavailable on port 54324. Email verification and recovery need it.'
    }

    $services = @(
        @{ Mode = 'Api'; Port = 8000; Url = 'http://127.0.0.1:8000/health'; Reuse = $false }
        @{ Mode = 'Frontend'; Port = 3000; Url = 'http://localhost:3000/portals'; Reuse = $false }
    )
    foreach ($service in $services) {
        $listeners = @(Get-PortListeners $service.Port)
        if ($listeners.Count -eq 0) { continue }
        if (($listeners | Where-Object { -not [Net.IPAddress]::IsLoopback($_.Address) }) -or
            -not (Test-DemoListener $service)) {
            throw "Port $($service.Port) is occupied by a listener that failed the $($service.Mode) check. Close it from its own terminal if appropriate, then retry."
        }
        $service.Reuse = $true
    }
    if ($PromptPublicationReader -and $services[0].Reuse) {
        Write-Warning 'FastAPI is already running. Stop it from its original terminal and rerun with -PromptPublicationReader to update the reader configuration.'
    }

    $children = @()
    $logDirectory = Join-Path $backend ('test-results/demo-startup/' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-fffffff') + "-$PID")
    try {
        foreach ($service in $services) {
            if ($service.Reuse) {
                Write-Host "Reusing healthy $($service.Mode) on port $($service.Port)."
                continue
            }
            New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
            $process = Start-DemoListener $service $logDirectory
            $children += $process
            Write-Host "Waiting for $($service.Mode) on port $($service.Port)..."
            $deadline = [DateTime]::UtcNow.AddSeconds(120)
            while (-not (Test-DemoListener $service)) {
                if ($process.HasExited -or [DateTime]::UtcNow -ge $deadline) {
                    throw "$($service.Mode) did not become ready. Inspect the local logs at $logDirectory."
                }
                Start-Sleep -Seconds 1
            }
        }
        $directory = Get-LocalPage 'http://127.0.0.1:8000/public/artisans'
        if ($directory.StatusCode -ne 200) {
            Write-Warning 'Public discovery is unavailable. Verify the existing publication-reader credential and configuration before presenting public media.'
        }
        Write-Host 'Landing:    http://localhost:3000/'
        Write-Host 'Workspaces: http://localhost:3000/portals'
        if ($children.Count -eq 0) {
            Write-Host 'Both listeners were reused. Stop them from the terminals that started them.'
            return
        }
        Write-Host "Local logs: $logDirectory"
        Write-Host 'Keep this terminal open. Press Ctrl+C here to stop the application listeners started by this command.'
        while ($true) {
            if ($children | Where-Object HasExited) { throw "An application listener exited. See $logDirectory." }
            Start-Sleep -Seconds 1
        }
    } finally {
        for ($index = $children.Count - 1; $index -ge 0; $index--) {
            $process = $children[$index]
            if (-not $process.HasExited) {
                & taskkill.exe /PID $process.Id /T /F 2>&1 | Out-Null
            }
            $process.Dispose()
        }
    }
}

function Read-PreparedVault($RelativePath, $Fields) {
    $vaultSecure = $null
    try {
        $vaultSecure = ConvertTo-SecureString -String (Get-Content -Raw -LiteralPath (Join-Path $backend $RelativePath))
        $vault = [Net.NetworkCredential]::new('', $vaultSecure).Password | ConvertFrom-Json
        foreach ($field in $Fields) {
            $value = $vault.$field
            if ($value -isnot [string] -or [string]::IsNullOrWhiteSpace($value)) {
                throw 'Required vault entry is missing.'
            }
        }
        return $vault
    } catch {
        throw "Cannot read the prepared local vault at $RelativePath. Use the Windows account that created it."
    } finally {
        if ($vaultSecure) { $vaultSecure.Dispose() }
    }
}

if ($Mode -eq 'Start') {
    Start-DemoStack
    return
}

Push-Location $backend
try {
    if ($ActorRuntime -or $EnableActorSwitching) {
        $actorFields = @('coordinator')
        if ($Mode -ne 'Frontend') { $actorFields += 'lookup', 'enrol' }
        if ($EnableActorSwitching -or $Mode -eq 'Check') { $actorFields += 'artisan', 'buyer', 'operator' }
        $actorVault = Read-PreparedVault 'test-results/h7-1b/shared-local-credentials.dpapi' $actorFields
        if ([Text.Encoding]::UTF8.GetByteCount($actorVault.coordinator) -lt 32) {
            throw 'The prepared actor coordinator is too short.'
        }
        $env:CEYLON_LOCAL_ACTOR_ACCESS = 'true'
        $env:CEYLON_ACTOR_ENROLMENT_KEY = $actorVault.coordinator
        if ($Mode -ne 'Frontend') {
            $dashboardVault = Read-PreparedVault 'test-results/h7-4-7/dashboard-runtime.dpapi' @('cgai_buyer_login', 'cgai_operator_login')
            $env:CEYLON_LOCAL_DEMO_ACCOUNTS = 'false'
            $env:CEYLON_ACTOR_LOOKUP_DB_PASSWORD = $actorVault.lookup
            $env:CEYLON_ACTOR_ENROL_DB_PASSWORD = $actorVault.enrol
            $env:CEYLON_BUYER_DB_PASSWORD = $dashboardVault.cgai_buyer_login
            $env:CEYLON_OPERATOR_DB_PASSWORD = $dashboardVault.cgai_operator_login
            $dashboardVault = $null
        }
        if ($EnableActorSwitching) {
            $env:CEYLON_DEMO_ARTISAN_PASSWORD = $actorVault.artisan
            $env:CEYLON_DEMO_BUYER_PASSWORD = $actorVault.buyer
            $env:CEYLON_DEMO_OPERATOR_PASSWORD = $actorVault.operator
        }
        $actorVault = $null
    }

    if ($Mode -ne 'Check') {
        $demoKey = & $python -B -c "from scripts.smoke_local_supabase_auth import read_cli_key; print(read_cli_key())"
        if ($LASTEXITCODE -ne 0 -or $demoKey -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$') {
            throw 'Could not verify the checkout-local Supabase publishable key.'
        }
    }

    if ($Mode -eq 'Frontend') {
        Remove-Item Env:CEYLON_PUBLICATION_DB_PASSWORD, Env:CEYLON_PUBLICATION_SIGNING_KEY -ErrorAction SilentlyContinue
        $env:NODE_ENV = 'development'
        $env:NEXT_TELEMETRY_DISABLED = '1'
        $env:NEXT_PUBLIC_CEYLON_LOCAL_AUTH = '1'
        $env:NEXT_PUBLIC_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
        $env:NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY = $demoKey
        $env:CEYLON_API_ORIGIN = 'http://127.0.0.1:8000'
        $env:CEYLON_LOCAL_DEMO_ACCESS = 'false'
        if ($EnableActorSwitching) {
            $env:CEYLON_LOCAL_DEMO_ACCESS = 'true'
        }
        Write-Host 'Open http://localhost:3000/portals in your browser.'
        Set-Location (Join-Path $backend '../frontend')
        npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
        exit $LASTEXITCODE
    }

    $env:CEYLON_ENVIRONMENT = 'development'
    $env:CEYLON_LOCAL_AUTH = 'true'
    $env:CEYLON_LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321'
    $env:CEYLON_CORS_ALLOWED_ORIGINS = '["http://localhost:3000"]'
    $env:CEYLON_EXPORT_RESPONSE_PROVIDER = 'deterministic'
    $env:CEYLON_LOCAL_VISION_ENABLED = 'true'
    $env:CEYLON_LOCAL_VISION_RUNTIME = 'cpu-v5'
    $env:CEYLON_LOCAL_VISION_PYTHON = Join-Path $backend 'test-results/phase-13-2/candidate-cpu/Scripts/python.exe'
    $env:CEYLON_LOCAL_VISION_MODEL_DIR = [IO.Path]::GetFullPath((Join-Path $backend '../research/local/hybrid-evaluation/cache/1a25a446712ba5ee05982a381eed697ef9b435cf'))
    $env:CEYLON_LOCAL_CONSULTANT_ARTICLE1_ENABLED = 'true'
    $env:CEYLON_LOCAL_CONSULTANT_ARTICLE1_HISTORY_ENABLED = 'true'
    $env:CEYLON_LOCAL_PORTFOLIO_DESCRIPTION_ENABLED = 'true'

    if ($Mode -eq 'Check') {
        if ($ActorRuntime) {
            $null = Get-ApiCredentialStatus
            Write-Host 'Prepared actor and dashboard vaults loaded.'
        }
        & $python -B -c "from app.core.config import Settings; from app.modules.export_llama import ARTIFACT, FILES, ROOT, RUNTIME; from app.modules.products.hybrid_vision import ARTIFACTS; s = Settings(); clip = s.local_vision_python.is_file() and all((s.local_vision_model_dir / name).is_file() for name in ARTIFACTS); qwen = (ROOT / ARTIFACT).is_file() and all((RUNTIME / name).is_file() for name in FILES); print('Studio interpreter and model files:', clip); print('Qwen model and runtime files:', qwen); raise SystemExit(0 if clip and qwen else 1)"
        exit $LASTEXITCODE
    }

    $env:CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY = $demoKey
    if ($PromptPublicationReader) {
        $readerPassword = Read-PublicationPassword
        try {
            if ($readerPassword.Length -gt 0) {
                $env:CEYLON_PUBLICATION_DB_PASSWORD = [Net.NetworkCredential]::new('', $readerPassword).Password
            }
        } finally {
            $readerPassword.Dispose()
        }
    }
    $configured = Get-ApiCredentialStatus
    foreach ($name in 'market_db_password', 'retrieval_db_password') {
        if (-not $configured.$name) { Write-Warning "Optional evidence credential missing: CEYLON_$($name.ToUpperInvariant())." }
    }
    if (-not $configured.publication_db_password) {
        Write-Warning 'Publication reader password missing. Use -PromptPublicationReader with the existing approved password.'
    }
    if ($configured.publication_db_password -and -not $configured.publication_signing_key) {
        $signingBytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $rng.GetBytes($signingBytes)
            $env:CEYLON_PUBLICATION_SIGNING_KEY = [Convert]::ToBase64String($signingBytes)
        } finally {
            $rng.Dispose()
            [Array]::Clear($signingBytes, 0, $signingBytes.Length)
        }
    }
    & $python -B -c "import logging, os; from scripts.product_storage_cli import local_storage_secret; from scripts.run_local_api import main; os.environ['CEYLON_LOCAL_PRODUCT_STORAGE_SECRET'] = local_storage_secret().get_secret_value(); log = logging.getLogger('app.vision.timing'); log.setLevel(logging.DEBUG); log.addHandler(logging.StreamHandler()); main()"
    exit $LASTEXITCODE
} finally {
    if ($EnableActorSwitching) {
        Remove-Item Env:CEYLON_DEMO_ARTISAN_PASSWORD, Env:CEYLON_DEMO_BUYER_PASSWORD, Env:CEYLON_DEMO_OPERATOR_PASSWORD -ErrorAction SilentlyContinue
    }
    if ($ActorRuntime -or $EnableActorSwitching) {
        Remove-Item Env:CEYLON_ACTOR_ENROLMENT_KEY -ErrorAction SilentlyContinue
        if ($Mode -ne 'Frontend') {
            Remove-Item Env:CEYLON_ACTOR_LOOKUP_DB_PASSWORD, Env:CEYLON_ACTOR_ENROL_DB_PASSWORD, Env:CEYLON_BUYER_DB_PASSWORD, Env:CEYLON_OPERATOR_DB_PASSWORD -ErrorAction SilentlyContinue
        }
    }
    if ($PromptPublicationReader) { Remove-Item Env:CEYLON_PUBLICATION_DB_PASSWORD -ErrorAction SilentlyContinue }
    Pop-Location
}
