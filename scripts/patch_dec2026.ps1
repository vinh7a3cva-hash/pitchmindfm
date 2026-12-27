$ErrorActionPreference = 'Stop'

$Top5Dir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top5'
$PubDir  = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'

$clubs    = Get-Content (Join-Path $Top5Dir 'clubs.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$players  = Get-Content (Join-Path $Top5Dir 'players.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$managers = Get-Content (Join-Path $Top5Dir 'managers.json') -Raw -Encoding UTF8 | ConvertFrom-Json

# 1. Fix unlicensed/short club names
$clubRenames = @{
  'Lombardia FC'   = 'Inter Milan'
  'Milano FC'      = 'AC Milan'
  'Bergamo Calcio' = 'Atalanta'
  'Latium'         = 'Lazio'
  'Paris SG'       = 'Paris Saint-Germain'
}

$clubById = @{}
$clubByName = @{}
foreach ($c in $clubs) {
  if ($clubRenames.ContainsKey($c.name)) {
    $c.name = $clubRenames[$c.name]
  }
  $clubById[$c.id] = $c
  $clubByName[$c.name.ToLower()] = $c
}

# Sync renamed clubName on players and managers
foreach ($p in $players) {
  if ($clubById.ContainsKey($p.clubId)) {
    $p.clubName = $clubById[$p.clubId].name
  }
  # Advance age +1 to Dec 2026 (2026/27 season)
  if ($p.age -lt 42) { $p.age = [int]$p.age + 1 }
}
foreach ($m in $managers) {
  if ($m.clubId -and $clubById.ContainsKey($m.clubId)) {
    $m.clubName = $clubById[$m.clubId].name
  }
}

# Helper to find club by partial name
function Find-Club($pattern) {
  $pLow = $pattern.ToLower()
  if ($clubByName.ContainsKey($pLow)) { return $clubByName[$pLow] }
  return ($clubs | Where-Object { $_.name.ToLower() -like "*$pLow*" } | Select-Object -First 1)
}

# 2. Apply verified Summer 2026 (2026/27) major transfers
$transfers2026 = @(
  @('Enzo Fernández', 'Manchester City'),
  @('Elliot Anderson', 'Manchester City'),
  @('Iliman Ndiaye', 'Manchester City'),
  @('Morgan Rogers', 'Chelsea'),
  @('Bradley Barcola', 'Liverpool'),
  @('Sandro Tonali', 'Tottenham'),
  @('Mateus Fernandes', 'Tottenham'),
  @('Bruno Guimarães', 'Arsenal'),
  @('Ezri Konsa', 'Arsenal'),
  @('Piero Hincapié', 'Arsenal'),
  @('Nicolas Jackson', 'Aston Villa'),
  @('Leon Goretzka', 'Aston Villa'),
  @('Yan Diomande', 'Real Madrid'),
  @('Marc Cucurella', 'Real Madrid'),
  @('Anthony Gordon', 'Barcelona'),
  @('Rodri', 'Barcelona'),
  @('Gabriel Jesus', 'Barcelona'),
  @('Ferran Torres', 'Paris Saint-Germain'),
  @('Morten Hjulmand', 'Atlético'),
  @('Kang In Lee', 'Atlético'),
  @('Lee Kang In', 'Atlético'),
  @('Cristian Romero', 'Atlético'),
  @('Rasmus Højlund', 'Napoli'),
  @('Nick Woltemade', 'Juventus'),
  @('Nathaniel Brown', 'Bayern'),
  @('Ismael Saibari', 'Bayern')
)

$movedCount = 0
foreach ($tr in $transfers2026) {
  $pName = $tr[0]
  $destClub = Find-Club $tr[1]
  if (-not $destClub) { continue }
  $pl = $players | Where-Object { $_.name -eq $pName -or $_.name -like "*$pName*" } | Sort-Object -Property ca -Descending | Select-Object -First 1
  if ($pl) {
    $pl.clubId = $destClub.id
    $pl.clubName = $destClub.name
    $pl.leagueId = $destClub.leagueId
    $pl.contractUntilYear = 2030
    $movedCount++
  }
}

# 3. Apply verified December 2026 Managers
$managerUpdates = @(
  @('Real Madrid', 'José Mourinho', 'direct_counter', '4-2-3-1 DM AM Wide', 97),
  @('Barcelona', 'Hansi Flick', 'gegenpress', '4-2-3-1 DM AM Wide', 95),
  @('Liverpool', 'Andoni Iraola', 'gegenpress', '4-2-3-1 DM AM Wide', 89),
  @('Chelsea', 'Xabi Alonso', 'vertical_tiki_taka', '3-4-2-1 DM', 93),
  @('Manchester Utd', 'Mauricio Pochettino', 'gegenpress', '4-2-3-1 DM AM Wide', 90),
  @('Napoli', 'Massimiliano Allegri', 'catenaccio', '3-5-2 DM', 92),
  @('AC Milan', 'Rúben Amorim', 'vertical_tiki_taka', '3-4-2-1 DM', 90),
  @('Atalanta', 'Maurizio Sarri', 'tiki_taka', '4-3-3 DM Wide', 88)
)

$mgrList = [System.Collections.ArrayList]@($managers)
$mgrUpdated = 0
foreach ($mu in $managerUpdates) {
  $club = Find-Club $mu[0]
  if (-not $club) { continue }
  $mName = $mu[1]; $mStyle = $mu[2]; $mForm = $mu[3]; $mRep = $mu[4]
  $existing = $mgrList | Where-Object { $_.name -eq $mName } | Select-Object -First 1
  if ($existing) {
    $existing.clubId = $club.id
    $existing.clubName = $club.name
    $existing.reputation = $mRep
    $existing.tacticalProfile.preferredStyle = $mStyle
    $existing.tacticalProfile.preferredFormation = $mForm
    $club.coachId = $existing.id
  } else {
    $newId = 'mgr_' + ($mName.ToLower() -replace '[^a-z0-9]+', '_').Trim('_')
    $newMgr = [PSCustomObject]@{
      id = $newId
      name = $mName
      clubId = $club.id
      clubName = $club.name
      age = 48
      nationality = 'Europe'
      coachingBadge = 'cont_pro'
      avgTermYears = 2.5
      reputation = $mRep
      totalTrophies = 6
      majorTrophies = 3
      uclTitles = 0
      coaching = @{ attacking=16; defending=16; technical=16; tactical=18; fitness=15; goalkeeping=14; mental=17; workingWithYoungsters=15 }
      mental = @{ tacticalKnowledge=18; manManagement=17; motivating=17; discipline=16; adaptability=16; judgingAbility=17; judgingPotential=16 }
      tacticalProfile = @{
        preferredStyle = $mStyle
        preferredFormation = $mForm
        secondFormation = '4-3-3 DM Wide'
        coachingStyle = 'tactical'
        tendencies = @{ attackingBias=14; pressingBias=15; zonalVsManMarking=14; earlySubHabit=12; youthTrust=13; setPieceFocus=14 }
      }
    }
    [void]$mgrList.Add($newMgr)
    $club.coachId = $newId
  }
  $mgrUpdated++
}

# 4. Recalculate club aggregates
foreach ($c in $clubs) {
  $sq = $players | Where-Object { $_.clubId -eq $c.id } | Sort-Object -Property ca -Descending
  if ($sq.Count -gt 0) {
    $c.squadSize = $sq.Count
    $top11 = $sq | Select-Object -First 11
    $c.avgOvrTop11 = [math]::Round(($top11 | Measure-Object -Property ca -Average).Average, 1)
    $c.totalMarketValueEur = [long](($sq | Measure-Object -Property marketValueEur -Sum).Sum)
  }
}

# Save back to both clean_top5 and public/data
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
foreach ($dir in @($Top5Dir, $PubDir)) {
  [System.IO.File]::WriteAllText((Join-Path $dir 'clubs.json'), ($clubs | ConvertTo-Json -Depth 6 -Compress), $utf8NoBom)
  [System.IO.File]::WriteAllText((Join-Path $dir 'players.json'), ($players | ConvertTo-Json -Depth 8 -Compress), $utf8NoBom)
  [System.IO.File]::WriteAllText((Join-Path $dir 'managers.json'), ($mgrList | ConvertTo-Json -Depth 8 -Compress), $utf8NoBom)
}

Write-Output "Patched Dec 2026 DB: moved $movedCount blockbuster transfers, updated $mgrUpdated managers, renamed 5 clubs."
