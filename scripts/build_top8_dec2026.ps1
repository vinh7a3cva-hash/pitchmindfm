$ErrorActionPreference = 'Stop'

$CleanDir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean'
$OutDir   = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top8'
$PubDir   = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$allLeagues  = Get-Content (Join-Path $CleanDir 'leagues.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$allClubs    = Get-Content (Join-Path $CleanDir 'clubs.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$allPlayers  = Get-Content (Join-Path $CleanDir 'players.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$allManagers = Get-Content (Join-Path $CleanDir 'managers.json') -Raw -Encoding UTF8 | ConvertFrom-Json

# 1. Select Top 8 European Leagues (Top 5 + Portugal + Netherlands + Belgium)
$targetLeagueIds = @(
  'lg_premier_league',
  'lg_laliga_ea_sports',
  'lg_serie_a_enilive',
  'lg_bundesliga',
  'lg_ligue_1_mcdonald_s',
  'lg_liga_portugal',
  'lg_eredivisie',
  'lg_1a_pro_league'
)

$leagues = @($allLeagues | Where-Object { $targetLeagueIds -contains $_.id })
$clubs   = @($allClubs   | Where-Object { $targetLeagueIds -contains $_.leagueId })
$clubIdSet = @{}
foreach ($c in $clubs) { $clubIdSet[$c.id] = $true }
$players = @($allPlayers | Where-Object { $clubIdSet.ContainsKey($_.clubId) })

# Keep managers attached to these 8 leagues + free agent managers
$coachIdSet = @{}
foreach ($c in $clubs) { if ($c.coachId) { $coachIdSet[$c.coachId] = $true } }
$managers = [System.Collections.ArrayList]@($allManagers | Where-Object { $coachIdSet.ContainsKey($_.id) -or -not $_.clubId })

# 2. Clean official club names
$clubRenames = @{
  'Lombardia FC'   = 'Inter Milan'
  'Milano FC'      = 'AC Milan'
  'Bergamo Calcio' = 'Atalanta'
  'Latium'         = 'Lazio'
  'Paris SG'       = 'Paris Saint-Germain'
  'Man Utd'        = 'Manchester United'
  'Newcastle Utd'  = 'Newcastle United'
  'Spurs'          = 'Tottenham Hotspur'
}

$clubById = @{}
$clubByName = @{}
foreach ($c in $clubs) {
  if ($clubRenames.ContainsKey($c.name)) { $c.name = $clubRenames[$c.name] }
  $clubById[$c.id] = $c
  $clubByName[$c.name.ToLower()] = $c
}

foreach ($p in $players) {
  if ($clubById.ContainsKey($p.clubId)) { $p.clubName = $clubById[$p.clubId].name }
  if ($p.age -lt 42) { $p.age = [int]$p.age + 1 }
}
foreach ($m in $managers) {
  if ($m.clubId -and $clubById.ContainsKey($m.clubId)) { $m.clubName = $clubById[$m.clubId].name }
}

function Find-Club($pattern) {
  $pLow = $pattern.ToLower()
  if ($clubByName.ContainsKey($pLow)) { return $clubByName[$pLow] }
  return ($clubs | Where-Object { $_.name.ToLower() -like "*$pLow*" } | Select-Object -First 1)
}

# 3. Apply verified Summer 2026 (2026/27) major transfers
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
  @('Anthony Gordon', 'FC Barcelona'),
  @('Rodri', 'FC Barcelona'),
  @('Gabriel Jesus', 'FC Barcelona'),
  @('Ferran Torres', 'Paris Saint-Germain'),
  @('Morten Hjulmand', 'Atlético de Madrid'),
  @('Kang In Lee', 'Atlético de Madrid'),
  @('Lee Kang In', 'Atlético de Madrid'),
  @('Cristian Romero', 'Atlético de Madrid'),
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

# 4. Apply verified December 2026 Managers across all 8 leagues
$managerUpdates = @(
  # Premier League
  @('Manchester City', 'Pep Guardiola', 'tiki_taka', '4-3-3 DM Wide', 99),
  @('Arsenal', 'Mikel Arteta', 'control_possession', '4-3-3 DM Wide', 93),
  @('Liverpool', 'Andoni Iraola', 'gegenpress', '4-2-3-1 DM AM Wide', 89),
  @('Chelsea', 'Xabi Alonso', 'vertical_tiki_taka', '3-4-2-1 DM', 93),
  @('Manchester United', 'Mauricio Pochettino', 'gegenpress', '4-2-3-1 DM AM Wide', 90),
  @('Tottenham', 'Roberto De Zerbi', 'tiki_taka', '4-2-3-1 DM AM Wide', 89),
  @('Newcastle United', 'Matthias Jaissle', 'gegenpress', '4-3-3 DM Wide', 85),
  @('Aston Villa', 'Unai Emery', 'vertical_tiki_taka', '4-4-2', 91),
  # La Liga
  @('Real Madrid', 'José Mourinho', 'direct_counter', '4-2-3-1 DM AM Wide', 97),
  @('FC Barcelona', 'Hansi Flick', 'gegenpress', '4-2-3-1 DM AM Wide', 95),
  @('Atlético de Madrid', 'Diego Simeone', 'catenaccio', '4-4-2', 96),
  @('Athletic Club', 'Edin Terzić', 'gegenpress', '4-2-3-1 DM AM Wide', 85),
  @('Real Betis', 'Manuel Pellegrini', 'control_possession', '4-2-3-1 DM AM Wide', 86),
  # Serie A
  @('Inter Milan', 'Cristian Chivu', 'fluid_counter', '3-5-2 DM', 88),
  @('AC Milan', 'Rúben Amorim', 'vertical_tiki_taka', '3-4-2-1 DM', 90),
  @('Juventus', 'Luciano Spalletti', 'control_possession', '4-3-3 DM Wide', 92),
  @('Napoli', 'Massimiliano Allegri', 'catenaccio', '3-5-2 DM', 92),
  @('Atalanta', 'Maurizio Sarri', 'tiki_taka', '4-3-3 DM Wide', 88),
  @('Como', 'Cesc Fàbregas', 'tiki_taka', '4-2-3-1 DM AM Wide', 83),
  # Bundesliga & Ligue 1
  @('Bayern', 'Vincent Kompany', 'gegenpress', '4-2-3-1 DM AM Wide', 92),
  @('Borussia Dortmund', 'Niko Kovač', 'gegenpress', '3-4-2-1 DM', 88),
  @('Paris Saint-Germain', 'Luis Enrique', 'tiki_taka', '4-3-3 DM Wide', 95),
  # Portugal, Netherlands, Belgium
  @('Sporting CP', 'Paulo Fonseca', 'control_possession', '4-2-3-1 DM AM Wide', 86),
  @('FC Porto', 'Francesco Farioli', 'tiki_taka', '4-3-3 DM Wide', 85),
  @('Ajax', 'Míchel', 'control_possession', '4-3-3 DM Wide', 85),
  @('PSV', 'Peter Bosz', 'gegenpress', '4-3-3 DM Wide', 87),
  @('Feyenoord', 'Pascal Jansen', 'fluid_counter', '4-2-3-1 DM AM Wide', 82),
  @('Club Brugge', 'Ivan Leko', 'fluid_counter', '3-5-2 DM', 81)
)

$mgrUpdated = 0
foreach ($mu in $managerUpdates) {
  $club = Find-Club $mu[0]
  if (-not $club) { continue }
  $mName = $mu[1]; $mStyle = $mu[2]; $mForm = $mu[3]; $mRep = $mu[4]
  $existing = $managers | Where-Object { $_.name -eq $mName } | Select-Object -First 1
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
      age = 47
      nationality = 'Europe'
      coachingBadge = 'cont_pro'
      avgTermYears = 2.4
      reputation = $mRep
      totalTrophies = 5
      majorTrophies = 2
      uclTitles = 0
      coaching = @{ attacking=16; defending=16; technical=16; tactical=17; fitness=15; goalkeeping=14; mental=16; workingWithYoungsters=15 }
      mental = @{ tacticalKnowledge=17; manManagement=16; motivating=16; discipline=16; adaptability=16; judgingAbility=16; judgingPotential=16 }
      tacticalProfile = @{
        preferredStyle = $mStyle
        preferredFormation = $mForm
        secondFormation = '4-3-3 DM Wide'
        coachingStyle = 'tactical'
        tendencies = @{ attackingBias=14; pressingBias=14; zonalVsManMarking=14; earlySubHabit=12; youthTrust=13; setPieceFocus=14 }
      }
    }
    [void]$managers.Add($newMgr)
    $club.coachId = $newId
  }
  $mgrUpdated++
}

