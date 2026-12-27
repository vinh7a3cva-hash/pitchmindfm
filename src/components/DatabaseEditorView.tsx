import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { Player, PositionGroup } from '../types/game';

export function DatabaseEditorView() {
  const { leagues, clubsById, playersById, userClubId, editPlayerInDb, createCustomPlayer } =
    useGameStore();

  const [clubFilter, setClubFilter] = useState<string>(userClubId ?? 'ALL');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  // Edit draft state
  const [draftClubId, setDraftClubId] = useState('');
  const [draftPos, setDraftPos] = useState('CM');
  const [draftGroup, setDraftGroup] = useState<PositionGroup>('CM');
  const [draftAge, setDraftAge] = useState(24);
  const [draftCa, setDraftCa] = useState(75);
  const [draftPa, setDraftPa] = useState(82);
  const [draftVal, setDraftVal] = useState(10_000_000);
  const [draftWage, setDraftWage] = useState(50_000);

  // New player form
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPos, setNewPos] = useState('ST');
  const [newGroup, setNewGroup] = useState<PositionGroup>('ST');
  const [newAge, setNewAge] = useState(20);
  const [newCa, setNewCa] = useState(76);
  const [newPa, setNewPa] = useState(88);
  const [newClubId, setNewClubId] = useState(userClubId ?? '');

  const allClubs = useMemo(
    () => Object.values(clubsById).sort((a, b) => a.name.localeCompare(b.name)),
    [clubsById]
  );

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(playersById)
      .filter((p) => (clubFilter === 'ALL' ? true : p.clubId === clubFilter))
      .filter((p) =>
        q === '' ? true : p.name.toLowerCase().includes(q) || p.clubName.toLowerCase().includes(q)
      )
      .sort((a, b) => b.ca - a.ca)
      .slice(0, 80);
  }, [playersById, clubFilter, search]);

  const startEdit = (p: Player) => {
    setEditingId(p.id);
    setDraftClubId(p.clubId ?? allClubs[0]?.id ?? '');
    setDraftPos(p.position);
    setDraftGroup(p.positionGroup);
    setDraftAge(p.age);
    setDraftCa(p.ca);
    setDraftPa(p.pa);
    setDraftVal(p.marketValueEur);
    setDraftWage(p.weeklyWageEur);
  };

  const saveEdit = (playerId: string) => {
    editPlayerInDb(playerId, {
      clubId: draftClubId,
      position: draftPos,
      positionGroup: draftGroup,
      age: draftAge,
      ca: draftCa,
      pa: Math.max(draftCa, draftPa),
      marketValueEur: draftVal,
      weeklyWageEur: draftWage,
    });
    setEditingId(null);
  };

  const handleCreate = () => {
    if (!newName.trim() || !newClubId) return;
    createCustomPlayer(newClubId, {
      name: newName,
      position: newPos,
      positionGroup: newGroup,
      age: newAge,
      ca: newCa,
      pa: Math.max(newCa, newPa),
    });
    setNewName('');
    setShowNew(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Trình Chỉnh sửa Đội hình & Cầu thủ (Editor)</h2>
          <p className="text-xs text-slate-400">
            Chuyển CLB, sửa vị trí, tuổi, CA/PA, giá trị hoặc tạo thêm cầu thủ mới cho bất kỳ CLB nào trong 8 giải đấu.
          </p>
        </div>
        <button
          onClick={() => setShowNew((s) => !s)}
          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tạo cầu thủ mới
        </button>
      </div>

      {/* Create New Player Panel */}
      {showNew && (
        <div className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs items-end">
          <div className="col-span-2">
            <label className="text-slate-400 block mb-1">Tên cầu thủ</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="VD: Nguyễn Quang Hải..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5"
            />
          </div>
          <div>
            <label className="text-slate-400 block mb-1">CLB</label>
            <select
              value={newClubId}
              onChange={(e) => setNewClubId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5"
            >
              {allClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Nhóm / Vị trí</label>
            <select
              value={newGroup}
              onChange={(e) => {
                const g = e.target.value as PositionGroup;
                setNewGroup(g);
                setNewPos(g === 'DEF' ? 'CB' : g === 'W' ? 'RW' : g);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5"
            >
              {(['GK', 'DEF', 'DM', 'CM', 'AM', 'W', 'ST'] as PositionGroup[]).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Tuổi</label>
            <input
              type="number"
              min={16}
              max={40}
              value={newAge}
              onChange={(e) => setNewAge(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5"
            />
          </div>
          <div>
            <label className="text-slate-400 block mb-1">CA / PA</label>
            <div className="flex gap-1">
              <input
                type="number"
                min={45}
                max={99}
                value={newCa}
                onChange={(e) => setNewCa(Number(e.target.value))}
                className="w-1/2 bg-slate-950 border border-slate-700 rounded-lg px-1.5 py-1.5"
              />
              <input
                type="number"
                min={45}
                max={99}
                value={newPa}
                onChange={(e) => setNewPa(Number(e.target.value))}
                className="w-1/2 bg-slate-950 border border-slate-700 rounded-lg px-1.5 py-1.5"
              />
            </div>
          </div>
          <button
            onClick={handleCreate}
            className="py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
          >
            Thêm vào CLB
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên cầu thủ bất kỳ để sửa hoặc chuyển CLB..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-2"
            />
          </div>
          <select
            value={clubFilter}
            onChange={(e) => setClubFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
          >
            <option value="ALL">Tất cả 148 CLB ({leagues.length} giải)</option>
            {allClubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.leagueName})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-800 text-left">
                <th className="py-2 pr-2">Cầu thủ</th>
                <th className="py-2 pr-2">CLB hiện tại</th>
                <th className="py-2 pr-2">Vị trí</th>
                <th className="py-2 pr-2">Tuổi</th>
                <th className="py-2 pr-2">CA / PA</th>
                <th className="py-2 pr-2">Giá trị (€)</th>
                <th className="py-2 pr-2">Lương/tuần (€)</th>
                <th className="py-2 text-right">Sửa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredPlayers.map((p) => {
                const isEditing = editingId === p.id;
                return (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-2 font-semibold text-slate-100">{p.name}</td>
                    <td className="py-2 pr-2">
                      {isEditing ? (
                        <select
                          value={draftClubId}
                          onChange={(e) => setDraftClubId(e.target.value)}
                          className="bg-slate-950 border border-emerald-500 rounded px-2 py-1 max-w-[180px]"
                        >
                          {allClubs.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-300">{p.clubName}</span>
                      )}
                    </td>
                    <td className="py-2 pr-2">
                      {isEditing ? (
                        <select
                          value={draftGroup}
                          onChange={(e) => {
                            const g = e.target.value as PositionGroup;
                            setDraftGroup(g);
                            setDraftPos(g === 'DEF' ? 'CB' : g === 'W' ? 'RW' : g);
                          }}
                          className="bg-slate-950 border border-emerald-500 rounded px-1.5 py-1"
                        >
                          {(['GK', 'DEF', 'DM', 'CM', 'AM', 'W', 'ST'] as PositionGroup[]).map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 font-semibold">
                          {p.position}
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-2">
                      {isEditing ? (
                        <input
                          type="number"
                          min={16}
                          max={45}
                          value={draftAge}
                          onChange={(e) => setDraftAge(Number(e.target.value))}
                          className="w-14 bg-slate-950 border border-emerald-500 rounded px-1.5 py-1"
                        />
                      ) : (
                        p.age
                      )}
                    </td>
                    <td className="py-2 pr-2 font-bold">
                      {isEditing ? (
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={draftCa}
                            onChange={(e) => setDraftCa(Number(e.target.value))}
                            className="w-12 bg-slate-950 border border-emerald-500 rounded px-1 py-1"
                          />
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={draftPa}
                            onChange={(e) => setDraftPa(Number(e.target.value))}
                            className="w-12 bg-slate-950 border border-emerald-500 rounded px-1 py-1"
                          />
                        </div>
                      ) : (
                        <>
                          {p.ca} <span className="text-slate-500">/ {p.pa}</span>
                        </>
                      )}
                    </td>
                    <td className="py-2 pr-2">
                      {isEditing ? (
                        <input
                          type="number"
                          step={500000}
                          value={draftVal}
                          onChange={(e) => setDraftVal(Number(e.target.value))}
                          className="w-24 bg-slate-950 border border-emerald-500 rounded px-1.5 py-1"
                        />
                      ) : (
                        `€${(p.marketValueEur / 1_000_000).toFixed(1)}M`
                      )}
                    </td>
                    <td className="py-2 pr-2">
                      {isEditing ? (
                        <input
                          type="number"
                          step={2500}
                          value={draftWage}
                          onChange={(e) => setDraftWage(Number(e.target.value))}
                          className="w-20 bg-slate-950 border border-emerald-500 rounded px-1.5 py-1"
                        />
                      ) : (
                        `€${Math.round(p.weeklyWageEur / 1000)}K`
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {isEditing ? (
                        <button
                          onClick={() => saveEdit(p.id)}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Lưu
                        </button>
                      ) : (
                        <button
                          onClick={() => startEdit(p)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Sửa
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
