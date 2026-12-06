$root = "C:\mouziki-test"
$envFile = [System.IO.Path]::Combine($root, ".env")

if (-not $env:DATABASE_URL -and (Test-Path -LiteralPath $envFile)) {
  Get-Content -LiteralPath $envFile -Encoding UTF8 | ForEach-Object {
    if ($_ -match '^\s*DATABASE_URL\s*=\s*(.+?)\s*$') {
      $val = $matches[1].Trim('"').Trim("'")
      if ($val) { $env:DATABASE_URL = $val }
    }
  }
}

Write-Host "=== 1. Verification cloisonnement SQL (Neon) ===" -ForegroundColor Cyan
if ($env:DATABASE_URL -and (Get-Command psql -ErrorAction SilentlyContinue)) {
  $sqlColumns = @"
SELECT table_name, column_name, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('members', 'associations', 'association_settings', 'contributions', 'attendances', 'meetings')
  AND column_name IN ('id', 'association_id', 'member_login', 'nom', 'archived_at')
ORDER BY table_name, column_name;
"@
  psql $env:DATABASE_URL -c $sqlColumns

  $sqlIndexes = @"
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('members', 'associations', 'association_settings', 'contributions', 'attendances', 'meetings')
ORDER BY tablename, indexname;
"@
  psql $env:DATABASE_URL -c $sqlIndexes
} else {
  Write-Host "DATABASE_URL ou psql absent dans ce shell. Lance la requete SQL ci-dessous dans la console Neon :" -ForegroundColor Yellow
  Write-Host "SELECT table_name, column_name, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'association_id' ORDER BY table_name;"
}

Write-Host "`n=== 2. Recherche routes API et requetes base dans server ===" -ForegroundColor Cyan
$serverDir = [System.IO.Path]::Combine($root, "server")
if (Test-Path -LiteralPath $serverDir) {
  Get-ChildItem -Path $serverDir -Recurse -File -Include "*.js","*.mjs","*.ts" |
    Select-String -Pattern "members|association|restore|archive|WHERE\s+|INSERT\s+INTO|UPDATE\s+" -Context 1,2 |
    Select-Object -First 60 |
    Format-Table -AutoSize -Wrap
}

Write-Host "`n=== 3. Recherche localStorage et filtrage association dans src ===" -ForegroundColor Cyan
$srcDir = [System.IO.Path]::Combine($root, "src")
if (Test-Path -LiteralPath $srcDir) {
  Get-ChildItem -Path $srcDir -Recurse -File -Include "*.js","*.jsx","*.ts","*.tsx" |
    Select-String -Pattern "localStorage|association_id|associationId|includeArchived" -Context 1,2 |
    Select-Object -First 60 |
    Format-Table -AutoSize -Wrap
}