# Coastal Cup POS - Launcher shared library
# Requires PowerShell 5.1+

$ErrorActionPreference = 'Stop'

$script:LauncherStateDir = Join-Path $env:LOCALAPPDATA 'CoastalCupPOS'
$script:LauncherStateFile = Join-Path $script:LauncherStateDir 'launcher.state.json'
$script:LauncherLockFile = Join-Path $script:LauncherStateDir 'launcher.lock'
$script:LogDir = $null
$script:LogFile = $null
$script:LauncherProjectRoot = $null

$script:MinNodeMajor = 18
$script:HealthRetryCount = 30
$script:HealthRetryDelaySec = 2
$script:StartupRetryCount = 3

function Initialize-LauncherPaths {
    param([string]$Root)

    if ([string]::IsNullOrWhiteSpace($Root)) {
        throw 'Initialize-LauncherPaths requires a non-empty project root path.'
    }

    $script:LauncherProjectRoot = $Root
    $script:LogDir = Join-Path $Root 'logs'
    if (-not (Test-Path $script:LogDir)) {
        New-Item -ItemType Directory -Path $script:LogDir -Force | Out-Null
    }
    $timestamp = Get-Date -Format 'yyyy-MM-dd_HHmmss'
    $script:LogFile = Join-Path $script:LogDir "startup-$timestamp.log"
}

function Write-LauncherLog {
    param(
        [string]$Message,
        [ValidateSet('INFO', 'SUCCESS', 'WARN', 'ERROR', 'STEP')]
        [string]$Level = 'INFO'
    )

    $timestamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $line = "[$timestamp] [$Level] $Message"

    if ($script:LogFile) {
        Add-Content -Path $script:LogFile -Value $line -Encoding UTF8
    }

    switch ($Level) {
        'SUCCESS' { Write-Host $line -ForegroundColor Green }
        'WARN'    { Write-Host $line -ForegroundColor Yellow }
        'ERROR'   { Write-Host $line -ForegroundColor Red }
        'STEP'    { Write-Host $line -ForegroundColor Cyan }
        default   { Write-Host $line -ForegroundColor Gray }
    }
}

function Write-LauncherBanner {
    Write-Host ''
    Write-Host '  ============================================================' -ForegroundColor DarkCyan
    Write-Host '       Coastal Cup POS - System Launcher' -ForegroundColor Cyan
    Write-Host '  ============================================================' -ForegroundColor DarkCyan
    Write-Host ''
}

function Test-CommandExists {
    param([string]$Name)
    $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Get-NodeMajorVersion {
    if (-not (Test-CommandExists 'node')) { return $null }
    $version = (node -v 2>$null).TrimStart('v')
    if ($version -match '^(\d+)') { return [int]$Matches[1] }
    return $null
}

function Test-PortInUse {
    param([int]$Port)

    $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return [bool]$connections
}

function Get-ProcessUsingPort {
    param([int]$Port)

    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $conn) { return $null }
    return Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
}

function Wait-ForHttpHealth {
    param(
        [string]$Url,
        [string]$ServiceName,
        [scriptblock]$ValidateResponse = { $true },
        [int]$MaxAttempts = $script:HealthRetryCount,
        [int]$DelaySec = $script:HealthRetryDelaySec
    )

    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try {
            $response = Invoke-RestMethod -Uri $Url -Method Get -TimeoutSec 5 -ErrorAction Stop
            if (& $ValidateResponse $response) {
                Write-LauncherLog "$ServiceName health check passed (attempt $attempt/$MaxAttempts)" 'SUCCESS'
                return $true
            }
            Write-LauncherLog "$ServiceName responded but validation failed (attempt $attempt/$MaxAttempts)" 'WARN'
        }
        catch {
            Write-LauncherLog "$ServiceName not ready yet (attempt $attempt/$MaxAttempts): $($_.Exception.Message)" 'WARN'
        }
        if ($attempt -lt $MaxAttempts) { Start-Sleep -Seconds $DelaySec }
    }

    Write-LauncherLog "$ServiceName failed health check after $MaxAttempts attempts" 'ERROR'
    return $false
}

