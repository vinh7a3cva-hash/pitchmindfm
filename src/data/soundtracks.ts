export type SoundtrackEdition = 'eF26' | 'eF27';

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

export const YOUTUBE_PLAYLISTS: Record<
  SoundtrackEdition,
  { label: string; subtitle: string; playlistId: string; embedUrl: string; openUrl: string }
> = {
  eF27: {
    label: 'eFootball 2027 Full Soundtrack',
    subtitle: '28 bài trọn vẹn • Tự động chuyển bài',
    playlistId: 'PLoRRqymaurxdrmmoI29lsR0d_E1ONgaO3',
    embedUrl:
      'https://www.youtube-nocookie.com/embed/videoseries?list=PLoRRqymaurxdrmmoI29lsR0d_E1ONgaO3&rel=0',
    openUrl: 'https://www.youtube.com/playlist?list=PLoRRqymaurxdrmmoI29lsR0d_E1ONgaO3',
  },
  eF26: {
    label: 'eFootball 2026 Full Soundtrack',
    subtitle: '25 bài trọn vẹn • Tự động chuyển bài',
    playlistId: 'PLHyOaRryP0rZxdgxOTxC-2JzABzQZiQKL',
    embedUrl:
      'https://www.youtube-nocookie.com/embed/videoseries?list=PLHyOaRryP0rZxdgxOTxC-2JzABzQZiQKL&rel=0',
    openUrl: 'https://www.youtube.com/playlist?list=PLHyOaRryP0rZxdgxOTxC-2JzABzQZiQKL',
  },
};

export const SPOTIFY_PLAYLISTS: Record<
  SoundtrackEdition,
  { label: string; subtitle: string; playlistId: string; embedUrl: string; openUrl: string }
> = {
  eF27: {
    label: 'eFootball 2027 Soundtrack',
    subtitle: '28 ca khúc chính thức mùa giải 2026/27',
    playlistId: '6vZOW6rYQrCwujNCo3tsv5',
    embedUrl: 'https://open.spotify.com/embed/playlist/6vZOW6rYQrCwujNCo3tsv5?utm_source=generator&theme=0',
    openUrl: 'https://open.spotify.com/playlist/6vZOW6rYQrCwujNCo3tsv5',
  },
  eF26: {
    label: 'eFootball 2026 Soundtrack',
    subtitle: '25 ca khúc chính thức mùa giải 2025/26',
    playlistId: '07ljmAIEe15mSXHIU4zNm0',
    embedUrl: 'https://open.spotify.com/embed/playlist/07ljmAIEe15mSXHIU4zNm0?utm_source=generator&theme=0',
    openUrl: 'https://open.spotify.com/playlist/07ljmAIEe15mSXHIU4zNm0',
  },
};

