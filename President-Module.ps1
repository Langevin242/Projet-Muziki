#Requires -Version 5.1
<#
.SYNOPSIS
    Muziki - Module President en PowerShell (dashboard aere, menus replis, vote + export auto PV).
#>

$ESC = [char]27
$Reset      = "$ESC[0m"
$Bold       = "$ESC[1m"
$Cyan       = "$ESC[96m"
$Teal       = "$ESC[36m"
$Yellow     = "$ESC[93m"
$Amber      = "$ESC[33m"
$Green      = "$ESC[92m"
$Emerald    = "$ESC[32m"
$Red        = "$ESC[91m"
$Magenta    = "$ESC[95m"
$Blue       = "$ESC[94m"
$Gray       = "$ESC[90m"
$White      = "$ESC[97m"

$StateFile = Join-Path $PSScriptRoot "president_session.json"

$Session = [ordered]@{
    SoldeCompte        = 0
    MembresInscrits    = 0
    MembresAJour       = 0
    MembresNonAJour    = 0
    Projection30j      = 0
    TauxRecouvrement   = 0
    PretsEnCours       = 0
    DocumentsPublies   = 0
    AlertesBandeau     = "Absence repetee de suite (2+) /// Tous les membres sont a jour /// Aucune alerte critique"
    Masquage           = [ordered]@{
        BandeauAlertes = $false
        Kpis           = $false
        Synthese       = $false
        PvApercu       = $false
    }
    OdjPoints          = [System.Collections.ArrayList]@(
        "Ouverture de seance & verification du quorum",
        "Point financier, cotisations et projections 30 jours"
    )
    PvEntrees          = [System.Collections.ArrayList]@()
    Scrutins           = [System.Collections.ArrayList]@()
    MessagesBureau     = [System.Collections.ArrayList]@(
        [ordered]@{ Heure = "09:00"; Auteur = "Secretaire"; Texte = "Ordre du jour pret pour validation." }
        [ordered]@{ Heure = "09:05"; Auteur = "Tresorier";  Texte = "Situation tresorerie synchronisee." }
    )
    HistoriqueParole   = [System.Collections.ArrayList]@()
    JournalActivite    = [System.Collections.ArrayList]@(
        "[$(Get-Date -Format 'HH:mm:ss')] Session President PowerShell initialisee (ESSAI 30J)."
    )
}

function Write-Log([string]$Message) {
    $ts = Get-Date -Format "HH:mm:ss"
    [void]$Session.JournalActivite.Add("[$ts] $Message")
}

function Add-PvEntry([string]$Titre, [string]$Contenu) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $bloc = "[$ts] $Titre`n$Contenu"
    [void]$Session.PvEntrees.Add($bloc)
    $Session.DocumentsPublies = $Session.PvEntrees.Count
}

function Save-SessionJson {
    $Session | ConvertTo-Json -Depth 6 | Set-Content -Path $StateFile -Encoding UTF8
    Write-Log "Session sauvegardee dans $StateFile"
}

