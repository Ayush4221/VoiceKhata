$ErrorActionPreference = 'Stop'

# Keep the Windows browser port free for the tunnel. Compose passes the
# project environment to the container and keeps the existing ledger volume.
$browserPort = 4173
$podmanPort = 4183
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $projectRoot
try {
    $connections = podman system connection list --format json | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) { throw 'Could not read Podman connections.' }
    $connection = $connections | Where-Object Default | Select-Object -First 1
    if (-not $connection.IsMachine) { throw 'Select a local Podman machine connection first.' }

    $target = [uri]$connection.URI
    $machines = podman machine list --format json | ConvertFrom-Json
    $machine = $machines | Where-Object { $_.Port -eq $target.Port -and $_.Name -in @($connection.Name, ($connection.Name -replace '-root$', '')) } | Select-Object -First 1
    if ($target.Scheme -ne 'ssh' -or $target.Host -ne '127.0.0.1' -or $machine.VMType -ne 'wsl') {
        throw 'This launcher requires a local Windows Podman machine using WSL.'
    }
    if (-not $machine.Running) {
        podman machine start $machine.Name
        if ($LASTEXITCODE -ne 0) { throw 'Could not start the Podman machine.' }
    }

    $publicKey = ((wsl.exe -d $machine.Name -u root -- cat /etc/ssh/ssh_host_ed25519_key.pub) -join '').Replace([string][char]0, '').Trim()
    if ($LASTEXITCODE -ne 0 -or $publicKey -notmatch '^ssh-ed25519 [A-Za-z0-9+/=]+') {
        throw 'Could not verify the Podman machine SSH host key.'
    }
    $knownHosts = New-TemporaryFile
    "[$($target.Host)]:$($target.Port) $($Matches[0])" | Set-Content -LiteralPath $knownHosts.FullName -Encoding ascii

    $originalBind = $env:BIND_ADDRESS
    $originalPort = $env:HOST_PORT
    $originalOrigin = $env:APP_ORIGIN
    try {
        $env:BIND_ADDRESS = '127.0.0.1'
        $env:HOST_PORT = [string]$podmanPort
        $env:APP_ORIGIN = "http://localhost:$browserPort"
        podman compose up --detach --build voice-khata
        if ($LASTEXITCODE -ne 0) { throw 'Voice Khata did not start.' }
    } finally {
        $env:BIND_ADDRESS = $originalBind
        $env:HOST_PORT = $originalPort
        $env:APP_ORIGIN = $originalOrigin
    }

    $containerId = podman ps --filter 'label=com.docker.compose.service=voice-khata' `
        --filter "label=com.docker.compose.project.working_dir=$projectRoot" --format '{{.ID}}' | Select-Object -First 1
    if ($LASTEXITCODE -ne 0 -or -not $containerId) { throw 'Could not find the Voice Khata container.' }
    $containerIp = (podman inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $containerId) -join ''
    $containerIp = $containerIp.Trim()
    if ($LASTEXITCODE -ne 0 -or $containerIp -notmatch '^\d{1,3}(\.\d{1,3}){3}$') {
        throw 'Could not find the Voice Khata container address.'
    }

    Write-Host "Open http://localhost:$browserPort while this window stays open."
    ssh.exe -N -T -o BatchMode=yes -o ExitOnForwardFailure=yes -o ConnectTimeout=5 `
        -o StrictHostKeyChecking=yes -o HostKeyAlgorithms=ssh-ed25519 -o ServerAliveInterval=30 `
        -o "UserKnownHostsFile=$($knownHosts.FullName)" -i $connection.Identity -p $target.Port `
        -L "127.0.0.1:${browserPort}:${containerIp}:4173" "$($target.UserInfo)@$($target.Host)"
    if ($LASTEXITCODE -ne 0) { throw 'The localhost tunnel could not run. Check whether another terminal already has it open.' }
} finally {
    if ($knownHosts) { Remove-Item -LiteralPath $knownHosts.FullName }
    Pop-Location
}
