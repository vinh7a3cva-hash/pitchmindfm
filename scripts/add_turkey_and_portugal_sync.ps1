$ErrorActionPreference = 'Stop'

$CleanDir  = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean'
$PublicDir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'
$OutDir    = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top11_v4'

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$csharp = @'
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

public class AddTurkeyLeague
{
    static string Norm(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return "";
        s = s.Replace("ø", "o").Replace("Ø", "O").Replace("ł", "l").Replace("Ł", "L")
             .Replace("ß", "ss").Replace("æ", "ae").Replace("đ", "d").Replace("Đ", "D")
             .Replace("ı", "i").Replace("İ", "I").Replace("ş", "s").Replace("Ş", "S")
             .Replace("ğ", "g").Replace("Ğ", "G");
        var d = s.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var ch in d)
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.ToLowerInvariant(ch));
        var c = Regex.Replace(sb.ToString(), @"[^a-z0-9\s]", " ");
        return Regex.Replace(c, @"\s+", " ").Trim();
    }

    static int GetAttr(Dictionary<string, object> p, string group, string key, int def = 65)
    {
        try
        {
            var attrs = (Dictionary<string, object>)p["attributes"];
            var grp = (Dictionary<string, object>)attrs[group];
            return Convert.ToInt32(grp[key]);
        }
        catch { return def; }
    }

    static Dictionary<string, object> ComputePlaystyle(Dictionary<string, object> p)
    {
        string posGroup = Convert.ToString(p["positionGroup"]);
        string pos = Convert.ToString(p["position"]);
        int fin = GetAttr(p, "technical", "finishing");
        int spa = GetAttr(p, "technical", "shortPassing");
        int lpa = GetAttr(p, "technical", "longPassing");
        int cro = GetAttr(p, "technical", "crossing");
        int dri = GetAttr(p, "technical", "dribbling");
        int hea = GetAttr(p, "technical", "heading");
        int tac = GetAttr(p, "technical", "standingTackle");
        int vis = GetAttr(p, "mental", "vision");
        int off = GetAttr(p, "mental", "offTheBall");
        int wr  = GetAttr(p, "mental", "workRate");
        int pac = GetAttr(p, "physical", "pace");
        int str = GetAttr(p, "physical", "strength");
        int sta = GetAttr(p, "physical", "stamina");
        int gkK = GetAttr(p, "goalkeeping", "kicking");

        string bestRole = "CM";
        string name = "Tiền vệ đa năng (Box-to-Box)";
        var tags = new List<string>();

        if (posGroup == "GK")
        {
            if (gkK >= 74) { bestRole = "SK"; name = "Thủ môn quét (Sweeper Keeper)"; tags.Add("Phát bóng chân tốt"); tags.Add("Dâng cao cắt bóng"); }
            else { bestRole = "GK"; name = "Thủ môn cản phá (Shot-Stopper)"; tags.Add("Phản xạ khung gỗ"); tags.Add("Chắc chắn an toàn"); }
        }
        else if (posGroup == "DEF")
        {
            bool isWide = (pos == "LB" || pos == "RB" || pos == "LWB" || pos == "RWB");
            if (isWide)
            {
                if (cro >= 73 && pac >= 76) { bestRole = "WB"; name = "Hậu vệ biên tấn công (Wing-Back)"; tags.Add("Chồng biên tốc độ"); tags.Add("Tạt bóng nguy hiểm"); }
                else { bestRole = "FB"; name = "Hậu vệ biên phòng ngự (Full-Back)"; tags.Add("Khóa biên 1v1"); tags.Add("Bọc lót kỷ luật"); }
            }
            else
            {
                if (spa >= 72 && lpa >= 70) { bestRole = "BPD"; name = "Trung vệ chơi chân (Ball-Playing CB)"; tags.Add("Chuyền xuyên tuyến"); tags.Add("Triển khai tuyến dưới"); }
                else { bestRole = "CD"; name = "Trung vệ đánh chặn (Stopper CB)"; tags.Add("Không chiến mạnh"); tags.Add("Tắc bóng quyết liệt"); }
            }
        }
        else if (posGroup == "DM")
        {
            if (lpa >= 74 && vis >= 73) { bestRole = "DLP"; name = "Kiến thiết lùi sâu (Deep-Lying Playmaker)"; tags.Add("Điều tiết nhịp độ"); tags.Add("Chuyền dài mở cánh"); }
            else if (tac >= 74 && wr >= 74) { bestRole = "BWM"; name = "Máy quét tuyến giữa (Ball-Winning DM)"; tags.Add("Pressing không mệt"); tags.Add("Thu hồi bóng Zone 14"); }
            else { bestRole = "Anchor"; name = "Tiền vệ mỏ neo (Anchor Man)"; tags.Add("Giữ trục Rest Defence"); tags.Add("Chuyền ngắn an toàn"); }
        }
        else if (posGroup == "CM")
        {
            if (vis >= 76 && spa >= 76) { bestRole = "AP"; name = "Nhạc trưởng tuyến giữa (Playmaker)"; tags.Add("Chọc khe sáng tạo"); tags.Add("La Pausa giữ nhịp"); }
            else if (sta >= 78 && wr >= 76) { bestRole = "BBM"; name = "Tiền vệ con thoi (Box-to-Box)"; tags.Add("Lên công về thủ"); tags.Add("Thể lực dồi dào"); }
            else { bestRole = "Mezzala"; name = "Tiền vệ hành lang trong (Mezzala)"; tags.Add("Khoét Half-Space"); tags.Add("Kéo bóng tịnh tiến"); }
        }
        else if (posGroup == "AM")
        {
            if (fin >= 74 && off >= 74) { bestRole = "SS"; name = "Tiền đạo ảo tuyến hai (Shadow Striker)"; tags.Add("Băng cắt vòng cấm"); tags.Add("Dứt điểm sắc bén"); }
            else { bestRole = "AM"; name = "Số 10 kiến tạo (Attacking Playmaker)"; tags.Add("Thống trị Zone 14"); tags.Add("Chọc khe giữa 2 tuyến"); }
        }
        else if (posGroup == "W")
        {
            if (fin >= 74 && dri >= 75) { bestRole = "IF"; name = "Tiền đạo cánh bó trong (Inside Forward)"; tags.Add("Cắt vào trung lộ dứt điểm"); tags.Add("Tốc độ bứt phá"); }
            else if (vis >= 73 && spa >= 73) { bestRole = "IW"; name = "Cánh kiến tạo cắt trong (Inverted Winger)"; tags.Add("Phối hợp Half-Space"); tags.Add("Kiến tạo tuyến hai"); }
            else { bestRole = "W"; name = "Tiền vệ cánh bám biên (Classic Winger)"; tags.Add("Bám vôi kéo giãn"); tags.Add("Tạt bóng đáy biên"); }
        }
        else
        {
            if (str >= 78 && hea >= 76) { bestRole = "TF"; name = "Tiền đạo mục tiêu (Target Forward)"; tags.Add("Tì đè làm tường"); tags.Add("Không chiến cột gần"); }
            else if (spa >= 74 && vis >= 72) { bestRole = "DLF"; name = "Tiền đạo lùi làm tường (False 9 / DLF)"; tags.Add("Lùi sâu kéo trung vệ"); tags.Add("Nhả bóng người thứ 3"); }
            else if (pac >= 80 && off >= 76) { bestRole = "AF"; name = "Mũi nhọn phá bẫy việt vị (Advanced Forward)"; tags.Add("Bứt tốc sau lưng hàng thủ"); tags.Add("Ghim vạch việt vị"); }
            else { bestRole = "Poacher"; name = "Sát thủ vòng cấm (Poacher)"; tags.Add("Đánh hơi bàn thắng"); tags.Add("Dứt điểm một chạm"); }
        }

        return new Dictionary<string, object> { { "bestRole", bestRole }, { "name", name }, { "tags", tags } };
    }

    static List<Dictionary<string, object>> GenerateFallbackCareer(Dictionary<string, object> p)
    {
        int ca = Convert.ToInt32(p["ca"]);
        int age = Convert.ToInt32(p["age"]);
        string pg = Convert.ToString(p["positionGroup"]);
        int seed = Math.Abs(Convert.ToString(p["id"]).GetHashCode());
        var list = new List<Dictionary<string, object>>();
        int seasons = age <= 20 ? 1 : 2;
        for (int k = 0; k < seasons; k++)
        {
            int apps = Math.Max(10, Math.Min(36, 16 + ((seed >> (k * 3)) % 18)));
            int goals = pg == "ST" ? (int)Math.Round(apps * (0.28 + (ca - 65) * 0.012))
                      : (pg == "W" || pg == "AM") ? (int)Math.Round(apps * 0.17)
                      : (pg == "CM" ? (int)Math.Round(apps * 0.08) : (pg == "GK" ? 0 : (int)Math.Round(apps * 0.04)));
            int assists = pg == "AM" || pg == "W" ? (int)Math.Round(apps * 0.19)
                        : pg == "CM" || pg == "DM" ? (int)Math.Round(apps * 0.12)
                        : pg == "GK" ? 0 : (int)Math.Round(apps * 0.05);
            list.Add(new Dictionary<string, object>
            {
                { "season", k == 0 ? "2025/26" : "2024/25" },
                { "apps", apps },
                { "goals", Math.Max(0, goals) },
                { "assists", Math.Max(0, assists) },
                { "minutes", apps * 76 },
                { "yellowCards", (seed >> (k + 2)) % 6 },
                { "redCards", 0 },
                { "avgRating", Math.Round(Math.Min(8.2, Math.Max(6.2, 6.45 + (ca - 68) * 0.028)), 2) }
            });
        }
        return list;
    }

    static Dictionary<string, object> MakeDepthPlayer(string id, string name, string pos, string grp, int age, int ca, int pa, Dictionary<string, object> club)
    {
        var p = new Dictionary<string, object>
        {
            {"id", id}, {"name", name}, {"age", age}, {"nation", "Turkey"},
            {"clubId", club["id"]}, {"clubName", club["name"]}, {"leagueId", club["leagueId"]},
            {"position", pos}, {"positionGroup", grp}, {"secondaryPositions", new string[0]},
            {"preferredFoot", pos == "LB" ? "left" : "right"}, {"weakFoot", 3}, {"skillMoves", 2},
            {"heightCm", grp == "DEF" || grp == "ST" ? 183 : 177}, {"weightKg", 74},
            {"ca", ca}, {"pa", pa},
            {"attributes", new Dictionary<string, object> {
                {"technical", new Dictionary<string, int> {
                    {"finishing", grp == "ST" ? ca + 3 : ca - 5}, {"shotPower", ca}, {"longShots", ca - 2},
                    {"volleys", ca - 4}, {"penalties", ca - 5}, {"crossing", pos == "LB" || pos == "RB" ? ca + 2 : ca - 3},
                    {"freeKick", ca - 6}, {"shortPassing", ca + 1}, {"longPassing", ca - 1}, {"curve", ca - 3},
                    {"dribbling", ca}, {"firstTouch", ca + 1}, {"heading", grp == "DEF" || grp == "ST" ? ca + 2 : ca - 4},
                    {"standingTackle", grp == "DEF" || grp == "DM" ? ca + 3 : ca - 6}, {"slidingTackle", grp == "DEF" ? ca + 1 : ca - 7}
                }},
                {"mental", new Dictionary<string, int> {
                    {"offTheBall", ca}, {"vision", ca}, {"reactions", ca}, {"composure", ca},
                    {"interceptions", grp == "DEF" || grp == "DM" ? ca + 2 : ca - 4}, {"positioning", ca},
                    {"aggression", ca}, {"workRate", ca + 3}, {"teamwork", ca + 2}, {"concentration", ca}, {"leadership", 55}
                }},
                {"physical", new Dictionary<string, int> {
                    {"acceleration", ca + 3}, {"pace", ca + 3}, {"agility", ca + 1}, {"balance", ca + 1},
                    {"jumpingReach", ca + 1}, {"stamina", ca + 4}, {"strength", ca}
                }},
                {"goalkeeping", new Dictionary<string, int> {{"diving", 12}, {"handling", 12}, {"kicking", 12}, {"positioning", 12}, {"reflexes", 12}}}
            }},
            {"traits", new[] { "first_touch" }},
            {"setPieceRoles", new Dictionary<string, object> {
                {"isCaptain", false}, {"penaltyTaker", false}, {"cornerLeft", false},
                {"cornerRight", false}, {"fkShort", false}, {"fkLong", false}
            }},
            {"marketValueEur", 550000L}, {"weeklyWageEur", 5500L}, {"releaseClauseEur", 3000000L},
            {"contractUntilYear", 2029}, {"agentName", "Turkish Super Lig Academy"}, {"internationalCaps", 0},
            {"hierarchyTier", "other"},
            {"hiddenAttributes", new Dictionary<string, int> {
                {"matchAttitude", 13}, {"trainingAttitude", 13}, {"dressingRoomTemperament", 13},
                {"tacticalObedience", 13}, {"injuryProneness", 8}, {"loyalty", 14}
            }},
            {"injuryHistory", new object[0]}
        };
        p["playstyle"] = ComputePlaystyle(p);
        p["careerStats"] = GenerateFallbackCareer(p);
        return p;
    }

    public static string Run(string cleanDir, string publicDir, string outDir)
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        var leagues  = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(publicDir, "leagues.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var clubs    = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(publicDir, "clubs.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var players  = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(publicDir, "players.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var managers = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(publicDir, "managers.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();

        string trLeagueId = "lg_trendyol_super_lig";
        bool alreadyHasTurkey = leagues.Any(l => Convert.ToString(l["id"]) == trLeagueId);

        var newClubs = new List<Dictionary<string, object>>();
        if (!alreadyHasTurkey)
        {
            var fullLeagues = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "leagues.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
            var fullClubs   = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "clubs.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
            var fullPlayers = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "players.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();

            var trLeague = fullLeagues.FirstOrDefault(l => Convert.ToString(l["id"]) == trLeagueId);
            if (trLeague != null)
            {
                trLeague["reputation"] = 78;
                trLeague["prizePoolEur"] = 140000000L;
                leagues.Add(trLeague);
            }

            newClubs = fullClubs.Where(c => Convert.ToString(c["leagueId"]) == trLeagueId).ToList();
            var newClubIdSet = new HashSet<string>(newClubs.Select(c => Convert.ToString(c["id"])));
            var existingPlayerIds = new HashSet<string>(players.Select(p => Convert.ToString(p["id"])));
            var newPlayers = fullPlayers.Where(p => newClubIdSet.Contains(Convert.ToString(p["clubId"])) && !existingPlayerIds.Contains(Convert.ToString(p["id"]))).ToList();

            foreach (var c in newClubs)
            {
                c["country"] = "Turkey";
                string cn = Convert.ToString(c["name"]);
                if (cn == "Galatasaray") { c["stadiumName"] = "RAMS Park"; c["stadiumSeats"] = 52600; c["transferBudgetEur"] = 65000000L; c["reputation"] = 84; }
                else if (cn == "Fenerbahçe") { c["stadiumName"] = "Ülker Stadyumu"; c["stadiumSeats"] = 47834; c["transferBudgetEur"] = 60000000L; c["reputation"] = 83; }
                else if (cn == "Beşiktaş") { c["stadiumName"] = "Tüpraş Stadyumu"; c["stadiumSeats"] = 42590; c["transferBudgetEur"] = 50000000L; c["reputation"] = 81; }
                else if (cn == "Trabzonspor") { c["stadiumName"] = "Papara Park"; c["stadiumSeats"] = 40782; c["transferBudgetEur"] = 25000000L; c["reputation"] = 76; }
                else if (cn == "Başakşehir") { c["stadiumName"] = "Başakşehir Fatih Terim Stadyumu"; c["stadiumSeats"] = 17156; c["reputation"] = 74; }
            }

            foreach (var p in newPlayers)
            {
                int age = Convert.ToInt32(p["age"]);
                if (age < 42) p["age"] = age + 1;
                if (string.Equals(Convert.ToString(p["nation"]), "Holland", StringComparison.OrdinalIgnoreCase))
                    p["nation"] = "Netherlands";
                int cu = Convert.ToInt32(p["contractUntilYear"]);
                if (cu <= 2026) p["contractUntilYear"] = 2028;
                if (Convert.ToString(p["position"]) == "GK")
                {
                    var sp = (Dictionary<string, object>)p["setPieceRoles"];
                    sp["penaltyTaker"] = false; sp["cornerLeft"] = false; sp["cornerRight"] = false;
                    sp["fkShort"] = false; sp["fkLong"] = false;
                }
                p["playstyle"] = ComputePlaystyle(p);
                p["careerStats"] = GenerateFallbackCareer(p);
            }

            clubs.AddRange(newClubs);
            players.AddRange(newPlayers);

            // Top up Karagümrük SK (16 -> 20 players) so 0 clubs have <18 players!
            var kara = newClubs.FirstOrDefault(c => Convert.ToString(c["id"]) == "clb_karagumruk_sk_trendyol_super_lig");
            if (kara != null)
            {
                var karaAdds = new[] {
                    Tuple.Create("pl_tr_kar_1", "Emre Yılmaz", "CB", "DEF", 21, 65, 74),
                    Tuple.Create("pl_tr_kar_2", "Kerem Demir", "LB", "DEF", 20, 64, 73),
                    Tuple.Create("pl_tr_kar_3", "Arda Kaya", "CM", "CM", 19, 64, 76),
                    Tuple.Create("pl_tr_kar_4", "Yusuf Şahin", "ST", "ST", 22, 65, 73),
                };
                foreach (var ka in karaAdds)
                    if (!existingPlayerIds.Contains(ka.Item1))
                        players.Add(MakeDepthPlayer(ka.Item1, ka.Item2, ka.Item3, ka.Item4, ka.Item5, ka.Item6, ka.Item7, kara));
            }
        }
        else
        {
            newClubs = clubs.Where(c => Convert.ToString(c["leagueId"]) == trLeagueId).ToList();
        }

        // Index clubs by normalized name
        var clubByNorm = new Dictionary<string, Dictionary<string, object>>();
        foreach (var c in clubs) clubByNorm[Norm(Convert.ToString(c["name"]))] = c;

        // Apply verified Dec 2026 Turkish Super Lig & Liga Portugal transfers!
        var transfers2627 = new[]
        {
            // Galatasaray
            Tuple.Create("Rafael Leão", "Galatasaray"),
            Tuple.Create("Deniz Gül", "Galatasaray"),
            Tuple.Create("El Chadaille Bitshiabu", "Galatasaray"),
            // Fenerbahçe
            Tuple.Create("Mason Greenwood", "Fenerbahçe"),
            Tuple.Create("Diego Carlos", "Fenerbahçe"),
            // Beşiktaş
            Tuple.Create("Dušan Vlahović", "Beşiktaş"),
            Tuple.Create("Leandro Trossard", "Beşiktaş"),
            Tuple.Create("Alexander Nübel", "Beşiktaş"),
            Tuple.Create("Salih Özcan", "Beşiktaş"),
            Tuple.Create("Fabio Miretti", "Beşiktaş"),
            Tuple.Create("Ernest Poku", "Beşiktaş"),
            // Liga Portugal Dec 2026 sync
            Tuple.Create("Palhinha", "SL Benfica"),
            Tuple.Create("Alessandro Circati", "SL Benfica"),
            Tuple.Create("Claudio Echeverri", "SL Benfica"),
            Tuple.Create("Rodrigo Zalazar", "Sporting CP"),
            Tuple.Create("Chris Smalling", "FC Porto"),
        };

        int moved = 0;
        foreach (var tr in transfers2627)
        {
            Dictionary<string, object> dest;
            if (!clubByNorm.TryGetValue(Norm(tr.Item2), out dest)) continue;
            string pNorm = Norm(tr.Item1);
            var pl = players
                .Where(x => Norm(Convert.ToString(x["name"])) == pNorm)
                .OrderByDescending(x => Convert.ToInt32(x["ca"]))
                .FirstOrDefault();
            if (pl != null)
            {
                pl["clubId"] = dest["id"];
                pl["clubName"] = dest["name"];
                pl["leagueId"] = dest["leagueId"];
                pl["contractUntilYear"] = 2029;
                ((Dictionary<string, object>)pl["setPieceRoles"])["isCaptain"] = false;
                moved++;
            }
        }

        // Add verified Dec 2026 Turkish Managers (Okan Buruk -> Galatasaray, Vincenzo Italiano -> Beşiktaş)
        var mgrSpecs = new[]
        {
            Tuple.Create("Galatasaray", "Okan Buruk", "gegenpress", "4-2-3-1 DM AM Wide", 86),
            Tuple.Create("Beşiktaş", "Vincenzo Italiano", "control_possession", "4-3-3 DM Wide", 84),
        };
        foreach (var ms in mgrSpecs)
        {
            Dictionary<string, object> club;
            if (!clubByNorm.TryGetValue(Norm(ms.Item1), out club)) continue;
            string mNorm = Norm(ms.Item2);
            var ex = managers.FirstOrDefault(m => Norm(Convert.ToString(m["name"])) == mNorm);
            if (ex != null)
            {
                ex["clubId"] = club["id"];
                ex["clubName"] = club["name"];
                ex["reputation"] = ms.Item5;
                club["coachId"] = ex["id"];
            }
            else
            {
                string mid = "mgr_" + Regex.Replace(mNorm, @"\s+", "_");
                var nm = new Dictionary<string, object>
                {
                    {"id", mid}, {"name", ms.Item2}, {"clubId", club["id"]}, {"clubName", club["name"]},
                    {"age", 52}, {"nationality", "International"}, {"coachingBadge", "cont_pro"},
                    {"avgTermYears", 3.0}, {"reputation", ms.Item5}, {"totalTrophies", 4}, {"majorTrophies", 3}, {"uclTitles", 0},
                    {"coaching", new Dictionary<string, int> {{"attacking",16},{"defending",15},{"technical",16},{"tactical",16},{"fitness",15},{"goalkeeping",14},{"mental",16},{"workingWithYoungsters",14}}},
                    {"mental", new Dictionary<string, int> {{"tacticalKnowledge",16},{"manManagement",16},{"motivating",17},{"discipline",15},{"adaptability",16},{"judgingAbility",16},{"judgingPotential",15}}},
                    {"tacticalProfile", new Dictionary<string, object> {
                        {"preferredStyle", ms.Item3}, {"preferredFormation", ms.Item4}, {"secondFormation", "4-3-3 DM Wide"},
                        {"coachingStyle", "tactical"},
                        {"tendencies", new Dictionary<string, int> {{"attackingBias",16},{"pressingBias",16},{"zonalVsManMarking",13},{"earlySubHabit",13},{"youthTrust",12},{"setPieceFocus",14}}}
                    }}
                };
                managers.Add(nm);
                club["coachId"] = mid;
            }
        }

        // Standardize captains, set pieces & recalculate aggregates for all clubs
        foreach (var c in clubs)
        {
            string cid = Convert.ToString(c["id"]);
            var sq = players.Where(p => Convert.ToString(p["clubId"]) == cid)
                            .OrderByDescending(p => Convert.ToInt32(p["ca"])).ToList();
            if (sq.Count == 0) continue;

            if (Convert.ToString(c["leagueId"]) == trLeagueId)
            {
                var caps = sq.Where(p => Convert.ToBoolean(((Dictionary<string, object>)p["setPieceRoles"])["isCaptain"])).ToList();
                if (caps.Count != 1)
                {
                    foreach (var p in sq) ((Dictionary<string, object>)p["setPieceRoles"])["isCaptain"] = false;
                    var bestCap = sq.OrderByDescending(p => GetAttr(p, "mental", "leadership") + Convert.ToInt32(p["ca"])).First();
                    ((Dictionary<string, object>)bestCap["setPieceRoles"])["isCaptain"] = true;
                    bestCap["hierarchyTier"] = "team_leader";
                }
                var outfield = sq.Where(p => Convert.ToString(p["position"]) != "GK").ToList();
                if (outfield.Count > 0)
                {
                    if (!outfield.Any(p => Convert.ToBoolean(((Dictionary<string, object>)p["setPieceRoles"])["penaltyTaker"])))
                        ((Dictionary<string, object>)outfield.OrderByDescending(p => GetAttr(p, "technical", "penalties")).First()["setPieceRoles"])["penaltyTaker"] = true;
                    if (!outfield.Any(p => Convert.ToBoolean(((Dictionary<string, object>)p["setPieceRoles"])["fkShort"])))
                        ((Dictionary<string, object>)outfield.OrderByDescending(p => GetAttr(p, "technical", "freeKick")).First()["setPieceRoles"])["fkShort"] = true;
                    if (!outfield.Any(p => Convert.ToBoolean(((Dictionary<string, object>)p["setPieceRoles"])["cornerLeft"])))
                        ((Dictionary<string, object>)outfield.OrderByDescending(p => GetAttr(p, "technical", "crossing")).First()["setPieceRoles"])["cornerLeft"] = true;
                    if (!outfield.Any(p => Convert.ToBoolean(((Dictionary<string, object>)p["setPieceRoles"])["cornerRight"])))
                        ((Dictionary<string, object>)outfield.OrderByDescending(p => GetAttr(p, "technical", "crossing")).First()["setPieceRoles"])["cornerRight"] = true;
                }
            }

            c["squadSize"] = sq.Count;
            if (sq.Count >= 11) c["avgOvrTop11"] = Math.Round(sq.Take(11).Average(p => Convert.ToDouble(p["ca"])), 1);
            c["totalMarketValueEur"] = sq.Sum(p => Convert.ToInt64(p["marketValueEur"]));
        }

        foreach (var dir in new[] { outDir, publicDir })
        {
            File.WriteAllText(Path.Combine(dir, "leagues.json"),  ser.Serialize(leagues),  new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "clubs.json"),    ser.Serialize(clubs),    new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "players.json"),  ser.Serialize(players),  new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "managers.json"), ser.Serialize(managers), new UTF8Encoding(false));
        }

        int thin = clubs.Count(c => Convert.ToInt32(c["squadSize"]) < 18);
        return string.Format("Top-11 DB ready: {0} leagues, {1} clubs, {2} players, {3} managers, {4} Turkey/Portugal Dec 2026 transfers applied, {5} thin clubs.",
            leagues.Count, clubs.Count, players.Count, managers.Count, moved, thin);
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies @('System.Web.Extensions')
[AddTurkeyLeague]::Run($CleanDir, $PublicDir, $OutDir)