function Wait-ForHttpStatus {
    param(
        [string]$Url,
        [string]$ServiceName,
        [int]$MaxAttempts = $script:HealthRetryCount,
        [int]$DelaySec = $script:HealthRetryDelaySec
    )

    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try {
            $response = Invoke-WebRequest -Uri $Url -Method Get -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
            if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400) {
                Write-LauncherLog "$ServiceName is accessible (HTTP $($response.StatusCode), attempt $attempt/$MaxAttempts)" 'SUCCESS'
                return $true
            }
            Write-LauncherLog "$ServiceName returned HTTP $($response.StatusCode) (attempt $attempt/$MaxAttempts)" 'WARN'
        }
        catch {
            Write-LauncherLog "$ServiceName not accessible yet (attempt $attempt/$MaxAttempts): $($_.Exception.Message)" 'WARN'
        }
        if ($attempt -lt $MaxAttempts) { Start-Sleep -Seconds $DelaySec }
    }

    Write-LauncherLog "$ServiceName failed accessibility check after $MaxAttempts attempts" 'ERROR'
    return $false
}

function Read-DotEnvFile {
    param([string]$Path)

    $vars = @{}
    if (-not (Test-Path $Path)) { return $vars }

    Get-Content $Path -Encoding UTF8 | ForEach-Object {
        $line = $_.Trim()
        if ($line -eq '' -or $line.StartsWith('#')) { return }
        $eq = $line.IndexOf('=')
        if ($eq -gt 0) {
            $key = $line.Substring(0, $eq).Trim()
            $value = $line.Substring($eq + 1).Trim()
            $vars[$key] = $value
        }
    }
    return $vars
}

function Test-PlaceholderCredential {
    param([string]$Value)

    if ([string]::IsNullOrWhiteSpace($Value)) { return $true }
    $markers = @('your-project', 'your-service-role', 'your-anon-key', 'xxx.supabase.co', 'change-in-production', 'change-me', 'your-super-secret')
    $lower = $Value.ToLowerInvariant()
    foreach ($marker in $markers) {
        if ($lower.Contains($marker)) { return $true }
    }
    return $false
}

