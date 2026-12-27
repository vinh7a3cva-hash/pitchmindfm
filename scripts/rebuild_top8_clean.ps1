$ErrorActionPreference = 'Stop'

$CleanDir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean'
$OutDir   = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top8'
$PubDir   = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'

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

public class Top8CleanBuilder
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

    static List<Dictionary<string, string>> ReadCsv(string path)
    {
        var rows = new List<Dictionary<string, string>>();
        using (var p = new TextFieldParser(path, Encoding.UTF8))
        {
            p.TextFieldType = FieldType.Delimited;
            p.SetDelimiters(",");
            p.HasFieldsEnclosedInQuotes = true;
            if (p.EndOfData) return rows;
            var h = p.ReadFields();
            while (!p.EndOfData)
            {
                string[] f;
                try { f = p.ReadFields(); } catch { continue; }
                if (f == null) continue;
                var r = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < h.Length && i < f.Length; i++) r[h[i].Trim()] = f[i];
                rows.Add(r);
            }
        }
        return rows;
    }

    static string G(Dictionary<string, string> r, string k)
    {
        string v;
        return r.TryGetValue(k, out v) ? (v ?? "").Trim() : "";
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
        int itc = GetAttr(p, "mental", "interceptions");
        int wr  = GetAttr(p, "mental", "workRate");
        int pac = GetAttr(p, "physical", "pace");
        int str = GetAttr(p, "physical", "strength");
        int sta = GetAttr(p, "physical", "stamina");
        int gkK = GetAttr(p, "goalkeeping", "kicking");
        int gkR = GetAttr(p, "goalkeeping", "reflexes");

        string bestRole = "CM";
        string name = "Tiền vệ đa năng (Box-to-Box)";
        var tags = new List<string>();

        if (posGroup == "GK")
        {
            if (gkK >= 74) { bestRole = "SK"; name = "Thủ môn quét (Sweeper Keeper)"; tags.Add("Phát bóng chân tốt"); tags.Add("Dâng cao cắt bóng"); }
            else { bestRole = "GK"; name = "Thủ môn cản phá (Shot-Stopper)"; tags.Add("Phản xạ khung gỗ"); tags.Add("Chắc chắn an toàn"); }
            if (gkR >= 80) tags.Add("Phản xạ xuất thần");
        }
        else if (posGroup == "DEF")
        {
            bool isWide = (pos == "LB" || pos == "RB" || pos == "LWB" || pos == "RWB");
            if (isWide)
            {
                if (cro >= 75 && pac >= 78) { bestRole = "WB"; name = "Hậu vệ biên tấn công (Wing-Back)"; tags.Add("Chồng biên tốc độ"); tags.Add("Tạt bóng nguy hiểm"); }
                else if (spa >= 75 && vis >= 70) { bestRole = "IWB"; name = "Hậu vệ biên bó trong (Inverted WB)"; tags.Add("Bó vào trung tuyến"); tags.Add("Kiểm soát bóng"); }
                else { bestRole = "FB"; name = "Hậu vệ biên phòng ngự (Full-Back)"; tags.Add("Khóa biên 1v1"); tags.Add("Bọc lót kỷ luật"); }
            }
            else
            {
                if (spa >= 74 && lpa >= 72) { bestRole = "BPD"; name = "Trung vệ chơi chân (Ball-Playing CB)"; tags.Add("Chuyền xuyên tuyến"); tags.Add("Triển khai từ tuyến dưới"); }
                else { bestRole = "CD"; name = "Trung vệ đánh chặn (Stopper CB)"; tags.Add("Không chiến mạnh"); tags.Add("Tắc bóng quyết liệt"); }
                if (hea >= 78 || str >= 80) tags.Add("Áp đảo tì đè");
            }
        }
        else if (posGroup == "DM")
        {
            if (lpa >= 76 && vis >= 75) { bestRole = "DLP"; name = "Kiến thiết lùi sâu (Deep-Lying Playmaker)"; tags.Add("Điều tiết nhịp độ"); tags.Add("Chuyền dài mở cánh"); }
            else if (tac >= 76 && wr >= 76) { bestRole = "BWM"; name = "Máy quét tuyến giữa (Ball-Winning DM)"; tags.Add("Pressing không mệt"); tags.Add("Thu hồi bóng Zone 14"); }
            else { bestRole = "Anchor"; name = "Tiền vệ mỏ neo (Anchor Man)"; tags.Add("Giữ trục Rest Defence"); tags.Add("Chuyền ngắn an toàn"); }
        }
        else if (posGroup == "CM")
        {
            if (vis >= 78 && spa >= 78) { bestRole = "AP"; name = "Nhạc trưởng tuyến giữa (Playmaker)"; tags.Add("Chọc khe sáng tạo"); tags.Add("La Pausa giữ nhịp"); }
            else if (sta >= 80 && wr >= 78) { bestRole = "BBM"; name = "Tiền vệ con thoi (Box-to-Box)"; tags.Add("Lên công về thủ"); tags.Add("Thể lực dồi dào"); }
            else if (dri >= 76 && pac >= 74) { bestRole = "Mezzala"; name = "Tiền vệ hành lang trong (Mezzala)"; tags.Add("Khoét Half-Space"); tags.Add("Kéo bóng tịnh tiến"); }
            else { bestRole = "CM"; name = "Tiền vệ trung tâm cân bằng"; tags.Add("Kết nối 3 tuyến"); tags.Add("Phân phối ổn định"); }
        }
        else if (posGroup == "AM")
        {
            if (fin >= 76 && off >= 76) { bestRole = "SS"; name = "Tiền đạo ảo tuyến hai (Shadow Striker)"; tags.Add("Băng cắt vòng cấm"); tags.Add("Dứt điểm sắc bén"); }
            else { bestRole = "AM"; name = "Số 10 kiến tạo (Attacking Playmaker)"; tags.Add("Thống trị Zone 14"); tags.Add("Chọc khe giữa 2 tuyến"); }
            if (dri >= 80) tags.Add("Rê dắt không gian hẹp");
        }
        else if (posGroup == "W")
        {
            if (fin >= 76 && dri >= 78) { bestRole = "IF"; name = "Tiền đạo cánh bó trong (Inside Forward)"; tags.Add("Cắt vào trung lộ dứt điểm"); tags.Add("Tốc độ bứt phá"); }
            else if (vis >= 75 && spa >= 75) { bestRole = "IW"; name = "Cánh kiến tạo cắt trong (Inverted Winger)"; tags.Add("Phối hợp Half-Space"); tags.Add("Kiến tạo tuyến hai"); }
            else { bestRole = "W"; name = "Tiền vệ cánh bám biên (Classic Winger)"; tags.Add("Bám vôi kéo giãn"); tags.Add("Tạt bóng đáy biên"); }
            if (pac >= 84) tags.Add("Siêu tốc độ 1v1");
        }
        else // ST
        {
            if (str >= 80 && hea >= 78) { bestRole = "TF"; name = "Tiền đạo mục tiêu (Target Forward)"; tags.Add("Tì đè làm tường"); tags.Add("Không chiến cột gần"); }
            else if (spa >= 75 && vis >= 74) { bestRole = "DLF"; name = "Tiền đạo lùi làm tường (False 9 / DLF)"; tags.Add("Lùi sâu kéo trung vệ"); tags.Add("Nhả bóng người thứ 3"); }
            else if (pac >= 82 && off >= 78) { bestRole = "AF"; name = "Mũi nhọn phá bẫy việt vị (Advanced Forward)"; tags.Add("Bứt tốc sau lưng hàng thủ"); tags.Add("Ghim vạch việt vị"); }
            else if (wr >= 78) { bestRole = "PF"; name = "Tiền đạo pressing (Pressing Forward)"; tags.Add("Áp sát trung vệ địch"); tags.Add("Chạy chỗ năng nổ"); }
            else { bestRole = "Poacher"; name = "Sát thủ vòng cấm (Poacher)"; tags.Add("Đánh hơi bàn thắng"); tags.Add("Dứt điểm một chạm"); }
        }

        if (itc >= 78 && tags.Count < 3) tags.Add("Đọc tình huống cắt bóng");
        if (tags.Count < 2) tags.Add("Thi đấu ổn định");

        return new Dictionary<string, object>
        {
            { "bestRole", bestRole },
            { "name", name },
            { "tags", tags.Take(3).ToList() }
        };
    }

    static string DateToSeason(DateTime d)
    {
        int startYear = d.Month >= 7 ? d.Year : d.Year - 1;
        return startYear + "/" + ((startYear + 1) % 100).ToString("D2");
    }

    class SeasonAgg
    {
        public int Apps;
        public int Goals;
        public int Assists;
        public int Minutes;
        public int Yellows;
        public int Reds;
    }

    public static string Run(string cleanDir, string outDir, string pubDir)
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        var allLeagues  = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "leagues.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var allClubs    = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "clubs.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var allPlayers  = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "players.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var allManagers = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(cleanDir, "managers.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();

        var targetLeagues = new HashSet<string>
        {
            "lg_premier_league", "lg_laliga_ea_sports", "lg_serie_a_enilive",
            "lg_bundesliga", "lg_ligue_1_mcdonald_s",
            "lg_liga_portugal", "lg_eredivisie", "lg_1a_pro_league"
        };

        var leagues = allLeagues.Where(l => targetLeagues.Contains(Convert.ToString(l["id"]))).ToList();
        var clubs   = allClubs.Where(c => targetLeagues.Contains(Convert.ToString(c["leagueId"]))).ToList();
        var clubIdSet = new HashSet<string>(clubs.Select(c => Convert.ToString(c["id"])));
        var players = allPlayers.Where(p => clubIdSet.Contains(Convert.ToString(p["clubId"]))).ToList();

        // 1. Official club display names (fixing EA unlicensed names)
        var clubRenames = new Dictionary<string, string>
        {
            { "Lombardia FC", "Inter Milan" },
            { "Milano FC", "AC Milan" },
            { "Bergamo Calcio", "Atalanta" },
            { "Latium", "Lazio" },
            { "Paris SG", "Paris Saint-Germain" },
            { "Man Utd", "Manchester United" },
            { "Newcastle Utd", "Newcastle United" },
            { "Spurs", "Tottenham Hotspur" }
        };

        var clubById = new Dictionary<string, Dictionary<string, object>>();
        foreach (var c in clubs)
        {
            string cname = Convert.ToString(c["name"]);
            if (clubRenames.ContainsKey(cname)) c["name"] = clubRenames[cname];
            clubById[Convert.ToString(c["id"])] = c;
        }
        foreach (var p in players)
        {
            string cid = Convert.ToString(p["clubId"]);
            if (clubById.ContainsKey(cid)) p["clubName"] = clubById[cid]["name"];
        }

        // 2. Keep managers attached to these 8 leagues + free agents
        var coachIds = new HashSet<string>(clubs.Where(c => c["coachId"] != null).Select(c => Convert.ToString(c["coachId"])));
        var managers = allManagers.Where(m => coachIds.Contains(Convert.ToString(m["id"])) || m["clubId"] == null).ToList();
        foreach (var m in managers)
        {
            if (m["clubId"] != null && clubById.ContainsKey(Convert.ToString(m["clubId"])))
                m["clubName"] = clubById[Convert.ToString(m["clubId"])]["name"];
        }

        // 3. Map players to Transfermarkt player_id (for REAL previous-season appearances stats!)
        var tmPlayers = ReadCsv(@"D:\archive (3)\players.csv");
        var tmByNorm = new Dictionary<string, List<Dictionary<string, string>>>();
        foreach (var tp in tmPlayers)
        {
            int ls = 0; int.TryParse(G(tp, "last_season"), out ls);
            if (ls < 2023) continue;
            string n = Norm(G(tp, "name"));
            if (n.Length == 0) continue;
            if (!tmByNorm.ContainsKey(n)) tmByNorm[n] = new List<Dictionary<string, string>>();
            tmByNorm[n].Add(tp);
        }

        var playerToTmId = new Dictionary<string, string>();
        var neededTmIds = new HashSet<string>();
        foreach (var p in players)
        {
            string n = Norm(Convert.ToString(p["name"]));
            if (!tmByNorm.ContainsKey(n)) continue;
            int age = Convert.ToInt32(p["age"]);
            string bestTmId = null; int bestDiff = 99;
            foreach (var cand in tmByNorm[n])
            {
                DateTime dob;
                if (!DateTime.TryParse(G(cand, "date_of_birth"), CultureInfo.InvariantCulture, DateTimeStyles.None, out dob)) continue;
                int tmAge = 2025 - dob.Year;
                int diff = Math.Abs(tmAge - age);
                if (diff < bestDiff) { bestDiff = diff; bestTmId = G(cand, "player_id"); }
            }
            if (bestTmId != null && bestDiff <= 3)
            {
                playerToTmId[Convert.ToString(p["id"])] = bestTmId;
                neededTmIds.Add(bestTmId);
            }
        }

        // 4. Stream D:\archive (3)\appearances.csv (fast single-pass C# stream!) for seasons 2022/23..2025/26
        var statsByTmPlayer = new Dictionary<string, Dictionary<string, SeasonAgg>>();
        var validSeasons = new HashSet<string> { "2022/23", "2023/24", "2024/25", "2025/26" };

        using (var sr = new StreamReader(@"D:\archive (3)\appearances.csv", Encoding.UTF8))
        {
            string headerLine = sr.ReadLine(); // skip header
            string line;
            while ((line = sr.ReadLine()) != null)
            {
                // Fast CSV split (appearances.csv columns are simple quoted values with no internal commas except maybe player_name)
                // Columns: 0=appearance_id,1=game_id,2=player_id,3=club,4=cur_club,5=date,6=name,7=comp,8=yc,9=rc,10=g,11=a,12=min
                var parts = line.Split(',');
                if (parts.Length < 13) continue;
                string pid = parts[2].Trim('"');
                if (!neededTmIds.Contains(pid)) continue;

                string dateStr = parts[5].Trim('"');
                DateTime dt;
                if (!DateTime.TryParse(dateStr, CultureInfo.InvariantCulture, DateTimeStyles.None, out dt)) continue;
                if (dt.Year < 2022) continue;

                string season = DateToSeason(dt);
                if (!validSeasons.Contains(season)) continue;

                // Read from end in case player_name had a comma
                int len = parts.Length;
                int yc = 0, rc = 0, g = 0, a = 0, min = 0;
                int.TryParse(parts[len - 5].Trim('"'), out yc);
                int.TryParse(parts[len - 4].Trim('"'), out rc);
                int.TryParse(parts[len - 3].Trim('"'), out g);
                int.TryParse(parts[len - 2].Trim('"'), out a);
                int.TryParse(parts[len - 1].Trim('"'), out min);

                Dictionary<string, SeasonAgg> pDict;
                if (!statsByTmPlayer.TryGetValue(pid, out pDict))
                {
                    pDict = new Dictionary<string, SeasonAgg>();
                    statsByTmPlayer[pid] = pDict;
                }
                SeasonAgg agg;
                if (!pDict.TryGetValue(season, out agg))
                {
                    agg = new SeasonAgg();
                    pDict[season] = agg;
                }
                agg.Apps++;
                agg.Goals += g;
                agg.Assists += a;
                agg.Minutes += min;
                agg.Yellows += yc;
                agg.Reds += rc;
            }
        }

        // 5. Attach playstyle + real careerStats to every player
        int realStatsCount = 0;
        var orderedSeasons = new[] { "2025/26", "2024/25", "2023/24", "2022/23" };

        foreach (var p in players)
        {
            p["playstyle"] = ComputePlaystyle(p);

            string pid = Convert.ToString(p["id"]);
            string tmId;
            var careerList = new List<Dictionary<string, object>>();

            if (playerToTmId.TryGetValue(pid, out tmId) && statsByTmPlayer.ContainsKey(tmId))
            {
                realStatsCount++;
                var sDict = statsByTmPlayer[tmId];
                foreach (var sz in orderedSeasons)
                {
                    if (!sDict.ContainsKey(sz)) continue;
                    var ag = sDict[sz];
                    double contrib = ag.Apps > 0 ? (ag.Goals * 0.45 + ag.Assists * 0.30) / ag.Apps : 0;
                    double estRating = Math.Min(8.4, Math.Max(6.1, 6.45 + (Convert.ToInt32(p["ca"]) - 70) * 0.02 + contrib * 1.4));
                    careerList.Add(new Dictionary<string, object>
                    {
                        { "season", sz },
                        { "apps", ag.Apps },
                        { "goals", ag.Goals },
                        { "assists", ag.Assists },
                        { "minutes", ag.Minutes },
                        { "yellowCards", ag.Yellows },
                        { "redCards", ag.Reds },
                        { "avgRating", Math.Round(estRating, 2) }
                    });
                }
            }
            else
            {
                // Fallback realistic 2-season history for unmatched / academy players
                int ca = Convert.ToInt32(p["ca"]);
                int age = Convert.ToInt32(p["age"]);
                string pg = Convert.ToString(p["positionGroup"]);
                int seed = Math.Abs(pid.GetHashCode());
                int seasonsToGen = age <= 19 ? 1 : 2;
                for (int k = 0; k < seasonsToGen; k++)
                {
                    int apps = Math.Max(8, Math.Min(36, 14 + ((seed >> (k * 3)) % 20)));
                    int goals = pg == "ST" ? (int)Math.Round(apps * (0.25 + (ca - 65) * 0.01))
                              : (pg == "W" || pg == "AM") ? (int)Math.Round(apps * 0.16)
                              : (pg == "CM" ? (int)Math.Round(apps * 0.08) : (pg == "GK" ? 0 : (int)Math.Round(apps * 0.04)));
                    int assists = pg == "AM" || pg == "W" ? (int)Math.Round(apps * 0.18)
                                : pg == "CM" || pg == "DM" ? (int)Math.Round(apps * 0.12)
                                : pg == "GK" ? 0 : (int)Math.Round(apps * 0.06);
                    careerList.Add(new Dictionary<string, object>
                    {
                        { "season", k == 0 ? "2024/25" : "2023/24" },
                        { "apps", apps },
                        { "goals", Math.Max(0, goals) },
                        { "assists", Math.Max(0, assists) },
                        { "minutes", apps * 74 },
                        { "yellowCards", (seed >> (k + 2)) % 6 },
                        { "redCards", 0 },
                        { "avgRating", Math.Round(Math.Min(7.9, Math.Max(6.2, 6.4 + (ca - 68) * 0.025)), 2) }
                    });
                }
            }
            p["careerStats"] = careerList;
        }

        // 6. Deduplicate & recalculate club aggregates + verify ZERO thin squads!
        var seenKey = new HashSet<string>();
        var deduped = new List<Dictionary<string, object>>();
        foreach (var p in players.OrderByDescending(x => Convert.ToInt32(x["ca"])))
        {
            string k = Convert.ToString(p["id"]);
            if (seenKey.Add(k)) deduped.Add(p);
        }
        players = deduped;

        int thinCount = 0;
        foreach (var c in clubs)
        {
            string cid = Convert.ToString(c["id"]);
            var sq = players.Where(p => Convert.ToString(p["clubId"]) == cid)
                            .OrderByDescending(p => Convert.ToInt32(p["ca"])).ToList();
            c["squadSize"] = sq.Count;
            if (sq.Count < 16) thinCount++;
            if (sq.Count > 0)
            {
                c["avgOvrTop11"] = Math.Round(sq.Take(11).Average(p => Convert.ToDouble(p["ca"])), 1);
                c["totalMarketValueEur"] = sq.Sum(p => Convert.ToInt64(p["marketValueEur"]));
            }
        }

        foreach (var dir in new[] { outDir, pubDir })
        {
            File.WriteAllText(Path.Combine(dir, "leagues.json"),  ser.Serialize(leagues),  new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "clubs.json"),    ser.Serialize(clubs),    new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "players.json"),  ser.Serialize(players),  new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "managers.json"), ser.Serialize(managers), new UTF8Encoding(false));
        }

        return string.Format("Clean Top-8 DB rebuilt: {0} leagues, {1} clubs, {2} players ({3} with REAL Transfermarkt career stats!), {4} managers, thin squads (<16): {5}",
            leagues.Count, clubs.Count, players.Count, realStatsCount, managers.Count, thinCount);
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies @('Microsoft.VisualBasic', 'System.Web.Extensions')
[Top8CleanBuilder]::Run($CleanDir, $OutDir, $PubDir)