function Load-SessionJson {
    if (-not (Test-Path $StateFile)) {
        Write-Host "${Yellow}Aucun fichier de sauvegarde trouve ($StateFile).${Reset}"
        Start-Sleep -Seconds 1
        return
    }
    try {
        $raw = Get-Content -Path $StateFile -Raw -Encoding UTF8 | ConvertFrom-Json
        $Session.SoldeCompte      = [int]$raw.SoldeCompte
        $Session.MembresInscrits  = [int]$raw.MembresInscrits
        $Session.MembresAJour     = [int]$raw.MembresAJour
        $Session.MembresNonAJour  = [int]$raw.MembresNonAJour
        $Session.Projection30j    = [int]$raw.Projection30j
        $Session.TauxRecouvrement = [int]$raw.TauxRecouvrement
        $Session.PretsEnCours     = [int]$raw.PretsEnCours
        $Session.DocumentsPublies = [int]$raw.DocumentsPublies
        if ($raw.AlertesBandeau) { $Session.AlertesBandeau = [string]$raw.AlertesBandeau }

        if ($raw.Masquage) {
            $Session.Masquage.BandeauAlertes = [bool]$raw.Masquage.BandeauAlertes
            $Session.Masquage.Kpis           = [bool]$raw.Masquage.Kpis
            $Session.Masquage.Synthese       = [bool]$raw.Masquage.Synthese
            $Session.Masquage.PvApercu       = [bool]$raw.Masquage.PvApercu
        }

        $Session.OdjPoints.Clear()
        foreach ($p in @($raw.OdjPoints)) { if ($p) { [void]$Session.OdjPoints.Add([string]$p) } }

        $Session.PvEntrees.Clear()
        foreach ($e in @($raw.PvEntrees)) { if ($e) { [void]$Session.PvEntrees.Add([string]$e) } }

        $Session.Scrutins.Clear()
        foreach ($sc in @($raw.Scrutins)) {
            if ($sc) {
                [void]$Session.Scrutins.Add([ordered]@{
                    Id         = [int]$sc.Id
                    Question   = [string]$sc.Question
                    Statut     = [string]$sc.Statut
                    Decision   = [string]$sc.Decision
                    Pour       = [int]$sc.Voix.Pour
                    Contre     = [int]$sc.Voix.Contre
                    Abstention = [int]$sc.Voix.Abstention
                })
            }
        }

        $Session.MessagesBureau.Clear()
        foreach ($m in @($raw.MessagesBureau)) {
            if ($m) {
                [void]$Session.MessagesBureau.Add([ordered]@{
                    Heure  = [string]$m.Heure
                    Auteur = [string]$m.Auteur
                    Texte  = [string]$m.Texte
                })
            }
        }

        $Session.HistoriqueParole.Clear()
        foreach ($h in @($raw.HistoriqueParole)) { if ($h) { [void]$Session.HistoriqueParole.Add([string]$h) } }

        $Session.JournalActivite.Clear()
        foreach ($j in @($raw.JournalActivite)) { if ($j) { [void]$Session.JournalActivite.Add([string]$j) } }

        Write-Log "Session chargee depuis $StateFile"
        Write-Host "${Green}Session chargee avec succes.${Reset}"
    }
    catch {
        Write-Host "${Red}Erreur lors du chargement : $($_.Exception.Message)${Reset}"
    }
    Start-Sleep -Seconds 1
}