function Get-LauncherState {
    if (-not (Test-Path $script:LauncherStateFile)) { return $null }
    try {
        return Get-Content $script:LauncherStateFile -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    catch {
        return $null
    }
}

function Save-LauncherState {
    param(
        [int]$BackendPid,
        [int]$FrontendPid,
        [int]$BackendPort,
        [int]$FrontendPort,
        [string]$Mode
    )

    if (-not (Test-Path $script:LauncherStateDir)) {
        New-Item -ItemType Directory -Path $script:LauncherStateDir -Force | Out-Null
    }

    $state = [ordered]@{
        backendPid   = $BackendPid
        frontendPid  = $FrontendPid
        backendPort  = $BackendPort
        frontendPort = $FrontendPort
        mode         = $Mode
        rootDir      = $script:LauncherProjectRoot
        startedAt    = (Get-Date).ToString('o')
    }

    $state | ConvertTo-Json | Set-Content -Path $script:LauncherStateFile -Encoding UTF8
    Set-Content -Path $script:LauncherLockFile -Value $PID -Encoding UTF8
}

function Clear-LauncherState {
    if (Test-Path $script:LauncherStateFile) { Remove-Item $script:LauncherStateFile -Force -ErrorAction SilentlyContinue }
    if (Test-Path $script:LauncherLockFile) { Remove-Item $script:LauncherLockFile -Force -ErrorAction SilentlyContinue }
}

function Test-ProcessAlive {
    param([int]$ProcessId)
    if ($ProcessId -le 0) { return $false }
    return $null -ne (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)
}

function Stop-LauncherServices {
    param([switch]$Silent)

    $state = Get-LauncherState
    $stopped = 0

    if ($state) {
        foreach ($procName in @('backendPid', 'frontendPid')) {
            $procId = [int]$state.$procName
            if ($procId -gt 0 -and (Test-ProcessAlive $procId)) {
                if (-not $Silent) {
                    Write-LauncherLog "Stopping process $procId ($procName)..." 'STEP'
                }
                & taskkill /PID $procId /T /F 2>$null | Out-Null
                $stopped++
            }
        }

        # Stop child node processes spawned by npm on the tracked ports
        foreach ($port in @([int]$state.backendPort, [int]$state.frontendPort)) {
            if ($port -le 0) { continue }
            $proc = Get-ProcessUsingPort $port
            if ($proc -and $proc.Id -ne $PID) {
                if (-not $Silent) {
                    Write-LauncherLog "Stopping process on port ${port}: $($proc.ProcessName) (PID $($proc.Id))" 'STEP'
                }
                & taskkill /PID $proc.Id /T /F 2>$null | Out-Null
                $stopped++
            }
        }
    }

    Clear-LauncherState
    if (-not $Silent) {
        if ($stopped -gt 0) {
            Write-LauncherLog "Stopped $stopped service process(es)." 'SUCCESS'
        }
        else {
            Write-LauncherLog 'No running launcher-managed services found.' 'INFO'
        }
    }
    return $stopped
}

function Show-TroubleshootingGuide {
    param(
        [string]$Issue,
        [string[]]$Steps
    )

    Write-Host ''
    Write-Host '  --- Troubleshooting ---' -ForegroundColor Yellow
    Write-Host "  Issue: $Issue" -ForegroundColor Yellow
    foreach ($step in $Steps) {
        Write-Host "    * $step" -ForegroundColor DarkYellow
    }
    Write-Host ''
    if ($script:LogFile) {
        Write-Host "  Full log: $script:LogFile" -ForegroundColor DarkGray
    }
    Write-Host ''
}

function Invoke-WithRetry {
    param(
        [string]$ActionName,
        [scriptblock]$Action,
        [int]$MaxAttempts = $script:StartupRetryCount
    )

    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        try {
            Write-LauncherLog "$ActionName (attempt $attempt/$MaxAttempts)..." 'STEP'
            & $Action
            return $true
        }
        catch {
            Write-LauncherLog "$ActionName failed (attempt $attempt/$MaxAttempts): $($_.Exception.Message)" 'WARN'
            if ($attempt -eq $MaxAttempts) {
                Write-LauncherLog "$ActionName failed after $MaxAttempts attempts." 'ERROR'
                return $false
            }
            Start-Sleep -Seconds 3
        }
    }
    return $false
}

function Start-ServiceProcess {
    param(
        [string]$Title,
        [string]$WorkingDirectory,
        [string[]]$NpmArguments,
        [string]$LogPath
    )

    $npmCmdObj = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmdObj) { $npmCmdObj = Get-Command npm -ErrorAction Stop }
    $npmCmd = $npmCmdObj.Source

    $header = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Process starting: $Title"
    Set-Content -LiteralPath $LogPath -Value $header -Encoding UTF8

    # Tee npm output to log file and a visible console window
    $argString = ($NpmArguments | ForEach-Object {
        if ($_ -match '\s') { "`"$_`"" } else { $_ }
    }) -join ' '

    $innerCmd = "title $Title && npm $argString >> `"$LogPath`" 2>&1"
    $proc = Start-Process -FilePath 'cmd.exe' `
        -ArgumentList @('/c', $innerCmd) `
        -WorkingDirectory $WorkingDirectory `
        -WindowStyle Normal `
        -PassThru

    return $proc
}

function Open-DefaultBrowser {
    param([string]$Url)
    Write-LauncherLog "Opening $Url in default browser..." 'STEP'
    Start-Process $Url | Out-Null
}
