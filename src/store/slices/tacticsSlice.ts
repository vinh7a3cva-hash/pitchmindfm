import type { PositionGroup } from '../../types/game';
import { autoPickTactics, FORMATIONS, ROLES, TACTICAL_PRESETS } from '../../engine/formations';
import type { GameStore, StoreSlice } from './types';

export type TacticsSlice = Pick<
  GameStore,
  | 'setFormation'
  | 'applyStylePreset'
  | 'updateTactics'
  | 'swapStarterPlayer'
  | 'moveStarterSlotZone'
  | 'resetCustomIpZones'
  | 'updateSetPieces'
  | 'toggleSubPlayer'
  | 'autoPickUserLineup'
  | 'toggleOppositionInstruction'
>;

let autoSaveTimer: number | null = null;
function scheduleTacticsAutoSave(get: () => GameStore) {
  if (typeof window === 'undefined') return;
  if (autoSaveTimer !== null) window.clearTimeout(autoSaveTimer);
  autoSaveTimer = window.setTimeout(() => {
    autoSaveTimer = null;
    if (get().userClubId) {
      void get().saveGame();
    }
  }, 850);
}

export const createTacticsSlice: StoreSlice<TacticsSlice> = (set, get) => ({
  toggleOppositionInstruction: (key) => {
    set((s) => ({
      oppositionInstructions: {
        ...s.oppositionInstructions,
        [key]: !s.oppositionInstructions[key],
      },
    }));
    scheduleTacticsAutoSave(get);
  },
  setFormation: (formationId) => {
    const { userClubId, playersById, tacticsByClub, tacticalFamiliarity } = get();
    if (!userClubId) return;
    const current = tacticsByClub[userClubId];
    const cPlayers = Object.values(playersById).filter((p) => p.clubId === userClubId);
    const next = autoPickTactics(cPlayers, formationId, current?.styleId ?? 'gegenpress');
    next.instructions = current ? structuredClone(current.instructions) : next.instructions;
    next.setPieces = current?.setPieces;
    // Changing formation drops positionRoleDuty familiarity slightly
    set({
      tacticsByClub: { ...tacticsByClub, [userClubId]: next },
      tacticalFamiliarity: {
        ...tacticalFamiliarity,
        positionRoleDuty: Math.max(35, tacticalFamiliarity.positionRoleDuty - 10),
        marking: Math.max(40, tacticalFamiliarity.marking - 6),
      },
    });
    scheduleTacticsAutoSave(get);
  },

  applyStylePreset: (styleId) => {
    const { userClubId, tacticsByClub, tacticalFamiliarity } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const preset = TACTICAL_PRESETS[styleId];
    if (!preset) return;
    set({
      tacticsByClub: {
        ...tacticsByClub,
        [userClubId]: {
          ...tacticsByClub[userClubId],
          styleId,
          instructions: structuredClone(preset.instructions),
        },
      },
      tacticalFamiliarity: {
        ...tacticalFamiliarity,
        passingStyle: Math.max(35, tacticalFamiliarity.passingStyle - 8),
        closingDown: Math.max(35, tacticalFamiliarity.closingDown - 8),
        tempo: Math.max(35, tacticalFamiliarity.tempo - 8),
      },
    });
    scheduleTacticsAutoSave(get);
  },

  updateTactics: (tactics) => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId) return;
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: tactics } });
    scheduleTacticsAutoSave(get);
  },

  swapStarterPlayer: (slotId, newPlayerId) => {
    const { userClubId, tacticsByClub, playersById } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const incoming = playersById[newPlayerId];
    if (!incoming || (incoming.injuredWeeks ?? 0) > 0 || (incoming.suspendedMatches ?? 0) > 0) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    const targetSlot = cur.startingXI.find((s) => s.slotId === slotId);
    if (!targetSlot || targetSlot.playerId === newPlayerId) return;

    const oldPlayerId = targetSlot.playerId;
    const otherSlot = cur.startingXI.find((s) => s.playerId === newPlayerId);
    if (otherSlot) {
      // Swap two starters cleanly
      otherSlot.playerId = oldPlayerId;
      targetSlot.playerId = newPlayerId;
    } else {
      // Bring bench/reserve player into XI, push old starter onto bench
      targetSlot.playerId = newPlayerId;
      cur.substitutes = [
        oldPlayerId,
        ...cur.substitutes.filter((id) => id !== newPlayerId && id !== oldPlayerId),
      ].slice(0, 7);
    }
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
    scheduleTacticsAutoSave(get);
  },

  moveStarterSlotZone: (slotId, targetZone, mode = 'oop') => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    const slot = cur.startingXI.find((s) => s.slotId === slotId);
    if (!slot || slot.positionGroup === 'GK') return;
    if (targetZone.tier === 0) return; // GK box reserved

    // IN-POSSESSION (IP) MODE: move customIpZone independently without breaking base OOP formation!
    if (mode === 'ip') {
      slot.customIpZone = { lane: targetZone.lane, tier: targetZone.tier };
      set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
      scheduleTacticsAutoSave(get);
      return;
    }

    // OUT-OF-POSSESSION (OOP) MODE:
    // If another outfield slot is already at targetZone, swap their playerIds!
    const occupant = cur.startingXI.find(
      (s) =>
        s.slotId !== slotId &&
        s.oopZone.lane === targetZone.lane &&
        s.oopZone.tier === targetZone.tier
    );
    if (occupant) {
      const tmp = slot.playerId;
      slot.playerId = occupant.playerId;
      occupant.playerId = tmp;
      set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
      scheduleTacticsAutoSave(get);
      return;
    }

    // Move slot to new 5x5 cell and infer positionGroup, label & default valid role
    slot.oopZone = { lane: targetZone.lane, tier: targetZone.tier };
    delete slot.customIpZone;
    let newGroup: PositionGroup = slot.positionGroup;
    let newLabel = slot.label;
    if (targetZone.tier === 1) {
      newGroup = 'DEF';
      newLabel = ['LB', 'LCB', 'CB', 'RCB', 'RB'][targetZone.lane];
    } else if (targetZone.tier === 2) {
      if (targetZone.lane === 0) { newGroup = 'W'; newLabel = 'LM'; }
      else if (targetZone.lane === 4) { newGroup = 'W'; newLabel = 'RM'; }
      else if (targetZone.lane === 2) { newGroup = 'DM'; newLabel = 'DM'; }
      else { newGroup = 'CM'; newLabel = targetZone.lane === 1 ? 'LCM' : 'RCM'; }
    } else if (targetZone.tier === 3) {
      if (targetZone.lane === 0) { newGroup = 'W'; newLabel = 'AML'; }
      else if (targetZone.lane === 4) { newGroup = 'W'; newLabel = 'AMR'; }
      else { newGroup = 'AM'; newLabel = targetZone.lane === 2 ? 'AMC' : targetZone.lane === 1 ? 'LAM' : 'RAM'; }
    } else {
      newGroup = 'ST';
      newLabel = targetZone.lane <= 1 ? 'LST' : targetZone.lane >= 3 ? 'RST' : 'ST';
    }

    slot.positionGroup = newGroup;
    slot.label = newLabel;
    const validRole = Object.values(ROLES).find((r) => r.group === newGroup);
    if (validRole && ROLES[slot.roleId]?.group !== newGroup) {
      slot.roleId = validRole.id;
      slot.duty = validRole.allowedDuties[0];
    }
    cur.formationId = 'Custom';
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
    scheduleTacticsAutoSave(get);
  },

  resetCustomIpZones: () => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const cur = structuredClone(tacticsByClub[userClubId]);
    for (const s of cur.startingXI) delete s.customIpZone;
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
    scheduleTacticsAutoSave(get);
  },

  updateSetPieces: (config) => {
    const { userClubId, tacticsByClub } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    set({
      tacticsByClub: {
        ...tacticsByClub,
        [userClubId]: { ...tacticsByClub[userClubId], setPieces: config },
      },
    });
    scheduleTacticsAutoSave(get);
  },

  toggleSubPlayer: (playerId) => {
    const { userClubId, tacticsByClub, playersById } = get();
    if (!userClubId || !tacticsByClub[userClubId]) return;
    const p = playersById[playerId];
    const cur = structuredClone(tacticsByClub[userClubId]);
    if (cur.startingXI.some((s) => s.playerId === playerId)) return;
    if (cur.substitutes.includes(playerId)) {
      cur.substitutes = cur.substitutes.filter((id) => id !== playerId);
    } else if (
      cur.substitutes.length < 7 &&
      p &&
      (p.injuredWeeks ?? 0) === 0 &&
      (p.suspendedMatches ?? 0) === 0
    ) {
      cur.substitutes.push(playerId);
    }
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: cur } });
    scheduleTacticsAutoSave(get);
  },

  autoPickUserLineup: () => {
    const { userClubId, playersById, tacticsByClub } = get();
    if (!userClubId) return;
    const cur = tacticsByClub[userClubId];
    const cPlayers = Object.values(playersById).filter((p) => p.clubId === userClubId);
    const next = autoPickTactics(
      cPlayers,
      cur?.formationId ?? '4-3-3 DM Wide',
      cur?.styleId ?? 'gegenpress'
    );
    if (cur) next.instructions = structuredClone(cur.instructions);
    set({ tacticsByClub: { ...tacticsByClub, [userClubId]: next } });
    scheduleTacticsAutoSave(get);
  },

});