function Show-Dashboard {
    Clear-Host
    $ligne = "=" * 72
    $sep   = "-" * 72

    Write-Host "${Bold}${Teal}${ligne}${Reset}"
    Write-Host "  ${Bold}${White}Muziki - President${Reset}   ${Yellow}[ESSAI 30J]${Reset}          ${Cyan}Dashboard (PowerShell)${Reset}"
    Write-Host "${Bold}${Teal}${ligne}${Reset}"

    if (-not $Session.Masquage.BandeauAlertes) {
        Write-Host "  ${Bold}${Amber}[ALERTE]${Reset} ${Yellow}$($Session.AlertesBandeau)${Reset}"
        Write-Host "${Gray}${sep}${Reset}"
    }

    if (-not $Session.Masquage.Kpis) {
        Write-Host "  ${Bold}${Amber}Solde du compte${Reset}     : ${Bold}${White}$($Session.SoldeCompte) EUR${Reset}"
        Write-Host "  ${Bold}${Blue}Membres inscrits${Reset}    : ${Bold}${White}$($Session.MembresInscrits)${Reset} ${Cyan}($($Session.MembresAJour) a jour)${Reset}"
        Write-Host "  ${Bold}${Red}Membres non a jour${Reset}  : ${Bold}${Red}$($Session.MembresNonAJour)${Reset}"
        Write-Host "  ${Bold}${Green}Projection 30j${Reset}      : ${Bold}${Green}$($Session.Projection30j) EUR${Reset}"
        Write-Host "${Gray}${sep}${Reset}"
    }

    if (-not $Session.Masquage.Synthese) {
        Write-Host "  ${Bold}${Magenta}SYNTHESE PRESIDENTIELLE${Reset}"
        Write-Host "  Taux de recouvrement : ${Bold}$($Session.TauxRecouvrement)%${Reset}  |  Prets en cours : ${Bold}$($Session.PretsEnCours) EUR${Reset}  |  Documents publies : ${Bold}$($Session.DocumentsPublies)${Reset}"
        Write-Host "  Points ODJ : ${Bold}$($Session.OdjPoints.Count)${Reset}  |  Entrees PV du jour : ${Bold}$($Session.PvEntrees.Count)${Reset}"
        Write-Host "${Gray}${sep}${Reset}"
    }

    if (-not $Session.Masquage.PvApercu -and $Session.PvEntrees.Count -gt 0) {
        Write-Host "  ${Bold}${Emerald}DERNIERE ENTREE EXPORTEE AU PV DU JOUR :${Reset}"
        foreach ($l in ($Session.PvEntrees[-1] -split "`n")) {
            Write-Host "    $l"
        }
        Write-Host "${Gray}${sep}${Reset}"
    }

    Write-Host "  ${Bold}${Cyan}MENUS DEROULANTS (entrer un numero) :${Reset}"
    Write-Host "    ${Bold}${Blue}[1]${Reset} Pilotage de seance (Minuteur parole & Masquage dynamique)"
    Write-Host "    ${Bold}${Magenta}[2]${Reset} Vote interactif (Creer / Suivre / Cloturer + Export auto PV)"
    Write-Host "    ${Bold}${Green}[3]${Reset} ODJ & PV du jour (Consulter / Ajouter / Exporter .txt)"
    Write-Host "    ${Bold}${Teal}[4]${Reset} Messagerie bureau (President / Secretaire / Tresorier)"
    Write-Host "    ${Bold}${Amber}[5]${Reset} Chiffres, Aide intelligente, Sauvegarde JSON & Journal"
    Write-Host "    ${Bold}${Red}[0]${Reset} Quitter"
    Write-Host "${Bold}${Teal}${ligne}${Reset}"
}

function Invoke-MinuteurParole {
    $intervenant = (Read-Host "Nom de l'intervenant").Trim()
    if ([string]::IsNullOrWhiteSpace($intervenant)) { $intervenant = "Intervenant" }

    $rawDuree = (Read-Host "Duree en secondes (ex: 60)").Trim()
    $duree = 0
    if (-not [int]::TryParse($rawDuree, [ref]$duree) -or $duree -le 0) {
        Write-Host "${Red}Duree invalide.${Reset}"
        Start-Sleep -Seconds 1
        return
    }

    Write-Host "`n${Cyan}Minuteur demarre pour ${Bold}$intervenant${Reset}${Cyan} (${duree}s). Appuyez sur 'Q' + Entree ou Ctrl+C pour arreter.${Reset}"
    $debut = [DateTime]::UtcNow
    $ecoule = 0
    $arretManuel = $false

    try {
        while ($ecoule -lt $duree) {
            $restant = $duree - $ecoule
            $mins = [int][Math]::Floor($restant / 60)
            $secs = $restant % 60
            $chrono = "{0:00}:{1:00}" -f $mins, $secs
            $alerte = if ($restant -le 10) { " ${Bold}${Red}[FIN PROCHE]${Reset}" } else { "" }

            Write-Host -NoNewline "`r  Temps restant : ${Bold}${Yellow}${chrono}${Reset}${alerte}      "

            if ([Console]::KeyAvailable) {
                $key = [Console]::ReadKey($true)
                if ($key.KeyChar -eq 'q' -or $key.KeyChar -eq 'Q') {
                    $arretManuel = $true
                    break
                }
            }

            Start-Sleep -Milliseconds 250
            $ecoule = [int][Math]::Floor(([DateTime]::UtcNow - $debut).TotalSeconds)
        }
    }
    catch {
        $arretManuel = $true
        $ecoule = [int][Math]::Floor(([DateTime]::UtcNow - $debut).TotalSeconds)
    }

    Write-Host ""
    if (-not $arretManuel -and $ecoule -ge $duree) {
        Write-Host "${Bold}${Green}  >> Temps ecoule pour $intervenant !${Reset}"
        $trace = "$intervenant — Termine (${duree}s)"
    }
    else {
        Write-Host "${Bold}${Amber}  >> Minuteur arrete apres ${ecoule}s / ${duree}s.${Reset}"
        $trace = "$intervenant — Arrete a ${ecoule}s/${duree}s"
    }

    [void]$Session.HistoriqueParole.Add($trace)
    Write-Log "Parole : $trace"
    [void](Read-Host "`nEntree pour revenir...")
}