export const SOUNDTRACK_LIST: SoundtrackItem[] = [
  // ===================== eFootball 2027 (28 tracks) =====================
  { id: 'ef27_01', title: 'Dracula (JENNIE Remix)', artist: 'Tame Impala & JENNIE', edition: 'eF27', genre: 'Electro-Pop', bpm: 118, scale: 'minor', youtubeId: 'xnP7qKxwzjg' },
  { id: 'ef27_02', title: 'Your Favorite Toy', artist: 'Foo Fighters', edition: 'eF27', genre: 'Indie Rock', bpm: 132, scale: 'major', youtubeId: 'Lgy4a0tXz7M' },
  { id: 'ef27_03', title: 'Dopamine', artist: 'Robyn', edition: 'eF27', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'vitil9qMN6A' },
  { id: 'ef27_04', title: 'Showbiz', artist: 'Hayley Williams', edition: 'eF27', genre: 'Indie Rock', bpm: 126, scale: 'major', youtubeId: 'dVcLIHLod_o' },
  { id: 'ef27_05', title: 'Walk Walk Walk', artist: 'Good Neighbours', edition: 'eF27', genre: 'Indie Rock', bpm: 122, scale: 'major', youtubeId: 'U8A9wfSgmhw' },
  { id: 'ef27_06', title: 'Carnaval De Paris', artist: 'Paul Spencer, Stephen Spencer & Scott Rosser', edition: 'eF27', genre: 'Anthem', bpm: 128, scale: 'major', youtubeId: '_NEM7EnH-1E' },
  { id: 'ef27_07', title: 'Go West (Olé, jetzt kommt der BvB)', artist: 'Pur Harmony', edition: 'eF27', genre: 'Anthem', bpm: 126, scale: 'major', youtubeId: 'LNBjMRvOB5M' },
  { id: 'ef27_08', title: 'JUMP', artist: 'Mura Masa', edition: 'eF27', genre: 'Electro-Pop', bpm: 130, scale: 'minor', youtubeId: 'PgepkSk8tmI' },
  { id: 'ef27_09', title: 'Lalala', artist: 'Young Jonn & Rema', edition: 'eF27', genre: 'Afrobeats', bpm: 114, scale: 'major', youtubeId: 'SyLoIrE8JAs' },
  { id: 'ef27_10', title: 'Many People', artist: 'Adekunle Gold', edition: 'eF27', genre: 'Afrobeats', bpm: 112, scale: 'major', youtubeId: 'IjtDozgr7mo' },
  { id: 'ef27_11', title: '404 (New Era)', artist: 'KiiiKiii', edition: 'eF27', genre: 'K-Pop', bpm: 125, scale: 'minor', youtubeId: '3_l-UI4prVY' },
  { id: 'ef27_12', title: 'Palaces', artist: 'Louis Tomlinson', edition: 'eF27', genre: 'Indie Rock', bpm: 120, scale: 'major', youtubeId: 'SxJjwTrbxu0' },
  { id: 'ef27_13', title: '2SIDED', artist: 'Arlo Parks', edition: 'eF27', genre: 'R&B / Soul', bpm: 108, scale: 'minor', youtubeId: 'BGxBY7atiY8' },
  { id: 'ef27_14', title: 'Peaches', artist: 'Young Franco & Charlotte Plank', edition: 'eF27', genre: 'Electro-Pop', bpm: 128, scale: 'major', youtubeId: 'VaarZIwAIj4' },
  { id: 'ef27_15', title: 'JOY (This One)', artist: 'Joy Anonymous, Ezra Collective & Stush', edition: 'eF27', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'QCuM9mIJg1o' },
  { id: 'ef27_16', title: 'Easy To Love', artist: 'Jordan Rakei & Tom McFarland', edition: 'eF27', genre: 'R&B / Soul', bpm: 110, scale: 'major', youtubeId: 'il2uD8POOaI' },
  { id: 'ef27_17', title: '23:42', artist: 'Rachel Chinouriri', edition: 'eF27', genre: 'Indie Rock', bpm: 118, scale: 'major', youtubeId: '0U1OXv1LVMY' },
  { id: 'ef27_18', title: 'Lift You Up', artist: 'Danny Brown', edition: 'eF27', genre: 'Hip-Hop', bpm: 116, scale: 'minor', youtubeId: 'tCqMFvL6y0U' },
  { id: 'ef27_19', title: 'ALL THAT I NEED', artist: 'Erick the Architect & Haile Supreme', edition: 'eF27', genre: 'Hip-Hop', bpm: 104, scale: 'minor', youtubeId: 'cuCnpNhkOXE' },
  { id: 'ef27_20', title: 'Objection!', artist: 'Finn Wolfhard', edition: 'eF27', genre: 'Indie Rock', bpm: 128, scale: 'major', youtubeId: 'UDSwwl4TaSg' },
  { id: 'ef27_21', title: 'LA FORMULA', artist: 'Alleh & Yorghaki', edition: 'eF27', genre: 'Electro-Pop', bpm: 116, scale: 'minor', youtubeId: 'IMiJnrm4anE' },
  { id: 'ef27_22', title: 'Volcans (Club Mix)', artist: 'Buhos, Albert Kick & Mon DJ', edition: 'eF27', genre: 'Anthem', bpm: 128, scale: 'major', youtubeId: 'uKQlPO3wY0E' },
  { id: 'ef27_23', title: 'One Day Away', artist: 'Lola Amour feat. RIIKI REID', edition: 'eF27', genre: 'Indie Rock', bpm: 118, scale: 'major', youtubeId: 'VLzf5v-mFCs' },
  { id: 'ef27_24', title: 'Never The Same', artist: 'The Cribs', edition: 'eF27', genre: 'Indie Rock', bpm: 130, scale: 'major', youtubeId: '3xIjUGJ1dW8' },
  { id: 'ef27_25', title: 'Mt. Whateverest', artist: 'The F16s', edition: 'eF27', genre: 'Indie Rock', bpm: 122, scale: 'minor', youtubeId: 'ifjLHfXEdfk' },
  { id: 'ef27_26', title: 'Fiesta', artist: 'CxM', edition: 'eF27', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'qeZEFYkAYKY' },
  { id: 'ef27_27', title: 'Jibouli', artist: 'ASHI', edition: 'eF27', genre: 'Afrobeats', bpm: 114, scale: 'minor', youtubeId: 'oiY-NlAeQYc' },
  { id: 'ef27_28', title: 'raincoat', artist: 'Luci Gang', edition: 'eF27', genre: 'Hip-Hop', bpm: 110, scale: 'minor', youtubeId: '8b95gME5nbg' },

  // ===================== eFootball 2026 (25 tracks) =====================
  { id: 'ef26_01', title: 'Real Love', artist: 'Childish Gambino', edition: 'eF26', genre: 'Electro-Pop', bpm: 116, scale: 'major', youtubeId: 'PrSr9DhLkMA' },
  { id: 'ef26_02', title: 'People Watching', artist: 'Sam Fender', edition: 'eF26', genre: 'Indie Rock', bpm: 126, scale: 'major', youtubeId: 'DHzaHMmXB6Y' },
  { id: 'ef26_03', title: 'Build It Up', artist: 'Franz Ferdinand', edition: 'eF26', genre: 'Indie Rock', bpm: 124, scale: 'minor', youtubeId: 'd0gQY32Su0c' },
  { id: 'ef26_04', title: 'Make It All Right', artist: 'The Offspring', edition: 'eF26', genre: 'Indie Rock', bpm: 134, scale: 'major', youtubeId: 'M601cW8KAqY' },
  { id: 'ef26_05', title: 'Walk', artist: 'NCT 127', edition: 'eF26', genre: 'K-Pop', bpm: 106, scale: 'minor', youtubeId: 'MA_B8RU9BsQ' },
  { id: 'ef26_06', title: 'Boom Boom Bass', artist: 'RIIZE', edition: 'eF26', genre: 'K-Pop', bpm: 122, scale: 'major', youtubeId: '78lNnCitcBM' },
  { id: 'ef26_07', title: 'Let It Talk to Me', artist: 'Sean Paul & INNA', edition: 'eF26', genre: 'Electro-Pop', bpm: 122, scale: 'minor', youtubeId: 'nkRyAVQdqAA' },
  { id: 'ef26_08', title: 'Anytime, Always', artist: 'Wallows', edition: 'eF26', genre: 'Indie Rock', bpm: 120, scale: 'major', youtubeId: '4EVczw6lhYI' },
  { id: 'ef26_09', title: 'We Made It', artist: 'Circa Waves', edition: 'eF26', genre: 'Indie Rock', bpm: 128, scale: 'major', youtubeId: 'YN5uk3jyJUo' },
  { id: 'ef26_10', title: 'Feeling Alive', artist: 'Jayda G', edition: 'eF26', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'bm2W-4JhXG4' },
  { id: 'ef26_11', title: 'Invincible', artist: 'Tom Misch', edition: 'eF26', genre: 'R&B / Soul', bpm: 108, scale: 'major', youtubeId: 'Y1rbjo036Ck' },
  { id: 'ef26_12', title: 'Never Walk Alone', artist: 'ChopLife SoundSystem, Jessi Selm, Mr Eazi & Les Teriba', edition: 'eF26', genre: 'Afrobeats', bpm: 114, scale: 'major', youtubeId: '_7DMFNoj8zE' },
  { id: 'ef26_13', title: 'Wash Away', artist: 'Balming Tiger', edition: 'eF26', genre: 'Hip-Hop', bpm: 112, scale: 'minor', youtubeId: 'b50JIZVRTM8' },
  { id: 'ef26_14', title: 'Nightfall', artist: 'Serhat Durmus', edition: 'eF26', genre: 'Electro-Pop', bpm: 118, scale: 'minor', youtubeId: 'ZEuk6oJw70Q' },
  { id: 'ef26_15', title: 'GREEN LIGHT', artist: 'NOISY', edition: 'eF26', genre: 'Indie Rock', bpm: 128, scale: 'minor', youtubeId: 'Ig8a4wLVe9k' },
  { id: 'ef26_16', title: 'Wildflowers', artist: 'Nao', edition: 'eF26', genre: 'R&B / Soul', bpm: 106, scale: 'major', youtubeId: 'AfFt-fc9GjY' },
  { id: 'ef26_17', title: 'Celebrate', artist: 'PONGO', edition: 'eF26', genre: 'Afrobeats', bpm: 120, scale: 'major', youtubeId: 'Y2aVE9MmlsI' },
  { id: 'ef26_18', title: 'Energy', artist: 'Charlie Bereal ft. JMo and the Greats', edition: 'eF26', genre: 'R&B / Soul', bpm: 114, scale: 'major', youtubeId: 'XHdRcFul8i0' },
  { id: 'ef26_19', title: 'I Wanna Dance', artist: 'Jordyn', edition: 'eF26', genre: 'Electro-Pop', bpm: 122, scale: 'major', youtubeId: 'umNXl-LiZuI' },
  { id: 'ef26_20', title: 'No Bad Energy', artist: 'Miraa May', edition: 'eF26', genre: 'R&B / Soul', bpm: 108, scale: 'major', youtubeId: 'Tzyn5z8Tp84' },
  { id: 'ef26_21', title: 'The Potato', artist: 'Oscar Jerome', edition: 'eF26', genre: 'R&B / Soul', bpm: 112, scale: 'minor', youtubeId: '9PwEcNf54hM' },
  { id: 'ef26_22', title: 'Proud', artist: 'Prinz', edition: 'eF26', genre: 'Hip-Hop', bpm: 118, scale: 'minor', youtubeId: 'IkXWvqNgJM8' },
  { id: 'ef26_23', title: 'Magic', artist: 'Richard Carter & The Imports', edition: 'eF26', genre: 'Indie Rock', bpm: 120, scale: 'major', youtubeId: '9Yjy0w60zT4' },
  { id: 'ef26_24', title: 'Dey (Gaudi & Don Letts Remix)', artist: 'Seun Kuti & Egypt 80 ft. Damian Marley', edition: 'eF26', genre: 'Afrobeats', bpm: 110, scale: 'minor', youtubeId: 'Rxcpce_bDKM' },
  { id: 'ef26_25', title: 'Colours', artist: 'Shelhiel', edition: 'eF26', genre: 'Electro-Pop', bpm: 124, scale: 'major', youtubeId: 'SDWObVaJ1Jg' },
];

export function getYoutubeSearchUrl(track: SoundtrackItem): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${track.artist} ${track.title} official audio`
  )}`;
}
