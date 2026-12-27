export type SoundtrackEdition = 'playlist_1' | 'playlist_2';

export interface SoundtrackItem {
  id: string;
  title: string;
  artist: string;
  edition: SoundtrackEdition;
  genre: 'Indie Rock' | 'Electro-Pop' | 'Afrobeats' | 'Hip-Hop' | 'K-Pop' | 'R&B / Soul' | 'Anthem';
  bpm: number;
  scale: 'major' | 'minor';
  youtubeId: string;
}

export const SOUNDTRACK_LIST: SoundtrackItem[] = [
  // ===================== Playlist 1 (28 tracks) =====================
  { id: 'p1_01', title: 'Dracula (JENNIE Remix)', artist: 'Tame Impala & JENNIE', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 118, scale: 'minor', youtubeId: 'xnP7qKxwzjg' },
  { id: 'p1_02', title: 'Your Favorite Toy', artist: 'Foo Fighters', edition: 'playlist_1', genre: 'Indie Rock', bpm: 132, scale: 'major', youtubeId: 'Lgy4a0tXz7M' },
  { id: 'p1_03', title: 'Dopamine', artist: 'Robyn', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'vitil9qMN6A' },
  { id: 'p1_04', title: 'Showbiz', artist: 'Hayley Williams', edition: 'playlist_1', genre: 'Indie Rock', bpm: 126, scale: 'major', youtubeId: 'dVcLIHLod_o' },
  { id: 'p1_05', title: 'Walk Walk Walk', artist: 'Good Neighbours', edition: 'playlist_1', genre: 'Indie Rock', bpm: 122, scale: 'major', youtubeId: 'U8A9wfSgmhw' },
  { id: 'p1_06', title: 'Carnaval De Paris', artist: 'Paul Spencer, Stephen Spencer & Scott Rosser', edition: 'playlist_1', genre: 'Anthem', bpm: 128, scale: 'major', youtubeId: '_NEM7EnH-1E' },
  { id: 'p1_07', title: 'Go West (Olé, jetzt kommt der BvB)', artist: 'Pur Harmony', edition: 'playlist_1', genre: 'Anthem', bpm: 126, scale: 'major', youtubeId: 'LNBjMRvOB5M' },
  { id: 'p1_08', title: 'JUMP', artist: 'Mura Masa', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 130, scale: 'minor', youtubeId: 'PgepkSk8tmI' },
  { id: 'p1_09', title: 'Lalala', artist: 'Young Jonn & Rema', edition: 'playlist_1', genre: 'Afrobeats', bpm: 114, scale: 'major', youtubeId: 'SyLoIrE8JAs' },
  { id: 'p1_10', title: 'Many People', artist: 'Adekunle Gold', edition: 'playlist_1', genre: 'Afrobeats', bpm: 112, scale: 'major', youtubeId: 'IjtDozgr7mo' },
  { id: 'p1_11', title: '404 (New Era)', artist: 'KiiiKiii', edition: 'playlist_1', genre: 'K-Pop', bpm: 125, scale: 'minor', youtubeId: '3_l-UI4prVY' },
  { id: 'p1_12', title: 'Palaces', artist: 'Louis Tomlinson', edition: 'playlist_1', genre: 'Indie Rock', bpm: 120, scale: 'major', youtubeId: 'SxJjwTrbxu0' },
  { id: 'p1_13', title: '2SIDED', artist: 'Arlo Parks', edition: 'playlist_1', genre: 'R&B / Soul', bpm: 108, scale: 'minor', youtubeId: 'BGxBY7atiY8' },
  { id: 'p1_14', title: 'Peaches', artist: 'Young Franco & Charlotte Plank', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 128, scale: 'major', youtubeId: 'VaarZIwAIj4' },
  { id: 'p1_15', title: 'JOY (This One)', artist: 'Joy Anonymous, Ezra Collective & Stush', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'QCuM9mIJg1o' },
  { id: 'p1_16', title: 'Easy To Love', artist: 'Jordan Rakei & Tom McFarland', edition: 'playlist_1', genre: 'R&B / Soul', bpm: 110, scale: 'major', youtubeId: 'il2uD8POOaI' },
  { id: 'p1_17', title: '23:42', artist: 'Rachel Chinouriri', edition: 'playlist_1', genre: 'Indie Rock', bpm: 118, scale: 'major', youtubeId: '0U1OXv1LVMY' },
  { id: 'p1_18', title: 'Lift You Up', artist: 'Danny Brown', edition: 'playlist_1', genre: 'Hip-Hop', bpm: 116, scale: 'minor', youtubeId: 'tCqMFvL6y0U' },
  { id: 'p1_19', title: 'ALL THAT I NEED', artist: 'Erick the Architect & Haile Supreme', edition: 'playlist_1', genre: 'Hip-Hop', bpm: 104, scale: 'minor', youtubeId: 'cuCnpNhkOXE' },
  { id: 'p1_20', title: 'Objection!', artist: 'Finn Wolfhard', edition: 'playlist_1', genre: 'Indie Rock', bpm: 128, scale: 'major', youtubeId: 'UDSwwl4TaSg' },
  { id: 'p1_21', title: 'LA FORMULA', artist: 'Alleh & Yorghaki', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 116, scale: 'minor', youtubeId: 'IMiJnrm4anE' },
  { id: 'p1_22', title: 'Volcans (Club Mix)', artist: 'Buhos, Albert Kick & Mon DJ', edition: 'playlist_1', genre: 'Anthem', bpm: 128, scale: 'major', youtubeId: 'uKQlPO3wY0E' },
  { id: 'p1_23', title: 'One Day Away', artist: 'Lola Amour feat. RIIKI REID', edition: 'playlist_1', genre: 'Indie Rock', bpm: 118, scale: 'major', youtubeId: 'VLzf5v-mFCs' },
  { id: 'p1_24', title: 'Never The Same', artist: 'The Cribs', edition: 'playlist_1', genre: 'Indie Rock', bpm: 130, scale: 'major', youtubeId: '3xIjUGJ1dW8' },
  { id: 'p1_25', title: 'Mt. Whateverest', artist: 'The F16s', edition: 'playlist_1', genre: 'Indie Rock', bpm: 122, scale: 'minor', youtubeId: 'ifjLHfXEdfk' },
  { id: 'p1_26', title: 'Fiesta', artist: 'CxM', edition: 'playlist_1', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'qeZEFYkAYKY' },
  { id: 'p1_27', title: 'Jibouli', artist: 'ASHI', edition: 'playlist_1', genre: 'Afrobeats', bpm: 114, scale: 'minor', youtubeId: 'oiY-NlAeQYc' },
  { id: 'p1_28', title: 'raincoat', artist: 'Luci Gang', edition: 'playlist_1', genre: 'Hip-Hop', bpm: 110, scale: 'minor', youtubeId: '8b95gME5nbg' },

  // ===================== Playlist 2 (25 tracks) =====================
  { id: 'p2_01', title: 'Real Love', artist: 'Childish Gambino', edition: 'playlist_2', genre: 'Electro-Pop', bpm: 116, scale: 'major', youtubeId: 'PrSr9DhLkMA' },
  { id: 'p2_02', title: 'People Watching', artist: 'Sam Fender', edition: 'playlist_2', genre: 'Indie Rock', bpm: 126, scale: 'major', youtubeId: 'DHzaHMmXB6Y' },
  { id: 'p2_03', title: 'Build It Up', artist: 'Franz Ferdinand', edition: 'playlist_2', genre: 'Indie Rock', bpm: 124, scale: 'minor', youtubeId: 'd0gQY32Su0c' },
  { id: 'p2_04', title: 'Make It All Right', artist: 'The Offspring', edition: 'playlist_2', genre: 'Indie Rock', bpm: 134, scale: 'major', youtubeId: 'M601cW8KAqY' },
  { id: 'p2_05', title: 'Walk', artist: 'NCT 127', edition: 'playlist_2', genre: 'K-Pop', bpm: 106, scale: 'minor', youtubeId: 'MA_B8RU9BsQ' },
  { id: 'p2_06', title: 'Boom Boom Bass', artist: 'RIIZE', edition: 'playlist_2', genre: 'K-Pop', bpm: 122, scale: 'major', youtubeId: '78lNnCitcBM' },
  { id: 'p2_07', title: 'Let It Talk to Me', artist: 'Sean Paul & INNA', edition: 'playlist_2', genre: 'Electro-Pop', bpm: 122, scale: 'minor', youtubeId: 'nkRyAVQdqAA' },
  { id: 'p2_08', title: 'Anytime, Always', artist: 'Wallows', edition: 'playlist_2', genre: 'Indie Rock', bpm: 120, scale: 'major', youtubeId: '4EVczw6lhYI' },
  { id: 'p2_09', title: 'We Made It', artist: 'Circa Waves', edition: 'playlist_2', genre: 'Indie Rock', bpm: 128, scale: 'major', youtubeId: 'YN5uk3jyJUo' },
  { id: 'p2_10', title: 'Feeling Alive', artist: 'Jayda G', edition: 'playlist_2', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'bm2W-4JhXG4' },
  { id: 'p2_11', title: 'Invincible', artist: 'Tom Misch', edition: 'playlist_2', genre: 'R&B / Soul', bpm: 108, scale: 'major', youtubeId: 'Y1rbjo036Ck' },
  { id: 'p2_12', title: 'Never Walk Alone', artist: 'ChopLife SoundSystem, Jessi Selm, Mr Eazi & Les Teriba', edition: 'playlist_2', genre: 'Afrobeats', bpm: 114, scale: 'major', youtubeId: '_7DMFNoj8zE' },
  { id: 'p2_13', title: 'Wash Away', artist: 'Balming Tiger', edition: 'playlist_2', genre: 'Hip-Hop', bpm: 112, scale: 'minor', youtubeId: 'b50JIZVRTM8' },
  { id: 'p2_14', title: 'Nightfall', artist: 'Serhat Durmus', edition: 'playlist_2', genre: 'Electro-Pop', bpm: 118, scale: 'minor', youtubeId: 'ZEuk6oJw70Q' },
  { id: 'p2_15', title: 'GREEN LIGHT', artist: 'NOISY', edition: 'playlist_2', genre: 'Indie Rock', bpm: 128, scale: 'minor', youtubeId: 'Ig8a4wLVe9k' },
  { id: 'p2_16', title: 'Wildflowers', artist: 'Nao', edition: 'playlist_2', genre: 'R&B / Soul', bpm: 106, scale: 'major', youtubeId: 'AfFt-fc9GjY' },
  { id: 'p2_17', title: 'Celebrate', artist: 'PONGO', edition: 'playlist_2', genre: 'Afrobeats', bpm: 120, scale: 'major', youtubeId: 'Y2aVE9MmlsI' },
  { id: 'p2_18', title: 'Energy', artist: 'Charlie Bereal ft. JMo and the Greats', edition: 'playlist_2', genre: 'R&B / Soul', bpm: 114, scale: 'major', youtubeId: 'XHdRcFul8i0' },
  { id: 'p2_19', title: 'I Wanna Dance', artist: 'Jordyn', edition: 'playlist_2', genre: 'Electro-Pop', bpm: 122, scale: 'major', youtubeId: 'umNXl-LiZuI' },
  { id: 'p2_20', title: 'No Bad Energy', artist: 'Miraa May', edition: 'playlist_2', genre: 'R&B / Soul', bpm: 108, scale: 'major', youtubeId: 'Tzyn5z8Tp84' },
  { id: 'p2_21', title: 'The Potato', artist: 'Oscar Jerome', edition: 'playlist_2', genre: 'R&B / Soul', bpm: 112, scale: 'minor', youtubeId: '9PwEcNf54hM' },
  { id: 'p2_22', title: 'Proud', artist: 'Prinz', edition: 'playlist_2', genre: 'Hip-Hop', bpm: 118, scale: 'minor', youtubeId: 'IkXWvqNgJM8' },
  { id: 'p2_23', title: 'Magic', artist: 'Richard Carter & The Imports', edition: 'playlist_2', genre: 'Indie Rock', bpm: 120, scale: 'major', youtubeId: '9Yjy0w60zT4' },
  { id: 'p2_24', title: 'Dey (Gaudi & Don Letts Remix)', artist: 'Seun Kuti & Egypt 80 ft. Damian Marley', edition: 'playlist_2', genre: 'Afrobeats', bpm: 110, scale: 'minor', youtubeId: 'Rxcpce_bDKM' },
  { id: 'p2_25', title: 'Colours', artist: 'Shelhiel', edition: 'playlist_2', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'SDWObVaJ1Jg' },
];

export function getYoutubeSearchUrl(track: SoundtrackItem): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${track.artist} ${track.title} official audio`
  )}`;
}