function Invoke-MasquageDynamique {
    while ($true) {
        Clear-Host
        Write-Host "${Bold}${Cyan}--- Masquage dynamique des blocs du dashboard ---${Reset}"
        $cles = @("BandeauAlertes", "Kpis", "Synthese", "PvApercu")
        for ($i = 0; $i -lt $cles.Count; $i++) {
            $k = $cles[$i]
            $etat = if ($Session.Masquage[$k]) { "${Red}MASQUE${Reset}" } else { "${Green}VISIBLE${Reset}" }
            Write-Host ("  {0}. {1,-16} : {2}" -f ($i + 1), $k, $etat)
        }
        Write-Host "  0. Retour"
        $choix = (Read-Host "`nNumero a basculer").Trim()
        if ($choix -eq "0") { return }

        $idx = 0
        if ([int]::TryParse($choix, [ref]$idx) -and $idx -ge 1 -and $idx -le $cles.Count) {
            $cible = $cles[$idx - 1]
            $Session.Masquage[$cible] = -not $Session.Masquage[$cible]
            Write-Log "Masquage '$cible' -> $($Session.Masquage[$cible])"
        }
    }
}

function Menu-PilotageSeance {
    while ($true) {
        Clear-Host
        Write-Host "${Bold}${Blue}--- [1] ERGONOMIE & PILOTAGE DE SEANCE ---${Reset}"
        Write-Host "  1. Lancer un minuteur de temps de parole"
        Write-Host "  2. Masquage dynamique des blocs du dashboard"
        Write-Host "  3. Consulter l'historique des temps de parole"
        Write-Host "  0. Retour au tableau de bord"
        $choix = (Read-Host "`nChoix").Trim()

        switch ($choix) {
            "0" { return }
            "1" { Invoke-MinuteurParole }
            "2" { Invoke-MasquageDynamique }
            "3" {
                Clear-Host
                Write-Host "${Bold}${Cyan}--- Historique des temps de parole ---${Reset}"
                if ($Session.HistoriqueParole.Count -eq 0) {
                    Write-Host "Aucun passage enregistre."
                }
                else {
                    foreach ($h in $Session.HistoriqueParole) { Write-Host "  - $h" }
                }
                [void](Read-Host "`nEntree pour continuer...")
            }
        }
    }
}

function Select-Scrutin([bool]$OuvertsSeulement = $false) {
    $liste = @($Session.Scrutins | Where-Object { (-not $OuvertsSeulement) -or ($_.Statut -eq "OUVERT") })
    if ($liste.Count -eq 0) {
        Write-Host "${Yellow}Aucun scrutin correspondant disponible.${Reset}"
        Start-Sleep -Seconds 1
        return $null
    }
    foreach ($sc in $liste) {
        Write-Host ("  #{0} [{1}] {2} (Pour: {3} | Contre: {4} | Abst: {5})" -f $sc.Id, $sc.Statut, $sc.Question, $sc.Pour, $sc.Contre, $sc.Abstention)
    }
    $num = (Read-Host "Numero du scrutin").Trim()
    foreach ($sc in $liste) {
        if ([string]$sc.Id -eq $num) { return $sc }
    }
    Write-Host "${Red}Scrutin introuvable.${Reset}"
    Start-Sleep -Seconds 1
    return $null
}

