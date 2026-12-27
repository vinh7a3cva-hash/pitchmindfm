import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Award,
  Eye,
  FastForward,
  Grid,
  Megaphone,
  MessageSquareText,
  Pause,
  Play,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { computeIpZone } from '../engine/formations';
import {
  isSoundEnabled,
  playCardWhistle,
  playFullTimeWhistle,
  playGoalRoar,
  playPostHit,
  playSaveCrowdOoh,
  playWhistle,
  setSoundEnabled,
  subscribeSoundEnabled,
} from '../engine/soundEngine';
import { ClubBadge } from './MediaBadges';
import type { MatchEvent } from '../types/game';

type CommentaryFilter = 'all' | 'highlights' | 'tactics';

function getPhaseLabel(ev?: MatchEvent): { label: string; color: string } {
  if (!ev) return { label: 'CHUẨN BỊ GIAO BÓNG', color: 'bg-slate-800/90 text-slate-300 border-slate-600' };
  switch (ev.type) {
    case 'goal':
      return { label: 'VÀOOOO! BÀN THẮNG', color: 'bg-emerald-500/90 text-slate-950 border-emerald-300' };
    case 'shot':
    case 'save':
    case 'block':
      return { label: 'TÌNH HUỐNG DỨT ĐIỂM', color: 'bg-amber-500/85 text-slate-950 border-amber-300' };
    case 'cross':
    case 'corner':
      return { label: 'BÓNG BỔNG & VÒNG CẤM', color: 'bg-sky-500/85 text-slate-950 border-sky-300' };
    case 'counter':
    case 'press_broken':
      return { label: 'CHUYỂN TRẠNG THÁI NHANH', color: 'bg-fuchsia-500/85 text-white border-fuchsia-300' };
    case 'dribble':
    case 'buildup':
    case 'la_pausa':
      return { label: 'TRIỂN KHAI TẤN CÔNG', color: 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50' };
    case 'interception':
    case 'tactical_foul':
    case 'offside':
      return { label: 'PHÒNG NGỰ & ĐÁNH CHẶN', color: 'bg-slate-900/90 text-sky-300 border-sky-500/40' };
    case 'yellow':
    case 'red':
      return { label: 'THẺ PHẠT TRỌNG TÀI', color: 'bg-rose-600/90 text-white border-rose-300' };
    case 'injury':
      return { label: 'Y TẾ VÀO SÂN', color: 'bg-rose-900/90 text-rose-200 border-rose-500/60' };
    case 'halftime':
      return { label: 'NGHỈ GIỮA HIỆP', color: 'bg-amber-950/90 text-amber-300 border-amber-500/50' };
    case 'fulltime':
      return { label: 'KẾT THÚC TRẬN ĐẤU', color: 'bg-slate-900/95 text-emerald-300 border-emerald-500/60' };
    default:
      return { label: 'TRẬN ĐẤU ĐANG DIỄN RA', color: 'bg-slate-900/90 text-slate-200 border-slate-700' };
  }
}

function getEventBadge(type: MatchEvent['type']): { tag: string; cls: string } {
  switch (type) {
    case 'goal':
      return { tag: 'BÀN THẮNG', cls: 'bg-emerald-500 text-slate-950' };
    case 'save':
      return { tag: 'CỨU THUA', cls: 'bg-sky-500/25 text-sky-300 border border-sky-500/40' };
    case 'shot':
      return { tag: 'DỨT ĐIỂM', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' };
    case 'block':
      return { tag: 'CẢN PHÁ', cls: 'bg-indigo-500/25 text-indigo-300 border border-indigo-500/40' };
    case 'red':
      return { tag: 'THẺ ĐỎ', cls: 'bg-rose-600 text-white' };
    case 'yellow':
      return { tag: 'THẺ VÀNG', cls: 'bg-amber-400 text-slate-950' };
    case 'injury':
      return { tag: 'CHẤN THƯƠNG', cls: 'bg-rose-500/30 text-rose-200 border border-rose-500/50' };
    case 'press_broken':
      return { tag: 'THOÁT PRESS', cls: 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40' };
    case 'counter':
      return { tag: 'PHẢN CÔNG', cls: 'bg-orange-500/25 text-orange-300 border border-orange-500/40' };
    case 'dribble':
      return { tag: 'QUA NGƯỜI', cls: 'bg-teal-500/20 text-teal-300 border border-teal-500/40' };
    case 'cross':
      return { tag: 'TẠT BÓNG', cls: 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' };
    case 'interception':
      return { tag: 'CẮT BÓNG', cls: 'bg-slate-700 text-slate-200' };
    case 'offside':
      return { tag: 'VIỆT VỊ', cls: 'bg-amber-500/15 text-amber-300 border border-amber-500/30' };
    case 'tactical_foul':
      return { tag: 'PHẠM LỖI', cls: 'bg-slate-800 text-slate-300 border border-slate-700' };
    case 'sub':
      return { tag: 'THAY NGƯỜI', cls: 'bg-sky-600/30 text-sky-200 border border-sky-500/40' };
    case 'shout':
      return { tag: 'CHỈ ĐẠO', cls: 'bg-amber-600/25 text-amber-200 border border-amber-500/40' };
    case 'halftime':
      return { tag: 'HẾT HIỆP 1', cls: 'bg-amber-500/25 text-amber-200 border border-amber-500/40' };
    case 'fulltime':
      return { tag: 'HẾT GIỜ', cls: 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/50' };
    case 'kickoff':
      return { tag: 'GIAO BÓNG', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' };
    default:
      return { tag: 'TRIỂN KHAI', cls: 'bg-slate-800 text-slate-300' };
  }
}

export function MatchDayView() {
  const {
    liveSession,
    liveUserSide,
    liveMatchContext,
    playersById,
    tickLiveMatch,
    tweakLiveTactics,
    sendLiveShout,
    applyTeamTalk,
    makeLiveSub,
    simulateToFullTime,
    finishMatchAndAdvance,
  } = useGameStore();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animStateRef = useRef<{
    bx: number;
    by: number;
    bz: number; // Ball height above grass (for lofted crosses & long shots!)
    ballFromX: number;
    ballFromY: number;
    ballToX: number;
    ballToY: number;
    waypointsPx: { x: number; y: number; playerId?: string; lofted?: boolean; isShot?: boolean }[];
    ballTravelStart: number;
    ballTravelDur: number;
    isShotVector: boolean;
    trail: { x: number; y: number }[];
    playerPos: Record<string, { x: number; y: number }>;
    goalFlashUntil: number;
    goalScorerText: string;
    goalSubText: string;
    goalSide: 'home' | 'away';
    lastEventCount: number;
  }>({
    bx: 420,
    by: 245,
    bz: 0,
    ballFromX: 420,
    ballFromY: 245,
    ballToX: 420,
    ballToY: 245,
    waypointsPx: [],
    ballTravelStart: 0,
    ballTravelDur: 360,
    isShotVector: false,
    trail: [],
    playerPos: {},
    goalFlashUntil: 0,
    goalScorerText: '',
    goalSubText: '',
    goalSide: 'home',
    lastEventCount: 0,
  });

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [showZones, setShowZones] = useState(false);

  const speedRef = useRef(speed);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => subscribeSoundEnabled(setSoundOn), []);
  const [showNames, setShowNames] = useState(true);
  const [showPassLines, setShowPassLines] = useState(true);
  const [commentaryFilter, setCommentaryFilter] = useState<CommentaryFilter>('all');
  const [preTalkDone, setPreTalkDone] = useState(false);
  const [halfTalkDone, setHalfTalkDone] = useState(false);
  const [selectedOutSlot, setSelectedOutSlot] = useState<string>('');
  const [selectedInPlayer, setSelectedInPlayer] = useState<string>('');
  const [shoutFeedback, setShoutFeedback] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setPreTalkDone(false);
    setHalfTalkDone(false);
    setSelectedOutSlot('');
    setSelectedInPlayer('');
    setCommentaryFilter('all');
    animStateRef.current = {
      bx: 420,
      by: 245,
      bz: 0,
      ballFromX: 420,
      ballFromY: 245,
      ballToX: 420,
      ballToY: 245,
      waypointsPx: [],
      ballTravelStart: 0,
      ballTravelDur: 360,
      isShotVector: false,
      trail: [],
      playerPos: {},
      goalFlashUntil: 0,
      goalScorerText: '',
      goalSubText: '',
      goalSide: 'home',
      lastEventCount: 0,
    };
  }, [liveSession?.fixtureId]);

  useEffect(() => {
    if (!liveSession || liveSession.finished) return;
    if (liveSession.minute === 45 && !halfTalkDone && playing) {
      setPlaying(false);
      if (soundOn) playWhistle(false);
    }
  }, [liveSession?.minute, halfTalkDone, playing, liveSession, soundOn]);

  // Trigger Web Audio SFX, ball pass/shot trajectory & goal celebration when new events arrive
  useEffect(() => {
    if (!liveSession) return;
    const count = liveSession.events.length;
    if (count > animStateRef.current.lastEventCount) {
      const latest = liveSession.events[count - 1];
      animStateRef.current.lastEventCount = count;

      const padX = 40;
      const padY = 30;
      const fieldW = 840 - padX * 2;
      const fieldH = 490 - padY * 2;
      const toX = padX + (latest.ballX / 100) * fieldW;
      const toY = padY + (latest.ballY / 100) * fieldH;
      const fromX =
        latest.passFromX !== undefined ? padX + (latest.passFromX / 100) * fieldW : animStateRef.current.bx;
      const fromY =
        latest.passFromY !== undefined ? padY + (latest.passFromY / 100) * fieldH : animStateRef.current.by;

      animStateRef.current.ballFromX = fromX;
      animStateRef.current.ballFromY = fromY;
      animStateRef.current.ballToX = toX;
      animStateRef.current.ballToY = toY;
      animStateRef.current.waypointsPx = latest.waypoints
        ? latest.waypoints.map((wp) => ({
            x: padX + (wp.x / 100) * fieldW,
            y: padY + (wp.y / 100) * fieldH,
            playerId: wp.playerId,
            lofted: wp.lofted,
            isShot: wp.isShot,
          }))
        : [
            { x: fromX, y: fromY, playerId: latest.fromPlayerId },
            {
              x: toX,
              y: toY,
              playerId: latest.playerId,
              isShot: latest.type === 'goal' || latest.type === 'shot' || latest.type === 'save' || latest.type === 'block',
              lofted: latest.type === 'cross',
            },
          ];
      animStateRef.current.ballTravelStart = performance.now();
      animStateRef.current.isShotVector =
        latest.type === 'goal' || latest.type === 'shot' || latest.type === 'save' || latest.type === 'block';
      // Deliberate, realistic passing tempo scaled to match speed (1x = 2 min full match = 1333ms/min)
      const curSpd = speedRef.current;
      const tickBudgetMs =
        curSpd === 0.5 ? 2667 : curSpd === 1 ? 1333 : curSpd === 2 ? 667 : 333;
      const segs = Math.max(1, animStateRef.current.waypointsPx.length - 1);
      const baseDur =
        segs >= 3
          ? tickBudgetMs * 0.96
          : segs === 2
          ? tickBudgetMs * 0.88
          : animStateRef.current.isShotVector
          ? tickBudgetMs * 0.72
          : tickBudgetMs * 0.82;
      animStateRef.current.ballTravelDur = Math.max(240, Math.round(baseDur));

      if (latest.type === 'goal') {
        animStateRef.current.goalFlashUntil = performance.now() + 3100;
        const p = latest.playerId ? playersById[latest.playerId] : undefined;
        const a = latest.assistPlayerId ? playersById[latest.assistPlayerId] : undefined;
        animStateRef.current.goalScorerText = `VÀOOOOO! ${p?.name ?? ''}`;
        animStateRef.current.goalSubText = a
          ? `Phút ${latest.minute}' • Kiến tạo: ${a.name} • ${liveSession.homeGoals} - ${liveSession.awayGoals}`
          : `Phút ${latest.minute}' • ${liveSession.homeGoals} - ${liveSession.awayGoals}`;
        animStateRef.current.goalSide = latest.teamId === liveSession.home.club.id ? 'home' : 'away';
        if (soundOn) playGoalRoar();
      } else if (latest.type === 'fulltime') {
        if (soundOn) playFullTimeWhistle();
      } else if (latest.type === 'red' || latest.type === 'yellow') {
        if (soundOn) playCardWhistle();
      } else if (latest.type === 'offside') {
        if (soundOn) playWhistle(false);
      } else if (latest.type === 'shot' && latest.text.includes('XÀ NGANG')) {
        if (soundOn) playPostHit();
      } else if (latest.type === 'save' && (latest.xg ?? 0) >= 0.2) {
        if (soundOn) playSaveCrowdOoh();
      }
    }
  }, [liveSession, playersById, soundOn]);

  useEffect(() => {
    if (!liveSession || !playing || liveSession.finished) return;
    // 1x = 1333ms/match-minute -> 90 minutes = exact 120 seconds (2 minutes real time)
    const ms = speed === 0.5 ? 2667 : speed === 1 ? 1333 : speed === 2 ? 667 : 333;
    const timer = window.setInterval(() => {
      // Briefly hold the clock during a goal celebration at 0.5x / 1x so the user sees the finish cleanly
      if (speed <= 1 && performance.now() < animStateRef.current.goalFlashUntil - 1350) {
        return;
      }
      tickLiveMatch();
    }, ms);
    return () => window.clearInterval(timer);
  }, [liveSession, playing, speed, tickLiveMatch]);

  // Smooth 60fps FM 2D Broadcast Canvas Renderer
  useEffect(() => {
    if (!liveSession) return;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const padX = 40;
      const padY = 30;
      const fw = w - padX * 2;
      const fh = h - padY * 2;
      const tSec = now * 0.0018;
      const st = animStateRef.current;

      // 1. Stadium apron background
      ctx.fillStyle = '#052e23';
      ctx.fillRect(0, 0, w, h);

      // Subtle touchline advertising boards (top & bottom)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(padX, 6, fw, 14);
      ctx.fillRect(padX, h - 20, fw, 14);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.55)';
      ctx.font = '700 8px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `PITCHMIND FM BROADCAST  •  ${liveSession.home.club.stadiumName.toUpperCase()}  •  2026/27`,
        w / 2,
        16
      );

      // Technical area coaching boxes
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(w / 2 - 120, h - 26, 70, 8);
      ctx.strokeRect(w / 2 + 50, h - 26, 70, 8);

      // 2. Lush mowed grass stripes inside pitch
      const stripeCount = 12;
      const stripeW = fw / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#0b6644' : '#0d734d';
        ctx.fillRect(padX + stripeW * i, padY, stripeW + 0.8, fh);
      }

      // Optional 18-zone tactical grid overlay
      if (showZones) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        for (let c = 1; c < 6; c++) {
          ctx.beginPath();
          ctx.moveTo(padX + (fw / 6) * c, padY);
          ctx.lineTo(padX + (fw / 6) * c, padY + fh);
          ctx.stroke();
        }
        for (let r = 1; r < 3; r++) {
          ctx.beginPath();
          ctx.moveTo(padX, padY + (fh / 3) * r);
          ctx.lineTo(padX + fw, padY + (fh / 3) * r);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // Highlight Zone 14 on both ends
        ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
        ctx.fillRect(padX + (fw / 6) * 4, padY + fh / 3, fw / 6, fh / 3);
        ctx.fillRect(padX + fw / 6, padY + fh / 3, fw / 6, fh / 3);
      }

      // 3. Authentic FIFA Pitch Markings
      ctx.strokeStyle = 'rgba(255,255,255,0.62)';
      ctx.lineWidth = 2;
      // Outer boundary
      ctx.strokeRect(padX, padY, fw, fh);
      // Halfway line
      ctx.beginPath();
      ctx.moveTo(w / 2, padY);
      ctx.lineTo(w / 2, padY + fh);
      ctx.stroke();
      // Center circle & spot
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();

      // 18-yard penalty boxes
      const penW = 112;
      const penH = 224;
      ctx.strokeRect(padX, h / 2 - penH / 2, penW, penH);
      ctx.strokeRect(padX + fw - penW, h / 2 - penH / 2, penW, penH);

      // 6-yard goal areas
      const sixW = 40;
      const sixH = 104;
      ctx.strokeRect(padX, h / 2 - sixH / 2, sixW, sixH);
      ctx.strokeRect(padX + fw - sixW, h / 2 - sixH / 2, sixW, sixH);

      // Penalty spots
      const penSpotOffset = 78;
      ctx.beginPath();
      ctx.arc(padX + penSpotOffset, h / 2, 3, 0, Math.PI * 2);
      ctx.arc(padX + fw - penSpotOffset, h / 2, 3, 0, Math.PI * 2);
      ctx.fill();

      // Penalty D-arcs
      ctx.beginPath();
      ctx.arc(padX + penSpotOffset, h / 2, 52, -0.68, 0.68);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX + fw - penSpotOffset, h / 2, 52, Math.PI - 0.68, Math.PI + 0.68);
      ctx.stroke();

      // 4 Corner arcs
      const cr = 12;
      ctx.beginPath();
      ctx.arc(padX, padY, cr, 0, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX + fw, padY, cr, Math.PI / 2, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX + fw, padY + fh, cr, Math.PI, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX, padY + fh, cr, Math.PI * 1.5, Math.PI * 2);
      ctx.stroke();

      // 4. Drawn Goals + Nets (left & right)
      const goalDepth = 18;
      const goalH = 66;
      const goalY = h / 2 - goalH / 2;
      const isGoalFlashing = now < st.goalFlashUntil;

      const drawGoal = (gx: number, isRightGoal: boolean) => {
        const netGlow =
          isGoalFlashing &&
          ((isRightGoal && st.goalSide === 'home') || (!isRightGoal && st.goalSide === 'away'));
        ctx.fillStyle = netGlow ? 'rgba(52, 211, 153, 0.45)' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(gx, goalY, goalDepth, goalH);

        // Net mesh lines
        ctx.strokeStyle = netGlow ? 'rgba(167, 243, 208, 0.85)' : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 0.8;
        for (let ny = goalY + 8; ny < goalY + goalH; ny += 8) {
          ctx.beginPath();
          ctx.moveTo(gx, ny);
          ctx.lineTo(gx + goalDepth, ny);
          ctx.stroke();
        }
        for (let nx = gx + 6; nx < gx + goalDepth; nx += 6) {
          ctx.beginPath();
          ctx.moveTo(nx, goalY);
          ctx.lineTo(nx, goalY + goalH);
          ctx.stroke();
        }

        // Goal frame posts
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(gx, goalY, goalDepth, goalH);
      };
      drawGoal(padX - goalDepth, false);
      drawGoal(padX + fw, true);

      // 5. Continuous Multi-Touch Spatial Ball Physics (supports multi-pass chains + parabolic lofted ballZ!)
      const lastEv = liveSession.events[liveSession.events.length - 1];
      const elapsed = now - st.ballTravelStart;
      const totalProg = Math.max(0, Math.min(1, elapsed / Math.max(240, st.ballTravelDur)));

      let liveTargetX = w / 2 + Math.sin(tSec * 0.55) * 85;
      let liveTargetY = h / 2 + Math.cos(tSec * 0.65) * 52;
      let targetZ = 0;
      let activeSegmentShot = st.isShotVector;
      let segPlayerId = lastEv?.playerId;
      let segFromPlayerId = lastEv?.fromPlayerId;
      let segFromX = st.ballFromX;
      let segFromY = st.ballFromY;
      let segToX = st.ballToX;
      let segToY = st.ballToY;
      let activeSegIdx = 0;

      if (lastEv && st.waypointsPx.length >= 2) {
        const segCount = st.waypointsPx.length - 1;
        const scaled = totalProg * segCount;
        const segIdx = Math.min(segCount - 1, Math.floor(scaled));
        activeSegIdx = segIdx;
        const rawFrac = Math.min(1, scaled - segIdx);
        // Realistic first-touch reception pause: player controls the ball for ~18% of the beat before releasing the next pass
        const controlPause = segCount >= 2 ? 0.18 : 0.1;
        const travelFrac =
          rawFrac <= controlPause
            ? 0
            : Math.min(1, (rawFrac - controlPause) / (1 - controlPause));
        // Smooth easeInOutCubic for natural grass roll deceleration
        const eased =
          travelFrac < 0.5
            ? 4 * travelFrac * travelFrac * travelFrac
            : 1 - Math.pow(-2 * travelFrac + 2, 3) / 2;

        const wpA = st.waypointsPx[segIdx];
        const wpB = st.waypointsPx[segIdx + 1];
        segFromX = wpA.x;
        segFromY = wpA.y;
        segToX = wpB.x;
        segToY = wpB.y;
        liveTargetX = wpA.x + (wpB.x - wpA.x) * eased;
        liveTargetY = wpA.y + (wpB.y - wpA.y) * eased;
        targetZ = wpB.lofted ? Math.sin(travelFrac * Math.PI) * 18 : 0;
        activeSegmentShot = Boolean(wpB.isShot);
        segFromPlayerId = wpA.playerId ?? lastEv.fromPlayerId;
        segPlayerId = travelFrac < 0.35 ? (wpA.playerId ?? wpB.playerId ?? lastEv.playerId) : (wpB.playerId ?? wpA.playerId ?? lastEv.playerId);
      }

      // Smooth deliberate ball inertia (rolls across grass instead of snapping!)
      const ballLerp = activeSegmentShot ? 0.22 : 0.14;
      st.bx += (liveTargetX - st.bx) * ballLerp;
      st.by += (liveTargetY - st.by) * ballLerp;
      st.bz += (targetZ - st.bz) * 0.22;
      st.trail.push({ x: st.bx, y: st.by - st.bz * 0.45 });
      if (st.trail.length > (activeSegmentShot ? 22 : 16)) st.trail.shift();

      const homeHasPossession = lastEv ? lastEv.teamId === liveSession.home.club.id : st.bx >= w / 2;
      const shiftX = (st.bx - w / 2) * 0.22;
      const shiftY = (st.by - h / 2) * 0.12;

      // 6. Animated Multi-Touch Passing / Shot Vector Chain + Target Reception Ring on Grass
      const lineFadeMs = Math.max(1900, st.ballTravelDur + 750);
      if (showPassLines && lastEv && st.waypointsPx.length >= 2 && elapsed < lineFadeMs) {
        const lineAlpha = Math.max(0, 1 - elapsed / lineFadeMs);
        ctx.save();
        for (let i = 0; i < st.waypointsPx.length - 1; i++) {
          if (i > activeSegIdx) continue; // reveal passes progressively as the play unfolds!
          const a = st.waypointsPx[i];
          const b = st.waypointsPx[i + 1];
          const isCurrentSeg = i === activeSegIdx;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = b.isShot
            ? `rgba(251, 191, 36, ${lineAlpha * 0.92})`
            : b.lofted
            ? `rgba(52, 211, 153, ${lineAlpha * (isCurrentSeg ? 0.85 : 0.45)})`
            : `rgba(125, 211, 252, ${lineAlpha * (isCurrentSeg ? 0.82 : 0.4)})`;
          ctx.lineWidth = b.isShot ? 3.2 : isCurrentSeg ? 2.4 : 1.5;
          if (!b.isShot) ctx.setLineDash([6, 5]);
          else ctx.setLineDash([]);
          ctx.stroke();

          // Pass sequence node marker (1, 2, 3) for multi-pass tactical chains
          if (st.waypointsPx.length >= 3) {
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(15, 23, 42, ${lineAlpha * 0.85})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(125, 211, 252, ${lineAlpha * 0.8})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = `rgba(224, 242, 254, ${lineAlpha})`;
            ctx.font = '700 8px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), a.x, a.y + 0.5);
          }
        }

        // Animated target reception ring where current pass is heading
        if (totalProg < 0.98) {
          const ringPulse = 9 + Math.sin(now * 0.01) * 3.5;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(segToX, segToY, ringPulse, 0, Math.PI * 2);
          ctx.strokeStyle = activeSegmentShot
            ? `rgba(251, 191, 36, ${lineAlpha * 0.8})`
            : `rgba(52, 211, 153, ${lineAlpha * 0.72})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 7. Draw 22 intelligent players (smooth steering + separation force + Cover Shadow Cone!)
      const activePlayerId = segPlayerId ?? lastEv?.playerId;
      const passerPlayerId = segFromPlayerId ?? lastEv?.fromPlayerId;

      const drawTeam = (
        side: typeof liveSession.home,
        isHome: boolean,
        kitMain: string,
        kitLight: string,
        gkKit: string,
        borderColor: string
      ) => {
        const redSet = new Set(side.redCardIds);
        const yellowSet = new Set(side.yellowCards);
        const inPossession = isHome ? homeHasPossession : !homeHasPossession;

        // Find closest defender to ball when out of possession so someone visibly presses!
        let closestDefId: string | null = null;
        if (!inPossession) {
          let bestDist = Infinity;
          for (const sl of side.tactics.startingXI) {
            if (sl.positionGroup === 'GK' || redSet.has(sl.playerId)) continue;
            const prev = st.playerPos[sl.playerId];
            if (!prev) continue;
            const d = Math.hypot(prev.x - st.bx, prev.y - st.by);
            if (d < bestDist) {
              bestDist = d;
              closestDefId = sl.playerId;
            }
          }
        }

        side.tactics.startingXI.forEach((slot, idx) => {
          if (redSet.has(slot.playerId)) return;
          const playerObj = playersById[slot.playerId];
          const coord = inPossession ? computeIpZone(slot) : slot.oopZone;
          const normX = 0.06 + coord.tier * 0.165;
          const normY = 0.12 + coord.lane * 0.19;
          const baseX = padX + (isHome ? normX : 1 - normX) * fw;
          const baseY = padY + (isHome ? normY : 1 - normY) * fh;

          let tx = baseX;
          let ty = baseY;

          if (slot.positionGroup === 'GK') {
            // GK tracks ball angle smoothly inside the box
            tx = isHome ? padX + 24 : padX + fw - 24;
            ty = h / 2 + Math.max(-36, Math.min(36, (st.by - h / 2) * 0.25));
          } else {
            const organicX = Math.sin(tSec * 1.1 + idx * 1.7) * 6;
            const organicY = Math.cos(tSec * 0.95 + idx * 2.1) * 5;
            tx = baseX + shiftX + organicX;
            ty = baseY + shiftY + organicY;

            // Ball-carrier or receiver moves fluidly to the active pass segment!
            if (slot.playerId === activePlayerId && elapsed < lineFadeMs) {
              tx = segToX + (isHome ? -7 : 7);
              ty = segToY;
            } else if (slot.playerId === passerPlayerId && elapsed < lineFadeMs) {
              tx = segFromX;
              ty = segFromY;
            } else if (slot.playerId === closestDefId) {
              // Pressing defender steps aggressively toward the ball!
              tx = tx * 0.58 + st.bx * 0.42;
              ty = ty * 0.58 + st.by * 0.42;
            }
          }

          tx = Math.max(padX + 14, Math.min(padX + fw - 14, tx));
          ty = Math.max(padY + 14, Math.min(padY + fh - 14, ty));

          const prev = st.playerPos[slot.playerId] ?? { x: tx, y: ty };
          const lerpSpeed = slot.playerId === activePlayerId ? 0.1 : 0.058;
          let px = prev.x + (tx - prev.x) * lerpSpeed;
          let py = prev.y + (ty - prev.y) * lerpSpeed;

          // Lightweight spatial separation steering so players don't stack on top of each other
          for (const [otherId, otherPos] of Object.entries(st.playerPos)) {
            if (otherId === slot.playerId) continue;
            const dx = px - otherPos.x;
            const dy = py - otherPos.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 0.1 && dist < 21) {
              const push = (21 - dist) * 0.18;
              px += (dx / dist) * push;
              py += (dy / dist) * push;
            }
          }
          px = Math.max(padX + 12, Math.min(padX + fw - 12, px));
          py = Math.max(padY + 12, Math.min(padY + fh - 12, py));
          st.playerPos[slot.playerId] = { x: px, y: py };

          // Cover Shadow Cone behind pressing defender!
          if (slot.playerId === closestDefId && showPassLines) {
            const ang = Math.atan2(py - st.by, px - st.bx);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.arc(px, py, 52, ang - 0.36, ang + 0.36);
            ctx.closePath();
            ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
            ctx.fill();
            ctx.restore();
          }

          // Pulsing possession highlight halo around active ball-carrier
          if (slot.playerId === activePlayerId && elapsed < 1800) {
            const pulse = 14 + Math.sin(now * 0.012) * 3;
            ctx.beginPath();
            ctx.arc(px, py, pulse, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Ground shadow
          ctx.beginPath();
          ctx.ellipse(px + 1, py + 8, 9, 4, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.fill();

          // Stamina arc around player disc
          const stam = side.stamina[slot.playerId] ?? 100;
          const stamColor = stam >= 70 ? '#34d399' : stam >= 45 ? '#fbbf24' : '#fb7185';
          ctx.beginPath();
          ctx.arc(px, py, 11.5, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * stam) / 100);
          ctx.strokeStyle = stamColor;
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Jersey disc with soft gradient
          const grad = ctx.createRadialGradient(px - 3, py - 3, 2, px, py, 10);
          grad.addColorStop(0, slot.positionGroup === 'GK' ? '#fef08a' : kitLight);
          grad.addColorStop(1, slot.positionGroup === 'GK' ? gkKit : kitMain);
          ctx.beginPath();
          ctx.arc(px, py, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = borderColor;
          ctx.stroke();

          // Role label inside disc
          ctx.fillStyle = '#020617';
          ctx.font = '800 7.5px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(slot.label.slice(0, 3), px, py + 0.5);

          // Tiny yellow card badge if booked
          if (yellowSet.has(slot.playerId)) {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(px + 7, py - 11, 5, 7);
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(px + 7, py - 11, 5, 7);
          }

          // Player surname pill underneath
          if (showNames && playerObj) {
            const surname = playerObj.name.split(' ').slice(-1)[0].slice(0, 11);
            ctx.font = '600 8.5px Inter, sans-serif';
            const tw = ctx.measureText(surname).width + 8;
            ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
            ctx.fillRect(px - tw / 2, py + 13, tw, 12);
            ctx.fillStyle = '#f8fafc';
            ctx.textBaseline = 'top';
            ctx.fillText(surname, px, py + 14.5);
          }
          ctx.textBaseline = 'alphabetic';
        });
      };

      drawTeam(liveSession.home, true, '#0284c7', '#7dd3fc', '#f59e0b', '#e0f2fe');
      drawTeam(liveSession.away, false, '#e11d48', '#fda4af', '#9333ea', '#ffe4e6');

      // 8. Ball motion trail & shaded football
      for (let i = 1; i < st.trail.length; i++) {
        const frac = i / st.trail.length;
        ctx.beginPath();
        ctx.moveTo(st.trail[i - 1].x, st.trail[i - 1].y);
        ctx.lineTo(st.trail[i].x, st.trail[i].y);
        ctx.strokeStyle = st.isShotVector
          ? `rgba(251, 191, 36, ${frac * 0.75})`
          : `rgba(255, 255, 255, ${frac * 0.5})`;
        ctx.lineWidth = st.isShotVector ? 3.5 : 2.2;
        ctx.stroke();
      }

      // Ball shadow & soccer ball (scales subtly & separates from shadow when lofted in mid-air!)
      const ballRadius = 5.5 + st.bz * 0.14;
      ctx.beginPath();
      ctx.ellipse(st.bx + 2 + st.bz * 0.35, st.by + 4 + st.bz * 0.35, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0.18, 0.45 - st.bz * 0.015)})`;
      ctx.fill();

      const drawBallY = st.by - st.bz * 0.45;
      ctx.beginPath();
      ctx.arc(st.bx, drawBallY, ballRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      // Pentagon dot in center
      ctx.beginPath();
      ctx.arc(st.bx, drawBallY, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();

      // 9. Broadcast Goal Celebration Banner Overlay
      if (isGoalFlashing) {
        const remaining = st.goalFlashUntil - now;
        const alpha = Math.min(1, remaining / 900);
        // Expanding goal shockwave ring
        const ringR = 16 + (1 - remaining / 2600) * 110;
        const gx = st.goalSide === 'home' ? padX + fw : padX;
        ctx.beginPath();
        ctx.arc(gx, h / 2, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${alpha * 0.65})`;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Broadcast lower-third goal banner
        const bannerW = 460;
        const bannerH = 68;
        const bx0 = (w - bannerW) / 2;
        const by0 = h / 2 - bannerH / 2;
        ctx.fillStyle = `rgba(2, 6, 23, ${alpha * 0.88})`;
        ctx.fillRect(bx0, by0, bannerW, bannerH);
        ctx.strokeStyle = `rgba(16, 185, 129, ${alpha})`;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(bx0, by0, bannerW, bannerH);

        ctx.fillStyle = `rgba(52, 211, 153, ${alpha})`;
        ctx.font = '900 24px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.goalScorerText, w / 2, by0 + 32);

        ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillText(st.goalSubText, w / 2, by0 + 54);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [liveSession, playersById, showZones, showNames, showPassLines]);

  const topRatedPlayers = useMemo(() => {
    if (!liveSession) return [];
    const combined = [
      ...Object.entries(liveSession.home.ratings).map(([id, rat]) => ({
        id,
        rat,
        clubName: liveSession.home.club.name,
        isHome: true,
      })),
      ...Object.entries(liveSession.away.ratings).map(([id, rat]) => ({
        id,
        rat,
        clubName: liveSession.away.club.name,
        isHome: false,
      })),
    ];
    return combined.sort((a, b) => b.rat - a.rat).slice(0, 6);
  }, [liveSession]);

  const filteredEvents = useMemo(() => {
    if (!liveSession) return [];
    const rev = [...liveSession.events].reverse();
    if (commentaryFilter === 'highlights') {
      return rev.filter((e) =>
        ['goal', 'save', 'shot', 'block', 'red', 'yellow', 'injury', 'counter', 'halftime', 'fulltime'].includes(e.type)
      );
    }
    if (commentaryFilter === 'tactics') {
      return rev.filter((e) =>
        ['press_broken', 'buildup', 'dribble', 'cross', 'interception', 'offside', 'tactical_foul', 'sub', 'shout'].includes(
          e.type
        )
      );
    }
    return rev;
  }, [liveSession, commentaryFilter]);

  if (!liveSession || !liveUserSide) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
        Chưa có trận đấu nào đang diễn ra. Hãy bấm <strong>Đá Vòng hiện tại</strong> ở thanh trên cùng.
      </div>
    );
  }

  const userTeam = liveSession[liveUserSide];
  const ins = userTeam.tactics.instructions;
  const totalPoss = Math.max(1, liveSession.homePossTicks + liveSession.awayPossTicks);
  const homePossPct = Math.round((liveSession.homePossTicks / totalPoss) * 100);
  const shoutCooldown = Math.max(0, 8 - (liveSession.minute - userTeam.lastShoutMinute));
  const latestEvent = liveSession.events[liveSession.events.length - 1];
  const phaseInfo = getPhaseLabel(latestEvent);

  const homeScorers = liveSession.goalScorers.filter((g) => g.teamId === liveSession.home.club.id);
  const awayScorers = liveSession.goalScorers.filter((g) => g.teamId === liveSession.away.club.id);

  const handleShout = (type: 'encourage' | 'demand_more' | 'focus' | 'calm_down' | 'praise') => {
    const ok = sendLiveShout(type);
    if (!ok) {
      setShoutFeedback(`Đợi thêm ${shoutCooldown} phút nữa để hô tiếp!`);
      window.setTimeout(() => setShoutFeedback(null), 2000);
    }
  };

  const handleSub = () => {
    if (!selectedOutSlot || !selectedInPlayer) return;
    if (makeLiveSub(selectedOutSlot, selectedInPlayer)) {
      setSelectedOutSlot('');
      setSelectedInPlayer('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Competition Banner */}
      {liveMatchContext && (
        <div
          className={`rounded-xl px-4 py-2 border flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
            liveMatchContext.type === 'ucl'
              ? 'bg-indigo-950/60 border-indigo-500/45 text-indigo-200'
              : liveMatchContext.type === 'uel'
              ? 'bg-orange-950/60 border-orange-500/45 text-orange-200'
              : liveMatchContext.type === 'domestic_cup'
              ? 'bg-amber-950/50 border-amber-500/45 text-amber-200'
              : 'bg-slate-900 border-slate-800 text-slate-300'
          }`}
        >
          <span>🏆 {liveMatchContext.title}</span>
          {liveMatchContext.isKnockout && (
            <span className="text-[11px] font-medium opacity-90">
              Vòng loại trực tiếp — Hòa sau 90&apos; phân định bằng luân lưu Penalty
            </span>
          )}
        </div>
      )}

      {/* Broadcast Scoreboard & Playback Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="min-w-[155px] text-right">
            <div className="font-bold text-lg text-sky-400">
              {liveSession.home.club.name} {liveUserSide === 'home' ? '★' : ''}
            </div>
            <div className="text-[11px] text-slate-400">
              Sân nhà • {liveSession.home.tactics.formationId}
            </div>
            {homeScorers.length > 0 && (
              <div className="mt-1 text-[11px] text-emerald-300 space-y-0.5">
                {homeScorers.map((g, i) => (
                  <div key={i}>
                    ⚽ {playersById[g.playerId]?.name.split(' ').slice(-1)[0]} {g.minute}&apos;
                  </div>
                ))}
              </div>
            )}
          </div>
          <ClubBadge club={liveSession.home.club} size="lg" />

          <div className="flex flex-col items-center">
            <div className="px-5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-2xl font-black tracking-wider">
              {liveSession.homeGoals} <span className="text-slate-600">-</span> {liveSession.awayGoals}
            </div>
            <span className="mt-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold text-xs">
              {liveSession.finished ? 'FT 90\'' : `${liveSession.minute}'`}
            </span>
          </div>

          <ClubBadge club={liveSession.away.club} size="lg" />
          <div className="min-w-[155px]">
            <div className="font-bold text-lg text-rose-400">
              {liveSession.away.club.name} {liveUserSide === 'away' ? '★' : ''}
            </div>
            <div className="text-[11px] text-slate-400">
              Sân khách • {liveSession.away.tactics.formationId}
            </div>
            {awayScorers.length > 0 && (
              <div className="mt-1 text-[11px] text-emerald-300 space-y-0.5">
                {awayScorers.map((g, i) => (
                  <div key={i}>
                    ⚽ {playersById[g.playerId]?.name.split(' ').slice(-1)[0]} {g.minute}&apos;
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSoundEnabled(!soundOn)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title={soundOn ? 'Tắt âm thanh sân vận động' : 'Bật âm thanh sân vận động'}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          {!liveSession.finished && (
            <>
              <button
                onClick={() => {
                  if (!playing && liveSession.minute === 0 && soundOn) playWhistle(false);
                  setPlaying((p) => !p);
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                {playing ? 'Tạm dừng' : 'Tiếp tục'}
              </button>
              <button
                onClick={() =>
                  setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : s === 2 ? 4 : 0.5))
                }
                className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                title="Đổi tốc độ trận đấu (0.5x ~4p • 1x Mặc định 2p • 2x ~1p • 4x ~30s)"
              >
                <FastForward className="w-3.5 h-3.5" />{' '}
                {speed === 0.5 ? '0.5x (4p)' : speed === 1 ? '1x (2p)' : speed === 2 ? '2x (1p)' : '4x (30s)'}
              </button>
              <button
                onClick={() => {
                  setPlaying(false);
                  simulateToFullTime();
                }}
                className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" /> Tới hết giờ
              </button>
            </>
          )}
          {liveSession.finished && (
            <button
              onClick={finishMatchAndAdvance}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-lg shadow-emerald-900/40"
            >
              {liveMatchContext?.isKnockout && liveSession.homeGoals === liveSession.awayGoals
                ? 'Đá luân lưu Penalty & Kết thúc →'
                : 'Kết thúc trận & Tiếp tục →'}
            </button>
          )}
        </div>
      </div>

      {/* Derby Atmosphere Broadcast Banner */}
      {liveSession.derbyInfo && (
        <div className="rounded-xl px-4 py-2.5 bg-gradient-to-r from-rose-950/80 via-amber-950/60 to-rose-950/80 border border-rose-500/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-rose-200 tracking-wide">
            🔥 ĐẠI CHIẾN: {liveSession.derbyInfo.name}
          </span>
          <span className="text-amber-200">
            Nhiệt độ sân cực cao • Tranh chấp rát hơn • Thưởng +{liveSession.derbyInfo.repReward} Uy tín HLV &amp; +{liveSession.derbyInfo.supportReward} Tinh thần khi thắng!
          </span>
        </div>
      )}

      {/* Pre-Match & Half-Time Team Talk Banner */}
      {((liveSession.minute === 0 && !preTalkDone) ||
        (liveSession.minute === 45 && !halfTalkDone)) && (
        <div className="bg-amber-950/35 border border-amber-500/40 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-amber-300">
              {liveSession.minute === 0
                ? 'Họp Phòng thay đồ Trước trận (Pre-Match Team Talk)'
                : 'Nghỉ Giữa hiệp (45\') — Nói chuyện Phòng thay đồ (Half-Time Team Talk)'}
            </span>
            <button
              onClick={() => {
                if (liveSession.minute === 0) {
                  setPreTalkDone(true);
                  if (soundOn) playWhistle(false);
                } else {
                  setHalfTalkDone(true);
                }
                setPlaying(true);
              }}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Bỏ qua & Đá ngay →
            </button>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {(
              [
                ['inspire', 'Tin tưởng tuyệt đối (+Momentum)'],
                ['demand', 'Đòi hỏi quyết tâm tối đa (+Momentum)'],
                ['focus', 'Tuyệt đối không chủ quan (-Mệt mỏi thần kinh)'],
                ['calm', 'Giữ cái đầu lạnh (Hạ nhiệt thẻ phạt)'],
              ] as const
            ).map(([tone, label]) => (
              <button
                key={tone}
                onClick={() => {
                  const phase = liveSession.minute === 0 ? 'prematch' : 'halftime';
                  applyTeamTalk(phase, tone);
                  if (phase === 'prematch') {
                    setPreTalkDone(true);
                    if (soundOn) playWhistle(false);
                  } else {
                    setHalfTalkDone(true);
                  }
                  setPlaying(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-amber-500/20 border border-amber-500/40 text-amber-100 font-medium cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Layout: Left (8 cols) = 2D Pitch + Live Commentary directly underneath; Right (4 cols) = Stats + Tactics + Subs + Data Hub */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: 2D Broadcast Pitch + Live Ticker + Full Commentary Feed right underneath */}
        <div className="xl:col-span-8 space-y-3">
          {/* 2D Broadcast Pitch Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2.5">
            {/* Pitch Top HUD Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-md border font-bold tracking-wide ${phaseInfo.color}`}>
                  {phaseInfo.label}
                </span>
                {latestEvent?.playerId && playersById[latestEvent.playerId] && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/90 border border-slate-700 text-slate-200 font-semibold">
                    ⚽ {playersById[latestEvent.playerId].name}
                    {latestEvent.ballX > 66
                      ? ' • 1/3 sân phải'
                      : latestEvent.ballX < 34
                      ? ' • 1/3 sân trái'
                      : ' • Khu vực giữa sân'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowZones((v) => !v)}
                  className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer transition ${
                    showZones
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Grid className="w-3 h-3" /> Zone 18
                </button>
                <button
                  type="button"
                  onClick={() => setShowPassLines((v) => !v)}
                  className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer transition ${
                    showPassLines
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Activity className="w-3 h-3" /> Đường bóng
                </button>
                <button
                  type="button"
                  onClick={() => setShowNames((v) => !v)}
                  className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer transition ${
                    showNames
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="w-3 h-3" /> Tên
                </button>
              </div>
            </div>

            {/* 2D High-DPI Broadcast Canvas */}
            <canvas
              ref={canvasRef}
              width={840}
              height={490}
              className="w-full h-auto rounded-lg border border-emerald-900/70 shadow-inner"
            />

            {/* FM Classic Flashing Commentary Ticker Bar right below canvas */}
            {latestEvent && (
              <div
                className={`rounded-lg px-3.5 py-2.5 border flex items-center gap-3 text-xs sm:text-sm transition-colors ${
                  latestEvent.type === 'goal'
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100 font-bold'
                    : latestEvent.type === 'red' || latestEvent.type === 'injury'
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-100 font-bold'
                    : latestEvent.type === 'save' || latestEvent.type === 'shot' || latestEvent.type === 'block'
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-100 font-semibold'
                    : 'bg-slate-950/90 border-slate-700/80 text-slate-100 font-medium'
                }`}
              >
                <span
                  className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-black tracking-wide ${
                    getEventBadge(latestEvent.type).cls
                  }`}
                >
                  {getEventBadge(latestEvent.type).tag}
                </span>
                <span className="leading-snug flex-1">{latestEvent.text}</span>
              </div>
            )}

            {/* Momentum Bar */}
            <div className="flex items-center gap-2 text-[11px] pt-0.5">
              <span className="text-sky-400 font-semibold w-28 truncate">
                {liveSession.home.club.name}
              </span>
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden relative">
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-500 z-10" />
                <div
                  className={`h-full transition-all duration-300 ${
                    liveSession.momentum >= 0 ? 'bg-sky-500' : 'bg-rose-500'
                  }`}
                  style={{
                    width: `${Math.min(50, Math.abs(liveSession.momentum) / 2)}%`,
                    marginLeft:
                      liveSession.momentum >= 0
                        ? '50%'
                        : `${50 - Math.min(50, Math.abs(liveSession.momentum) / 2)}%`,
                  }}
                />
              </div>
              <span className="text-rose-400 font-semibold w-28 text-right truncate">
                {liveSession.away.club.name}
              </span>
            </div>

            {/* Live FM Analytics Strip: Momentum Wave Chart + xG Shot Map */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {/* Momentum Wave Chart */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
                  <span className="font-bold text-slate-200">Biểu đồ Thế trận (Momentum 0–90&apos;)</span>
                  <span>
                    <span className="text-sky-400">▲ Nhà</span> / <span className="text-rose-400">▼ Khách</span>
                  </span>
                </div>
                <svg viewBox="0 0 270 54" className="w-full h-14 overflow-visible">
                  <line x1="0" y1="27" x2="270" y2="27" stroke="#334155" strokeWidth="1" strokeDasharray="2 2" />
                  <line x1="135" y1="2" x2="135" y2="52" stroke="#475569" strokeWidth="0.8" />
                  {(liveSession.momentumHistory ?? []).map((pt) => {
                    const x = (pt.minute / 90) * 268;
                    const mag = Math.min(24, (Math.abs(pt.value) / 100) * 24 + 1.5);
                    const isHomeMom = pt.value >= 0;
                    return (
                      <rect
                        key={pt.minute}
                        x={x}
                        y={isHomeMom ? 27 - mag : 27}
                        width="2.2"
                        height={mag}
                        rx="0.6"
                        fill={isHomeMom ? '#38bdf8' : '#fb7185'}
                        opacity="0.88"
                      />
                    );
                  })}
                  {liveSession.goalScorers.map((g, idx) => {
                    const gx = (g.minute / 90) * 268;
                    const isH = g.teamId === liveSession.home.club.id;
                    return (
                      <circle
                        key={idx}
                        cx={gx + 1}
                        cy={isH ? 5 : 49}
                        r="3"
                        fill="#10b981"
                        stroke="#020617"
                        strokeWidth="1"
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Live xG Shot Map */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1.5">
                  <span className="font-bold text-slate-200">Bản đồ Cú sút (xG Shot Map)</span>
                  <span>
                    <span className="text-emerald-400">● Bàn thắng</span> •{' '}
                    <span className="text-sky-400">● Nhà</span> •{' '}
                    <span className="text-rose-400">● Khách</span>
                  </span>
                </div>
                <svg viewBox="0 0 200 64" className="w-full h-14 rounded bg-emerald-950/55 border border-emerald-900/60">
                  <line x1="100" y1="0" x2="100" y2="64" stroke="#10b981" strokeOpacity="0.25" strokeWidth="1" />
                  <circle cx="100" cy="32" r="10" fill="none" stroke="#10b981" strokeOpacity="0.25" strokeWidth="1" />
                  <rect x="0" y="14" width="24" height="36" fill="none" stroke="#10b981" strokeOpacity="0.3" strokeWidth="1" />
                  <rect x="176" y="14" width="24" height="36" fill="none" stroke="#10b981" strokeOpacity="0.3" strokeWidth="1" />
                  {liveSession.events
                    .filter((ev) => ev.type === 'goal' || ev.type === 'shot' || ev.type === 'save' || ev.type === 'block')
                    .map((ev, idx) => {
                      const isHomeTeam = ev.teamId === liveSession.home.club.id;
                      const cx = Math.max(4, Math.min(196, (ev.ballX / 100) * 200));
                      const cy = Math.max(4, Math.min(60, (ev.ballY / 100) * 64));
                      const r = Math.max(2.6, Math.min(7, 2.5 + (ev.xg ?? 0.1) * 7.5));
                      const isGoal = ev.type === 'goal';
                      return (
                        <circle
                          key={idx}
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={isGoal ? '#10b981' : isHomeTeam ? '#38bdf8' : '#fb7185'}
                          fillOpacity={isGoal ? 0.95 : 0.55}
                          stroke={isGoal ? '#ffffff' : isHomeTeam ? '#bae6fd' : '#fecdd3'}
                          strokeWidth={isGoal ? 1.2 : 0.7}
                        >
                          <title>{`${ev.minute}' (xG ${(ev.xg ?? 0.08).toFixed(2)}) — ${ev.text}`}</title>
                        </circle>
                      );
                    })}
                </svg>
              </div>
            </div>
          </div>

          {/* FULL LIVE COMMENTARY PANEL DIRECTLY UNDERNEATH THE 2D SIMULATION */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-emerald-400" />
                <h3 className="font-bold text-sm">Diễn biến & Bình luận trực tiếp</h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-semibold">
                  {liveSession.events.length} tình huống
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {(
                  [
                    ['all', 'Tất cả'],
                    ['highlights', 'Điểm nhấn'],
                    ['tactics', 'Chiến thuật'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCommentaryFilter(key)}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                      commentaryFilter === key
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 text-xs">
              {filteredEvents.map((ev, idx) => {
                const badge = getEventBadge(ev.type);
                const isHomeEv = ev.teamId === liveSession.home.club.id;
                return (
                  <div
                    key={`${ev.minute}-${ev.type}-${idx}`}
                    className={`p-2.5 rounded-lg border flex items-start gap-2.5 ${
                      ev.type === 'goal'
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-100 font-semibold'
                        : ev.type === 'red' || ev.type === 'injury'
                        ? 'bg-rose-500/15 border-rose-500/45 text-rose-100 font-semibold'
                        : ev.type === 'yellow' || ev.type === 'halftime'
                        ? 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                        : ev.type === 'save' || ev.type === 'shot' || ev.type === 'block' || ev.type === 'counter'
                        ? 'bg-slate-950 border-slate-700/80 text-slate-100'
                        : ev.type === 'shout' || ev.type === 'sub'
                        ? 'bg-sky-500/10 border-sky-500/35 text-sky-200'
                        : 'bg-slate-950/65 border-slate-800/80 text-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                        isHomeEv ? 'bg-sky-400' : 'bg-rose-400'
                      }`}
                      title={isHomeEv ? liveSession.home.club.name : liveSession.away.club.name}
                    />
                    <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>
                      {badge.tag}
                    </span>
                    <div className="flex-1 leading-relaxed">
                      <span>{ev.text}</span>
                      {ev.xg !== undefined && (
                        <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-bold">
                          xG {ev.xg.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Visual Stats + Live Tactics/Subs/Shouts + Data Hub Ratings */}
        <div className="xl:col-span-4 space-y-4">
          {/* Visual Match Stats with Home vs Away Bars */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-3">
            <h3 className="font-bold text-sm">Thống kê trực tiếp</h3>
            {[
              {
                label: 'Kiểm soát bóng',
                hVal: `${homePossPct}%`,
                aVal: `${100 - homePossPct}%`,
                hNum: homePossPct,
                aNum: 100 - homePossPct,
              },
              {
                label: 'Bàn thắng kỳ vọng (xG)',
                hVal: liveSession.homeXg.toFixed(2),
                aVal: liveSession.awayXg.toFixed(2),
                hNum: liveSession.homeXg,
                aNum: liveSession.awayXg,
              },
              {
                label: 'Cú sút (Trúng đích)',
                hVal: `${liveSession.homeShots} (${liveSession.homeShotsOnTarget})`,
                aVal: `${liveSession.awayShots} (${liveSession.awayShotsOnTarget})`,
                hNum: liveSession.homeShots,
                aNum: liveSession.awayShots,
              },
              {
                label: 'Phạt góc',
                hVal: `${liveSession.homeCorners}`,
                aVal: `${liveSession.awayCorners}`,
                hNum: liveSession.homeCorners,
                aNum: liveSession.awayCorners,
              },
              {
                label: 'Phạm lỗi',
                hVal: `${liveSession.homeFouls}`,
                aVal: `${liveSession.awayFouls}`,
                hNum: liveSession.homeFouls,
                aNum: liveSession.awayFouls,
              },
            ].map((row) => {
              const total = row.hNum + row.aNum;
              const hPct = total > 0 ? Math.round((row.hNum / total) * 100) : 50;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-400">{row.hVal}</span>
                    <span className="text-slate-400 text-[11px]">{row.label}</span>
                    <span className="font-bold text-rose-400">{row.aVal}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
                    <div className="bg-sky-500 transition-all duration-300" style={{ width: `${hPct}%` }} />
                    <div className="bg-rose-500 transition-all duration-300" style={{ width: `${100 - hPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Tactical Adjustments + Subs + Shouts */}
          <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-400">
                <Sliders className="w-4 h-4" />
                <span>Chỉ đạo & Chiến thuật</span>
              </div>
              <span className="text-[11px] text-slate-400">
                Thay người: {userTeam.subsUsed} / 5
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <span className="text-slate-400 block mb-1">Tâm lý (Mentality)</span>
                <select
                  disabled={liveSession.finished}
                  value={ins.mentality}
                  onChange={(e) =>
                    tweakLiveTactics({
                      mentality: e.target.value as typeof ins.mentality,
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  <option value="very_defensive">Siêu thủ (Bus)</option>
                  <option value="defensive">Phòng ngự</option>
                  <option value="balanced">Cân bằng</option>
                  <option value="positive">Chủ động</option>
                  <option value="attacking">Tấn công tổng lực</option>
                </select>
              </div>
              <div>
                <span className="text-slate-400 block mb-1">Khối phòng ngự</span>
                <select
                  disabled={liveSession.finished}
                  value={ins.outOfPossession.lineOfEngagement}
                  onChange={(e) =>
                    tweakLiveTactics({
                      lineOfEngagement: e.target.value as 'low_block' | 'mid_block' | 'high_press',
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  <option value="high_press">High Press</option>
                  <option value="mid_block">Mid Block</option>
                  <option value="low_block">Low Block</option>
                </select>
              </div>
              <div>
                <span className="text-slate-400 block mb-1">Khi mất bóng</span>
                <select
                  disabled={liveSession.finished}
                  value={ins.inTransition.whenLost}
                  onChange={(e) =>
                    tweakLiveTactics({
                      whenLost: e.target.value as 'counter_press' | 'regroup',
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  <option value="counter_press">Counter-Press</option>
                  <option value="regroup">Regroup</option>
                </select>
              </div>
              <div>
                <span className="text-slate-400 block mb-1">Vào bóng / Câu giờ</span>
                <div className="flex gap-1.5">
                  <select
                    disabled={liveSession.finished}
                    value={ins.outOfPossession.tackling}
                    onChange={(e) =>
                      tweakLiveTactics({
                        tackling: e.target.value as 'stay_on_feet' | 'standard' | 'get_stuck_in',
                      })
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1.5"
                  >
                    <option value="stay_on_feet">An toàn</option>
                    <option value="standard">Thường</option>
                    <option value="get_stuck_in">Rát</option>
                  </select>
                  <button
                    disabled={liveSession.finished}
                    onClick={() => tweakLiveTactics({ wasteTime: !userTeam.wasteTime })}
                    className={`px-2 py-1 rounded border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                      userTeam.wasteTime
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-950 text-slate-400 border-slate-700'
                    }`}
                    title="Câu giờ bóng chết"
                  >
                    Câu giờ
                  </button>
                </div>
              </div>
            </div>

            {/* Live 11-Player Quick Status & 1-Click Sub Picker */}
            <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-400">Đội hình 11 người đang đá (Bấm để chọn thay)</span>
                <span className="text-[10px] text-slate-500">Điểm • Thể lực</span>
              </div>
              <div className="max-h-[195px] overflow-y-auto pr-1 space-y-1">
                {userTeam.tactics.startingXI.map((s) => {
                  const p = playersById[s.playerId];
                  const isRed = userTeam.redCardIds.includes(s.playerId);
                  const isYellow = userTeam.yellowCards.includes(s.playerId);
                  const stam = Math.round(userTeam.stamina[s.playerId] ?? 100);
                  const rat = (userTeam.ratings[s.playerId] ?? 6.5).toFixed(1);
                  const isPicked = selectedOutSlot === s.slotId;
                  return (
                    <button
                      key={s.slotId}
                      type="button"
                      disabled={liveSession.finished || isRed || userTeam.subsUsed >= 5}
                      onClick={() => setSelectedOutSlot(s.slotId)}
                      className={`w-full px-2 py-1 rounded-md border flex items-center justify-between gap-2 text-left transition cursor-pointer disabled:opacity-45 ${
                        isPicked
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-950/75 border-slate-800 hover:border-slate-700 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1 py-0.5 rounded bg-slate-800 text-[9px] font-bold text-emerald-400 w-7 text-center shrink-0">
                          {s.label}
                        </span>
                        <span className="truncate font-medium">
                          {p?.name.split(' ').slice(-1)[0] ?? ''}
                        </span>
                        {isYellow && <span title="Thẻ vàng">🟨</span>}
                        {isRed && <span title="Thẻ đỏ">🟥</span>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-bold text-[11px] ${
                            Number(rat) >= 7.2
                              ? 'text-emerald-400'
                              : Number(rat) < 6.2
                              ? 'text-rose-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {rat}
                        </span>
                        <div className="w-12 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              stam >= 70 ? 'bg-emerald-500' : stam >= 50 ? 'bg-amber-400' : 'bg-rose-500'
                            }`}
                            style={{ width: `${stam}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 w-7 text-right">{stam}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Substitutions */}
            <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-sky-400">
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Thay người nhanh</span>
              </div>
              <select
                disabled={liveSession.finished || userTeam.subsUsed >= 5}
                value={selectedOutSlot}
                onChange={(e) => setSelectedOutSlot(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
              >
                <option value="">-- Chọn cầu thủ ra sân --</option>
                {userTeam.tactics.startingXI
                  .filter((s) => !userTeam.redCardIds.includes(s.playerId))
                  .map((s) => {
                    const p = playersById[s.playerId];
                    const stam = Math.round(userTeam.stamina[s.playerId] ?? 100);
                    const yc = userTeam.yellowCards.includes(s.playerId) ? ' 🟨' : '';
                    return (
                      <option key={s.slotId} value={s.slotId}>
                        [{s.label}] {p?.name} ({stam}% thể lực){yc}
                      </option>
                    );
                  })}
              </select>
              <div className="flex gap-2">
                <select
                  disabled={liveSession.finished || userTeam.subsUsed >= 5}
                  value={selectedInPlayer}
                  onChange={(e) => setSelectedInPlayer(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  <option value="">-- Chọn cầu thủ dự bị vào --</option>
                  {userTeam.tactics.substitutes.map((pid) => {
                    const p = playersById[pid];
                    return (
                      <option key={pid} value={pid}>
                        [{p?.position}] {p?.name} (CA {p?.ca})
                      </option>
                    );
                  })}
                </select>
                <button
                  disabled={liveSession.finished || !selectedOutSlot || !selectedInPlayer || userTeam.subsUsed >= 5}
                  onClick={handleSub}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                >
                  Thay
                </button>
              </div>
            </div>

            {/* Touchline Shouts */}
            <div className="pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="flex items-center gap-1.5 font-semibold text-amber-400">
                  <Megaphone className="w-3.5 h-3.5" />
                  Hô ngoài đường biên
                </span>
                <span className="text-[11px] text-slate-400">
                  {shoutFeedback ?? (shoutCooldown > 0 ? `Hồi chiêu: ${shoutCooldown}'` : 'Sẵn sàng')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['encourage', 'Encourage'],
                    ['demand_more', 'Demand More'],
                    ['focus', 'Focus'],
                    ['calm_down', 'Calm Down'],
                    ['praise', 'Praise'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    disabled={liveSession.finished || shoutCooldown > 0}
                    onClick={() => handleShout(key)}
                    className="px-2.5 py-1 rounded-md bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs disabled:opacity-40 cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Data Hub: Top Match Ratings & MOTM */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-sm text-amber-400">
              <Award className="w-4 h-4" />
              <span>Data Hub — Chấm điểm xuất sắc</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {topRatedPlayers.map((item, idx) => {
                const p = playersById[item.id];
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 border ${
                      idx === 0
                        ? 'bg-amber-500/15 border-amber-500/40'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="truncate pr-1">
                      <span className="font-semibold text-slate-100">
                        {idx === 0 ? '★ ' : ''}
                        {p?.name.split(' ').slice(-1)[0] ?? ''}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate">{item.clubName}</span>
                    </div>
                    <span className="font-black text-emerald-400">{item.rat.toFixed(1)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
