$ErrorActionPreference = 'Stop'

$Top8Dir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top8'
$PubDir  = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'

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

public class SquadAudit
{
    static string Norm(string s)
    {
        if (string.IsNullOrWhiteSpace(s)) return "";
        s = s.Replace("ø", "o").Replace("Ø", "O").Replace("ł", "l").Replace("ß", "ss")
             .Replace("æ", "ae").Replace("đ", "d").Replace("ı", "i");
        var d = s.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder();
        foreach (var ch in d)
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.ToLowerInvariant(ch));
        var c = Regex.Replace(sb.ToString(), @"[^a-z0-9\s]", " ");
        return Regex.Replace(c, @"\s+", " ").Trim();
    }

    static readonly HashSet<string> Strip = new HashSet<string> {
        "fc","cf","afc","sc","ac","as","ss","ssc","sk","fk","bk","sv","vfb","vfl","tsg","fsv","bsc",
        "ogc","osc","rc","rcd","ud","cd","sd","ca","acf","spa","s","p","a","srl","ev","gmbh","kgaa",
        "co","ag","sad","nv","bv","football","club","calcio","futebol","fussball","de","del","la","le",
        "1","04","05","1846","1899","1907","1909","1913","kv","krc","rsc","kaa","royal","sporting","sl"
    };

    static HashSet<string> Tokens(string name)
    {
        return new HashSet<string>(Norm(name).Split(' ').Where(t => t.Length >= 3 && !Strip.Contains(t)));
    }

    static List<Dictionary<string, string>> ReadCsv(string path)
    {
        var rows = new List<Dictionary<string, string>>();
        using (var p = new TextFieldParser(path, Encoding.UTF8))
        {
            p.TextFieldType = FieldType.Delimited; p.SetDelimiters(","); p.HasFieldsEnclosedInQuotes = true;
            var h = p.ReadFields();
            while (!p.EndOfData)
            {
                string[] f; try { f = p.ReadFields(); } catch { continue; }
                if (f == null) continue;
                var r = new Dictionary<string, string>();
                for (int i = 0; i < h.Length && i < f.Length; i++) r[h[i]] = f[i];
                rows.Add(r);
            }
        }
        return rows;
    }

    static string G(Dictionary<string, string> r, string k) { string v; return r.TryGetValue(k, out v) ? v : ""; }

    public static string Run(string top8Dir, string pubDir, string todayStr, string[] manualNames)
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var players = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(top8Dir, "players.json"), Encoding.UTF8)))
            .Cast<Dictionary<string, object>>().ToList();
        var clubs = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(top8Dir, "clubs.json"), Encoding.UTF8)))
            .Cast<Dictionary<string, object>>().ToList();
        var today = DateTime.Parse(todayStr, CultureInfo.InvariantCulture);
        var manual = new HashSet<string>(manualNames.Select(Norm));

        var leagueByComp = new Dictionary<string, string> {
            {"GB1","lg_premier_league"},{"ES1","lg_laliga_ea_sports"},{"IT1","lg_serie_a_enilive"},
            {"L1","lg_bundesliga"},{"FR1","lg_ligue_1_mcdonald_s"},{"PO1","lg_liga_portugal"},
            {"NL1","lg_eredivisie"},{"BE1","lg_1a_pro_league"}
        };

        // ---- Map Transfermarkt club_id -> our club ----
        var tmClubs = ReadCsv(@"D:\archive (3)\clubs.csv");
        var tmClubInfo = new Dictionary<string, Dictionary<string, string>>();
        foreach (var c in tmClubs) tmClubInfo[G(c, "club_id")] = c;

        var ourByStadium = new Dictionary<string, Dictionary<string, object>>();
        foreach (var c in clubs)
        {
            var st = Norm(Convert.ToString(c["stadiumName"]));
            if (st.Length > 0 && !st.EndsWith(" arena") ) ourByStadium[st] = c;
        }

        var tmToOur = new Dictionary<string, Dictionary<string, object>>();
        foreach (var c in tmClubs)
        {
            var comp = G(c, "domestic_competition_id");
            if (!leagueByComp.ContainsKey(comp)) continue;
            Dictionary<string, object> best = null;
            var st = Norm(G(c, "stadium_name"));
            if (st.Length > 0 && ourByStadium.ContainsKey(st)) best = ourByStadium[st];
            if (best == null)
            {
                var tt = Tokens(G(c, "name"));
                int bestScore = 0;
                foreach (var oc in clubs.Where(x => Convert.ToString(x["leagueId"]) == leagueByComp[comp]))
                {
                    var ot = Tokens(Convert.ToString(oc["name"]));
                    int sc = ot.Count(t => tt.Contains(t) || tt.Any(x => x.StartsWith(t) || t.StartsWith(x)));
                    if (sc > bestScore) { bestScore = sc; best = oc; }
                }
                if (bestScore == 0) best = null;
            }
            if (best != null) tmToOur[G(c, "club_id")] = best;
        }

        // ---- Transfermarkt players & latest transfers ----
        var tmPlayers = ReadCsv(@"D:\archive (3)\players.csv")
            .Where(p => { int s; int.TryParse(G(p, "last_season"), out s); return s >= 2024; }).ToList();
        var tmByName = new Dictionary<string, List<Dictionary<string, string>>>();
        foreach (var p in tmPlayers)
        {
            var n = Norm(G(p, "name"));
            if (!tmByName.ContainsKey(n)) tmByName[n] = new List<Dictionary<string, string>>();
            tmByName[n].Add(p);
        }

        var latestTransfer = new Dictionary<string, Tuple<DateTime, string, string>>();
        foreach (var t in ReadCsv(@"D:\archive (3)\transfers.csv"))
        {
            DateTime d;
            if (!DateTime.TryParse(G(t, "transfer_date"), CultureInfo.InvariantCulture, DateTimeStyles.None, out d)) continue;
            if (d > today) continue;
            var pid = G(t, "player_id");
            Tuple<DateTime, string, string> cur;
            if (!latestTransfer.TryGetValue(pid, out cur) || d >= cur.Item1)
                latestTransfer[pid] = Tuple.Create(d, G(t, "to_club_id"), G(t, "to_club_name"));
        }

        var clubById = clubs.ToDictionary(c => Convert.ToString(c["id"]), c => c);
        int matched = 0, moved = 0, removed = 0, valueUpdated = 0;
        var moves = new List<string>(); var removals = new List<string>();
        var toRemove = new HashSet<Dictionary<string, object>>();
        DateTime maxTransfer = DateTime.MinValue;
        foreach (var lt in latestTransfer.Values) if (lt.Item1 > maxTransfer) maxTransfer = lt.Item1;

        foreach (var p in players)
        {
            var name = Convert.ToString(p["name"]);
            var n = Norm(name);
            if (manual.Contains(n)) continue;
            if (!tmByName.ContainsKey(n)) continue;
            int age = Convert.ToInt32(p["age"]);
            var curClubId = Convert.ToString(p["clubId"]);

            Dictionary<string, string> tm = null; int bestDiff = 99;
            foreach (var cand in tmByName[n])
            {
                DateTime dob;
                if (!DateTime.TryParse(G(cand, "date_of_birth"), CultureInfo.InvariantCulture, DateTimeStyles.None, out dob)) continue;
                int tmAge = today.Year - dob.Year - (today.DayOfYear < dob.DayOfYear ? 1 : 0);
                int diff = Math.Abs(tmAge - age);
                if (diff < bestDiff) { bestDiff = diff; tm = cand; }
            }
            if (tm == null || bestDiff > 2) continue;
            matched++;

            var tmPid = G(tm, "player_id");
            string tmClubId = G(tm, "current_club_id");
            string tmClubName = G(tm, "current_club_name");
            DateTime moveDate = DateTime.MinValue;
            Tuple<DateTime, string, string> lt;
            if (latestTransfer.TryGetValue(tmPid, out lt) && lt.Item1 >= new DateTime(2025, 6, 1))
            {
                tmClubId = lt.Item2; tmClubName = lt.Item3; moveDate = lt.Item1;
            }

            // Market value & contract refresh
            double mv;
            if (double.TryParse(G(tm, "market_value_in_eur"), NumberStyles.Any, CultureInfo.InvariantCulture, out mv) && mv > 0)
            { p["marketValueEur"] = (long)mv; valueUpdated++; }
            var mY = Regex.Match(G(tm, "contract_expiration_date"), @"(20\d{2})");
            if (mY.Success) p["contractUntilYear"] = int.Parse(mY.Groups[1].Value);

            var tl = (tmClubName ?? "").ToLowerInvariant();
            if (tl.Contains("retired") || tl.Contains("career break"))
            {
                toRemove.Add(p); removed++; removals.Add(name + " (giai nghe)"); continue;
            }

            Dictionary<string, object> dest;
            if (tmToOur.TryGetValue(tmClubId, out dest))
            {
                var destId = Convert.ToString(dest["id"]);
                if (destId != curClubId)
                {
                    var from = Convert.ToString(p["clubName"]);
                    p["clubId"] = destId; p["clubName"] = dest["name"]; p["leagueId"] = dest["leagueId"];
                    moved++; moves.Add(name + ": " + from + " -> " + Convert.ToString(dest["name"]));
                }
            }
            else
            {
                Dictionary<string, string> info;
                bool outOfScope = tmClubInfo.TryGetValue(tmClubId, out info)
                    ? !leagueByComp.ContainsKey(G(info, "domestic_competition_id"))
                    : (tmClubId.Length > 0 && moveDate != DateTime.MinValue);
                if (outOfScope && moveDate >= new DateTime(2025, 7, 1) && !tl.Contains("without club"))
                {
                    toRemove.Add(p); removed++;
                    removals.Add(name + " -> " + tmClubName + " (roi 8 giai)");
                }
            }
        }

        players = players.Where(p => !toRemove.Contains(p)).ToList();

        // ---- Duplicate check (same name + age) keep highest CA ----
        var dupGroups = players.GroupBy(p => Norm(Convert.ToString(p["name"])) + "|" + Convert.ToString(p["age"]))
                               .Where(g => g.Count() > 1).ToList();
        int dupRemoved = 0;
        foreach (var g in dupGroups)
        {
            var keep = g.OrderByDescending(p => Convert.ToInt32(p["ca"])).First();
            foreach (var p in g) if (p != keep) { players.Remove(p); dupRemoved++; }
        }

        // ---- Recalculate club aggregates ----
        var thin = new List<string>();
        foreach (var c in clubs)
        {
            var id = Convert.ToString(c["id"]);
            var sq = players.Where(p => Convert.ToString(p["clubId"]) == id)
                            .OrderByDescending(p => Convert.ToInt32(p["ca"])).ToList();
            c["squadSize"] = sq.Count;
            if (sq.Count > 0)
            {
                c["avgOvrTop11"] = Math.Round(sq.Take(11).Average(p => Convert.ToDouble(p["ca"])), 1);
                c["totalMarketValueEur"] = sq.Sum(p => Convert.ToInt64(p["marketValueEur"]));
            }
            if (sq.Count < 18) thin.Add(Convert.ToString(c["name"]) + " (" + sq.Count + ")");
        }

        foreach (var dir in new[] { top8Dir, pubDir })
        {
            File.WriteAllText(Path.Combine(dir, "players.json"), ser.Serialize(players), new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "clubs.json"), ser.Serialize(clubs), new UTF8Encoding(false));
        }

        var report = new Dictionary<string, object> {
            {"tmLatestTransferDate", maxTransfer.ToString("yyyy-MM-dd")},
            {"tmClubsMapped", tmToOur.Count},
            {"playersMatched", matched},
            {"playersMoved", moved},
            {"playersRemoved", removed},
            {"duplicatesRemoved", dupRemoved},
            {"marketValuesRefreshed", valueUpdated},
            {"playersTotal", players.Count},
            {"thinSquads", thin},
            {"moves", moves},
            {"removals", removals}
        };
        File.WriteAllText(Path.Combine(top8Dir, "audit_report.json"), ser.Serialize(report), new UTF8Encoding(false));

        return string.Format("TM data up to {0} | matched {1} | moved {2} | removed {3} | dup {4} | total {5} | thin squads: {6}",
            maxTransfer.ToString("yyyy-MM-dd"), matched, moved, removed, dupRemoved, players.Count, string.Join(", ", thin));
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies @('Microsoft.VisualBasic', 'System.Web.Extensions')

$manual = @('Enzo Fernández','Elliot Anderson','Iliman Ndiaye','Morgan Rogers','Bradley Barcola','Sandro Tonali',
  'Mateus Fernandes','Bruno Guimarães','Ezri Konsa','Piero Hincapié','Nicolas Jackson','Leon Goretzka','Yan Diomande',
  'Marc Cucurella','Anthony Gordon','Rodri','Gabriel Jesus','Ferran Torres','Morten Hjulmand','Kang In Lee','Lee Kang In',
  'Cristian Romero','Rasmus Højlund','Nick Woltemade','Nathaniel Brown','Ismael Saibari')

[SquadAudit]::Run($Top8Dir, $PubDir, '2026-12-27', $manual)
