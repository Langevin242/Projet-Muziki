param(
  [string]$ApiBase = "http://localhost:3001",
  [string]$Token = "",
  [string]$AssociationId = "",
  [string]$TestMemberId = ""
)

$envFile = "C:\mouziki-test\.env"
if (-not $env:DATABASE_URL -and (Test-Path -LiteralPath $envFile)) {
  Get-Content -LiteralPath $envFile -Encoding UTF8 | ForEach-Object {
    if ($_ -match '^\s*DATABASE_URL\s*=\s*(.+?)\s*$') {
      $val = $matches[1].Trim('"').Trim("'")
      if ($val) { $env:DATABASE_URL = $val }
    }
  }
}

Write-Host "=== 1. Verification colonne archived_at sur Neon ===" -ForegroundColor Cyan
if ($env:DATABASE_URL -and (Get-Command psql -ErrorAction SilentlyContinue)) {
  $sql = "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'members' AND column_name = 'archived_at';"
  psql $env:DATABASE_URL -c $sql
} else {
  Write-Host "DATABASE_URL ou psql non disponible dans le shell courant. Execute la requete SELECT dans la console SQL Neon." -ForegroundColor Yellow
}

$headers = @{ "Content-Type" = "application/json" }
if ($Token) { $headers["Authorization"] = "Bearer $Token" }
if ($AssociationId) { $headers["x-association-id"] = $AssociationId }

function Invoke-ApiCheck($Method, $Path, $BodyObj = $null) {
  $uri = ($ApiBase.TrimEnd("/")) + $Path
  Write-Host ("--- {0} {1} ---" -f $Method, $uri) -ForegroundColor Cyan
  try {
    if ($null -ne $BodyObj) {
      $json = $BodyObj | ConvertTo-Json -Depth 6
      $resp = Invoke-WebRequest -Uri $uri -Method $Method -Headers $headers -Body $json -UseBasicParsing
    } else {
      $resp = Invoke-WebRequest -Uri $uri -Method $Method -Headers $headers -UseBasicParsing
    }
    Write-Host ("HTTP {0}" -f $resp.StatusCode) -ForegroundColor Green
    Write-Host $resp.Content
  } catch {
    $errResp = $_.Exception.Response
    if ($errResp) {
      $reader = New-Object System.IO.StreamReader($errResp.GetResponseStream())
      $bodyErr = $reader.ReadToEnd()
      Write-Host ("HTTP {0} : {1}" -f [int]$errResp.StatusCode, $bodyErr) -ForegroundColor Red
    } else {
      Write-Host ("Erreur reseau : {0}" -f $_.Exception.Message) -ForegroundColor Red
    }
  }
}

Write-Host "=== 2. Test routes GET /api/members ===" -ForegroundColor Cyan
Invoke-ApiCheck "GET" "/api/members"
Invoke-ApiCheck "GET" "/api/members?includeArchived=true"

if ($TestMemberId) {
  Write-Host "=== 3. Test POST /api/members/$TestMemberId/restore ===" -ForegroundColor Cyan
  Invoke-ApiCheck "POST" "/api/members/$TestMemberId/restore"
}

Write-Host "=== 4. Test PUT /api/association/settings ===" -ForegroundColor Cyan
$settingsPayload = @{
  name = "Association Test Muziki"
  presidentName = "President Test"
  country = "France"
  logo = ""
  currency = "EUR"
  contribution = 0
  motto = ""
  address = ""
  phone = ""
  accounts = @{
    president = @{ email = "president@example.org"; password = "" }
    treasurer = @{ email = ""; password = "" }
    secretaire = @{ email = ""; password = "" }
  }
}
Invoke-ApiCheck "PUT" "/api/association/settings" $settingsPayload