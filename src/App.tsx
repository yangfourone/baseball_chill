/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Minus,
  Play,
  Trash2,
  ChevronRight,
  Trophy,
  Users,
  BarChart3,
  GripHorizontal,
  Save,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  Download,
  Upload,
  FileDown,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence, Reorder } from 'motion/react';
import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';
import {
  AppState,
  Team,
  Match,
  Player,
  BattingResult,
  InningBases,
  MatchStat
} from './types';

const STORAGE_KEY = 'baseball_app_data_v2';
const SETUP_STORAGE_KEY = 'baseball_setup_v2';
const IS_SETUP_KEY = 'baseball_is_setup_v2';

// Helper to generate Round Robin matches
const generateMatches = (teams: Team[]): Match[] => {
  const matches: Match[] = [];
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      matches.push({
        id: `match-${Date.now()}-${i}-${j}`,
        teamAId: teams[i].id,
        teamBId: teams[j].id,
        scoreA: 0,
        scoreB: 0,
        currentInning: 1,
        isBottom: false,
        teamABases: [
          { base1: false, base2: false, base3: false },
          { base1: false, base2: false, base3: false },
        ],
        teamBBases: [
          { base1: false, base2: false, base3: false },
          { base1: false, base2: false, base3: false },
        ],
        stats: {} // Initial stats are empty
      });
    }
  }
  return matches;
};

{/* Section 1: Setup - Team Cards */ }
const TEAM_COLORS = [
  { name: 'Red', class: 'bg-red-500' },
  { name: 'Blue', class: 'bg-blue-500' },
  { name: 'Green', class: 'bg-green-500' },
  { name: 'Yellow', class: 'bg-yellow-400' },
];

const getTextColor = (bgClass: string) => bgClass.replace('bg-', 'text-');

