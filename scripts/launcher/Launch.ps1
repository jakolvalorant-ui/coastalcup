# Coastal Cup POS - Main launcher orchestration
param(
    [string]$ProjectRoot = '',
    [switch]$Production,
    [switch]$Stop,
    [switch]$Force,
    [switch]$NoBrowser,
    [switch]$SkipInstall
)

$ErrorActionPreference = 'Stop'

$ScriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }

if (-not [string]::IsNullOrWhiteSpace($ProjectRoot)) {
    $RootDir = $ProjectRoot.TrimEnd('\', '/')
}
else {
    $RootDir = (Get-Item (Join-Path $ScriptDir '..\..')).FullName
}

. (Join-Path $ScriptDir 'LauncherLib.ps1')

if ([string]::IsNullOrWhiteSpace($RootDir)) {
    Write-Host '[ERROR] Could not determine project root directory.' -ForegroundColor Red
    Write-Host "  ScriptDir: $ScriptDir" -ForegroundColor DarkGray
    Write-Host "  ProjectRoot arg: $ProjectRoot" -ForegroundColor DarkGray
    exit 1
}

$RootDir = (Get-Item -LiteralPath $RootDir).FullName

Initialize-LauncherPaths -Root $RootDir

if ($Stop) {
    Write-LauncherBanner
    Write-LauncherLog 'Shutting down Coastal Cup POS services...' 'STEP'
    Stop-LauncherServices
    exit 0
}

Write-LauncherBanner
Write-LauncherLog "Launcher started (mode: $(if ($Production) { 'production' } else { 'development' }))" 'INFO'
Write-LauncherLog "Project root: $RootDir" 'INFO'
Write-LauncherLog "Log file: $script:LogFile" 'INFO'

$exitCode = 0
$backendProc = $null
$frontendProc = $null
$backendPort = 5000
$frontendPort = if ($Production) { 4173 } else { 5173 }

try {
    # -------------------------------------------------------------------------
    # Duplicate instance detection
    # -------------------------------------------------------------------------
    $existingState = Get-LauncherState
    if ($existingState) {
        $backendAlive = Test-ProcessAlive ([int]$existingState.backendPid)
        $frontendAlive = Test-ProcessAlive ([int]$existingState.frontendPid)
        $backendPortBusy = Test-PortInUse ([int]$existingState.backendPort)
        $frontendPortBusy = Test-PortInUse ([int]$existingState.frontendPort)

        if (($backendAlive -or $frontendAlive) -or ($backendPortBusy -or $frontendPortBusy)) {
            Write-LauncherLog 'Existing Coastal Cup POS instance detected.' 'WARN'
            Write-LauncherLog "  Backend PID: $($existingState.backendPid) (alive: $backendAlive), port $($existingState.backendPort) busy: $backendPortBusy" 'WARN'
            Write-LauncherLog "  Frontend PID: $($existingState.frontendPid) (alive: $frontendAlive), port $($existingState.frontendPort) busy: $frontendPortBusy" 'WARN'

            if (-not $Force) {
                Show-TroubleshootingGuide -Issue 'Duplicate service instance detected' -Steps @(
                    'Run Launch.ps1 with -Stop to shut down the existing instance first.'
                    'Re-run Launch.ps1 with -Force to stop existing services and start fresh.'
                    'Manually free ports 5000 and 5173 if another application is using them.'
                )
                exit 2
            }

            Write-LauncherLog 'Force flag set - stopping existing instance...' 'WARN'
            Stop-LauncherServices
            Start-Sleep -Seconds 2
        }
        else {
            Clear-LauncherState
        }
    }

    # -------------------------------------------------------------------------
    # Dependency validation
    # -------------------------------------------------------------------------
    Write-LauncherLog 'Validating dependencies...' 'STEP'

    if (-not (Test-CommandExists 'node')) {
        Show-TroubleshootingGuide -Issue 'Node.js is not installed or not in PATH' -Steps @(
            'Download and install Node.js LTS from https://nodejs.org/'
            'Restart your terminal after installation.'
            'Verify with: node -v'
        )
        exit 1
    }

    $nodeMajor = Get-NodeMajorVersion
    if ($null -eq $nodeMajor -or $nodeMajor -lt $script:MinNodeMajor) {
        Show-TroubleshootingGuide -Issue "Node.js $script:MinNodeMajor+ is required (found: $(node -v))" -Steps @(
            'Upgrade Node.js to the latest LTS release.'
            'Re-run Launch.ps1 after upgrading.'
        )
        exit 1
    }
    Write-LauncherLog "Node.js $(node -v) - OK" 'SUCCESS'

    if (-not (Test-CommandExists 'npm')) {
        Show-TroubleshootingGuide -Issue 'npm is not installed or not in PATH' -Steps @(
            'Reinstall Node.js (npm is bundled with Node.js).'
            'Verify with: npm -v'
        )
        exit 1
    }
    Write-LauncherLog "npm $(npm -v) - OK" 'SUCCESS'

    $requiredDirs = @(
        (Join-Path $RootDir 'backend'),
        (Join-Path $RootDir 'frontend'),
        (Join-Path $RootDir 'backend\src'),
        (Join-Path $RootDir 'frontend\src')
    )
    foreach ($dir in $requiredDirs) {
        if (-not (Test-Path $dir)) {
            Show-TroubleshootingGuide -Issue "Required directory missing: $dir" -Steps @(
                'Ensure you are running Launch.ps1 from the project root.'
                'Restore the full project from backup or repository.'
            )
            exit 1
        }
    }
    Write-LauncherLog 'Project structure - OK' 'SUCCESS'

    # -------------------------------------------------------------------------
    # Environment configuration
    # -------------------------------------------------------------------------
    Write-LauncherLog 'Validating environment configuration...' 'STEP'

    $backendEnvExample = Join-Path $RootDir 'backend\.env.example'
    $backendEnv = Join-Path $RootDir 'backend\.env'
    $frontendEnvExample = Join-Path $RootDir 'frontend\.env.example'
    $frontendEnv = Join-Path $RootDir 'frontend\.env'

    if (-not (Test-Path $backendEnv)) {
        if (Test-Path $backendEnvExample) {
            Copy-Item $backendEnvExample $backendEnv
            Write-LauncherLog 'Created backend/.env from .env.example' 'WARN'
        }
        else {
            Show-TroubleshootingGuide -Issue 'backend/.env is missing' -Steps @(
                'Copy backend/.env.example to backend/.env'
                'Set JWT_SECRET and other required variables.'
            )
            exit 1
        }
    }

    if (-not (Test-Path $frontendEnv)) {
        if (Test-Path $frontendEnvExample) {
            Copy-Item $frontendEnvExample $frontendEnv
            Write-LauncherLog 'Created frontend/.env from .env.example' 'WARN'
        }
        else {
            Show-TroubleshootingGuide -Issue 'frontend/.env is missing' -Steps @(
                'Copy frontend/.env.example to frontend/.env'
                'Set VITE_API_URL to your backend API URL.'
            )
            exit 1
        }
    }

    $backendVars = Read-DotEnvFile $backendEnv
    $frontendVars = Read-DotEnvFile $frontendEnv

    if ($backendVars.ContainsKey('PORT') -and $backendVars['PORT'] -match '^\d+$') {
        $backendPort = [int]$backendVars['PORT']
    }

    if ([string]::IsNullOrWhiteSpace($backendVars['JWT_SECRET'])) {
        Write-LauncherLog 'JWT_SECRET is not set in backend/.env - using dev default' 'WARN'
    }
    elseif (Test-PlaceholderCredential $backendVars['JWT_SECRET']) {
        Write-LauncherLog 'JWT_SECRET appears to be a placeholder - change for production' 'WARN'
    }

    $supabaseConfigured = (-not (Test-PlaceholderCredential $backendVars['SUPABASE_URL'])) -and
                          (-not (Test-PlaceholderCredential $backendVars['SUPABASE_SERVICE_KEY']))

    if ($supabaseConfigured) {
        Write-LauncherLog 'Database mode: Supabase (cloud PostgreSQL)' 'INFO'
    }
    else {
        Write-LauncherLog 'Database mode: Local JSON (development)' 'INFO'
    }

    $apiUrl = $frontendVars['VITE_API_URL']
    if ([string]::IsNullOrWhiteSpace($apiUrl)) {
        Write-LauncherLog 'VITE_API_URL not set - defaulting to http://localhost:5000/api' 'WARN'
        $apiUrl = "http://localhost:${backendPort}/api"
    }
    elseif ($apiUrl -notmatch "localhost:${backendPort}") {
        Write-LauncherLog "VITE_API_URL ($apiUrl) may not match backend port ($backendPort)" 'WARN'
    }
    else {
        Write-LauncherLog "VITE_API_URL - OK ($apiUrl)" 'SUCCESS'
    }

    Write-LauncherLog 'Environment configuration - OK' 'SUCCESS'

    # -------------------------------------------------------------------------
    # Install dependencies
    # -------------------------------------------------------------------------
    $backendModules = Join-Path $RootDir 'backend\node_modules'
    $frontendModules = Join-Path $RootDir 'frontend\node_modules'

    if ($SkipInstall -and ((Test-Path $backendModules) -and (Test-Path $frontendModules))) {
        Write-LauncherLog 'Skipping dependency install (skip-install flag)' 'INFO'
    }
    elseif (-not (Test-Path $backendModules) -or -not (Test-Path $frontendModules)) {
        $installOk = Invoke-WithRetry -ActionName 'Installing npm dependencies' -Action {
            Push-Location $RootDir
            try {
                & npm run install:all 2>&1 | ForEach-Object { Write-LauncherLog $_ 'INFO' }
                if ($LASTEXITCODE -ne 0) { throw "npm run install:all exited with code $LASTEXITCODE" }
            }
            finally {
                Pop-Location
            }
        }

        if (-not $installOk) {
            Show-TroubleshootingGuide -Issue 'Failed to install npm dependencies' -Steps @(
                'Run manually: npm run install:all'
                'Check your internet connection and npm registry access.'
                'Delete node_modules folders and retry.'
            )
            exit 1
        }
        Write-LauncherLog 'Dependencies installed - OK' 'SUCCESS'
    }
    else {
        Write-LauncherLog 'Dependencies already installed - OK' 'SUCCESS'
    }

    # -------------------------------------------------------------------------
    # Database initialization (local JSON store)
    # -------------------------------------------------------------------------
    Write-LauncherLog 'Initializing data store...' 'STEP'

    $dataDir = Join-Path $RootDir 'backend\data'
    $storeFile = Join-Path $dataDir 'store.json'

    if (-not (Test-Path $dataDir)) {
        New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
        Write-LauncherLog 'Created backend/data directory' 'SUCCESS'
    }

    if (-not $supabaseConfigured) {
        if (-not (Test-Path $storeFile)) {
            Write-LauncherLog 'Local store.json will be created on first backend start' 'INFO'
        }
        else {
            try {
                $null = Get-Content $storeFile -Raw -Encoding UTF8 | ConvertFrom-Json
                Write-LauncherLog 'Local JSON database store - OK' 'SUCCESS'
            }
            catch {
                Show-TroubleshootingGuide -Issue 'backend/data/store.json is corrupted' -Steps @(
                    'Back up store.json, then delete it to allow recreation.'
                    'Restore from a backup via the admin Backup & Restore feature.'
                )
                exit 1
            }
        }
    }
    else {
        Write-LauncherLog 'Supabase mode - connectivity verified after backend starts' 'INFO'
    }

    # -------------------------------------------------------------------------
    # Port availability
    # -------------------------------------------------------------------------
    Write-LauncherLog 'Checking port availability...' 'STEP'

    foreach ($portInfo in @(
            @{ Port = $backendPort; Name = 'Backend API' },
            @{ Port = $frontendPort; Name = 'Frontend' }
        )) {
        $port = $portInfo.Port
        $name = $portInfo.Name

        if (Test-PortInUse $port) {
            $proc = Get-ProcessUsingPort $port
            $procDesc = if ($proc) { "$($proc.ProcessName) (PID $($proc.Id))" } else { 'unknown process' }

            if ($Force) {
                Write-LauncherLog "Port $port in use by $procDesc - attempting to free (force flag)" 'WARN'
                if ($proc) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
                Start-Sleep -Seconds 2
                if (Test-PortInUse $port) {
                    Show-TroubleshootingGuide -Issue "Port $port ($name) is still in use" -Steps @(
                        "Identify the process: netstat -ano | findstr :$port"
                        'Stop the conflicting application or change PORT in backend/.env'
                        'Use Launch.ps1 -Force to stop conflicting processes on required ports.'
                    )
                    exit 1
                }
            }
            else {
                Show-TroubleshootingGuide -Issue "Port $port ($name) is already in use by $procDesc" -Steps @(
                    'Run Launch.ps1 -Stop to shut down a previous Coastal Cup instance.'
                    "Find conflicting process: netstat -ano | findstr :$port"
                    'Use Launch.ps1 -Force to stop conflicting processes on required ports.'
                )
                exit 1
            }
        }
        Write-LauncherLog "Port $port ($name) - available" 'SUCCESS'
    }

    # -------------------------------------------------------------------------
    # Production build (optional)
    # -------------------------------------------------------------------------
    if ($Production) {
        Write-LauncherLog 'Building frontend for production...' 'STEP'
        $buildOk = Invoke-WithRetry -ActionName 'Frontend production build' -Action {
            Push-Location $RootDir
            try {
                & npm run build:frontend 2>&1 | ForEach-Object { Write-LauncherLog $_ 'INFO' }
                if ($LASTEXITCODE -ne 0) { throw "build exited with code $LASTEXITCODE" }
            }
            finally {
                Pop-Location
            }
        }
        if (-not $buildOk) {
            Show-TroubleshootingGuide -Issue 'Frontend production build failed' -Steps @(
                'Run manually: npm run build:frontend'
                'Check frontend build errors in the log above.'
            )
            exit 1
        }
        Write-LauncherLog 'Frontend build - OK' 'SUCCESS'
    }

    # -------------------------------------------------------------------------
    # Start backend API
    # -------------------------------------------------------------------------
    Write-LauncherLog "Starting backend API on port $backendPort..." 'STEP'

    $backendLog = Join-Path $script:LogDir 'backend-service.log'
    $backendDir = Join-Path $RootDir 'backend'
    $backendNpmArgs = if ($Production) { @('start') } else { @('run', 'dev') }

    $backendStarted = $false
    for ($attempt = 1; $attempt -le $script:StartupRetryCount; $attempt++) {
        try {
            $backendProc = Start-ServiceProcess -Title 'Coastal Cup Backend' -WorkingDirectory $backendDir -NpmArguments $backendNpmArgs -LogPath $backendLog
            Start-Sleep -Seconds 3

            if (-not (Test-ProcessAlive $backendProc.Id)) {
                throw 'Backend process exited immediately after start'
            }

            $healthUrl = "http://localhost:${backendPort}/api/health"
            $healthOk = Wait-ForHttpHealth -Url $healthUrl -ServiceName 'Backend API' -ValidateResponse {
                param($r)
                $r.status -eq 'ok'
            }

            if ($healthOk) {
                $backendStarted = $true
                break
            }

            throw 'Backend health check failed'
        }
        catch {
            Write-LauncherLog "Backend startup attempt $attempt failed: $($_.Exception.Message)" 'WARN'
            if ($backendProc -and (Test-ProcessAlive $backendProc.Id)) {
                Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
            }
            $portProc = Get-ProcessUsingPort $backendPort
            if ($portProc) { Stop-Process -Id $portProc.Id -Force -ErrorAction SilentlyContinue }
            $backendProc = $null
            if ($attempt -eq $script:StartupRetryCount) { break }
            Start-Sleep -Seconds 3
        }
    }

    if (-not $backendStarted) {
        Show-TroubleshootingGuide -Issue 'Backend API failed to start' -Steps @(
            "Check $backendLog for detailed errors."
            'Verify backend/.env configuration (PORT, JWT_SECRET).'
            'Run manually: cd backend then npm run dev'
            'Ensure port 5000 is not blocked by firewall or antivirus.'
        )
        exit 1
    }

    # Verify database connection via health endpoint
    try {
        $health = Invoke-RestMethod -Uri "http://localhost:${backendPort}/api/health" -TimeoutSec 5
        $dbMode = $health.database
        Write-LauncherLog "Database connection verified (mode: $dbMode)" 'SUCCESS'

        if ($supabaseConfigured -and $dbMode -ne 'supabase') {
            Write-LauncherLog 'Supabase credentials configured but backend reports local-json mode' 'WARN'
            Write-LauncherLog 'Check SUPABASE_URL and SUPABASE_SERVICE_KEY in backend/.env' 'WARN'
        }
    }
    catch {
        Write-LauncherLog "Could not re-verify database status: $($_.Exception.Message)" 'WARN'
    }

    # -------------------------------------------------------------------------
    # Start frontend
    # -------------------------------------------------------------------------
    Write-LauncherLog "Starting frontend on port $frontendPort..." 'STEP'

    $frontendLog = Join-Path $script:LogDir 'frontend-service.log'
    $frontendDir = Join-Path $RootDir 'frontend'
    $frontendNpmArgs = if ($Production) { @('run', 'preview') } else { @('run', 'dev') }

    $frontendStarted = $false
    for ($attempt = 1; $attempt -le $script:StartupRetryCount; $attempt++) {
        try {
            $frontendProc = Start-ServiceProcess -Title 'Coastal Cup Frontend' -WorkingDirectory $frontendDir -NpmArguments $frontendNpmArgs -LogPath $frontendLog
            Start-Sleep -Seconds 4

            if (-not (Test-ProcessAlive $frontendProc.Id)) {
                throw 'Frontend process exited immediately after start'
            }

            $frontendUrl = "http://localhost:${frontendPort}"
            $frontendOk = Wait-ForHttpStatus -Url $frontendUrl -ServiceName 'Frontend application'

            if ($frontendOk) {
                $frontendStarted = $true
                break
            }

            throw 'Frontend accessibility check failed'
        }
        catch {
            Write-LauncherLog "Frontend startup attempt $attempt failed: $($_.Exception.Message)" 'WARN'
            if ($frontendProc -and (Test-ProcessAlive $frontendProc.Id)) {
                Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
            }
            $portProc = Get-ProcessUsingPort $frontendPort
            if ($portProc) { Stop-Process -Id $portProc.Id -Force -ErrorAction SilentlyContinue }
            $frontendProc = $null
            if ($attempt -eq $script:StartupRetryCount) { break }
            Start-Sleep -Seconds 3
        }
    }

    if (-not $frontendStarted) {
        Show-TroubleshootingGuide -Issue 'Frontend application failed to start' -Steps @(
            "Check $frontendLog for detailed errors."
            'Backend is running - fix frontend issues without restarting backend.'
            'Run manually: cd frontend then npm run dev'
            'Ensure port 5173 is available.'
        )
        Write-LauncherLog 'Stopping backend because frontend failed to start...' 'WARN'
        if ($backendProc -and (Test-ProcessAlive $backendProc.Id)) {
            Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
        }
        $portProc = Get-ProcessUsingPort $backendPort
        if ($portProc) { Stop-Process -Id $portProc.Id -Force -ErrorAction SilentlyContinue }
        exit 1
    }

    # -------------------------------------------------------------------------
    # Save state & open browser
    # -------------------------------------------------------------------------
    $modeLabel = if ($Production) { 'production' } else { 'development' }
    Save-LauncherState -BackendPid $backendProc.Id -FrontendPid $frontendProc.Id `
        -BackendPort $backendPort -FrontendPort $frontendPort -Mode $modeLabel

    $appUrl = "http://localhost:${frontendPort}"

    Write-Host ''
    Write-Host '  ============================================================' -ForegroundColor Green
    Write-Host '       Coastal Cup POS - All services running!' -ForegroundColor Green
    Write-Host '  ============================================================' -ForegroundColor Green
    Write-Host ''
    Write-Host "  Frontend:  $appUrl" -ForegroundColor White
    Write-Host "  Backend:   http://localhost:${backendPort}/api" -ForegroundColor White
    Write-Host "  Database:  $(if ($supabaseConfigured) { 'Supabase PostgreSQL' } else { 'Local JSON (backend/data/store.json)' })" -ForegroundColor White
    Write-Host ''
    if (-not $supabaseConfigured) {
        Write-Host '  Default admin: admin@coastalcup.com / admin123' -ForegroundColor DarkGray
        Write-Host ''
    }
    Write-Host '  Press Ctrl+C in this window to shut down all services.' -ForegroundColor DarkYellow
    Write-Host '  Or run Launch.ps1 -Stop from the project root.' -ForegroundColor DarkYellow
    Write-Host ''

    Write-LauncherLog 'Startup completed successfully' 'SUCCESS'

    if (-not $NoBrowser) {
        Open-DefaultBrowser -Url $appUrl
    }

    # -------------------------------------------------------------------------
    # Runtime monitoring loop
    # -------------------------------------------------------------------------
    Write-LauncherLog 'Monitoring services (Ctrl+C to stop)...' 'INFO'

    while ($true) {
        Start-Sleep -Seconds 10

        $backendAlive = $backendProc -and (Test-ProcessAlive $backendProc.Id)
        $frontendAlive = $frontendProc -and (Test-ProcessAlive $frontendProc.Id)

        if (-not $backendAlive) {
            Write-LauncherLog 'Backend process stopped unexpectedly!' 'ERROR'
            Show-TroubleshootingGuide -Issue 'Backend crashed during runtime' -Steps @(
                "Review $backendLog for errors."
                'Restart Launch.ps1 after resolving the issue.'
            )
            $exitCode = 1
            break
        }

        if (-not $frontendAlive) {
            Write-LauncherLog 'Frontend process stopped unexpectedly!' 'ERROR'
            Show-TroubleshootingGuide -Issue 'Frontend crashed during runtime' -Steps @(
                "Review $frontendLog for errors."
                'Restart Launch.ps1 after resolving the issue.'
            )
            $exitCode = 1
            break
        }

        # Periodic health ping (silent unless failure)
        try {
            $h = Invoke-RestMethod -Uri "http://localhost:${backendPort}/api/health" -TimeoutSec 5 -ErrorAction Stop
            if ($h.status -ne 'ok') {
                Write-LauncherLog 'Backend health check returned non-ok status' 'WARN'
            }
        }
        catch {
            Write-LauncherLog "Backend health check failed during monitoring: $($_.Exception.Message)" 'WARN'
        }
    }
}
catch {
    Write-LauncherLog "Unexpected launcher error: $($_.Exception.Message)" 'ERROR'
    Write-LauncherLog $_.ScriptStackTrace 'ERROR'
    $exitCode = 1
}
finally {
    Write-LauncherLog 'Shutting down services...' 'STEP'
    if ($backendProc -and (Test-ProcessAlive $backendProc.Id)) {
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
    if ($frontendProc -and (Test-ProcessAlive $frontendProc.Id)) {
        Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue
    }
    Stop-LauncherServices -Silent
    Write-LauncherLog 'Launcher exited.' 'INFO'
}

exit $exitCode
