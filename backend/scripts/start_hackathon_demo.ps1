param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Check', 'Api', 'Frontend')]
    [string]$Mode,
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
if ($EnableActorSwitching -and $Mode -ne 'Frontend') {
    throw 'Actor switching requires Frontend mode.'
}
if ($PromptPublicationReader -and $Mode -ne 'Api') {
    throw 'The publication reader prompt requires Api mode.'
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
            & $python -B -c "from app.core.config import Settings; configured = bool(Settings().profile_db_password.get_secret_value()); print('Profile credential configured:', configured); raise SystemExit(0 if configured else 1)"
            if ($LASTEXITCODE -ne 0) { throw 'Configure the existing profile database credential in backend/.env.' }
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
        if ($ActorRuntime) { Write-Host 'Prepared actor and dashboard vaults loaded.' }
        & $python -B -c "from app.core.config import Settings; from app.modules.export_llama import ARTIFACT, FILES, ROOT, RUNTIME; from app.modules.products.hybrid_vision import ARTIFACTS; s = Settings(); clip = s.local_vision_python.is_file() and all((s.local_vision_model_dir / name).is_file() for name in ARTIFACTS); qwen = (ROOT / ARTIFACT).is_file() and all((RUNTIME / name).is_file() for name in FILES); print('Studio interpreter and model files:', clip); print('Qwen model and runtime files:', qwen); raise SystemExit(0 if clip and qwen else 1)"
        exit $LASTEXITCODE
    }

    $env:CEYLON_LOCAL_SUPABASE_PUBLISHABLE_KEY = $demoKey
    if ($PromptPublicationReader) {
        $readerPassword = Read-Host 'Existing local publication reader password (Enter to use current configuration)' -AsSecureString
        try {
            if ($readerPassword.Length -gt 0) {
                $env:CEYLON_PUBLICATION_DB_PASSWORD = [Net.NetworkCredential]::new('', $readerPassword).Password
            }
        } finally {
            $readerPassword.Dispose()
        }
    }
    if ($env:CEYLON_PUBLICATION_DB_PASSWORD -and -not $env:CEYLON_PUBLICATION_SIGNING_KEY) {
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
