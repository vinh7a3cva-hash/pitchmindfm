import { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Music,
  Pause,
  Play,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import {
  getYoutubeSearchUrl,
  SOUNDTRACK_LIST,
  SPOTIFY_PLAYLISTS,
  type SoundtrackEdition,
} from '../data/soundtracks';
import { bgmEngine } from '../engine/bgmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface MusicPlayerDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function MusicPlayerDrawer({ open, onClose }: MusicPlayerDrawerProps) {
  const [mode, setMode] = useState<'spotify' | 'list'>('spotify');
  const [spotifyEdition, setSpotifyEdition] = useState<SoundtrackEdition>('eF27');
  const [listFilter, setListFilter] = useState<'all' | SoundtrackEdition>('all');
  const [search, setSearch] = useState('');
  const [bgmState, setBgmState] = useState(() => bgmEngine.getState());
  const [hasLoadedSpotify, setHasLoadedSpotify] = useState(false);

  useEscapeKey(onClose, open);

  useEffect(() => bgmEngine.subscribe(() => setBgmState(bgmEngine.getState())), []);

  useEffect(() => {
    if (open && mode === 'spotify' && !hasLoadedSpotify) {
      setHasLoadedSpotify(true);
    }
  }, [open, mode, hasLoadedSpotify]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SOUNDTRACK_LIST.filter((t) => {
      if (listFilter !== 'all' && t.edition !== listFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q)
      );
    });
  }, [listFilter, search]);

  const activePlaylist = SPOTIFY_PLAYLISTS[spotifyEdition];

  // Keep component mounted when Spotify has been opened so music NEVER cuts off on close!
  if (!open && !hasLoadedSpotify && !bgmState.playing) return null;

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside
        className={`absolute right-0 top-0 bottom-0 w-full max-w-md bg-slate-950/96 backdrop-blur-xl border-l border-emerald-500/35 flex flex-col shadow-2xl transition-transform duration-200 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 safe-top border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Disc3 className={`w-5 h-5 text-emerald-400 ${bgmState.playing ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <h2 className="font-black text-sm text-white truncate">
                Jukebox Nhạc Nền (eF26 &amp; eF27)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                53 ca khúc eFootball 2026 &amp; 2027 • Phát xuyên suốt khi chơi
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Thu gọn trình phát nhạc"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 pt-3 flex gap-2 text-xs">
          <button
            onClick={() => {
              setMode('spotify');
              setHasLoadedSpotify(true);
            }}
            className={`flex-1 py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              mode === 'spotify'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Spotify Gốc (eF26/27)</span>
          </button>
          <button
            onClick={() => setMode('list')}
            className={`flex-1 py-2 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
              mode === 'list'
                ? 'bg-sky-600 text-white shadow'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            <Disc3 className="w-3.5 h-3.5" />
            <span>List 53 Bài &amp; Synth</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* TAB 1: Official Spotify Embedded Playlist (stays mounted for continuous playback) */}
          <div className={mode === 'spotify' ? 'space-y-3' : 'hidden'}>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(['eF27', 'eF26'] as const).map((ed) => (
                <button
                  key={ed}
                  onClick={() => setSpotifyEdition(ed)}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition ${
                    spotifyEdition === ed
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="font-black text-xs">
                    {ed === 'eF27' ? 'eFootball 2027' : 'eFootball 2026'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {ed === 'eF27' ? '28 bài • Mùa 26/27' : '25 bài • Mùa 25/26'}
                  </div>
                </button>
              ))}
            </div>

            {hasLoadedSpotify && (
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
                <iframe
                  key={activePlaylist.playlistId}
                  title={activePlaylist.label}
                  src={activePlaylist.embedUrl}
                  width="100%"
                  height="380"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  className="block w-full"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>Đóng bảng này nhạc Spotify vẫn phát nền liên tục!</span>
              <a
                href={activePlaylist.openUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:text-emerald-300 font-semibold inline-flex items-center gap-1"
              >
                Mở Spotify <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* TAB 2: Full 53-Track eF26 + eF27 Browser & Built-in Synth Groove Player */}
          {mode === 'list' && (
            <div className="space-y-3">
              {/* Built-in Synth Mini-Deck */}
              <div className="rounded-xl bg-slate-900/90 border border-sky-500/35 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      Nhạc nền Synth không cần đăng nhập • {bgmState.track.edition} ({bgmState.track.bpm} BPM)
                    </div>
                    <div className="font-bold text-xs text-white truncate mt-0.5">
                      {bgmState.track.title} — <span className="text-slate-300">{bgmState.track.artist}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => bgmEngine.prevTrack()}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      aria-label="Bài trước"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => bgmEngine.togglePlay()}
                      className="p-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
                      aria-label={bgmState.playing ? 'Tạm dừng' : 'Phát nhạc nền'}
                    >
                      {bgmState.playing ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" />
                      )}
                    </button>
                    <button
                      onClick={() => bgmEngine.nextTrack(false)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      aria-label="Bài tiếp"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => bgmEngine.nextTrack(true)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Phát ngẫu nhiên"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <Volume2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(bgmState.volume * 100)}
                    onChange={(e) => bgmEngine.setVolume(Number(e.target.value) / 100)}
                    className="flex-1 accent-sky-500 cursor-pointer"
                  />
                  <span className="w-8 text-right font-semibold text-slate-300">
                    {Math.round(bgmState.volume * 100)}%
                  </span>
                </div>
              </div>

              {/* Filter & Search */}
              <div className="flex items-center gap-1.5 text-[11px]">
                {(
                  [
                    ['all', `Tất cả (${SOUNDTRACK_LIST.length})`],
                    ['eF27', 'eFootball 27 (28)'],
                    ['eF26', 'eFootball 26 (25)'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setListFilter(k)}
                    className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      listFilter === k
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên bài hát hoặc ca sĩ..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {/* Track Rows */}
              <div className="space-y-1.5">
                {filteredTracks.map((t, idx) => {
                  const isCurrent = bgmState.track.id === t.id && bgmState.playing;
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 text-xs transition ${
                        isCurrent
                          ? 'bg-sky-500/18 border-sky-400/60'
                          : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => bgmEngine.selectTrack(t.id, true)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className="text-[10px] font-bold text-slate-500 w-5 shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className={`font-bold truncate ${isCurrent ? 'text-sky-300' : 'text-slate-100'}`}>
                            {t.title}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {t.artist} • {t.genre}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                            t.edition === 'eF27'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-indigo-500/20 text-indigo-300'
                          }`}
                        >
                          {t.edition}
                        </span>
                        <a
                          href={getYoutubeSearchUrl(t)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white transition"
                          title={`Nghe bản gốc "${t.title}" trên YouTube`}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
