$ErrorActionPreference = 'Stop'

$PublicDir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\public\data'
$BackupDir = 'C:\Users\vinh7\.gemini\antigravity\scratch\football-manager-web\data\clean_top11_v4'
$EaCsv     = 'D:\archive (2)\EAFC26-Men.csv'
$TmPlayers = 'D:\archive (3)\players.csv'
$TmClubs   = 'D:\archive (3)\clubs.csv'
$FifaCsv   = 'D:\archive\data-1.csv'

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

public class EnrichMediaUrls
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

    static string StripClubNoise(string s)
    {
        var n = Norm(s);
        var tokens = n.Split(' ')
            .Where(t => t.Length > 0 && t != "fc" && t != "cf" && t != "sc" && t != "ac" && t != "as" && t != "rc" && t != "rcd" && t != "ud" && t != "sd" && t != "cd" && t != "ss" && t != "ssc" && t != "us" && t != "ogc" && t != "aj" && t != "stade" && t != "club" && t != "sporting" && t != "real" && t != "sv" && t != "vfl" && t != "vfb" && t != "tsg" && t != "fsv" && t != "rb" && t != "afc" && t != "fk" && t != "kv" && t != "krc" && t != "kaa" && t != "rsc" && t != "al")
            .ToArray();
        return string.Join(" ", tokens);
    }

    static List<Dictionary<string, string>> ReadCsv(string path)
    {
        var rows = new List<Dictionary<string, string>>();
        if (!File.Exists(path)) return rows;
        using (var parser = new TextFieldParser(path, Encoding.UTF8))
        {
            parser.TextFieldType = FieldType.Delimited;
            parser.SetDelimiters(",");
            parser.HasFieldsEnclosedInQuotes = true;
            if (parser.EndOfData) return rows;
            var headers = parser.ReadFields();
            if (headers == null) return rows;
            while (!parser.EndOfData)
            {
                string[] fields;
                try { fields = parser.ReadFields(); } catch { continue; }
                if (fields == null) continue;
                var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < headers.Length && i < fields.Length; i++)
                {
                    if (!string.IsNullOrEmpty(headers[i])) d[headers[i]] = fields[i];
                }
                rows.Add(d);
            }
        }
        return rows;
    }

    public static string Run(string publicDir, string backupDir, string eaCsv, string tmPlayersCsv, string tmClubsCsv, string fifaCsv)
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var clubs   = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(publicDir, "clubs.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();
        var players = ((object[])ser.DeserializeObject(File.ReadAllText(Path.Combine(publicDir, "players.json"), Encoding.UTF8))).Cast<Dictionary<string, object>>().ToList();

        // 1. Load EAFC26 card URLs by numeric ID & normalized name
        var eaCardById = new Dictionary<string, string>();
        var eaCardByName = new Dictionary<string, string>();
        foreach (var r in ReadCsv(eaCsv))
        {
            string id, name, card;
            r.TryGetValue("ID", out id);
            r.TryGetValue("Name", out name);
            r.TryGetValue("card", out card);
            if (!string.IsNullOrWhiteSpace(card) && card.StartsWith("http"))
            {
                if (!string.IsNullOrWhiteSpace(id)) eaCardById["pl_" + id.Trim()] = card.Trim();
                var nn = Norm(name);
                if (!string.IsNullOrEmpty(nn) && !eaCardByName.ContainsKey(nn)) eaCardByName[nn] = card.Trim();
            }
        }

        // 2. Load Transfermarkt player headshot URLs (prefer latest season!)
        var tmPhotoByName = new Dictionary<string, Tuple<int, string>>();
        foreach (var r in ReadCsv(tmPlayersCsv))
        {
            string name, url, lastSeason;
            r.TryGetValue("name", out name);
            r.TryGetValue("image_url", out url);
            r.TryGetValue("last_season", out lastSeason);
            if (string.IsNullOrWhiteSpace(url) || !url.StartsWith("http") || url.Contains("default.jpg")) continue;
            var nn = Norm(name);
            if (string.IsNullOrEmpty(nn)) continue;
            int yr = 0;
            int.TryParse(lastSeason, out yr);
            Tuple<int, string> prev;
            if (!tmPhotoByName.TryGetValue(nn, out prev) || yr >= prev.Item1)
            {
                tmPhotoByName[nn] = Tuple.Create(yr, url.Trim());
            }
        }

        // 3. Load FIFA fallback photos & club logos from archive/data-1.csv
        var fifaPhotoByName = new Dictionary<string, string>();
        var fifaLogoByClub = new Dictionary<string, string>();
        var fifaLogoByStripped = new Dictionary<string, string>();
        foreach (var r in ReadCsv(fifaCsv))
        {
            string name, club, photo, logo;
            r.TryGetValue("Name", out name);
            r.TryGetValue("Club", out club);
            r.TryGetValue("Photo", out photo);
            r.TryGetValue("Club Logo", out logo);
            if (!string.IsNullOrWhiteSpace(photo) && photo.StartsWith("http"))
            {
                var nn = Norm(name);
                if (!string.IsNullOrEmpty(nn) && !fifaPhotoByName.ContainsKey(nn)) fifaPhotoByName[nn] = photo.Trim();
            }
            if (!string.IsNullOrWhiteSpace(logo) && logo.StartsWith("http"))
            {
                var cn = Norm(club);
                var cs = StripClubNoise(club);
                if (!string.IsNullOrEmpty(cn) && !fifaLogoByClub.ContainsKey(cn)) fifaLogoByClub[cn] = logo.Trim();
                if (!string.IsNullOrEmpty(cs) && cs.Length >= 4 && !fifaLogoByStripped.ContainsKey(cs)) fifaLogoByStripped[cs] = logo.Trim();
            }
        }

        // 4. Load Transfermarkt club_id -> official crest URL https://tmssl.akamaized.net/images/wappen/head/{club_id}.png
        var tmClubLogoByNorm = new Dictionary<string, string>();
        var tmClubLogoByCode = new Dictionary<string, string>();
        var tmClubLogoByStripped = new Dictionary<string, string>();
        var tmClubList = new List<Tuple<string, string, string>>(); // normName, stripped, logoUrl
        foreach (var r in ReadCsv(tmClubsCsv))
        {
            string cid, cname, ccode;
            r.TryGetValue("club_id", out cid);
            r.TryGetValue("name", out cname);
            r.TryGetValue("club_code", out ccode);
            if (string.IsNullOrWhiteSpace(cid)) continue;
            string logoUrl = "https://tmssl.akamaized.net/images/wappen/head/" + cid.Trim() + ".png";
            var nn = Norm(cname);
            var cc = Norm(ccode);
            var cs = StripClubNoise(cname);
            if (!string.IsNullOrEmpty(nn) && !tmClubLogoByNorm.ContainsKey(nn)) tmClubLogoByNorm[nn] = logoUrl;
            if (!string.IsNullOrEmpty(cc) && !tmClubLogoByCode.ContainsKey(cc)) tmClubLogoByCode[cc] = logoUrl;
            if (!string.IsNullOrEmpty(cs) && cs.Length >= 4 && !tmClubLogoByStripped.ContainsKey(cs)) tmClubLogoByStripped[cs] = logoUrl;
            tmClubList.Add(Tuple.Create(nn, cs, logoUrl));
        }

        // Explicit well-known Transfermarkt club IDs for clubs whose EAFC/short names differ (incl. Saudi Big 4, MLS, top EU clubs!)
        var manualTmIds = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)
        {
            // Premier League
            {"Arsenal", 11}, {"Manchester City", 281}, {"Liverpool", 31}, {"Chelsea", 631},
            {"Manchester United", 985}, {"Manchester Utd", 985}, {"Tottenham Hotspur", 148}, {"Spurs", 148},
            {"Newcastle United", 762}, {"Newcastle Utd", 762}, {"Aston Villa", 405}, {"West Ham United", 379}, {"West Ham", 379},
            {"Brighton & Hove Albion", 1237}, {"Brighton", 1237}, {"Crystal Palace", 873}, {"Fulham", 931},
            {"Brentford", 1148}, {"Everton", 29}, {"Nottingham Forest", 703}, {"Nott'm Forest", 703},
            {"Wolverhampton Wanderers", 543}, {"Wolves", 543}, {"AFC Bournemouth", 989}, {"Bournemouth", 989},
            {"Leicester City", 1003}, {"Ipswich Town", 677}, {"Southampton", 180}, {"Leeds United", 399}, {"Burnley", 1132}, {"Sunderland", 289},
            // LaLiga
            {"Real Madrid", 418}, {"FC Barcelona", 131}, {"Barcelona", 131}, {"Atlético Madrid", 13}, {"Atlético de Madrid", 13},
            {"Athletic Club", 621}, {"Real Sociedad", 681}, {"Villarreal CF", 1050}, {"Real Betis", 150},
            {"Sevilla FC", 368}, {"Valencia CF", 1049}, {"Girona FC", 12321}, {"RC Celta", 940}, {"Celta Vigo", 940},
            {"CA Osasuna", 331}, {"RCD Mallorca", 237}, {"Getafe CF", 3709}, {"Rayo Vallecano", 367},
            {"Deportivo Alavés", 1108}, {"RCD Espanyol", 714}, {"UD Las Palmas", 472}, {"CD Leganés", 1244}, {"Real Valladolid", 366}, {"Levante UD", 3368}, {"Elche CF", 1531}, {"Real Oviedo", 2497},
            // Serie A
            {"Inter", 46}, {"Lombardia FC", 46}, {"Inter Milan", 46}, {"AC Milan", 5}, {"Milano FC", 5},
            {"Juventus", 506}, {"SSC Napoli", 6195}, {"Napoli", 6195}, {"Atalanta", 800}, {"Bergamo Calcio", 800},
            {"AS Roma", 12}, {"Roma", 12}, {"SS Lazio", 398}, {"Lazio", 398}, {"Latium", 398},
            {"Fiorentina", 430}, {"Bologna", 1025}, {"Torino", 416}, {"Udinese", 410}, {"Genoa", 252},
            {"Cagliari", 1390}, {"Hellas Verona", 276}, {"Parma", 130}, {"Como", 1047}, {"Lecce", 1005},
            {"Sassuolo", 6574}, {"Pisa", 4172}, {"Cremonese", 2239},
            // Bundesliga
            {"FC Bayern München", 27}, {"Bayern Munich", 27}, {"Bayer 04 Leverkusen", 15}, {"Borussia Dortmund", 16},
            {"RB Leipzig", 23826}, {"VfB Stuttgart", 79}, {"Eintracht Frankfurt", 24}, {"SC Freiburg", 60},
            {"VfL Wolfsburg", 82}, {"Borussia M'gladbach", 18}, {"Borussia Mönchengladbach", 18}, {"1. FSV Mainz 05", 39},
            {"SV Werder Bremen", 86}, {"TSG Hoffenheim", 533}, {"FC Augsburg", 167}, {"1. FC Union Berlin", 89},
            {"FC St. Pauli", 35}, {"1. FC Heidenheim 1846", 2036}, {"1. FC Köln", 3}, {"Hamburger SV", 41},
            // Ligue 1
            {"Paris SG", 583}, {"Paris Saint-Germain", 583}, {"OM", 244}, {"Olympique de Marseille", 244},
            {"AS Monaco", 162}, {"LOSC Lille", 1082}, {"OL", 1041}, {"Olympique Lyonnais", 1041},
            {"OGC Nice", 417}, {"RC Lens", 826}, {"Stade Rennais FC", 273}, {"RC Strasbourg", 667},
            {"Stade Brestois 29", 3911}, {"Toulouse FC", 415}, {"FC Nantes", 995}, {"AJ Auxerre", 290},
            {"Angers SCO", 1420}, {"Havre AC", 738}, {"FC Lorient", 1158}, {"Paris FC", 10004}, {"FC Metz", 347},
            // Portugal / Netherlands / Belgium
            {"SL Benfica", 294}, {"Sporting CP", 336}, {"FC Porto", 720}, {"SC Braga", 1075}, {"Vitória SC", 2420},
            {"PSV", 383}, {"Ajax", 610}, {"Feyenoord", 234}, {"AZ", 1090}, {"FC Twente", 317}, {"FC Utrecht", 200},
            {"Club Brugge", 2282}, {"RSC Anderlecht", 58}, {"KRC Genk", 1184}, {"Union SG", 3948}, {"KAA Gent", 157}, {"Royal Antwerp FC", 1096}, {"Standard Liège", 3057},
            // ROSHN Saudi League
            {"Al Hilal", 1114}, {"Al Nassr", 18544}, {"Al Ittihad", 8023}, {"Al Ahli", 18487},
            {"Al Qadsiah", 15427}, {"Al Shabab", 9840}, {"Al Ettifaq", 7732}, {"Al Taawoun", 25941},
            {"Al Fateh", 27221}, {"Damac FC", 46061}, {"Al Fayha", 46060}, {"Al Khaleej", 31838},
            {"Al Riyadh", 27225}, {"Al Okhdood", 76060}, {"Al Kholood", 76059}, {"Al Orobah", 27222},
            {"Al Raed", 27224}, {"Al Wehda", 15430},
            // MLS
            {"Inter Miami CF", 69261}, {"LAFC", 51828}, {"LA Galaxy", 1061}, {"Columbus Crew", 813},
            {"FC Cincinnati", 51772}, {"Orlando City", 45604}, {"Seattle Sounders", 9636}, {"Atlanta United", 51663},
            {"New York City FC", 40058}, {"New York Red Bulls", 623}, {"Philadelphia Union", 25467},
            {"Charlotte FC", 78435}, {"Chicago Fire FC", 432}, {"D.C. United", 2440}, {"FC Dallas", 8816},
            {"Houston Dynamo", 9168}, {"Minnesota United", 56089}, {"Nashville SC", 63965},
            {"New England", 626}, {"Portland Timbers", 4291}, {"Real Salt Lake", 6643},
            {"San Jose Earthquakes", 218}, {"Sporting KC", 4284}, {"St. Louis CITY SC", 82686},
            {"Toronto FC", 11141}, {"Whitecaps FC", 6321}, {"CF Montréal", 4078}, {"Austin FC", 72309},
            {"Colorado Rapids", 1247}, {"San Diego FC", 112625},
            // Remaining short-name aliases for 100% 196/196 coverage
            {"M'gladbach", 18}, {"R. Union St.-G.", 3948}, {"N.E.C. Nijmegen", 467},
            {"D. Alavés", 1108}, {"STVV", 475}, {"Sp. Charleroi", 172}, {"OH Leuven", 2727},
            {"Red Bulls", 623}, {"SJ Earthquakes", 218}, {"Neom", 27223}, {"Al Najmah", 27227},
            // Trendyol Süper Lig (Turkey — 18 clubs)
            {"Galatasaray", 141}, {"Fenerbahçe", 36}, {"Beşiktaş", 114}, {"Trabzonspor", 449},
            {"Başakşehir", 6890}, {"Göztepe", 1467}, {"Samsunspor", 152}, {"Konyaspor", 2293},
            {"Çaykur Rizespor", 126}, {"Alanyaspor", 11282}, {"Kocaelispor", 120}, {"Gaziantep", 2832},
            {"Antalyaspor", 589}, {"Eyüpspor", 7160}, {"Kayserispor", 3205}, {"Kasımpaşa", 10484},
            {"Gençlerbirliği", 820}, {"Karagümrük SK", 6646}
        };

        // 5. Enrich Clubs with logoUrl & harmonious kit color
        var palette = new[] { "#0284c7", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2", "#be123c", "#4f46e5", "#0d9488", "#ea580c" };
        int clubLogosMatched = 0;
        foreach (var c in clubs)
        {
            string cname = Convert.ToString(c["name"]);
            string cn = Norm(cname);
            string cs = StripClubNoise(cname);
            string logo = null;

            int manualId;
            if (manualTmIds.TryGetValue(cname, out manualId))
            {
                logo = "https://tmssl.akamaized.net/images/wappen/head/" + manualId + ".png";
            }
            else if (tmClubLogoByNorm.TryGetValue(cn, out logo)) { }
            else if (tmClubLogoByCode.TryGetValue(cn, out logo)) { }
            else if (!string.IsNullOrEmpty(cs) && cs.Length >= 4 && tmClubLogoByStripped.TryGetValue(cs, out logo)) { }
            else if (fifaLogoByClub.TryGetValue(cn, out logo)) { }
            else if (!string.IsNullOrEmpty(cs) && cs.Length >= 4 && fifaLogoByStripped.TryGetValue(cs, out logo)) { }
            else
            {
                // Substring fallback on Transfermarkt club list (only unambiguous long names)
                if (cs.Length >= 5)
                {
                    var match = tmClubList.FirstOrDefault(x => x.Item1.Contains(cs) || (x.Item2.Length >= 5 && cn.Contains(x.Item2)));
                    if (match != null) logo = match.Item3;
                }
            }

            if (!string.IsNullOrEmpty(logo))
            {
                c["logoUrl"] = logo;
                clubLogosMatched++;
            }
            int hash = Math.Abs(cname.GetHashCode());
            c["primaryColor"] = palette[hash % palette.Length];
        }

        // 6. Enrich Players with photoUrl (Transfermarkt headshot -> FIFA headshot) & cardUrl (EAFC26 card)
        int photosMatched = 0;
        int cardsMatched = 0;
        foreach (var p in players)
        {
            string pid = Convert.ToString(p["id"]);
            string pname = Convert.ToString(p["name"]);
            string pn = Norm(pname);

            string cardUrl;
            if (eaCardById.TryGetValue(pid, out cardUrl) || eaCardByName.TryGetValue(pn, out cardUrl))
            {
                p["cardUrl"] = cardUrl;
                cardsMatched++;
            }

            Tuple<int, string> tmHit;
            string fifaHit;
            if (tmPhotoByName.TryGetValue(pn, out tmHit))
            {
                p["photoUrl"] = tmHit.Item2;
                photosMatched++;
            }
            else if (fifaPhotoByName.TryGetValue(pn, out fifaHit))
            {
                p["photoUrl"] = fifaHit;
                photosMatched++;
            }
        }

        foreach (var dir in new[] { publicDir, backupDir })
        {
            File.WriteAllText(Path.Combine(dir, "clubs.json"),   ser.Serialize(clubs),   new UTF8Encoding(false));
            File.WriteAllText(Path.Combine(dir, "players.json"), ser.Serialize(players), new UTF8Encoding(false));
        }

        return string.Format("Media enriched: {0}/{1} clubs with logoUrl, {2}/{3} players with headshot photoUrl, {4}/{3} players with FC26 cardUrl.",
            clubLogosMatched, clubs.Count, photosMatched, players.Count, cardsMatched);
    }
}
'@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies @('Microsoft.VisualBasic', 'System.Web.Extensions')
[EnrichMediaUrls]::Run($PublicDir, $BackupDir, $EaCsv, $TmPlayers, $TmClubs, $FifaCsv)