export default function App() {
  const [isSetup, setIsSetup] = useState(true);
  const [state, setState] = useState<AppState>({
    version: 1,
    teams: [],
    matches: [],
    currentMatchId: null,
    config: {
      teamCount: 2,
      playerCount: 9,
    },
  });

  // --- Setup State ---
  const [setupTeams, setSetupTeams] = useState<{ name: string, color: string }[]>([
    { name: 'A', color: 'bg-blue-500' },
    { name: 'B', color: 'bg-red-500' }
  ]);
  const [setupPlayerCount, setSetupPlayerCount] = useState(9);
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' }>({ key: 'avg', direction: 'desc' });

  const updateSetupTeamCount = (delta: number) => {
    const newCount = Math.max(2, setupTeams.length + delta);
    if (newCount > setupTeams.length) {
      setSetupTeams([...setupTeams, {
        name: String.fromCharCode(65 + setupTeams.length),
        color: TEAM_COLORS[setupTeams.length % TEAM_COLORS.length].class
      }]);
    } else if (newCount < setupTeams.length) {
      setSetupTeams(setupTeams.slice(0, -1));
    }
  };

  const startTournament = () => {
    const newTeams: Team[] = setupTeams.map((t, i) => ({
      id: `team-${i}`,
      name: t.name,
      color: t.color,
      players: Array.from({ length: setupPlayerCount }).map((_, j) => ({
        id: `player-${i}-${j}`,
        name: `選手 ${j + 1}`,
      })),
    }));

    const newMatches = generateMatches(newTeams);
    setState({
      ...state,
      teams: newTeams,
      matches: newMatches,
      currentMatchId: newMatches[0]?.id || null,
      config: {
        teamCount: setupTeams.length,
        playerCount: setupPlayerCount,
      },
    });
    setIsSetup(false);
  };

  const [standingsSort, setStandingsSort] = useState<{ key: string, direction: 'asc' | 'desc' }>({ key: 'wins', direction: 'desc' });
  const [showResetModal, setShowResetModal] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  // --- Persistence Logic ---
  useEffect(() => {
    // Load from localStorage on mount
    const savedState = localStorage.getItem(STORAGE_KEY);
    const savedSetup = localStorage.getItem(SETUP_STORAGE_KEY);
    const savedIsSetup = localStorage.getItem(IS_SETUP_KEY);

    if (savedState) {
      try {
        const parsed = JSON.parse(savedState);
        setState(parsed);
      } catch (e) {
        console.error('Failed to load state', e);
      }
    }

    if (savedSetup) {
      try {
        const parsed = JSON.parse(savedSetup);
        setSetupTeams(parsed.teams);
        setSetupPlayerCount(parsed.playerCount);
      } catch (e) {
        console.error('Failed to load setup', e);
      }
    }

    if (savedIsSetup !== null) {
      setIsSetup(savedIsSetup === 'true');
    }
  }, []);

  // Save to localStorage whenever state changes
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(IS_SETUP_KEY, isSetup.toString());
  }, [state, isSetup]);

  // Save setup config
  useEffect(() => {
    localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify({ teams: setupTeams, playerCount: setupPlayerCount }));
  }, [setupTeams, setupPlayerCount]);

  const handleExportJSON = () => {
    const data = {
      state,
      isSetup,
      setupTeams,
      setupPlayerCount,
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `baseball_chill_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const jsonString = event.target?.result as string;
        const data = JSON.parse(jsonString);

        if (data.state && data.setupTeams) {
          if (window.confirm('匯入備份將會覆蓋目前的數據，確定嗎？')) {
            // Force immediate synchronization to localStorage
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data.state));
            localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify({
              teams: data.setupTeams,
              playerCount: data.setupPlayerCount
            }));
            localStorage.setItem(IS_SETUP_KEY, data.isSetup.toString());

            // Give extra time for storage to confirm
            setTimeout(() => {
              window.location.reload();
            }, 200);
          }
        } else {
          alert('匯入失敗：檔案格式不完整');
        }
      } catch (err) {
        console.error('Import failed', err);
        alert('匯入失敗：檔案內容有誤');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  const handleExportPDF = async () => {
    if (!reportRef.current) return;
    setIsExporting(true);

    // Smooth delay for report to be fully ready in the background
    await new Promise(resolve => setTimeout(resolve, 1000));

    try {
      const pdf = new jsPDF('l', 'mm', 'a4', true);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      const addPageFromElement = async (elementId: string, isFirstPage: boolean = false) => {
        const element = document.getElementById(elementId);
        if (!element) {
          console.warn(`Element ${elementId} not found`);
          return;
        }

        const dataUrl = await toPng(element, {
          quality: 1.0,
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          skipFonts: false
        });

        if (!isFirstPage) {
          pdf.addPage('a4', 'l');
        }

        pdf.addImage(dataUrl, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      };

      // 1. Export Summary Page
      await addPageFromElement('pdf-summary-page', true);

      // 2. Export each match on its own page
      for (const match of state.matches) {
        await addPageFromElement(`pdf-match-${match.id}`);
      }

      // 3. Export Statistics Pages
      const statsChunks = [];
      const CHUNK_SIZE = 12;
      for (let i = 0; i < aggregatedData.length; i += CHUNK_SIZE) {
        statsChunks.push(aggregatedData.slice(i, i + CHUNK_SIZE));
      }

      for (let i = 0; i < statsChunks.length; i++) {
        await addPageFromElement(`pdf-stats-page-${i}`);
      }

      pdf.save(`賽事完整紀錄_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      console.error('PDF Export failed', err);
      // Detailed alert for oklch troubleshooting if it somehow persists
      if (err instanceof Error && err.message.includes('oklch')) {
        alert('PDF 匯出失敗：仍偵測到不支援的 CSS 色彩格式 (oklch)。請在電腦版 Chrome 瀏覽器重試。');
      } else {
        alert('PDF 匯出失敗，請確保賽事數據完整後重試');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleReset = () => {
    console.log('Resetting application...');
    setIsSetup(true);
    localStorage.setItem(IS_SETUP_KEY, 'true');
    setState({
      version: 1,
      teams: [],
      matches: [],
      currentMatchId: null,
      config: {
        teamCount: 2,
        playerCount: 9,
      },
    });
    localStorage.removeItem(STORAGE_KEY);
    setShowResetModal(false);
  };

  const teamStats = useMemo(() => {
    const stats: Record<string, { wins: number, losses: number, scored: number, allowed: number }> = {};
    state.teams.forEach(t => {
      stats[t.id] = { wins: 0, losses: 0, scored: 0, allowed: 0 };
    });

    state.matches.forEach(m => {
      stats[m.teamAId].scored += m.scoreA;
      stats[m.teamAId].allowed += m.scoreB;
      stats[m.teamBId].scored += m.scoreB;
      stats[m.teamBId].allowed += m.scoreA;

      if (m.scoreA > m.scoreB) {
        stats[m.teamAId].wins += 1;
        stats[m.teamBId].losses += 1;
      } else if (m.scoreB > m.scoreA) {
        stats[m.teamBId].wins += 1;
        stats[m.teamAId].losses += 1;
      }
    });

    const data = state.teams.map(t => ({
      id: t.id,
      name: t.name,
      color: t.color,
      ...stats[t.id]
    }));

    return [...data].sort((a, b) => {
      const k = standingsSort.key as keyof typeof a;
      if (a[k] < b[k]) return standingsSort.direction === 'asc' ? -1 : 1;
      if (a[k] > b[k]) return standingsSort.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [state.teams, state.matches, standingsSort]);

  const handleStandingsSort = (key: string) => {
    setStandingsSort(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
    }));
  };

  const currentMatch = useMemo(() =>
    state.matches.find(m => m.id === state.currentMatchId),
    [state.matches, state.currentMatchId]);

  const teamA = useMemo(() =>
    state.teams.find(t => t.id === currentMatch?.teamAId),
    [state.teams, currentMatch]);

  const teamB = useMemo(() =>
    state.teams.find(t => t.id === currentMatch?.teamBId),
    [state.teams, currentMatch]);

  const getPlayerStats = (match: Match, playerId: string): MatchStat => {
    return match.stats[playerId] || {
      inningBatting: [null, null, null],
      assists: 0,
      catches: 0
    };
  };

  const updateMatchProgress = (delta: 'next' | 'prev') => {
    if (!currentMatch) return;
    let inning = currentMatch.currentInning;
    let bottom = currentMatch.isBottom;
    let isFinal = currentMatch.isFinal;

    if (delta === 'next') {
      if (!isFinal) {
        if (!bottom) {
          bottom = true;
        } else if (inning < 3) {
          inning++;
          bottom = false;
        } else {
          isFinal = true;
        }
      }
    } else {
      if (isFinal) {
        isFinal = false;
        inning = 3;
        bottom = true;
      } else {
        if (bottom) {
          bottom = false;
        } else if (inning > 1) {
          inning--;
          bottom = true;
        }
      }
    }

    setState(prev => ({
      ...prev,
      matches: prev.matches.map(m => m.id === state.currentMatchId
        ? { ...m, currentInning: inning, isBottom: bottom, isFinal }
        : m
      )
    }));
  };

  const updatePlayerBatting = (playerId: string, inning: number, result: BattingResult) => {
    setState(prev => ({
      ...prev,
      matches: prev.matches.map(m => m.id === state.currentMatchId
        ? {
          ...m,
          stats: {
            ...m.stats,
            [playerId]: {
              ...getPlayerStats(m, playerId),
              inningBatting: getPlayerStats(m, playerId).inningBatting.map((r, i) => i === inning ? result : r) as [BattingResult, BattingResult, BattingResult]
            }
          }
        }
        : m
      )
    }));
  };

  const updatePlayerFielding = (playerId: string, type: 'assists' | 'catches', delta: number) => {
    setState(prev => ({
      ...prev,
      matches: prev.matches.map(m => m.id === state.currentMatchId
        ? {
          ...m,
          stats: {
            ...m.stats,
            [playerId]: {
              ...getPlayerStats(m, playerId),
              [type]: Math.max(0, getPlayerStats(m, playerId)[type] + delta)
            }
          }
        }
        : m
      )
    }));
  };

  const updateMatchScore = (side: 'A' | 'B', delta: number) => {
    setState(prev => ({
      ...prev,
      matches: prev.matches.map(m => m.id === state.currentMatchId
        ? { ...m, [side === 'A' ? 'scoreA' : 'scoreB']: Math.max(0, m[side === 'A' ? 'scoreA' : 'scoreB'] + delta) }
        : m
      )
    }));
  };

  const toggleBase = (side: 'A' | 'B', inning: number, base: keyof InningBases) => {
    setState(prev => ({
      ...prev,
      matches: prev.matches.map(m => m.id === state.currentMatchId
        ? {
          ...m,
          [side === 'A' ? 'teamABases' : 'teamBBases']: (side === 'A' ? m.teamABases : m.teamBBases).map((b, i) =>
            i === inning ? { ...b, [base]: !b[base] } : b
          )
        }
        : m
      )
    }));
  };

  const handleReorderMatches = (newOrder: Match[]) => {
    setState(prev => ({
      ...prev,
      matches: newOrder
    }));
  };

  const handleSwapTeams = (matchId: string) => {
    setState(prev => ({
      ...prev,
      matches: prev.matches.map(m => {
        if (m.id === matchId) {
          return {
            ...m,
            teamAId: m.teamBId,
            teamBId: m.teamAId,
            scoreA: m.scoreB,
            scoreB: m.scoreA,
            teamABases: m.teamBBases,
            teamBBases: m.teamABases,
          };
        }
        return m;
      })
    }));
  };

  const handleSort = (key: string) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc'
    }));
  };

  const aggregatedData = useMemo(() => {
    const data = state.teams.flatMap(team => team.players.map(player => {
      const stats = state.matches.reduce((acc, m) => {
        const s = m.stats[player.id];
        if (!s) return acc;
        return {
          absCount: acc.absCount + s.inningBatting.filter(b => b !== null).length,
          hits: acc.hits + s.inningBatting.filter(b => b === 'H' || b === '2H' || b === 'HR').length,
          hrs: acc.hrs + s.inningBatting.filter(b => b === 'HR').length,
          ks: acc.ks + s.inningBatting.filter(b => b === 'K').length,
          assists: acc.assists + s.assists,
          catches: acc.catches + s.catches
        };
      }, { absCount: 0, hits: 0, hrs: 0, ks: 0, assists: 0, catches: 0 });

      const avgNum = stats.absCount > 0 ? (stats.hits / stats.absCount) : 0;
      const avgStr = stats.absCount > 0 ? avgNum.toFixed(3).replace(/^0/, '') : '.000';

      return {
        id: player.id,
        name: player.name,
        teamName: team.name,
        abs: stats.absCount,
        hits: stats.hits,
        hrs: stats.hrs,
        avg: avgNum,
        avgStr,
        ks: stats.ks,
        assists: stats.assists,
        catches: stats.catches
      };
    }));

    return [...data].sort((a, b) => {
      const aVal = a[sortConfig.key as keyof typeof a];
      const bVal = b[sortConfig.key as keyof typeof b];
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [state.teams, state.matches, sortConfig]);

  if (isSetup) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] p-6 lg:p-12 font-sans">
        <div className="max-w-xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100"
          >
            <div className="flex items-center gap-3 mb-8">
              <div className="p-3 bg-green-50 rounded-2xl">
                <Trophy className="w-8 h-8 text-green-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900 line-height-tight">賽事啟動設定</h1>
                <p className="text-sm text-gray-500">輸入隊伍資訊以開始紀錄</p>
              </div>
            </div>

            <div className="space-y-6">
              {/* Team Count */}
              <div className="space-y-3">
                <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">隊伍數量</label>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl">
                  <span className="font-medium text-gray-700">{setupTeams.length} 隊</span>
                  <div className="flex gap-2">
                    <button onClick={() => updateSetupTeamCount(-1)} className="p-2 hover:bg-gray-200 rounded-xl transition-colors">
                      <Minus className="w-5 h-5" />
                    </button>
                    <button onClick={() => updateSetupTeamCount(1)} className="p-2 hover:bg-gray-200 rounded-xl transition-colors">
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Player Count */}
              <div className="space-y-3">
                <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">每隊人數</label>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl">
                  <span className="font-medium text-gray-700">{setupPlayerCount} 人</span>
                  <div className="flex gap-2">
                    <button onClick={() => setSetupPlayerCount(prev => Math.max(1, prev - 1))} className="p-2 hover:bg-gray-200 rounded-xl transition-colors">
                      <Minus className="w-5 h-5" />
                    </button>
                    <button onClick={() => setSetupPlayerCount(prev => prev + 1)} className="p-2 hover:bg-gray-200 rounded-xl transition-colors">
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Team Names & Colors */}
              <div className="space-y-3">
                <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">隊伍設定</label>
                <div className="grid gap-4">
                  {setupTeams.map((t, i) => (
                    <div key={i} className="flex gap-2">
                      <div className="flex-1">
                        <input
                          value={t.name}
                          onChange={(e) => {
                            const newTeams = [...setupTeams];
                            newTeams[i].name = e.target.value;
                            setSetupTeams(newTeams);
                          }}
                          className="w-full p-4 bg-gray-50 rounded-2xl border-none focus:ring-2 focus:ring-green-500 transition-all outline-none"
                          placeholder={`隊伍 ${i + 1} 名稱`}
                        />
                      </div>
                      <div className="flex items-center gap-1.5 p-2 bg-gray-50 rounded-2xl overflow-x-auto scrollbar-hide max-w-[140px]">
                        {TEAM_COLORS.map(color => (
                          <button
                            key={color.class}
                            onClick={() => {
                              const newTeams = [...setupTeams];
                              newTeams[i].color = color.class;
                              setSetupTeams(newTeams);
                            }}
                            className={`w-6 h-6 rounded-full shrink-0 transition-all ${color.class} ${t.color === color.class ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'opacity-40 hover:opacity-100'}`}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={startTournament}
                className="w-full py-5 bg-black text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-gray-800 transition-all transform active:scale-[0.98]"
              >
                開始比賽紀錄 <Play className="w-5 h-5 fill-current" />
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // --- Dashboard Sub-components ---

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#141414] font-sans overflow-x-hidden pb-12">
      {/* Header */}
      <header className="bg-white border-b border-gray-100 p-4 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div
            onClick={() => {
              console.log('Reset modal requested');
              setShowResetModal(true);
            }}
            className="flex items-center gap-2 group hover:opacity-70 transition-all active:scale-95 cursor-pointer select-none"
          >
            <Trophy className="w-6 h-6 text-green-600 group-hover:rotate-12 transition-transform" />
            <h1 className="font-bold tracking-tight text-lg hidden sm:block">新竹樂樂棒 Chill</h1>
            <h1 className="font-bold tracking-tight text-lg sm:hidden">Chill</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJSON}
              className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-100 transition-all active:scale-95 border border-gray-200 shadow-sm"
              title="儲存備份檔案 (JSON)"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">備份</span>
            </button>

            <label
              className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 text-gray-700 rounded-xl font-bold text-sm hover:bg-gray-100 transition-all active:scale-95 border border-gray-200 shadow-sm cursor-pointer"
              title="讀取備份檔案 (JSON)"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">還原</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImportJSON}
              />
            </label>
          </div>
        </div>
      </header>

      {/* Reset Confirmation Modal */}
      <AnimatePresence>
        {showResetModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowResetModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-sm bg-white rounded-[32px] p-8 shadow-2xl border border-gray-100 overflow-hidden"
            >
              <div className="flex flex-col items-center text-center space-y-6">
                <div className="p-4 bg-red-50 rounded-full">
                  <RotateCcw className="w-10 h-10 text-red-500" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-black text-gray-900">確定要重新設定嗎？</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">
                    這項操作將會結束目前的比賽並清空所有球隊數據，確認後無法恢復。
                  </p>
                </div>
                <div className="flex flex-col gap-3 w-full">
                  <button
                    onClick={handleReset}
                    className="w-full py-4 bg-red-500 text-white rounded-2xl font-black text-base shadow-xl shadow-red-200 hover:bg-red-600 active:scale-[0.98] transition-all"
                  >
                    確定重設
                  </button>
                  <button
                    onClick={() => setShowResetModal(false)}
                    className="w-full py-4 bg-gray-100 text-gray-500 rounded-2xl font-bold hover:bg-gray-200 active:scale-[0.98] transition-all"
                  >
                    先不要
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <main className="max-w-full mx-auto p-2 lg:p-4 space-y-6">

        {/* Section 1: Match Schedule & Team Standings */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 px-2">
          {/* Left: Schedule */}
          <div className="lg:col-span-9 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <ChevronRight className="w-4 h-4 text-green-500" />
              對戰排程 (拖曳可進行排序 / 點擊可切換主客隊)
            </h2>
            <Reorder.Group
              axis="x"
              values={state.matches}
              onReorder={handleReorderMatches}
              className="flex gap-4 overflow-x-auto pb-4 min-h-[140px]"
            >
              {state.matches.map((match, index) => {
                const tA = state.teams.find(t => t.id === match.teamAId);
                const tB = state.teams.find(t => t.id === match.teamBId);
                const isActive = state.currentMatchId === match.id;

                return (
                  <Reorder.Item
                    key={match.id}
                    value={match}
                    initial={false}
                    whileDrag={{ scale: 1.1, zIndex: 50 }}
                    className={`flex-none w-48 p-4 rounded-2xl cursor-grab active:cursor-grabbing shadow-sm border transition-shadow ${isActive
                      ? 'bg-black text-white shadow-xl'
                      : 'bg-white border-gray-100'
                      }`}
                    onClick={() => setState(prev => ({ ...prev, currentMatchId: match.id }))}
                  >
                    <div className="flex justify-between items-center mb-2">
                      <GripHorizontal className={`w-4 h-4 ${isActive ? 'text-gray-600' : 'text-gray-300'}`} />
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase opacity-50">Match #{index + 1}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSwapTeams(match.id);
                          }}
                          className={`p-1 rounded transition-colors ${isActive ? 'hover:bg-gray-800 text-gray-400 hover:text-white' : 'hover:bg-gray-100 text-gray-400 hover:text-gray-700'}`}
                          title="主客隊互換"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-sm">
                        <span className="truncate max-w-[80px] flex items-center gap-1.5">
                          <div className={`w-1.5 h-1.5 rounded-full ${tA?.color}`} />
                          {tA?.name}
                        </span>
                        <span className="font-mono text-lg">{match.scoreA}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="truncate max-w-[80px] flex items-center gap-1.5">
                          <div className={`w-1.5 h-1.5 rounded-full ${tB?.color}`} />
                          {tB?.name}
                        </span>
                        <span className="font-mono text-lg">{match.scoreB}</span>
                      </div>
                    </div>
                  </Reorder.Item>
                );
              })}
            </Reorder.Group>
          </div>

          {/* Right: Team Standings */}
          <div className="lg:col-span-3 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400 flex items-center gap-2">
              <ChevronRight className="w-4 h-4 text-green-500" />
              隊伍戰績統計
            </h2>
            <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="p-2 text-left font-bold text-gray-400">隊伍</th>
                    {[
                      { key: 'wins', label: '勝' },
                      { key: 'losses', label: '敗' },
                      { key: 'scored', label: '得分' },
                      { key: 'allowed', label: '失分' }
                    ].map(col => (
                      <th
                        key={col.key}
                        onClick={() => handleStandingsSort(col.key)}
                        className="p-2 text-center font-bold text-gray-400 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          {col.label}
                          {standingsSort.key === col.key && (
                            standingsSort.direction === 'desc' ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronUp className="w-2.5 h-2.5" />
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {teamStats.map(stat => (
                    <tr key={stat.id} className="hover:bg-gray-50">
                      <td className="p-2 font-bold flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${stat.color}`} />
                        {stat.name}
                      </td>
                      <td className="p-2 text-center font-mono font-bold text-green-600">{stat.wins}</td>
                      <td className="p-2 text-center font-mono text-red-400">{stat.losses}</td>
                      <td className="p-2 text-center font-mono">{stat.scored}</td>
                      <td className="p-2 text-center font-mono">{stat.allowed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Section 2: Match Recorder */}
        {currentMatch && teamA && teamB && (
          <section className="space-y-4">
            {/* Inning Progress & Base Tracker Unified Bar */}
            <div className="bg-[#141414] text-white p-3 rounded-2xl flex flex-wrap items-center justify-between gap-4 shadow-xl border border-gray-800">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => updateMatchProgress('prev')}
                  className="p-2 hover:bg-gray-800 rounded-xl transition-colors disabled:opacity-20"
                  disabled={currentMatch.currentInning === 1 && !currentMatch.isBottom}
                >
                  <Minus className="w-5 h-5" />
                </button>

                {/* Team A Bases (Left) */}
                <div className="flex items-center gap-6 border-r border-gray-800 pr-6">
                  <div className="hidden sm:block text-right">
                    <div className="text-[9px] font-bold uppercase text-white">{teamA.name}</div>
                    <div className="text-[10px] font-bold text-gray-500 uppercase">殘壘</div>
                  </div>
                  <div className="flex gap-4">
                    {[0, 1].map(inningIdx => (
                      <div key={inningIdx} className="scale-75 origin-center">
                        <div className="text-[10px] font-mono text-gray-500 text-center mb-1">{inningIdx + 1}局</div>
                        <div className="relative w-12 h-12 flex items-center justify-center">
                          <div className="w-8 h-8 border border-gray-700 rotate-45" />
                          <button onClick={() => toggleBase('A', inningIdx, 'base2')} className={`absolute top-0 w-4 h-4 rounded-sm rotate-45 border transition-all ${currentMatch.teamABases[inningIdx].base2 ? 'bg-green-500 border-green-400' : 'bg-transparent border-gray-700'}`} />
                          <button onClick={() => toggleBase('A', inningIdx, 'base1')} className={`absolute right-0 w-4 h-4 rounded-sm rotate-45 border transition-all ${currentMatch.teamABases[inningIdx].base1 ? 'bg-green-500 border-green-400' : 'bg-transparent border-gray-700'}`} />
                          <button onClick={() => toggleBase('A', inningIdx, 'base3')} className={`absolute left-0 w-4 h-4 rounded-sm rotate-45 border transition-all ${currentMatch.teamABases[inningIdx].base3 ? 'bg-green-500 border-green-400' : 'bg-transparent border-gray-700'}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-center flex-1 min-w-[120px]">
                <div className="flex items-center justify-center gap-4">
                  <div className="text-right">
                    <div className="text-xl font-bold font-mono text-white">{currentMatch.scoreA}</div>
                    <div className="text-[8px] uppercase tracking-tighter text-gray-500">Visitor</div>
                  </div>

                  <div className="px-4 border-x border-gray-800">
                    <div className="text-2xl font-black font-mono leading-none">
                      {currentMatch.isFinal ? 'FINAL' : `${currentMatch.currentInning}${currentMatch.isBottom ? '▼' : '▲'}`}
                    </div>
                    <div className="text-[10px] font-bold text-green-500 uppercase tracking-widest mt-1">
                      {currentMatch.isFinal ? 'MATCH END' : (currentMatch.isBottom ? 'BOTTOM' : 'TOP')}
                    </div>
                  </div>

                  <div className="text-left">
                    <div className="text-xl font-bold font-mono text-white">{currentMatch.scoreB}</div>
                    <div className="text-[8px] uppercase tracking-tighter text-gray-500">Home</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                {/* Team B Bases (Right) */}
                <div className="flex items-center gap-6 border-l border-gray-800 pl-6">
                  <div className="flex gap-4">
                    {[0, 1].map(inningIdx => (
                      <div key={inningIdx} className="scale-75 origin-center">
                        <div className="text-[10px] font-mono text-gray-500 text-center mb-1">{inningIdx + 1}局</div>
                        <div className="relative w-12 h-12 flex items-center justify-center">
                          <div className="w-8 h-8 border border-gray-700 rotate-45" />
                          <button onClick={() => toggleBase('B', inningIdx, 'base2')} className={`absolute top-0 w-4 h-4 rounded-sm rotate-45 border transition-all ${currentMatch.teamBBases[inningIdx].base2 ? 'bg-green-500 border-green-400' : 'bg-transparent border-gray-700'}`} />
                          <button onClick={() => toggleBase('B', inningIdx, 'base1')} className={`absolute right-0 w-4 h-4 rounded-sm rotate-45 border transition-all ${currentMatch.teamBBases[inningIdx].base1 ? 'bg-green-500 border-green-400' : 'bg-transparent border-gray-700'}`} />
                          <button onClick={() => toggleBase('B', inningIdx, 'base3')} className={`absolute left-0 w-4 h-4 rounded-sm rotate-45 border transition-all ${currentMatch.teamBBases[inningIdx].base3 ? 'bg-green-500 border-green-400' : 'bg-transparent border-gray-700'}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-[9px] font-bold uppercase text-white">{teamB.name}</div>
                    <div className="text-[10px] font-bold text-gray-500 uppercase">殘壘</div>
                  </div>
                </div>

                <button
                  onClick={() => updateMatchProgress('next')}
                  className="p-2 hover:bg-gray-800 rounded-xl transition-colors disabled:opacity-20"
                  disabled={currentMatch.isFinal}
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Side-by-Side Recorder Tables */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {[{ team: teamA, side: 'A' as const }, { team: teamB, side: 'B' as const }].map(({ team, side }) => {
                const isOffense = !currentMatch.isFinal && ((side === 'A' && !currentMatch.isBottom) || (side === 'B' && currentMatch.isBottom));

                return (
                  <div
                    key={team.id}
                    className={`bg-white rounded-2xl p-4 shadow-sm border transition-all overflow-hidden ${isOffense ? 'ring-2 ring-green-500 border-green-500 z-10' : 'border-gray-200'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full ${team.color}`} />
                        <h3 className="font-bold text-sm truncate max-w-[120px]">{team.name}</h3>
                        {isOffense && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-green-500 text-white rounded-md font-black uppercase tracking-widest animate-pulse">AT BAT</span>
                        )}
                      </div>

                      {/* Compact Score Control */}
                      <div className="flex items-center gap-2 bg-gray-50 rounded-lg p-1 scale-90">
                        <button onClick={() => updateMatchScore(side, -1)} className="p-1 hover:bg-gray-200 rounded"><Minus className="w-3 h-3" /></button>
                        <span className="font-mono font-bold text-xs w-4 text-center">{side === 'A' ? currentMatch.scoreA : currentMatch.scoreB}</span>
                        <button onClick={() => updateMatchScore(side, 1)} className="p-1 hover:bg-gray-200 rounded"><Plus className="w-3 h-3" /></button>
                      </div>
                    </div>

                    <div className="overflow-x-auto text-[11px]">
                      <table className="w-full min-w-[500px]">
                        <thead>
                          <tr className="text-left border-b border-gray-50">
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 w-8 text-center">棒</th>
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 w-16 px-1">選手</th>
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 text-center">1</th>
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 text-center">2</th>
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 text-center">3</th>
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 text-center">阻</th>
                            <th className="pb-2 text-[9px] font-bold uppercase text-gray-400 text-center">接</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {team.players.map((player, pIdx) => {
                            const stats = getPlayerStats(currentMatch, player.id);
                            return (
                              <tr key={player.id} className="group hover:bg-gray-50 transition-colors">
                                <td className="py-2 text-[10px] font-mono text-gray-400 text-center">{pIdx + 1}</td>
                                <td className="py-2 px-1">
                                  <input
                                    value={player.name}
                                    onChange={(e) => {
                                      const newTeams = [...state.teams];
                                      const t = newTeams.find(t => t.id === team.id);
                                      if (t) t.players[pIdx].name = e.target.value;
                                      setState({ ...state, teams: newTeams });
                                    }}
                                    className="w-full bg-transparent border-none outline-none font-medium truncate focus:bg-white focus:ring-1 focus:ring-green-300 rounded px-1 -ml-1 transition-all"
                                  />
                                </td>
                                {[0, 1, 2].map(inningNum => (
                                  <td key={inningNum} className="py-2 px-0.5">
                                    <div className={`flex justify-center gap-0.5`}>
                                      {['H', '2H', 'HR', 'K', 'O'].map(res => (
                                        <button
                                          key={res}
                                          onClick={() => updatePlayerBatting(player.id, inningNum, stats.inningBatting[inningNum] === res ? null : res as BattingResult)}
                                          className={`w-6 h-6 rounded flex items-center justify-center text-[9px] font-black transition-all border ${stats.inningBatting[inningNum] === res
                                            ? 'bg-green-500 border-green-600 text-white'
                                            : 'bg-white border-gray-100 text-gray-400 hover:border-gray-300'
                                            }`}
                                        >
                                          {res}
                                        </button>
                                      ))}
                                    </div>
                                  </td>
                                ))}
                                <td className="py-2">
                                  <div className={`flex items-center justify-center gap-1`}>
                                    <button onClick={() => updatePlayerFielding(player.id, 'assists', -1)} className="p-0.5 hover:bg-gray-100 rounded"><Minus className="w-2.5 h-2.5 text-gray-400" /></button>
                                    <span className="font-mono w-3 text-center">{stats.assists}</span>
                                    <button onClick={() => updatePlayerFielding(player.id, 'assists', 1)} className="p-0.5 hover:bg-gray-100 rounded"><Plus className="w-2.5 h-2.5 text-gray-400" /></button>
                                  </div>
                                </td>
                                <td className="py-2">
                                  <div className={`flex items-center justify-center gap-1`}>
                                    <button onClick={() => updatePlayerFielding(player.id, 'catches', -1)} className="p-0.5 hover:bg-gray-100 rounded"><Minus className="w-2.5 h-2.5 text-gray-400" /></button>
                                    <span className="font-mono w-3 text-center">{stats.catches}</span>
                                    <button onClick={() => updatePlayerFielding(player.id, 'catches', 1)} className="p-0.5 hover:bg-gray-100 rounded"><Plus className="w-2.5 h-2.5 text-gray-400" /></button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 3: Summary Table */}
        <section className="space-y-4 px-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-green-600" />
              <h2 className="text-lg font-bold">全員數據總表 (累計統計)</h2>
            </div>
            <button
              onClick={handleExportPDF}
              disabled={isExporting}
              className="flex items-center gap-2 px-6 py-3 bg-black text-white rounded-2xl font-bold text-sm hover:bg-gray-800 transition-all transform active:scale-95 disabled:opacity-50 shadow-lg shadow-gray-200"
            >
              {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              匯出 PDF 報表
            </button>
          </div>

          <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-gray-100">
            <div className="overflow-x-auto text-xs px-2">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 text-left">
                    <th className="p-3 font-bold uppercase text-gray-400 border-r border-gray-100">隊伍</th>
                    <th className="p-3 font-bold uppercase text-gray-400">選手</th>
                    {[
                      { key: 'abs', label: '打數' },
                      { key: 'hits', label: '安打' },
                      { key: 'hrs', label: 'HR' },
                      { key: 'avg', label: '打擊率' },
                      { key: 'ks', label: '三振' },
                      { key: 'assists', label: '阻殺' },
                      { key: 'catches', label: '接殺' }
                    ].map(col => (
                      <th
                        key={col.key}
                        onClick={() => handleSort(col.key)}
                        className="p-3 font-bold uppercase text-gray-400 text-center cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center justify-center gap-1">
                          {col.label}
                          {sortConfig.key === col.key ? (
                            sortConfig.direction === 'desc' ? <ChevronDown className="w-3 h-3 text-green-500" /> : <ChevronUp className="w-3 h-3 text-green-500" />
                          ) : (
                            <div className="w-3" />
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {aggregatedData.map((row) => (
                    <tr key={row.id} className="hover:bg-green-50/30 transition-colors">
                      <td className="p-3 font-bold text-gray-400 border-r border-gray-100 whitespace-nowrap">{row.teamName}</td>
                      <td className="p-3 font-medium text-sm">{row.name}</td>
                      <td className="p-3 text-sm font-mono text-center">{row.abs}</td>
                      <td className="p-3 text-sm font-mono text-center">{row.hits}</td>
                      <td className="p-3 text-sm font-mono text-center text-orange-600 font-bold">{row.hrs}</td>
                      <td className="p-3 text-sm font-mono text-center font-bold">{row.avgStr}</td>
                      <td className="p-3 text-sm font-mono text-center text-red-400">{row.ks}</td>
                      <td className="p-3 text-sm font-mono text-center">{row.assists}</td>
                      <td className="p-3 text-sm font-mono text-center">{row.catches}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

      </main>

      {/* Hidden Export Wrapper - Used for PDF Generation */}
      {/* We use visibility: hidden but keep them in DOM for capture */}
      <div className="fixed top-0 left-0 w-full pointer-events-none opacity-0 overflow-hidden" style={{ color: '#1a1a1a', zIndex: -1 }}>
        <div ref={reportRef} className="bg-white">
          {/* Page 1: Summary Page */}
          <div id="pdf-summary-page" className="p-6 bg-white" style={{ width: '1414px', backgroundColor: '#ffffff', minHeight: '1000px' }}>
            <div className="text-center space-y-2 pb-4 mb-6" style={{ borderBottom: '6px solid #f3f4f6' }}>
              <h1 className="text-5xl font-black tracking-tight" style={{ color: '#111827' }}>新竹樂樂棒 Chill 賽事總報表</h1>
              <p className="font-mono text-lg tracking-widest" style={{ color: '#6b7280' }}>
                正式賽事紀錄表 • {new Date().toLocaleString('zh-TW')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-10">
              <div className="space-y-6">
                <h2 className="text-2xl font-black pl-4" style={{ borderLeft: '10px solid #10b981' }}>隊伍戰績排名</h2>
                <table className="w-full text-base border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: '#f9fafb', borderBottom: '4px solid #e5e7eb' }}>
                      <th className="p-4 text-left font-black">隊伍名稱</th>
                      <th className="p-4 text-center font-black">勝</th>
                      <th className="p-4 text-center font-black">敗</th>
                      <th className="p-4 text-center font-black">得分</th>
                      <th className="p-4 text-center font-black">失分</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamStats.map(s => (
                      <tr key={s.id} style={{ borderBottom: '2px solid #f1f5f9' }}>
                        <td className="p-4 font-bold text-lg">{s.name}</td>
                        <td className="p-4 text-center font-mono font-black text-xl" style={{ color: '#059669' }}>{s.wins}</td>
                        <td className="p-4 text-center font-mono font-black text-xl" style={{ color: '#ef4444' }}>{s.losses}</td>
                        <td className="p-4 text-center font-mono text-lg">{s.scored}</td>
                        <td className="p-4 text-center font-mono text-lg">{s.allowed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-6">
                <h2 className="text-2xl font-black pl-4" style={{ borderLeft: '10px solid #10b981' }}>對戰組合一覽</h2>
                <div className="grid gap-4">
                  {state.matches.map((m, i) => {
                    const tA = state.teams.find(t => t.id === m.teamAId);
                    const tB = state.teams.find(t => t.id === m.teamBId);
                    return (
                      <div key={m.id} className="p-5 rounded-[24px] flex justify-between items-center" style={{ backgroundColor: '#f9fafb', border: '2px solid #e5e7eb' }}>
                        <span className="font-black text-xl italic" style={{ opacity: 0.2 }}>#{i + 1}</span>
                        <div className="flex items-center gap-8 flex-1 justify-center font-mono">
                          <span className="font-black text-xl" style={{ color: '#374151' }}>{tA?.name}</span>
                          <div className="flex items-center gap-4">
                            <span className="text-3xl font-black" style={{ color: '#111827' }}>{m.scoreA}</span>
                            <span className="text-xl font-bold" style={{ color: '#9ca3af' }}>:</span>
                            <span className="text-3xl font-black" style={{ color: '#111827' }}>{m.scoreB}</span>
                          </div>
                          <span className="font-black text-xl" style={{ color: '#374151' }}>{tB?.name}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Individual Match Detail Pages */}
          {state.matches.map((m, matchIdx) => {
            const tA = state.teams.find(t => t.id === m.teamAId);
            const tB = state.teams.find(t => t.id === m.teamBId);
            if (!tA || !tB) return null;

            return (
              <div key={m.id} id={`pdf-match-${m.id}`} className="p-6 bg-white" style={{ width: '1414px', backgroundColor: '#ffffff', minHeight: '1000px', display: 'flex', flexDirection: 'column' }}>
                <div className="flex justify-between items-center border-b-8 border-gray-100 pb-4 mb-4">
                  <h2 className="text-4xl font-black">第 {matchIdx + 1} 場對戰紀錄報告</h2>
                  <div className="font-mono text-xl font-black text-green-600">
                    ID: {m.id.split('-').slice(-2).join('-')}
                  </div>
                </div>

                <div className="bg-[#111827] rounded-[32px] p-8 text-white flex justify-center items-center shadow-xl mb-6">
                  <div className="flex items-center gap-12">
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-full border-4 border-white/20 ${tA.color}`} />
                      <span className="font-black text-4xl">{tA.name}</span>
                    </div>

                    <div className="flex items-center gap-12 font-mono">
                      <span className="text-8xl font-black tracking-tighter">{m.scoreA}</span>
                      <span className="text-6xl font-light opacity-20">:</span>
                      <span className="text-8xl font-black tracking-tighter">{m.scoreB}</span>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="font-black text-4xl">{tB.name}</span>
                      <div className={`w-12 h-12 rounded-full border-4 border-white/20 ${tB.color}`} />
                    </div>
                  </div>
                </div>

                <div className="space-y-4 flex-1">
                  <h4 className="font-black text-xl border-b-4 border-gray-100 pb-2 mb-4">
                    球員單場表現數據表
                  </h4>
                  <div className="grid grid-cols-2 gap-12">
                    {[tA, tB].map(team => (
                      <div key={team.id} className="space-y-4">
                        <div className="font-black text-sm text-gray-400 px-2 uppercase tracking-[0.3em]">{team.name}</div>
                        <table className="w-full text-xs text-left border-collapse">
                          <thead>
                            <tr style={{ backgroundColor: '#f9fafb' }}>
                              <th className="p-3 font-black">選手姓名</th>
                              <th className="p-3 text-center font-black">1局</th>
                              <th className="p-3 text-center font-black">2局</th>
                              <th className="p-3 text-center font-black">3局</th>
                              <th className="p-3 text-center font-black">阻/接</th>
                            </tr>
                          </thead>
                          <tbody style={{ borderTop: '1px solid #f3f4f6' }}>
                            {team.players.map(p => {
                              const ps = getPlayerStats(m, p.id);
                              return (
                                <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td className="p-3 font-bold text-base">{p.name}</td>
                                  <td className="p-3 text-center font-mono font-bold text-base">{ps.inningBatting[0] || '-'}</td>
                                  <td className="p-3 text-center font-mono font-bold text-base">{ps.inningBatting[1] || '-'}</td>
                                  <td className="p-3 text-center font-mono font-bold text-base">{ps.inningBatting[2] || '-'}</td>
                                  <td className="p-3 text-center font-mono text-base">{ps.assists} / {ps.catches}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Individual Statistics Pages */}
          {Array.from({ length: Math.ceil(aggregatedData.length / 12) }).map((_, pageIdx) => {
            const start = pageIdx * 12;
            const chunk = aggregatedData.slice(start, start + 12);
            const totalPages = 1 + state.matches.length + Math.ceil(aggregatedData.length / 12);

            return (
              <div
                key={pageIdx}
                id={`pdf-stats-page-${pageIdx}`}
                className="p-6 bg-white"
                style={{ width: '1414px', backgroundColor: '#ffffff', minHeight: '1000px', display: 'flex', flexDirection: 'column' }}
              >
                <div className="flex justify-between items-center border-b-8 border-gray-100 pb-4 mb-6">
                  <h2 className="text-4xl font-black">全員數據累計統計總表 (第 {pageIdx + 1} 頁)</h2>
                  <div className="font-mono text-xl font-black text-green-600">
                    數據統計
                  </div>
                </div>

                <div className="flex-1">
                  <table className="w-full text-sm border-collapse" style={{ backgroundColor: '#ffffff' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#111827', color: '#ffffff' }}>
                        <th className="p-4 text-left font-black">隊伍</th>
                        <th className="p-4 text-left font-black">球員</th>
                        <th className="p-4 text-center font-black">打數</th>
                        <th className="p-4 text-center font-black">安打</th>
                        <th className="p-4 text-center font-black">HR</th>
                        <th className="p-4 text-center font-black">打擊率</th>
                        <th className="p-4 text-center font-black">三振</th>
                        <th className="p-4 text-center font-black">阻殺</th>
                        <th className="p-4 text-center font-black">接殺</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chunk.map((row) => (
                        <tr key={row.id} style={{ borderBottom: '2px solid #f1f5f9' }}>
                          <td className="p-3 font-bold" style={{ color: '#6b7280' }}>{row.teamName}</td>
                          <td className="p-3 font-black text-base" style={{ color: '#111827' }}>{row.name}</td>
                          <td className="p-3 text-center font-mono font-bold text-base">{row.abs}</td>
                          <td className="p-3 text-center font-mono font-bold text-base">{row.hits}</td>
                          <td className="p-3 text-center font-mono font-black text-lg" style={{ color: '#ea580c' }}>{row.hrs}</td>
                          <td className="p-3 text-center font-mono font-black text-lg">{row.avgStr}</td>
                          <td className="p-3 text-center font-mono font-bold" style={{ color: '#f87171' }}>{row.ks}</td>
                          <td className="p-3 text-center font-mono text-base">{row.assists}</td>
                          <td className="p-3 text-center font-mono text-base">{row.catches}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

        </div>
      </div>
    </div>
  );
}