function Menu-VoteInteractif {
    while ($true) {
        Clear-Host
        Write-Host "${Bold}${Magenta}--- [2] VOTE INTERACTIF (EXPORT AUTO VERS PV DU JOUR) ---${Reset}"
        Write-Host "  1. Creer un nouveau scrutin"
        Write-Host "  2. Enregistrer des voix / Suivi en temps reel"
        Write-Host "  3. Cloturer un scrutin & exporter automatiquement au PV du jour"
        Write-Host "  0. Retour au tableau de bord"
        $choix = (Read-Host "`nChoix").Trim()

        switch ($choix) {
            "0" { return }
            "1" {
                $q = (Read-Host "Intitule / question du scrutin").Trim()
                if (-not [string]::IsNullOrWhiteSpace($q)) {
                    $newId = $Session.Scrutins.Count + 1
                    [void]$Session.Scrutins.Add([ordered]@{
                        Id         = $newId
                        Question   = $q
                        Statut     = "OUVERT"
                        Decision   = ""
                        Pour       = 0
                        Contre     = 0
                        Abstention = 0
                    })
                    Write-Log "Scrutin #$newId cree : $q"
                    Write-Host "${Green}Scrutin #$newId ouvert.${Reset}"
                    Start-Sleep -Seconds 1
                }
            }
            "2" {
                $sc = Select-Scrutin -OuvertsSeulement $true
                if ($null -ne $sc) {
                    while ($true) {
                        Clear-Host
                        $total = $sc.Pour + $sc.Contre + $sc.Abstention
                        Write-Host "${Bold}${Magenta}--- Suivi en temps reel : Scrutin #$($sc.Id) ---${Reset}"
                        Write-Host "Question : ${Bold}$($sc.Question)${Reset}"
                        Write-Host "POUR: ${Bold}${Green}$($sc.Pour)${Reset} | CONTRE: ${Bold}${Red}$($sc.Contre)${Reset} | ABSTENTION: ${Bold}${Yellow}$($sc.Abstention)${Reset} | Total : ${Bold}$total${Reset}"
                        Write-Host "`n  [P] +1 POUR   [C] +1 CONTRE   [A] +1 ABSTENTION   [Q] Fin du suivi"
                        $act = (Read-Host "Action").Trim().ToUpper()
                        if ($act -eq "P") { $sc.Pour++ }
                        elseif ($act -eq "C") { $sc.Contre++ }
                        elseif ($act -eq "A") { $sc.Abstention++ }
                        elseif ($act -eq "Q") { break }
                    }
                }
            }
            "3" {
                $sc = Select-Scrutin -OuvertsSeulement $true
                if ($null -ne $sc) {
                    $sc.Statut = "CLOS"
                    if ($sc.Pour -gt $sc.Contre) { $sc.Decision = "ADOPTE" }
                    elseif ($sc.Contre -gt $sc.Pour) { $sc.Decision = "REJETE" }
                    else { $sc.Decision = "EGALITE / NON TRANCHE" }

                    $contenuPv = "Question : $($sc.Question)`nPour : $($sc.Pour) | Contre : $($sc.Contre) | Abstention : $($sc.Abstention)`nDecision : $($sc.Decision)"
                    Add-PvEntry -Titre "RESULTAT VOTE — Scrutin #$($sc.Id)" -Contenu $contenuPv
                    Write-Log "Scrutin #$($sc.Id) clos ($($sc.Decision)) et exporte au PV."
                    Write-Host "`n${Bold}${Green}Scrutin cloture et exporte automatiquement vers le PV du jour.${Reset}"
                    [void](Read-Host "Entree pour continuer...")
                }
            }
        }
    }
}