# 5. Recalculate club aggregates
foreach ($c in $clubs) {
  $sq = $players | Where-Object { $_.clubId -eq $c.id } | Sort-Object -Property ca -Descending
  if ($sq.Count -gt 0) {
    $c.squadSize = $sq.Count
    $top11 = $sq | Select-Object -First 11
    $c.avgOvrTop11 = [math]::Round(($top11 | Measure-Object -Property ca -Average).Average, 1)
    $c.totalMarketValueEur = [long](($sq | Measure-Object -Property marketValueEur -Sum).Sum)
  }
}

$utf8NoBom = New-Object System.Text.UTF8Encoding $false
foreach ($dir in @($OutDir, $PubDir)) {
  [System.IO.File]::WriteAllText((Join-Path $dir 'leagues.json'),  ($leagues  | ConvertTo-Json -Depth 6 -Compress), $utf8NoBom)
  [System.IO.File]::WriteAllText((Join-Path $dir 'clubs.json'),    ($clubs    | ConvertTo-Json -Depth 6 -Compress), $utf8NoBom)
  [System.IO.File]::WriteAllText((Join-Path $dir 'players.json'),  ($players  | ConvertTo-Json -Depth 8 -Compress), $utf8NoBom)
  [System.IO.File]::WriteAllText((Join-Path $dir 'managers.json'), ($managers | ConvertTo-Json -Depth 8 -Compress), $utf8NoBom)
}

Write-Output "Built Top-8 Dec 2026 DB: $($leagues.Count) leagues, $($clubs.Count) clubs, $($players.Count) players, $($managers.Count) managers ($movedCount transfers, $mgrUpdated managers updated)."
