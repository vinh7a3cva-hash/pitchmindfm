import { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Play,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import {
  SOUNDTRACK_LIST,
  type SoundtrackEdition,
  type SoundtrackItem,
} from '../data/soundtracks';
import { useEscapeKey } from '../hooks/useEscapeKey';

interface MusicPlayerDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function MusicPlayerDrawer({ open, onClose }: MusicPlayerDrawerProps) {
  const [listFilter, setListFilter] = useState<'all' | SoundtrackEdition>('all');
  const [search, setSearch] = useState('');
  const [currentTrack, setCurrentTrack] = useState<SoundtrackItem>(SOUNDTRACK_LIST[0]);
  const [autoPlay, setAutoPlay] = useState(false);
  const [hasOpenedOnce, setHasOpenedOnce] = useState(false);

  useEscapeKey(onClose, open);

  useEffect(() => {
    if (open && !hasOpenedOnce) {
      setHasOpenedOnce(true);
    }
  }, [open, hasOpenedOnce]);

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

  const activePool = useMemo(() => {
    if (listFilter === 'all') return SOUNDTRACK_LIST;
    return SOUNDTRACK_LIST.filter((t) => t.edition === listFilter);
  }, [listFilter]);

  // Build a YouTube native auto-advancing queue starting right after currentTrack
  const embedSrc = useMemo(() => {
    const idx = activePool.findIndex((t) => t.id === currentTrack.id);
    const ordered =
      idx >= 0
        ? [...activePool.slice(idx + 1), ...activePool.slice(0, idx)]
        : activePool.filter((t) => t.id !== currentTrack.id);
    const nextIds = [
      currentTrack.youtubeId,
      ...ordered.slice(0, 19).map((t) => t.youtubeId),
    ]
      .filter(Boolean)
      .join(',');
    const params = new URLSearchParams({
      autoplay: autoPlay ? '1' : '0',
      rel: '0',
      playsinline: '1',
    });
    if (nextIds) params.set('playlist', nextIds);
    return `https://www.youtube.com/embed/${currentTrack.youtubeId}?${params.toString()}`;
  }, [currentTrack, activePool, autoPlay]);

  const selectAndPlay = (track: SoundtrackItem) => {
    setCurrentTrack(track);
    setAutoPlay(true);
  };

  const handleStep = (delta: number) => {
    const pool = activePool.length > 0 ? activePool : SOUNDTRACK_LIST;
    const idx = pool.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = ((idx < 0 ? 0 : idx) + delta + pool.length) % pool.length;
    selectAndPlay(pool[nextIdx]);
  };

  const handleShuffle = () => {
    const pool = activePool.length > 0 ? activePool : SOUNDTRACK_LIST;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) selectAndPlay(picked);
  };

  // Keep iframe mounted once opened so music keeps playing seamlessly after closing the drawer!
  if (!open && !hasOpenedOnce) return null;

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
              <Disc3 className={`w-5 h-5 text-emerald-400 ${autoPlay ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <h2 className="font-black text-sm text-white truncate">
                Nhạc Nền Sân Đấu
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                53 ca khúc trọn bài • Đóng bảng nhạc vẫn phát nền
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

        {/* Sticky Full-Song YouTube Player + Quick Controls */}
        <div className="p-3.5 border-b border-white/10 space-y-2.5 bg-slate-900/60">
          {hasOpenedOnce && (
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-black aspect-video">
              <iframe
                key={`${currentTrack.youtubeId}-${autoPlay ? '1' : '0'}`}
                title={`${currentTrack.title} - ${currentTrack.artist}`}
                src={embedSrc}
                width="100%"
                height="100%"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="block w-full h-full"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                    currentTrack.edition === 'playlist_1'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-indigo-500/20 text-indigo-300'
                  }`}
                >
                  {currentTrack.edition === 'playlist_1' ? 'Playlist 1' : 'Playlist 2'}
                </span>
                <span className="font-bold text-xs text-white truncate">
                  {currentTrack.title}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {currentTrack.artist} • {currentTrack.genre}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => handleStep(-1)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Bài trước"
                aria-label="Bài trước"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleStep(1)}
                className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                title="Bài tiếp theo"
                aria-label="Bài tiếp theo"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleShuffle}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Phát ngẫu nhiên"
                aria-label="Phát ngẫu nhiên"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter + Search + 53-Track Scrollable List */}
        <div className="px-3.5 pt-3 pb-2 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px]">
            {(
              [
                ['all', `Tất cả (${SOUNDTRACK_LIST.length})`],
                ['playlist_1', 'Playlist 1 (27)'],
                ['playlist_2', 'Playlist 2 (26)'],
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
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 pb-4 space-y-1.5">
          {filteredTracks.map((t, idx) => {
            const isCurrent = currentTrack.id === t.id;
            return (
              <div
                key={t.id}
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 text-xs transition ${
                  isCurrent
                    ? 'bg-emerald-500/18 border-emerald-400/60'
                    : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectAndPlay(t)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="w-5 shrink-0 flex items-center justify-center">
                    {isCurrent ? (
                      <Play className="w-3.5 h-3.5 text-emerald-400 fill-current" />
                    ) : (
                      <span className="text-[10px] font-bold text-slate-500">{idx + 1}</span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className={`font-bold truncate ${isCurrent ? 'text-emerald-300' : 'text-slate-100'}`}>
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
                      t.edition === 'playlist_1'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-indigo-500/20 text-indigo-300'
                    }`}
                  >
                    {t.edition === 'playlist_1' ? 'P1' : 'P2'}
                  </span>
                  <a
                    href={`https://www.youtube.com/watch?v=${t.youtubeId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-300 hover:text-white transition"
                    title="Mở trên YouTube"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
