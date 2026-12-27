$ErrorActionPreference = 'Stop'

$OutFull = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean'
$OutTop5 = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top5'

New-Item -ItemType Directory -Force -Path $OutFull | Out-Null
New-Item -ItemType Directory -Force -Path $OutTop5 | Out-Null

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

public class FootballEtl
{
    public static string NormalizeText(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return "";
        s = s.Replace("đ", "d").Replace("Đ", "D")
             .Replace("ø", "o").Replace("Ø", "O")
             .Replace("ł", "l").Replace("Ł", "L")
             .Replace("ß", "ss").Replace("æ", "ae").Replace("Æ", "AE")
             .Replace("œ", "oe").Replace("Œ", "OE");
        var formD = s.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var ch in formD)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.ToLowerInvariant(ch));
        }
        var cleaned = Regex.Replace(sb.ToString(), @"[^a-z0-9\s]", " ");
        return Regex.Replace(cleaned, @"\s+", " ").Trim();
    }

    public static string ShortNameKey(string normName)
    {
        var parts = normName.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 0) return "";
        if (parts.Length == 1) return parts[0];
        return parts[0][0] + " " + parts[parts.Length - 1];
    }

    private static readonly Dictionary<string, string> ClubAliases = new Dictionary<string, string>
    {
        { "man city", "manchester city" },
        { "man utd", "manchester united" },
        { "man united", "manchester united" },
        { "spurs", "tottenham hotspur" },
        { "tottenham", "tottenham hotspur" },
        { "wolves", "wolverhampton wanderers" },
        { "nottm forest", "nottingham forest" },
        { "nott m forest", "nottingham forest" },
        { "psg", "paris saint germain" },
        { "paris sg", "paris saint germain" },
        { "paris saint germain", "paris saint germain" },
        { "newcastle utd", "newcastle" },
        { "lombardia", "inter milan" },
        { "lombardia fc", "inter milan" },
        { "milano", "milan" },
        { "milano fc", "milan" },
        { "bergamo", "atalanta" },
        { "bergamo calcio", "atalanta" },
        { "latium", "lazio" },
        { "leverkusen", "bayer leverkusen" },
        { "frankfurt", "eintracht frankfurt" },
        { "m gladbach", "borussia monchengladbach" },
        { "borussia m gladbach", "borussia monchengladbach" },
        { "monchengladbach", "borussia monchengladbach" },
        { "heidenheim", "heidenheim 1846" },
        { "1 fc heidenheim 1846", "heidenheim 1846" },
        { "strasbourg", "rc strasbourg alsace" },
        { "strasbourg alsace", "rc strasbourg alsace" },
        { "havre", "le havre" },
        { "havre ac", "le havre" },
        { "celta", "celta de vigo" },
        { "celta vigo", "celta de vigo" },
        { "rcd espanyol", "espanyol barcelona" },
        { "espanyol", "espanyol barcelona" },
        { "d alaves", "deportivo alaves" },
        { "alaves", "deportivo alaves" },
        { "r oviedo", "real oviedo" },
        { "como", "como 1907" },
        { "genoa", "genoa cfc" },
        { "sassuolo", "us sassuolo" },
        { "parma", "parma calcio 1913" },
        { "lecce", "us lecce" },
        { "pisa", "pisa sporting" },
        { "cremonese", "us cremonese" },
        { "inter", "inter milan" },
        { "internazionale", "inter milan" },
        { "fc internazionale milano", "inter milan" },
        { "ac milan", "milan" },
        { "fc bayern munchen", "bayern munich" },
        { "bayern munchen", "bayern munich" },
        { "fc bayern munich", "bayern munich" },
        { "bayer 04 leverkusen", "bayer leverkusen" },
        { "borussia dortmund", "dortmund" },
        { "bvb", "dortmund" },
        { "atletico de madrid", "atletico madrid" },
        { "club atletico de madrid", "atletico madrid" },
        { "athletic club", "athletic bilbao" },
        { "fc barcelona", "barcelona" },
        { "real betis balompie", "real betis" },
        { "as monaco", "monaco" },
        { "lille osc", "lille" },
        { "losc lille", "lille" },
        { "stade rennais", "rennes" },
        { "ssc napoli", "napoli" },
        { "as roma", "roma" },
        { "roma", "roma" },
        { "ss lazio", "lazio" },
        { "societa sportiva lazio", "lazio" },
        { "olympique lyonnais", "lyon" },
        { "olympique lyon", "lyon" },
        { "ol", "lyon" },
        { "olympique de marseille", "marseille" },
        { "olympique marseille", "marseille" },
        { "om", "marseille" },
        { "juventus", "juventus" },
        { "atalanta bc", "atalanta" },
        { "acf fiorentina", "fiorentina" },
        { "west ham united", "west ham" },
        { "newcastle united", "newcastle" },
        { "brighton hove albion", "brighton" },
        { "brighton and hove albion", "brighton" },
        { "leicester city", "leicester" },
        { "leeds united", "leeds" },
        { "afc bournemouth", "bournemouth" },
        { "crystal palace", "crystal palace" },
        { "aston villa", "aston villa" },
        { "chelsea", "chelsea" },
        { "arsenal", "arsenal" },
        { "liverpool", "liverpool" },
        { "everton", "everton" },
        { "fulham", "fulham" },
        { "brentford", "brentford" },
        { "southampton", "southampton" },
        { "ipswich town", "ipswich" }
    };

    private static readonly HashSet<string> StripClubTokens = new HashSet<string>
    {
        "fc", "cf", "afc", "sc", "ac", "as", "ss", "ssc", "sk", "fk", "bk", "ik",
        "sv", "vfb", "vfl", "tsg", "fsv", "bsc", "ogc", "osc", "aj", "rc", "rcd",
        "ud", "cd", "sd", "ca", "bc", "acf", "spa", "s", "p", "a", "srl", "ev",
        "gmbh", "football", "club", "calcio", "balompie", "1", "04", "05", "1899", "1909"
    };

    public static string NormalizeClub(string raw)
    {
        var n = NormalizeText(raw);
        if (ClubAliases.ContainsKey(n)) return ClubAliases[n];
        var tokens = n.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)
                      .Where(t => !StripClubTokens.Contains(t)).ToArray();
        var stripped = string.Join(" ", tokens);
        if (ClubAliases.ContainsKey(stripped)) return ClubAliases[stripped];
        return string.IsNullOrEmpty(stripped) ? n : stripped;
    }

    public static List<Dictionary<string, string>> ReadCsv(string path)
    {
        var rows = new List<Dictionary<string, string>>();
        using (var parser = new TextFieldParser(path, Encoding.UTF8))
        {
            parser.TextFieldType = FieldType.Delimited;
            parser.SetDelimiters(",");
            parser.HasFieldsEnclosedInQuotes = true;
            if (parser.EndOfData) return rows;
            var headers = parser.ReadFields();
            while (!parser.EndOfData)
            {
                string[] fields;
                try { fields = parser.ReadFields(); }
                catch { continue; }
                if (fields == null) continue;
                var row = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < headers.Length && i < fields.Length; i++)
                {
                    row[headers[i].Trim()] = fields[i];
                }
                rows.Add(row);
            }
        }
        return rows;
    }

    public static int ParseInt(Dictionary<string, string> row, string key, int def = 0)
    {
        if (!row.ContainsKey(key)) return def;
        var v = row[key];
        if (string.IsNullOrWhiteSpace(v)) return def;
        double d;
        if (double.TryParse(v.Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out d))
            return (int)Math.Round(d);
        return def;
    }

    public static double ParseDouble(Dictionary<string, string> row, string key, double def = 0.0)
    {
        if (!row.ContainsKey(key)) return def;
        var v = row[key];
        if (string.IsNullOrWhiteSpace(v)) return def;
        double d;
        if (double.TryParse(v.Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out d))
            return d;
        return def;
    }

    public static int ParseHeightCm(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return 180;
        var m = Regex.Match(raw, @"(\d{3})\s*cm");
        if (m.Success) return int.Parse(m.Groups[1].Value);
        int val;
        if (int.TryParse(raw.Trim(), out val) && val > 140 && val < 220) return val;
        return 180;
    }

    public static int ParseWeightKg(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return 75;
        var m = Regex.Match(raw, @"(\d{2,3})\s*kg");
        if (m.Success) return int.Parse(m.Groups[1].Value);
        int val;
        if (int.TryParse(raw.Trim(), out val) && val > 45 && val < 120) return val;
        return 75;
    }

    public static List<string> ParsePyList(string raw)
    {
        var list = new List<string>();
        if (string.IsNullOrWhiteSpace(raw)) return list;
        var matches = Regex.Matches(raw, @"'([^']+)'");
        foreach (Match m in matches) list.Add(m.Groups[1].Value.Trim());
        return list;
    }

    public static string MapPositionGroup(string pos)
    {
        pos = (pos ?? "").Trim().ToUpperInvariant();
        if (pos == "GK") return "GK";
        if (pos == "CB" || pos == "LB" || pos == "RB" || pos == "LWB" || pos == "RWB") return "DEF";
        if (pos == "CDM") return "DM";
        if (pos == "CM") return "CM";
        if (pos == "CAM") return "AM";
        if (pos == "LW" || pos == "RW" || pos == "LM" || pos == "RM") return "W";
        return "ST";
    }

    public static string MapTraitSlug(string eaPlayStyle)
    {
        var clean = eaPlayStyle.Replace("+", "").Trim().ToLowerInvariant();
        return Regex.Replace(clean, @"[^a-z0-9]+", "_").Trim('_');
    }

    public static int EstimatePa(int ovr, int age, long marketValue, long highestValue)
    {
        int pa = ovr;
        if (age <= 18) pa = ovr + 14;
        else if (age <= 20) pa = ovr + 11;
        else if (age <= 22) pa = ovr + 7;
        else if (age <= 24) pa = ovr + 4;
        else if (age <= 26) pa = ovr + 2;
        else pa = ovr;

        if (age <= 22 && marketValue >= 20000000) pa += 4;
        else if (age <= 22 && marketValue >= 8000000) pa += 2;
        if (highestValue > marketValue * 1.5 && age <= 25) pa += 2;

        return Math.Max(ovr, Math.Min(96, pa));
    }

    public static long EstimateMarketValue(int ovr, int age, int pa)
    {
        double baseVal = 65000.0 * Math.Pow(1.135, Math.Max(0, ovr - 50));
        double ageMul = 1.0;
        if (age <= 21) ageMul = 1.25 + Math.Max(0, pa - ovr) * 0.025;
        else if (age <= 28) ageMul = 1.10;
        else if (age <= 31) ageMul = 0.72;
        else ageMul = 0.35;
        long val = (long)(Math.Round((baseVal * ageMul) / 50000.0) * 50000.0);
        return Math.Max(100000, val);
    }

    public static int EstimateWeeklyWage(int ovr, long marketValue, int age)
    {
        double fromVal = marketValue * 0.0022;
        double fromOvr = 1500.0 * Math.Pow(1.148, Math.Max(0, ovr - 55));
        // Veteran stars keep high wages even when market value declines
        double raw = (age >= 30) ? Math.Max(fromVal, fromOvr * 0.95) : ((fromVal * 0.50) + (fromOvr * 0.50));
        if (age <= 20) raw *= 0.60;
        int wage = (int)(Math.Round(raw / 500.0) * 500.0);
        return Math.Max(1000, Math.Min(480000, wage));
    }

    private static readonly Dictionary<string, string> KnownManagerStyles = new Dictionary<string, string>
    {
        { "pep guardiola", "tiki_taka" },
        { "diego simeone", "catenaccio" },
        { "jurgen klopp", "gegenpress" },
        { "carlo ancelotti", "control_possession" },
        { "mikel arteta", "control_possession" },
        { "luis enrique", "tiki_taka" },
        { "xabi alonso", "vertical_tiki_taka" },
        { "ruben amorim", "vertical_tiki_taka" },
        { "hansi flick", "gegenpress" },
        { "arne slot", "gegenpress" },
        { "simone inzaghi", "fluid_counter" },
        { "antonio conte", "fluid_counter" },
        { "jose mourinho", "direct_counter" },
        { "thomas tuchel", "control_possession" },
        { "unai emery", "vertical_tiki_taka" },
        { "gian piero gasperini", "gegenpress" },
        { "roberto de zerbi", "tiki_taka" },
        { "vincent kompany", "gegenpress" }
    };

    public static string InferTacticalStyle(string managerNormName, string formation, int seed)
    {
        if (!string.IsNullOrEmpty(managerNormName) && KnownManagerStyles.ContainsKey(managerNormName))
            return KnownManagerStyles[managerNormName];
        var f = (formation ?? "").ToLowerInvariant();
        if (f.Contains("4-3-3")) return (seed % 3 == 0) ? "tiki_taka" : ((seed % 3 == 1) ? "gegenpress" : "control_possession");
        if (f.Contains("4-2-3-1")) return (seed % 2 == 0) ? "gegenpress" : "vertical_tiki_taka";
        if (f.Contains("3-4-2-1") || f.Contains("3-4-3")) return "vertical_tiki_taka";
        if (f.Contains("5-4-1") || f.Contains("5-3-2")) return "direct_counter";
        if (f.Contains("4-4-2")) return (seed % 2 == 0) ? "wing_play" : "fluid_counter";
        if (f.Contains("3-5-2")) return "fluid_counter";
        var styles = new[] { "control_possession", "gegenpress", "fluid_counter", "wing_play", "vertical_tiki_taka", "direct_counter" };
        return styles[Math.Abs(seed) % styles.Length];
    }

    public static string NormalizeFormation(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return "4-2-3-1 DM AM Wide";
        var r = raw.Trim();
        if (r.StartsWith("4-3-3")) return "4-3-3 DM Wide";
        if (r.StartsWith("4-2-3-1")) return "4-2-3-1 DM AM Wide";
        if (r.StartsWith("3-4-2-1")) return "3-4-2-1 DM";
        if (r.StartsWith("3-4-3")) return "3-4-3 DM Wide";
        if (r.StartsWith("3-5-2")) return "3-5-2 DM";
        if (r.StartsWith("5-3-2")) return "5-3-2 DM WB";
        if (r.StartsWith("5-4-1")) return "5-4-1 WB";
        if (r.StartsWith("4-4-2")) return r.Contains("Diamond") ? "4-4-2 Diamond Narrow" : "4-4-2";
        if (r.StartsWith("4-1-4-1")) return "4-1-4-1 DM";
        return "4-2-3-1 DM AM Wide";
    }

    public static string Run(string outFull, string outTop5)
    {
        // 1. Load Transfermarkt clubs & competitions
        var tmComps = ReadCsv(@"D:\archive (3)\competitions.csv");
        var tmCompById = new Dictionary<string, Dictionary<string, string>>(StringComparer.OrdinalIgnoreCase);
        foreach (var c in tmComps)
        {
            if (c.ContainsKey("competition_id")) tmCompById[c["competition_id"]] = c;
        }

        var tmClubs = ReadCsv(@"D:\archive (3)\clubs.csv");
        var tmClubByNorm = new Dictionary<string, Dictionary<string, string>>();
        foreach (var c in tmClubs)
        {
            var norm = NormalizeClub(c.ContainsKey("name") ? c["name"] : "");
            if (string.IsNullOrEmpty(norm)) continue;
            int season = ParseInt(c, "last_season", 0);
            if (!tmClubByNorm.ContainsKey(norm) || season > ParseInt(tmClubByNorm[norm], "last_season", 0))
                tmClubByNorm[norm] = c;
        }

        // 2. Load Transfermarkt players (latest season per normalized name)
        var tmPlayers = ReadCsv(@"D:\archive (3)\players.csv");
        var tmByFullName = new Dictionary<string, Dictionary<string, string>>();
        var tmByShortName = new Dictionary<string, List<Dictionary<string, string>>>();
        foreach (var p in tmPlayers)
        {
            int lastSeason = ParseInt(p, "last_season", 0);
            if (lastSeason < 2022) continue;
            var norm = NormalizeText(p.ContainsKey("name") ? p["name"] : "");
            if (string.IsNullOrEmpty(norm)) continue;
            if (!tmByFullName.ContainsKey(norm) || lastSeason > ParseInt(tmByFullName[norm], "last_season", 0))
                tmByFullName[norm] = p;

            var sk = ShortNameKey(norm);
            if (!string.IsNullOrEmpty(sk))
            {
                if (!tmByShortName.ContainsKey(sk)) tmByShortName[sk] = new List<Dictionary<string, string>>();
                tmByShortName[sk].Add(p);
            }
        }

        // 3. Load eFootball set-piece / captain flags
        var efPlayers = ReadCsv(@"D:\archive (1)\player_data (1).csv");
        var efByShort = new Dictionary<string, Dictionary<string, string>>();
        foreach (var p in efPlayers)
        {
            var norm = NormalizeText(p.ContainsKey("player_name") ? p["player_name"] : "");
            var sk = ShortNameKey(norm);
            if (string.IsNullOrEmpty(sk)) continue;
            if (!efByShort.ContainsKey(sk)) efByShort[sk] = p;
        }

        // 4. Load Archive (4) coaches & trophies
        var coachRows = ReadCsv(@"D:\archive (4)\all_coaches.csv");
        var coachByNorm = new Dictionary<string, Dictionary<string, string>>();
        foreach (var c in coachRows)
        {
            var norm = NormalizeText(c.ContainsKey("name") ? c["name"] : "");
            if (!string.IsNullOrEmpty(norm)) coachByNorm[norm] = c;
        }

        var trophyRows = ReadCsv(@"D:\archive (4)\all_trophies.csv");
        var trophiesByNorm = new Dictionary<string, int[]>(); // [total, major, ucl]
        foreach (var t in trophyRows)
        {
            var norm = NormalizeText(t.ContainsKey("name") ? t["name"] : "");
            if (string.IsNullOrEmpty(norm)) continue;
            int total = 0, major = 0, ucl = 0;
            foreach (var kv in t)
            {
                if (kv.Key.Equals("name", StringComparison.OrdinalIgnoreCase) || kv.Key.Equals("NONE", StringComparison.OrdinalIgnoreCase))
                    continue;
                int cnt = 0;
                int.TryParse(kv.Value, out cnt);
                if (cnt <= 0) continue;
                total += cnt;
                var kl = kv.Key.ToLowerInvariant();
                if (kl.Contains("champions_league")) { ucl += cnt; major += cnt; }
                else if (kl.Contains("english_champion") || kl.Contains("spanish_champion") || kl.Contains("italian_champion")
                      || kl.Contains("german_champion") || kl.Contains("french_champion") || kl.Contains("europa_league"))
                {
                    major += cnt;
                }
            }
            trophiesByNorm[norm] = new[] { total, major, ucl };
        }

        // 5. Load EAFC26-Men Master Players
        var eaRows = ReadCsv(@"D:\archive (2)\EAFC26-Men.csv");
        var playersOut = new List<Dictionary<string, object>>();
        var clubMap = new Dictionary<string, Dictionary<string, object>>();
        var leagueMap = new Dictionary<string, Dictionary<string, object>>();
        var clubOvrSums = new Dictionary<string, List<int>>();
        var clubValSums = new Dictionary<string, long>();
        var clubWageSums = new Dictionary<string, long>();

        int tmMatched = 0;
        int efMatched = 0;
        int clubTmMatched = 0;
        var seenClubsForTm = new HashSet<string>();

        foreach (var r in eaRows)
        {
            string id = r.ContainsKey("ID") ? r["ID"].Trim() : Guid.NewGuid().ToString("N");
            string name = r.ContainsKey("Name") ? r["Name"].Trim() : "";
            if (string.IsNullOrEmpty(name)) continue;

            int ovr = ParseInt(r, "OVR", 65);
            int age = ParseInt(r, "Age", 24);
            string nation = r.ContainsKey("Nation") ? r["Nation"].Trim() : "Unknown";
            string leagueName = r.ContainsKey("League") ? r["League"].Trim() : "Other";
            string teamName = r.ContainsKey("Team") ? r["Team"].Trim() : "Free Agents";
            string pos = r.ContainsKey("Position") ? r["Position"].Trim() : "CM";
            string posGroup = MapPositionGroup(pos);
            var altPositions = ParsePyList(r.ContainsKey("Alternative positions") ? r["Alternative positions"] : "");

            string leagueId = "lg_" + Regex.Replace(NormalizeText(leagueName), @"\s+", "_");
            string clubId = "clb_" + Regex.Replace(NormalizeText(teamName + "_" + leagueName), @"\s+", "_");
            if (clubId.Length > 48) clubId = clubId.Substring(0, 48);

            // Match Transfermarkt player
            string normName = NormalizeText(name);
            string sk = ShortNameKey(normName);
            Dictionary<string, string> tmP = null;
            if (tmByFullName.ContainsKey(normName)) tmP = tmByFullName[normName];
            else if (tmByShortName.ContainsKey(sk))
            {
                string normTeam = NormalizeClub(teamName);
                tmP = tmByShortName[sk].FirstOrDefault(x => NormalizeClub(x.ContainsKey("current_club_name") ? x["current_club_name"] : "") == normTeam);
            }

            long marketValue = 0;
            long highestValue = 0;
            int contractUntil = 2027 + (Math.Abs(id.GetHashCode()) % 3);
            string agentName = null;
            int intlCaps = 0;

            if (tmP != null)
            {
                tmMatched++;
                marketValue = (long)ParseDouble(tmP, "market_value_in_eur", 0);
                highestValue = (long)ParseDouble(tmP, "highest_market_value_in_eur", 0);
                if (tmP.ContainsKey("contract_expiration_date") && !string.IsNullOrWhiteSpace(tmP["contract_expiration_date"]))
                {
                    var mYear = Regex.Match(tmP["contract_expiration_date"], @"(20\d{2})");
                    if (mYear.Success) contractUntil = int.Parse(mYear.Groups[1].Value);
                }
                if (tmP.ContainsKey("agent_name") && !string.IsNullOrWhiteSpace(tmP["agent_name"]))
                    agentName = tmP["agent_name"].Trim();
                intlCaps = ParseInt(tmP, "international_caps", 0);
            }

            int pa = EstimatePa(ovr, age, marketValue, highestValue);
            if (marketValue <= 0) marketValue = EstimateMarketValue(ovr, age, pa);
            int weeklyWage = EstimateWeeklyWage(ovr, marketValue, age);
            long releaseClause = (long)(Math.Round((marketValue * (age <= 23 ? 2.1 : 1.75)) / 50000.0) * 50000.0);

            // Match eFootball captain / set-piece flags
            bool isCaptain = false, penTaker = false, cornerL = false, cornerR = false, fkShort = false, fkLong = false;
            if (efByShort.ContainsKey(sk))
            {
                var ef = efByShort[sk];
                int efAge = ParseInt(ef, "age", 0);
                if (Math.Abs(efAge - age) <= 3)
                {
                    efMatched++;
                    isCaptain = (ef.ContainsKey("team_captain") && ef["team_captain"].Equals("True", StringComparison.OrdinalIgnoreCase));
                    penTaker = (ef.ContainsKey("team_penalty_taker") && ef["team_penalty_taker"].Equals("True", StringComparison.OrdinalIgnoreCase));
                    cornerL = (ef.ContainsKey("team_left_corner_taker") && ef["team_left_corner_taker"].Equals("True", StringComparison.OrdinalIgnoreCase));
                    cornerR = (ef.ContainsKey("team_right_corner_taker") && ef["team_right_corner_taker"].Equals("True", StringComparison.OrdinalIgnoreCase));
                    fkShort = (ef.ContainsKey("team_short_fk_taker") && ef["team_short_fk_taker"].Equals("True", StringComparison.OrdinalIgnoreCase));
                    fkLong = (ef.ContainsKey("team_long_fk_taker") && ef["team_long_fk_taker"].Equals("True", StringComparison.OrdinalIgnoreCase));
                }
            }

            // Attributes
            int acc = ParseInt(r, "Acceleration", 60);
            int spr = ParseInt(r, "Sprint Speed", 60);
            int attPos = ParseInt(r, "Positioning", 55);
            int fin = ParseInt(r, "Finishing", 55);
            int shp = ParseInt(r, "Shot Power", 60);
            int lsh = ParseInt(r, "Long Shots", 55);
            int vol = ParseInt(r, "Volleys", 55);
            int pen = ParseInt(r, "Penalties", 55);
            int vis = ParseInt(r, "Vision", 60);
            int cro = ParseInt(r, "Crossing", 55);
            int fka = ParseInt(r, "Free Kick Accuracy", 50);
            int spa = ParseInt(r, "Short Passing", 65);
            int lpa = ParseInt(r, "Long Passing", 60);
            int cur = ParseInt(r, "Curve", 55);
            int dri = ParseInt(r, "Dribbling", 60);
            int agi = ParseInt(r, "Agility", 62);
            int bal = ParseInt(r, "Balance", 62);
            int rea = ParseInt(r, "Reactions", 65);
            int bct = ParseInt(r, "Ball Control", 64);
            int com = ParseInt(r, "Composure", 62);
            int itc = ParseInt(r, "Interceptions", 50);
            int hea = ParseInt(r, "Heading Accuracy", 55);
            int defAw = ParseInt(r, "Def Awareness", 50);
            int stT = ParseInt(r, "Standing Tackle", 50);
            int slT = ParseInt(r, "Sliding Tackle", 48);
            int jmp = ParseInt(r, "Jumping", 62);
            int sta = ParseInt(r, "Stamina", 65);
            int str = ParseInt(r, "Strength", 64);
            int agg = ParseInt(r, "Aggression", 60);

            int gkDiv = ParseInt(r, "GK Diving", posGroup == "GK" ? ovr : 12);
            int gkHan = ParseInt(r, "GK Handling", posGroup == "GK" ? ovr - 2 : 12);
            int gkKic = ParseInt(r, "GK Kicking", posGroup == "GK" ? ovr - 4 : 12);
            int gkPos = ParseInt(r, "GK Positioning", posGroup == "GK" ? ovr - 1 : 12);
            int gkRef = ParseInt(r, "GK Reflexes", posGroup == "GK" ? ovr + 1 : 12);

            // Derived FM mental stats for Match Engine
            int workRate = Math.Min(99, (int)Math.Round(sta * 0.5 + agg * 0.25 + rea * 0.25));
            int teamwork = Math.Min(99, (int)Math.Round(spa * 0.4 + vis * 0.3 + com * 0.3));
            int concentration = Math.Min(99, (int)Math.Round(rea * 0.45 + com * 0.35 + defAw * 0.2));
            int leadership = Math.Min(99, (int)Math.Round((isCaptain ? 82 : 52) + Math.Max(0, age - 22) * 1.4 + (ovr - 65) * 0.4));

            // Hidden FM Attributes (1-20 scale, deterministic per player ID + correlated with real stats)
            int hSeed = Math.Abs((id + "_" + name).GetHashCode());
            Func<int, int, int, int> hStat = (baseVal, shift, spread) =>
                Math.Max(3, Math.Min(20, baseVal + (((hSeed >> shift) % (spread * 2 + 1)) - spread)));

            int matchAttitude = hStat((int)Math.Round(8 + (com + workRate) / 22.0), 1, 3);
            int trainingAttitude = hStat((int)Math.Round(8 + (sta + rea) / 22.0 + (isCaptain ? 2 : 0)), 4, 3);
            int dressingRoomTemp = hStat((int)Math.Round(13 - (agg - 55) / 14.0 + (isCaptain ? 2 : 0)), 7, 3);
            int tacticalObedience = hStat((int)Math.Round(7 + (teamwork + defAw) / 20.0), 10, 3);
            int injuryProneness = hStat((int)Math.Round(10 + Math.Max(0, age - 26) * 0.5 - (sta - 70) / 15.0), 13, 4);
            int loyalty = hStat((int)Math.Round(10 + (isCaptain ? 3 : 0) + Math.Max(0, age - 24) * 0.3), 16, 4);

            // Generate realistic past injury history for older or injury-prone players
            var injuryHistory = new List<Dictionary<string, object>>();
            var injuryTypes = new[]
            {
                new object[] { "Căng cơ gân kheo (Hamstring)", 3 },
                new object[] { "Lật cổ chân (Ankle Sprain)", 2 },
                new object[] { "Căng cơ đùi (Thigh Strain)", 3 },
                new object[] { "Chấn thương bắp chân (Calf)", 2 },
                new object[] { "Rách cơ háng (Groin Strain)", 4 },
                new object[] { "Chấn thương dây chằng gối (Knee Ligament)", 12 }
            };
            int pastInjCount = (injuryProneness >= 15 ? 3 : (injuryProneness >= 12 ? 2 : (age >= 28 && (hSeed % 3 == 0) ? 1 : 0)));
            if (age <= 19) pastInjCount = Math.Min(1, pastInjCount);
            for (int k = 0; k < pastInjCount; k++)
            {
                int idx = Math.Abs((hSeed >> (k * 3 + 2)) % injuryTypes.Length);
                if (idx == 5 && injuryProneness < 14) idx = 0; // ACL/Knee Ligament only for high-prone players
                int injSeason = Math.Max(2018, 2025 - k - (Math.Abs(hSeed >> (k + 5)) % 2));
                injuryHistory.Add(new Dictionary<string, object>
                {
                    { "season", injSeason },
                    { "type", injuryTypes[idx][0] },
                    { "weeksOut", injuryTypes[idx][1] }
                });
            }

            var rawTraits = ParsePyList(r.ContainsKey("play style") ? r["play style"] : "");
            var traits = rawTraits.Select(MapTraitSlug).Distinct().ToList();

            string hierarchyTier = isCaptain ? "team_leader" : (ovr >= 82 && age >= 25 ? "highly_influential" : (ovr >= 74 ? "influential" : "other"));

            var playerObj = new Dictionary<string, object>
            {
                { "id", "pl_" + id },
                { "name", name },
                { "age", age },
                { "nation", nation },
                { "clubId", clubId },
                { "clubName", teamName },
                { "leagueId", leagueId },
                { "position", pos },
                { "positionGroup", posGroup },
                { "secondaryPositions", altPositions },
                { "preferredFoot", (r.ContainsKey("Preferred foot") ? r["Preferred foot"].Trim().ToLowerInvariant() : "right") },
                { "weakFoot", ParseInt(r, "Weak foot", 3) },
                { "skillMoves", ParseInt(r, "Skill moves", 3) },
                { "heightCm", ParseHeightCm(r.ContainsKey("Height") ? r["Height"] : "") },
                { "weightKg", ParseWeightKg(r.ContainsKey("Weight") ? r["Weight"] : "") },
                { "ca", ovr },
                { "pa", pa },
                { "attributes", new Dictionary<string, object> {
                    { "technical", new Dictionary<string, int> {
                        { "finishing", fin }, { "shotPower", shp }, { "longShots", lsh }, { "volleys", vol },
                        { "penalties", pen }, { "crossing", cro }, { "freeKick", fka }, { "shortPassing", spa },
                        { "longPassing", lpa }, { "curve", cur }, { "dribbling", dri }, { "firstTouch", bct },
                        { "heading", hea }, { "standingTackle", stT }, { "slidingTackle", slT }
                    }},
                    { "mental", new Dictionary<string, int> {
                        { "offTheBall", attPos }, { "vision", vis }, { "reactions", rea }, { "composure", com },
                        { "interceptions", itc }, { "positioning", defAw }, { "aggression", agg },
                        { "workRate", workRate }, { "teamwork", teamwork }, { "concentration", concentration }, { "leadership", leadership }
                    }},
                    { "physical", new Dictionary<string, int> {
                        { "acceleration", acc }, { "pace", spr }, { "agility", agi }, { "balance", bal },
                        { "jumpingReach", jmp }, { "stamina", sta }, { "strength", str }
                    }},
                    { "goalkeeping", new Dictionary<string, int> {
                        { "diving", gkDiv }, { "handling", gkHan }, { "kicking", gkKic },
                        { "positioning", gkPos }, { "reflexes", gkRef }
                    }}
                }},
                { "traits", traits },
                { "setPieceRoles", new Dictionary<string, bool> {
                    { "isCaptain", isCaptain }, { "penaltyTaker", penTaker },
                    { "cornerLeft", cornerL }, { "cornerRight", cornerR },
                    { "fkShort", fkShort }, { "fkLong", fkLong }
                }},
                { "marketValueEur", marketValue },
                { "weeklyWageEur", weeklyWage },
                { "releaseClauseEur", releaseClause },
                { "contractUntilYear", contractUntil },
                { "agentName", agentName },
                { "internationalCaps", intlCaps },
                { "hierarchyTier", hierarchyTier },
                { "hiddenAttributes", new Dictionary<string, int> {
                    { "matchAttitude", matchAttitude },
                    { "trainingAttitude", trainingAttitude },
                    { "dressingRoomTemperament", dressingRoomTemp },
                    { "tacticalObedience", tacticalObedience },
                    { "injuryProneness", injuryProneness },
                    { "loyalty", loyalty }
                }},
                { "injuryHistory", injuryHistory }
            };
            playersOut.Add(playerObj);

            // Track club & league aggregates
            if (!clubOvrSums.ContainsKey(clubId))
            {
                clubOvrSums[clubId] = new List<int>();
                clubValSums[clubId] = 0;
                clubWageSums[clubId] = 0;
            }
            clubOvrSums[clubId].Add(ovr);
            clubValSums[clubId] += marketValue;
            clubWageSums[clubId] += weeklyWage;

            if (!clubMap.ContainsKey(clubId))
            {
                string normClub = NormalizeClub(teamName);
                Dictionary<string, string> tmClub = tmClubByNorm.ContainsKey(normClub) ? tmClubByNorm[normClub] : null;
                string stadiumName = teamName + " Arena";
                int stadiumSeats = 22000;
                string coachName = null;
                string country = "International";

                if (tmClub != null)
                {
                    if (!seenClubsForTm.Contains(clubId)) { clubTmMatched++; seenClubsForTm.Add(clubId); }
                    if (tmClub.ContainsKey("stadium_name") && !string.IsNullOrWhiteSpace(tmClub["stadium_name"]))
                        stadiumName = tmClub["stadium_name"].Trim();
                    int seats = ParseInt(tmClub, "stadium_seats", 0);
                    if (seats > 1000) stadiumSeats = seats;
                    if (tmClub.ContainsKey("coach_name") && !string.IsNullOrWhiteSpace(tmClub["coach_name"]))
                        coachName = tmClub["coach_name"].Trim();
                    string compId = tmClub.ContainsKey("domestic_competition_id") ? tmClub["domestic_competition_id"] : "";
                    if (tmCompById.ContainsKey(compId) && tmCompById[compId].ContainsKey("country_name") && !string.IsNullOrWhiteSpace(tmCompById[compId]["country_name"]))
                        country = tmCompById[compId]["country_name"].Trim();
                }

                clubMap[clubId] = new Dictionary<string, object>
                {
                    { "id", clubId },
                    { "name", teamName },
                    { "leagueId", leagueId },
                    { "leagueName", leagueName },
                    { "country", country },
                    { "stadiumName", stadiumName },
                    { "stadiumSeats", stadiumSeats },
                    { "coachNameRaw", coachName }
                };
            }

            if (!leagueMap.ContainsKey(leagueId))
            {
                leagueMap[leagueId] = new Dictionary<string, object>
                {
                    { "id", leagueId },
                    { "name", leagueName },
                    { "clubIds", new HashSet<string>() }
                };
            }
            ((HashSet<string>)leagueMap[leagueId]["clubIds"]).Add(clubId);
        }

        // 6. Finalize clubs & build managers database
        var managersOut = new List<Dictionary<string, object>>();
        var usedCoachNorms = new HashSet<string>();
        int mgrEnriched = 0;

        foreach (var kv in clubMap)
        {
            string clubId = kv.Key;
            var clb = kv.Value;
            var ovrs = clubOvrSums[clubId];
            ovrs.Sort((a, b) => b.CompareTo(a));
            double top11Avg = ovrs.Take(11).Average();
            long totalVal = clubValSums[clubId];
            long totalWeeklyWage = clubWageSums[clubId];

            int rep = Math.Max(30, Math.Min(98, (int)Math.Round((top11Avg - 45) * 1.6 + Math.Log10(Math.Max(1, totalVal / 1e6)) * 12)));
            long transferBudget = (long)(Math.Round((totalVal * 0.14) / 100000.0) * 100000.0);
            long wageBudgetWeekly = (long)(Math.Round((totalWeeklyWage * 1.15) / 5000.0) * 5000.0);
            long balance = (long)(transferBudget * 1.4);

            string coachName = clb["coachNameRaw"] as string;
            clb.Remove("coachNameRaw");

            string coachId = null;
            if (!string.IsNullOrWhiteSpace(coachName))
            {
                string cNorm = NormalizeText(coachName);
                coachId = "mgr_" + Regex.Replace(cNorm, @"\s+", "_");
                if (!usedCoachNorms.Contains(cNorm))
                {
                    usedCoachNorms.Add(cNorm);
                    managersOut.Add(BuildManagerObject(coachId, coachName, clubId, (string)clb["name"], rep, coachByNorm, trophiesByNorm, ref mgrEnriched));
                }
            }

            clb["reputation"] = rep;
            clb["squadSize"] = ovrs.Count;
            clb["avgOvrTop11"] = Math.Round(top11Avg, 1);
            clb["totalMarketValueEur"] = totalVal;
            clb["transferBudgetEur"] = Math.Max(500000, transferBudget);
            clb["wageBudgetWeeklyEur"] = Math.Max(25000, wageBudgetWeekly);
            clb["balanceEur"] = Math.Max(1000000, balance);
            clb["coachId"] = coachId;
        }

        // Add remaining famous coaches from archive (4) as Free Agents
        foreach (var cRow in coachRows)
        {
            string cName = cRow.ContainsKey("name") ? cRow["name"].Trim() : "";
            string cNorm = NormalizeText(cName);
            if (string.IsNullOrEmpty(cNorm) || usedCoachNorms.Contains(cNorm)) continue;
            usedCoachNorms.Add(cNorm);
            string coachId = "mgr_" + Regex.Replace(cNorm, @"\s+", "_");
            managersOut.Add(BuildManagerObject(coachId, cName, null, "Free Agent", 78, coachByNorm, trophiesByNorm, ref mgrEnriched));
        }

        // 7. Finalize leagues
        var leaguesOut = new List<Dictionary<string, object>>();
        foreach (var kv in leagueMap)
        {
            var lg = kv.Value;
            var cids = (HashSet<string>)lg["clubIds"];
            var lgClubs = cids.Select(cid => clubMap[cid]).ToList();
            double avgRep = lgClubs.Average(c => Convert.ToDouble(c["reputation"]));
            long prizePool = (long)(Math.Round((Math.Pow(avgRep / 10.0, 2.6) * 2500000.0) / 1000000.0) * 1000000.0);
            leaguesOut.Add(new Dictionary<string, object>
            {
                { "id", lg["id"] },
                { "name", lg["name"] },
                { "clubCount", cids.Count },
                { "reputation", (int)Math.Round(avgRep) },
                { "prizePoolEur", Math.Max(5000000, prizePool) }
            });
        }
        leaguesOut = leaguesOut.OrderByDescending(l => Convert.ToInt32(l["reputation"])).ToList();
        var clubsOut = clubMap.Values.OrderByDescending(c => Convert.ToInt64(c["totalMarketValueEur"])).ToList();

        // 8. Write Full Database
        WriteJson(Path.Combine(outFull, "leagues.json"), leaguesOut);
        WriteJson(Path.Combine(outFull, "clubs.json"), clubsOut);
        WriteJson(Path.Combine(outFull, "players.json"), playersOut);
        WriteJson(Path.Combine(outFull, "managers.json"), managersOut);

        // 9. Build Top 5 European Leagues Subset
        var top5Names = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Premier League", "LALIGA EA SPORTS", "Serie A Enilive", "Bundesliga", "Ligue 1 McDonald's"
        };
        var top5Leagues = leaguesOut.Where(l => top5Names.Contains((string)l["name"])).ToList();
        var top5LeagueIds = new HashSet<string>(top5Leagues.Select(l => (string)l["id"]));
        var top5Clubs = clubsOut.Where(c => top5LeagueIds.Contains((string)c["leagueId"])).ToList();
        var top5ClubIds = new HashSet<string>(top5Clubs.Select(c => (string)c["id"]));
        var top5Players = playersOut.Where(p => top5ClubIds.Contains((string)p["clubId"])).ToList();
        var top5CoachIds = new HashSet<string>(top5Clubs.Where(c => c["coachId"] != null).Select(c => (string)c["coachId"]));
        var top5Managers = managersOut.Where(m => top5CoachIds.Contains((string)m["id"]) || m["clubId"] == null).ToList();

        WriteJson(Path.Combine(outTop5, "leagues.json"), top5Leagues);
        WriteJson(Path.Combine(outTop5, "clubs.json"), top5Clubs);
        WriteJson(Path.Combine(outTop5, "players.json"), top5Players);
        WriteJson(Path.Combine(outTop5, "managers.json"), top5Managers);

        var summary = new Dictionary<string, object>
        {
            { "generatedAt", DateTime.UtcNow.ToString("o") },
            { "full", new Dictionary<string, object> {
                { "leagues", leaguesOut.Count },
                { "clubs", clubsOut.Count },
                { "players", playersOut.Count },
                { "managers", managersOut.Count },
                { "tmPlayersMatched", tmMatched },
                { "tmMatchRatePct", Math.Round(tmMatched * 100.0 / Math.Max(1, playersOut.Count), 1) },
                { "efootballMatched", efMatched },
                { "tmClubsMatched", clubTmMatched },
                { "managersEnrichedFromArchive4", mgrEnriched }
            }},
            { "top5", new Dictionary<string, object> {
                { "leagues", top5Leagues.Select(l => l["name"]).ToList() },
                { "clubs", top5Clubs.Count },
                { "players", top5Players.Count },
                { "managers", top5Managers.Count }
            }}
        };
        WriteJson(Path.Combine(outFull, "db_summary.json"), summary);
        WriteJson(Path.Combine(outTop5, "db_summary.json"), summary);

        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        return ser.Serialize(summary);
    }

    private static Dictionary<string, object> BuildManagerObject(
        string id, string name, string clubId, string clubName, int baseClubRep,
        Dictionary<string, Dictionary<string, string>> coachByNorm,
        Dictionary<string, int[]> trophiesByNorm,
        ref int enrichedCount)
    {
        string cNorm = NormalizeText(name);
        int age = 46;
        string nationality = "International";
        string badge = "cont_pro";
        double avgTerm = 2.1;
        string prefFormRaw = "4-2-3-1";
        int totalTrophies = 0, majorTrophies = 0, uclTitles = 0;

        if (coachByNorm.ContainsKey(cNorm))
        {
            enrichedCount++;
            var cr = coachByNorm[cNorm];
            int parsedAge = ParseInt(cr, "age", 42);
            // archive (4) is from ~2021-2022, adjust +4 years to 2025/26
            age = Math.Min(75, parsedAge + 4);
            if (cr.ContainsKey("citizenship") && !string.IsNullOrWhiteSpace(cr["citizenship"]))
                nationality = cr["citizenship"].Trim();
            if (cr.ContainsKey("preffered_formation") && !string.IsNullOrWhiteSpace(cr["preffered_formation"]))
                prefFormRaw = cr["preffered_formation"].Trim();
            if (cr.ContainsKey("avg_term_as_coach"))
            {
                var m = Regex.Match(cr["avg_term_as_coach"], @"(\d+(\.\d+)?)");
                if (m.Success) double.TryParse(m.Groups[1].Value, NumberStyles.Any, CultureInfo.InvariantCulture, out avgTerm);
            }
        }
        if (trophiesByNorm.ContainsKey(cNorm))
        {
            totalTrophies = trophiesByNorm[cNorm][0];
            majorTrophies = trophiesByNorm[cNorm][1];
            uclTitles = trophiesByNorm[cNorm][2];
        }

        int seed = Math.Abs(cNorm.GetHashCode());
        int rep = Math.Max(45, Math.Min(99, (int)Math.Round(baseClubRep * 0.85 + majorTrophies * 2.5 + uclTitles * 4.0 + Math.Min(10, totalTrophies * 0.6))));
        int attrBase = Math.Max(10, Math.Min(19, (int)Math.Round(9 + (rep - 45) * 0.16)));

        Func<int, int> jitter = (offset) => Math.Max(8, Math.Min(20, attrBase + (((seed >> offset) % 5) - 2)));
        string prefForm = NormalizeFormation(prefFormRaw);
        string style = InferTacticalStyle(cNorm, prefForm, seed);

        return new Dictionary<string, object>
        {
            { "id", id },
            { "name", name },
            { "clubId", clubId },
            { "clubName", clubName },
            { "age", age },
            { "nationality", nationality },
            { "coachingBadge", badge },
            { "avgTermYears", Math.Round(avgTerm, 2) },
            { "reputation", rep },
            { "totalTrophies", totalTrophies },
            { "majorTrophies", majorTrophies },
            { "uclTitles", uclTitles },
            { "coaching", new Dictionary<string, int> {
                { "attacking", jitter(1) }, { "defending", jitter(2) }, { "technical", jitter(3) },
                { "tactical", Math.Min(20, jitter(4) + 1) }, { "fitness", jitter(5) }, { "goalkeeping", jitter(6) },
                { "mental", jitter(7) }, { "workingWithYoungsters", jitter(8) }
            }},
            { "mental", new Dictionary<string, int> {
                { "tacticalKnowledge", Math.Min(20, jitter(9) + 1) }, { "manManagement", jitter(10) },
                { "motivating", jitter(11) }, { "discipline", jitter(12) }, { "adaptability", jitter(13) },
                { "judgingAbility", jitter(14) }, { "judgingPotential", jitter(15) }
            }},
            { "tacticalProfile", new Dictionary<string, object> {
                { "preferredStyle", style },
                { "preferredFormation", prefForm },
                { "secondFormation", prefForm == "4-3-3 DM Wide" ? "4-2-3-1 DM AM Wide" : "4-3-3 DM Wide" },
                { "coachingStyle", (seed % 3 == 0) ? "tactical" : ((seed % 3 == 1) ? "technical" : "man_management") },
                { "tendencies", new Dictionary<string, int> {
                    { "attackingBias", 8 + (seed % 11) },
                    { "pressingBias", 8 + ((seed >> 3) % 11) },
                    { "zonalVsManMarking", 10 + ((seed >> 5) % 9) },
                    { "earlySubHabit", 7 + ((seed >> 7) % 11) },
                    { "youthTrust", 8 + ((seed >> 9) % 11) },
                    { "setPieceFocus", 9 + ((seed >> 11) % 10) }
                }}
            }}
        };
    }

    private static void WriteJson(string path, object data)
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        File.WriteAllText(path, ser.Serialize(data), new UTF8Encoding(false));
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies @('Microsoft.VisualBasic', 'System.Web.Extensions')
$result = [FootballEtl]::Run($OutFull, $OutTop5)
Write-Output $result
