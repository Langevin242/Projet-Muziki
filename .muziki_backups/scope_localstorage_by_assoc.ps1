$root = "C:\mouziki-test"
$backupDir = [System.IO.Path]::Combine($root, ".muziki_backups")
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

$keysToScope = @(
  "muziki_membres_locaux",
  "muziki_archives_ex_membres",
  "muziki_membres_overrides",
  "muziki_historique_cotisations",
  "muziki_notifications_membres",
  "muziki_devise_defaut",
  "muziki_display_currency",
  "muziki_membre_login_saved",
  "muziki_membre_session_id",
  "muziki_membre_passwords",
  "muziki_membre_pwd_changed",
  "muziki_declarations_paiement_membre",
  "muziki_config_installation",
  "muziki_essai_debut",
  "muziki_abonnement_actif"
)

$helperBlock = @"
// --- MUZIKI MULTI-TENANT LOCALSTORAGE SCOPE ---
function __muzikiResolveActiveAssocId() {
  try {
    const direct =
      window.localStorage.getItem("muziki_association_id") ||
      window.localStorage.getItem("association_id") ||
      "";
    if (direct && String(direct).trim()) return String(direct).trim();
    const rawAccess = window.localStorage.getItem("muziki_access_state_v1");
    if (rawAccess) {
      const parsed = JSON.parse(rawAccess);
      const fromState =
        parsed?.associationId ||
        parsed?.association_id ||
        parsed?.activeAssociationId ||
        parsed?.state?.associationId ||
        "";
      if (fromState && String(fromState).trim()) return String(fromState).trim();
    }
  } catch {}
  return "default";
}

function __muzikiScopedKey(baseKey) {
  const assocId = __muzikiResolveActiveAssocId();
  return assocId === "default" ? baseKey : `${baseKey}__assoc_${assocId}`;
}

function __muzikiScopedGet(baseKey) {
  try {
    const scoped = __muzikiScopedKey(baseKey);
    const val = window.localStorage.getItem(scoped);
    if (val !== null) return val;
    if (scoped !== baseKey && __muzikiResolveActiveAssocId() === "default") {
      return window.localStorage.getItem(baseKey);
    }
    return null;
  } catch {
    return null;
  }
}

function __muzikiScopedSet(baseKey, value) {
  try {
    const scoped = __muzikiScopedKey(baseKey);
    window.localStorage.setItem(scoped, value);
  } catch {}
}

function __muzikiScopedRemove(baseKey) {
  try {
    window.localStorage.removeItem(__muzikiScopedKey(baseKey));
  } catch {}
}
"@ -replace "`r`n", "`n"

$srcDir = [System.IO.Path]::Combine($root, "src")
$files = Get-ChildItem -Path $srcDir -Recurse -File -Include "*.js","*.jsx","*.ts","*.tsx"

$modifiedCount = 0
foreach ($file in $files) {
  $raw = [System.IO.File]::ReadAllText($file.FullName, [System.Text.Encoding]::UTF8)
  $text = $raw -replace "`r`n", "`n"
  $touched = $false

  foreach ($k in $keysToScope) {
    $patGet = "(?:window\.)?localStorage\.getItem\(\s*(['""])$k\1\s*\)"
    $patSet = "(?:window\.)?localStorage\.setItem\(\s*(['""])$k\1\s*,"
    $patRem = "(?:window\.)?localStorage\.removeItem\(\s*(['""])$k\1\s*\)"

    if ($text -match $patGet -or $text -match $patSet -or $text -match $patRem) {
      $text = [System.Text.RegularExpressions.Regex]::Replace($text, $patGet, "__muzikiScopedGet(""$k"")")
      $text = [System.Text.RegularExpressions.Regex]::Replace($text, $patSet, "__muzikiScopedSet(""$k"",")
      $text = [System.Text.RegularExpressions.Regex]::Replace($text, $patRem, "__muzikiScopedRemove(""$k"")")
      $touched = $true
    }
  }

  if ($touched) {
    $rel = $file.FullName.Substring($root.Length).TrimStart('\') -replace '[\\/:*?"<>|]', '_'
    $bakFile = [System.IO.Path]::Combine($backupDir, "$rel.$stamp.bak")
    Copy-Item -LiteralPath $file.FullName -Destination $bakFile -Force

    if (-not $text.Contains("__muzikiScopedGet")) {
      $text = $helperBlock + "`n`n" + $text
    }

    [System.IO.File]::WriteAllText($file.FullName, $text, $utf8NoBom)
    $modifiedCount++
    Write-Host "Cloisonne : $($file.FullName)" -ForegroundColor Green
  }
}

Write-Host "Fichiers frontend mis a jour : $modifiedCount" -ForegroundColor Cyan

Set-Location -LiteralPath $root
npm run build
if ($LASTEXITCODE -eq 0) {
  Write-Host "OK : Build Vite reussi avec localStorage cloisonne par association." -ForegroundColor Green
} else {
  Write-Host "ERREUR lors du build Vite." -ForegroundColor Red
}