function Menu-OdjPv {
    while ($true) {
        Clear-Host
        Write-Host "${Bold}${Green}--- [3] ODJ & PV DU JOUR ---${Reset}"
        Write-Host "  1. Consulter l'Ordre du Jour (ODJ)"
        Write-Host "  2. Ajouter un point a l'ODJ"
        Write-Host "  3. Consulter le PV du jour"
        Write-Host "  4. Ajouter une note manuelle au PV du jour"
        Write-Host "  5. Exporter le PV du jour dans un fichier texte (.txt)"
        Write-Host "  0. Retour au tableau de bord"
        $choix = (Read-Host "`nChoix").Trim()

        switch ($choix) {
            "0" { return }
            "1" {
                Clear-Host
                Write-Host "${Bold}${Green}--- Ordre du Jour ---${Reset}"
                for ($i = 0; $i -lt $Session.OdjPoints.Count; $i++) {
                    Write-Host "  $($i + 1). $($Session.OdjPoints[$i])"
                }
                [void](Read-Host "`nEntree pour continuer...")
            }
            "2" {
                $pt = (Read-Host "Nouveau point ODJ").Trim()
                if (-not [string]::IsNullOrWhiteSpace($pt)) {
                    [void]$Session.OdjPoints.Add($pt)
                    Write-Log "Point ODJ ajoute : $pt"
                }
            }
            "3" {
                Clear-Host
                Write-Host "${Bold}${Green}--- Proces-Verbal du Jour ---${Reset}"
                if ($Session.PvEntrees.Count -eq 0) {
                    Write-Host "Aucune entree dans le PV pour le moment."
                }
                else {
                    foreach ($entree in $Session.PvEntrees) {
                        Write-Host ("-" * 54)
                        Write-Host $entree
                    }
                }
                [void](Read-Host "`nEntree pour continuer...")
            }
            "4" {
                $note = (Read-Host "Note a ajouter au PV du jour").Trim()
                if (-not [string]::IsNullOrWhiteSpace($note)) {
                    Add-PvEntry -Titre "NOTE DE SEANCE" -Contenu $note
                    Write-Log "Note ajoutee au PV du jour."
                }
            }
            "5" {
                $nomFichier = Join-Path $PSScriptRoot ("pv_du_jour_{0}.txt" -f (Get-Date -Format "yyyyMMdd"))
                $corps = if ($Session.PvEntrees.Count -gt 0) { $Session.PvEntrees -join "`n`n" } else { "Aucune entree." }
                $texte = "PROCES-VERBAL DU JOUR — MUZIKI PRESIDENT`n========================================`n`n$corps`n"
                Set-Content -Path $nomFichier -Value $texte -Encoding UTF8
                Write-Log "PV exporte vers $nomFichier"
                Write-Host "${Green}Export effectue : $nomFichier${Reset}"
                Start-Sleep -Seconds 1
            }
        }
    }
}

function Menu-Messagerie {
    while ($true) {
        Clear-Host
        Write-Host "${Bold}${Teal}--- [4] MESSAGERIE BUREAU (PRESIDENT / SECRETAIRE / TRESORIER) ---${Reset}"
        $startIdx = [Math]::Max(0, $Session.MessagesBureau.Count - 10)
        for ($i = $startIdx; $i -lt $Session.MessagesBureau.Count; $i++) {
            $m = $Session.MessagesBureau[$i]
            Write-Host "  ${Gray}[$($m.Heure)]${Reset} ${Bold}${Cyan}$($m.Auteur)${Reset} : $($m.Texte)"
        }
        Write-Host "`n  1. Envoyer un message (role President)"
        Write-Host "  0. Retour au tableau de bord"
        $choix = (Read-Host "`nChoix").Trim()
        if ($choix -eq "0") { return }
        if ($choix -eq "1") {
            $txt = (Read-Host "Message").Trim()
            if (-not [string]::IsNullOrWhiteSpace($txt)) {
                [void]$Session.MessagesBureau.Add([ordered]@{
                    Heure  = (Get-Date -Format "HH:mm")
                    Auteur = "President"
                    Texte  = $txt
                })
                Write-Log "Message envoye dans la messagerie bureau."
            }
        }
    }
}

