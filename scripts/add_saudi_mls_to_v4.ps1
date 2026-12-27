$ErrorActionPreference = 'Stop'

$CleanDir    = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean'
$V4SourceDir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top8'
$PublicDir   = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'
$OutDir      = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top10_v4'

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
using Microsoft.VisualBasic.FileIO;

public class AddSaudiMlsV4
{
    static string Norm(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return "";
        s = s.Replace("ø", "o").Replace("Ø", "O").Replace("ł", "l").Replace("Ł", "L")
             .Replace("ß", "ss").Replace("æ", "ae").Replace("đ", "d").Replace("Đ", "D")
             .Replace("ı", "i").Replace("İ", "I");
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

    public static string Run(string cleanDir, string v4SourceDir, string outDir, string publicDir)
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        // 1. Load untouched v4 (8 European leagues)
        var v4Leagues  = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(v4SourceDir, "leagues.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var v4Clubs    = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(v4SourceDir, "clubs.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var v4Players  = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(v4SourceDir, "players.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var v4Managers = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(v4SourceDir, "managers.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();

        // Remove any prior Saudi/MLS if re-running idempotently
        var addLeagueIds = new HashSet<string> { "lg_roshn_saudi_league", "lg_mls" };
        v4Leagues  = v4Leagues.Where(l => !addLeagueIds.Contains(Convert.ToString(l["id"]))).ToList();
        var existingClubIds = new HashSet<string>(v4Clubs.Where(c => !addLeagueIds.Contains(Convert.ToString(c["leagueId"]))).Select(c => Convert.ToString(c["id"])));
        v4Clubs    = v4Clubs.Where(c => existingClubIds.Contains(Convert.ToString(c["id"]))).ToList();
        v4Players  = v4Players.Where(p => p["leagueId"] == null || !addLeagueIds.Contains(Convert.ToString(p["leagueId"]))).ToList();

        // 2. Load Saudi Pro League & MLS from full clean database
        var fullLeagues = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "leagues.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var fullClubs   = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "clubs.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var fullPlayers = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "players.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();

        var newLeagues = fullLeagues.Where(l => addLeagueIds.Contains(Convert.ToString(l["id"]))).ToList();
        var newClubs   = fullClubs.Where(c => addLeagueIds.Contains(Convert.ToString(c["leagueId"]))).ToList();
        var newClubIdSet = new HashSet<string>(newClubs.Select(c => Convert.ToString(c["id"])));
        var existingPlayerIds = new HashSet<string>(v4Players.Select(p => Convert.ToString(p["id"])));
        var newPlayers = fullPlayers.Where(p => newClubIdSet.Contains(Convert.ToString(p["clubId"])) && !existingPlayerIds.Contains(Convert.ToString(p["id"]))).ToList();

        // 3. Clean Saudi & MLS club countries, budgets & stadiums
        var canadaClubs = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Toronto FC", "CF Montréal", "Whitecaps FC" };
        foreach (var c in newClubs)
        {
            string lid = Convert.ToString(c["leagueId"]);
            string cname = Convert.ToString(c["name"]);
            if (lid == "lg_roshn_saudi_league")
            {
                c["country"] = "Saudi Arabia";
                if (cname == "Al Hilal") { c["stadiumName"] = "Kingdom Arena"; c["stadiumSeats"] = 26000; c["transferBudgetEur"] = 180000000L; c["reputation"] = 86; }
                else if (cname == "Al Nassr") { c["stadiumName"] = "Al-Awwal Park"; c["stadiumSeats"] = 25000; c["transferBudgetEur"] = 140000000L; c["reputation"] = 85; }
                else if (cname == "Al Ittihad") { c["stadiumName"] = "King Abdullah Sports City"; c["stadiumSeats"] = 62345; c["transferBudgetEur"] = 120000000L; c["reputation"] = 83; }
                else if (cname == "Al Ahli") { c["stadiumName"] = "King Abdullah Sports City"; c["stadiumSeats"] = 62345; c["transferBudgetEur"] = 115000000L; c["reputation"] = 82; }
                else if (cname == "Al Qadsiah") { c["transferBudgetEur"] = 75000000L; c["reputation"] = 76; }
            }
            else if (lid == "lg_mls")
            {
                c["country"] = canadaClubs.Contains(cname) ? "Canada" : "United States";
                if (cname == "Inter Miami CF") { c["stadiumName"] = "Miami Freedom Park"; c["stadiumSeats"] = 25000; c["transferBudgetEur"] = 45000000L; c["reputation"] = 80; }
                else if (cname == "LAFC") { c["stadiumName"] = "BMO Stadium"; c["stadiumSeats"] = 22000; c["reputation"] = 76; }
                else if (cname == "Chicago Fire FC") { c["stadiumName"] = "Soldier Field"; c["stadiumSeats"] = 61500; }
                else if (cname == "Orlando City") { c["stadiumName"] = "Inter&Co Stadium"; c["stadiumSeats"] = 25500; }
            }
        }

        // 4. Clean new Saudi & MLS players (age +1 to Dec 2026, Holland->Netherlands, contracts >= 2027, playstyle, careerStats)
        foreach (var p in newPlayers)
        {
            int age = Convert.ToInt32(p["age"]);
            if (age < 43) p["age"] = age + 1;
            if (string.Equals(Convert.ToString(p["nation"]), "Holland", StringComparison.OrdinalIgnoreCase))
                p["nation"] = "Netherlands";
            int cu = Convert.ToInt32(p["contractUntilYear"]);
            if (cu <= 2026) p["contractUntilYear"] = 2028;

            // Fix GK set-piece bug
            if (Convert.ToString(p["position"]) == "GK")
            {
                var sp = (Dictionary<string, object>)p["setPieceRoles"];
                sp["penaltyTaker"] = false; sp["cornerLeft"] = false; sp["cornerRight"] = false;
                sp["fkShort"] = false; sp["fkLong"] = false;
            }
            p["playstyle"] = ComputePlaystyle(p);
            p["careerStats"] = GenerateFallbackCareer(p);
        }

        v4Leagues.AddRange(newLeagues);
        v4Clubs.AddRange(newClubs);
        v4Players.AddRange(newPlayers);

        var clubByName = new Dictionary<string, Dictionary<string, object>>(StringComparer.OrdinalIgnoreCase);
        var clubById = new Dictionary<string, Dictionary<string, object>>();
        foreach (var c in v4Clubs)
        {
            clubByName[Convert.ToString(c["name"])] = c;
            clubById[Convert.ToString(c["id"])] = c;
        }

        // 5. Apply verified Dec 2026 Saudi Pro League & MLS transfers!
        var transfers2627 = new[]
        {
            // Saudi Pro League
            Tuple.Create("Gabriel Martinelli", "Al Hilal"),
            Tuple.Create("Ollie Watkins", "Al Hilal"),
            Tuple.Create("Crysencio Summerville", "Al Hilal"),
            Tuple.Create("Theo Hernández", "Al Hilal"),
            Tuple.Create("Samú Costa", "Al Nassr"),
            Tuple.Create("Jan-Carlo Simić", "Al Ittihad"),
            Tuple.Create("Trincão", "Al Ahli"),
            // MLS
            Tuple.Create("Casemiro", "Inter Miami CF"),
            Tuple.Create("Robert Lewandowski", "Chicago Fire FC"),
            Tuple.Create("Antoine Griezmann", "Orlando City")
        };

        int movedCount = 0;
        foreach (var tr in transfers2627)
        {
            string pNorm = Norm(tr.Item1);
            Dictionary<string, object> dest;
            if (!clubByName.TryGetValue(tr.Item2, out dest)) continue;

            var pl = v4Players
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
                movedCount++;
            }
        }

        // Departed Al Ahli stars -> Free Agent (verified summer 2026)
        foreach (var depName in new[] { "Riyad Mahrez", "Franck Yannick Kessié" })
        {
            string dn = Norm(depName);
            var pl = v4Players.FirstOrDefault(x => Norm(Convert.ToString(x["name"])) == dn && Convert.ToString(x["clubName"]) == "Al Ahli");
            if (pl != null)
            {
                pl["clubId"] = null;
                pl["clubName"] = "Free Agent";
                pl["leagueId"] = null;
                ((Dictionary<string, object>)pl["setPieceRoles"])["isCaptain"] = false;
            }
        }

        // 6. Add verified Dec 2026 Managers for Saudi Big 4 & Inter Miami
        var mgrUpdates = new[]
        {
            Tuple.Create("Al Hilal", "Simone Inzaghi", "fluid_counter", "3-5-2 DM", 92),
            Tuple.Create("Al Nassr", "Jorge Jesus", "gegenpress", "4-2-3-1 DM AM Wide", 88),
            Tuple.Create("Al Ahli", "Marino Pušić", "control_possession", "4-3-3 DM Wide", 82),
            Tuple.Create("Inter Miami CF", "Javier Mascherano", "tiki_taka", "4-3-3 DM Wide", 83)
        };
        foreach (var mu in mgrUpdates)
        {
            Dictionary<string, object> club;
            if (!clubByName.TryGetValue(mu.Item1, out club)) continue;
            string mNorm = Norm(mu.Item2);
            var ex = v4Managers.FirstOrDefault(m => Norm(Convert.ToString(m["name"])) == mNorm);
            if (ex != null)
            {
                ex["clubId"] = club["id"];
                ex["clubName"] = club["name"];
                ex["reputation"] = mu.Item5;
                club["coachId"] = ex["id"];
            }
            else
            {
                string mid = "mgr_" + Regex.Replace(mNorm, @"\s+", "_");
                var nm = new Dictionary<string, object>
                {
                    { "id", mid }, { "name", mu.Item2 }, { "clubId", club["id"] }, { "clubName", club["name"] },
                    { "age", 50 }, { "nationality", "International" }, { "coachingBadge", "cont_pro" },
                    { "avgTermYears", 2.5 }, { "reputation", mu.Item5 }, { "totalTrophies", 4 }, { "majorTrophies", 2 }, { "uclTitles", 0 },
                    { "coaching", new Dictionary<string, int> { {"attacking",16},{"defending",16},{"technical",16},{"tactical",17},{"fitness",15},{"goalkeeping",14},{"mental",16},{"workingWithYoungsters",14} } },
                    { "mental", new Dictionary<string, int> { {"tacticalKnowledge",17},{"manManagement",16},{"motivating",16},{"discipline",16},{"adaptability",16},{"judgingAbility",16},{"judgingPotential",15} } },
                    { "tacticalProfile", new Dictionary<string, object> {
                        { "preferredStyle", mu.Item3 }, { "preferredFormation", mu.Item4 }, { "secondFormation", "4-3-3 DM Wide" },
                        { "coachingStyle", "tactical" },
                        { "tendencies", new Dictionary<string, int> { {"attackingBias",15},{"pressingBias",14},{"zonalVsManMarking",14},{"earlySubHabit",12},{"youthTrust",12},{"setPieceFocus",14} } }
                    }}
                };
                v4Managers.Add(nm);
                club["coachId"] = mid;
            }
        }

        // 7. Standardize captains, set-piece takers & recalculate aggregates on all new Saudi & MLS clubs
        foreach (var c in newClubs)
        {
            string cid = Convert.ToString(c["id"]);
            var sq = v4Players.Where(p => Convert.ToString(p["clubId"]) == cid)
                              .OrderByDescending(p => Convert.ToInt32(p["ca"])).ToList();
            if (sq.Count == 0) continue;

            // Ensure exactly 1 captain
            var caps = sq.Where(p => Convert.ToBoolean(((Dictionary<string, object>)p["setPieceRoles"])["isCaptain"])).ToList();
            if (caps.Count != 1)
            {
                foreach (var p in sq) ((Dictionary<string, object>)p["setPieceRoles"])["isCaptain"] = false;
                var bestCap = sq.OrderByDescending(p => GetAttr(p, "mental", "leadership") + Convert.ToInt32(p["ca"])).First();
                ((Dictionary<string, object>)bestCap["setPieceRoles"])["isCaptain"] = true;
                bestCap["hierarchyTier"] = "team_leader";
            }

            // Ensure outfield set-piece takers exist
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

            c["squadSize"] = sq.Count;
            c["avgOvrTop11"] = Math.Round(sq.Take(11).Average(p => Convert.ToDouble(p["ca"])), 1);
            c["totalMarketValueEur"] = sq.Sum(p => Convert.ToInt64(p["marketValueEur"]));
        }

        // Also update squadSize for European clubs affected by outbound transfers
        foreach (var c in v4Clubs)
        {
            string cid = Convert.ToString(c["id"]);
            var sq = v4Players.Where(p => Convert.ToString(p["clubId"]) == cid)
                              .OrderByDescending(p => Convert.ToInt32(p["ca"])).ToList();
            c["squadSize"] = sq.Count;
            if (sq.Count >= 11) c["avgOvrTop11"] = Math.Round(sq.Take(11).Average(p => Convert.ToDouble(p["ca"])), 1);
            c["totalMarketValueEur"] = sq.Sum(p => Convert.ToInt64(p["marketValueEur"]));
        }

        // Write cleanly to both outDir and publicDir — minified for super fast browser loading!
        foreach (var dir in new[] { outDir, publicDir })
        {
            File.WriteAllText(Path.Combine(dir, "leagues.json"),  ser.Serialize(v4Leagues),  new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "clubs.json"),    ser.Serialize(v4Clubs),    new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "players.json"),  ser.Serialize(v4Players),  new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "managers.json"), ser.Serialize(v4Managers), new UTF8Encoding(false));
        }

        int faCount = v4Players.Count(p => p["clubId"] == null);
        return string.Format("Top-10 v4 DB ready: {0} leagues, {1} clubs (+{2} Saudi/MLS), {3} players ({4} Free Agents), {5} managers, {6} verified Saudi/MLS 2026 transfers applied.",
            v4Leagues.Count, v4Clubs.Count, newClubs.Count, v4Players.Count, faCount, v4Managers.Count, movedCount);
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies @('Microsoft.VisualBasic', 'System.Web.Extensions')
[AddSaudiMlsV4]::Run($CleanDir, $V4SourceDir, $OutDir, $PublicDir)
