<#
.SYNOPSIS
  Owner-only script to generate a real Android Release Keystore locally (NEVER share or commit).
.DESCRIPTION
  Generates an RSA-4096 JKS keystore in a private owner folder outside Git and writes
  android/key.properties for both customer_app and rider_app (both ignored by .gitignore).
#>
param(
    [Parameter(Mandatory=$true)]
    [string]$OutputDir,
    [string]$KeyAlias = "jeebli_release"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$keystorePath = Join-Path $OutputDir "jeebli-upload-keystore.jks"

Write-Host "Generating owner-controlled Android Release Keystore at: $keystorePath"
Write-Host "You will be prompted interactively by keytool for passwords (never logged or saved to Git)."

keytool -genkey -v `
    -keystore $keystorePath `
    -keyalg RSA `
    -keysize 4096 `
    -validity 10000 `
    -alias $KeyAlias

Write-Host ""
Write-Host "Next steps (run locally, NEVER commit key.properties or *.jks):"
Write-Host "1. Create apps\customer_app\android\key.properties and apps\rider_app\android\key.properties with:"
Write-Host "   storePassword=<YOUR_STORE_PASSWORD>"
Write-Host "   keyPassword=<YOUR_KEY_PASSWORD>"
Write-Host "   keyAlias=$KeyAlias"
Write-Host "   storeFile=$($keystorePath -replace '\\', '/')"
Write-Host "2. Build signed AAB/APK:"
Write-Host "   cd apps\customer_app && flutter build appbundle --release --dart-define=API_BASE_URL=https://api.jeebli.iq"
Write-Host "   cd apps\rider_app    && flutter build appbundle --release --dart-define=API_BASE_URL=https://api.jeebli.iq"
