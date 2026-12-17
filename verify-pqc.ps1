$ErrorActionPreference = "Stop"
$backendPath = Join-Path $PSScriptRoot "java\opentron-java\backend"
$manifestPath = Join-Path $backendPath "target\acvp\ml-kem-1024-verification-manifest.json"
$checksumPath = "$manifestPath.sha256"

Push-Location $backendPath
try {
    & mvn -q test "-Dtest=MlKem1024AcvpVerificationTest"
    if ($LASTEXITCODE -ne 0) {
        throw "ML-KEM ACVP verification failed with Maven exit code $LASTEXITCODE."
    }
} finally {
    Pop-Location
}

$digest = (Get-FileHash -Path $manifestPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path $checksumPath -Value "$digest  ml-kem-1024-verification-manifest.json" -Encoding ASCII
Write-Output "Manifest: $manifestPath"
Write-Output "Checksum: $checksumPath"