function Show-AideIntelligente {
    Clear-Host
    Write-Host "${Bold}${Amber}--- Aide Intelligente de Seance ---${Reset}"
    if ($Session.MembresInscrits -eq 0) {
        Write-Host "  ${Yellow}- Aucun membre inscrit : verifiez la synchronisation des membres.${Reset}"
    }
    elseif ($Session.MembresNonAJour -gt 0) {
        $pctRetard = [Math]::Round(($Session.MembresNonAJour / $Session.MembresInscrits) * 100)
        Write-Host "  ${Red}- $($Session.MembresNonAJour) membre(s) non a jour ($pctRetard%) : relance cotisations conseille.${Reset}"
    }
    else {
        Write-Host "  ${Green}- 100 % des membres inscrits sont a jour.${Reset}"
    }

    if ($Session.Projection30j -lt 0) {
        Write-Host "  ${Red}- Projection 30j negative : vigilance sur les sorties / prets en cours.${Reset}"
    }
    else {
        Write-Host "  ${Cyan}- Projection 30j : $($Session.Projection30j) EUR | Solde : $($Session.SoldeCompte) EUR.${Reset}"
    }

    $ouverts = @($Session.Scrutins | Where-Object { $_.Statut -eq "OUVERT" }).Count
    if ($ouverts -gt 0) {
        Write-Host "  ${Magenta}- $ouverts scrutin(s) encore ouvert(s) a cloturer avant export du PV.${Reset}"
    }
    [void](Read-Host "`nEntree pour continuer...")
}

function Menu-DonneesJournal {
    while ($true) {
        Clear-Host
        Write-Host "${Bold}${Amber}--- [5] CHIFFRES, AIDE INTELLIGENTE, SAUVEGARDE & JOURNAL ---${Reset}"
        Write-Host "  1. Mettre a jour les indicateurs du dashboard"
        Write-Host "  2. Afficher l'aide intelligente de seance"
        Write-Host "  3. Sauvegarder la session (JSON)"
        Write-Host "  4. Charger une session sauvegardee (JSON)"
        Write-Host "  5. Consulter le journal d'activite"
        Write-Host "  0. Retour au tableau de bord"
        $choix = (Read-Host "`nChoix").Trim()

        switch ($choix) {
            "0" { return }
            "1" {
                foreach ($champ in @("SoldeCompte","MembresInscrits","MembresAJour","MembresNonAJour","Projection30j","TauxRecouvrement","PretsEnCours")) {
                    $saisie = (Read-Host "$champ (actuel: $($Session[$champ])) — Entree pour garder").Trim()
                    $val = 0
                    if (-not [string]::IsNullOrWhiteSpace($saisie) -and [int]::TryParse($saisie, [ref]$val)) {
                        $Session[$champ] = $val
                    }
                }
                Write-Log "Indicateurs mis a jour."
            }
            "2" { Show-AideIntelligente }
            "3" { Save-SessionJson; Write-Host "${Green}Sauvegarde effectuee.${Reset}"; Start-Sleep -Seconds 1 }
            "4" { Load-SessionJson }
            "5" {
                Clear-Host
                Write-Host "${Bold}${Cyan}--- Journal d'activite ---${Reset}"
                $startIdx = [Math]::Max(0, $Session.JournalActivite.Count - 20)
                for ($i = $startIdx; $i -lt $Session.JournalActivite.Count; $i++) {
                    Write-Host "  $($Session.JournalActivite[$i])"
                }
                [void](Read-Host "`nEntree pour continuer...")
            }
        }
    }
}

while ($true) {
    Show-Dashboard
    $choix = (Read-Host "Selectionnez un menu [0-5]").Trim()
    switch ($choix) {
        "0" {
            Write-Host "${Cyan}Fermeture du module President.${Reset}"
            break
        }
        "1" { Menu-PilotageSeance }
        "2" { Menu-VoteInteractif }
        "3" { Menu-OdjPv }
        "4" { Menu-Messagerie }
        "5" { Menu-DonneesJournal }
    }
    if ($choix -eq "0") { break }
}
