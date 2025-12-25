"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Player = {
  name: string;
  color: string;
  accent: string;
  startIndex: number;
};

type TokenState = {
  id: string;
  playerIndex: number;
  progress: number;
};

const GRID_SIZE = 15;
const TRACK_COUNT = 52;
const HOME_LANE_LENGTH = 6;
const FINISH_PROGRESS = TRACK_COUNT + HOME_LANE_LENGTH - 1;

const players: Player[] = [
  { name: "Crimson", color: "#e53935", accent: "#ffb4b4", startIndex: 0 },
  { name: "Jade", color: "#43a047", accent: "#b7f5c5", startIndex: 39 },
  { name: "Sun", color: "#f6b21a", accent: "#ffe5a1", startIndex: 26 },
  { name: "Azure", color: "#1e88e5", accent: "#b6dcff", startIndex: 13 },
];

const playerRoles = ["You", "AI", "AI", "AI"];
const humanIndex = 0;

const mainTrack: [number, number][] = [
  [6, 0],
  [6, 1],
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6],
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12],
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13],
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8],
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2],
  [8, 1],
  [8, 0],
  [7, 0],
];

const homeLanes: [number, number][][] = [
  Array.from({ length: HOME_LANE_LENGTH }, (_, index) => [7, index + 1]),
  Array.from({ length: HOME_LANE_LENGTH }, (_, index) => [13 - index, 7]),
  Array.from({ length: HOME_LANE_LENGTH }, (_, index) => [7, 13 - index]),
  Array.from({ length: HOME_LANE_LENGTH }, (_, index) => [index + 1, 7]),
];

const startIndexToPlayer = new Map(
  players.map((player, index) => [player.startIndex, index])
);

const homeSquares = [
  { playerIndex: 0, style: { left: 0, top: 0 } },
  { playerIndex: 1, style: { right: 0, top: 0 } },
  { playerIndex: 2, style: { right: 0, bottom: 0 } },
  { playerIndex: 3, style: { left: 0, bottom: 0 } },
];

const initialTokens: TokenState[] = players.flatMap((_, playerIndex) =>
  Array.from({ length: 4 }, (_, tokenIndex) => ({
    id: `${playerIndex}-${tokenIndex}`,
    playerIndex,
    progress: -1,
  }))
);

const starSquares = [0, 8, 13, 21, 26, 34, 39, 47];
const starSquareSet = new Set(starSquares);
const safeSquares = new Set([
  ...players.map((player) => player.startIndex),
  ...starSquares,
]);

const getTrackIndexFromProgress = (playerIndex: number, progress: number) => {
  if (progress < 0 || progress >= TRACK_COUNT) return null;
  return (players[playerIndex].startIndex + progress) % TRACK_COUNT;
};

const getBlockOwners = (tokens: TokenState[]) => {
  const counts = new Map<number, Map<number, number>>();
  tokens.forEach((token) => {
    if (token.progress < 0 || token.progress >= TRACK_COUNT) return;
    const index = getTrackIndexFromProgress(token.playerIndex, token.progress);
    if (index === null) return;
    if (!counts.has(index)) counts.set(index, new Map());
    const playerCounts = counts.get(index);
    if (!playerCounts) return;
    playerCounts.set(
      token.playerIndex,
      (playerCounts.get(token.playerIndex) ?? 0) + 1
    );
  });

  const blockOwners = new Map<number, number>();
  counts.forEach((playerCounts, index) => {
    playerCounts.forEach((count, playerIndex) => {
      if (count >= 2) {
        blockOwners.set(index, playerIndex);
      }
    });
  });

  return blockOwners;
};

const isMoveBlocked = (
  tokens: TokenState[],
  playerIndex: number,
  startProgress: number,
  endProgress: number
) => {
  const blockOwners = getBlockOwners(tokens);
  const pathStart = Math.max(0, startProgress + 1);
  const pathEnd = Math.min(endProgress, TRACK_COUNT - 1);

  for (let progress = pathStart; progress <= pathEnd; progress += 1) {
    const index = getTrackIndexFromProgress(playerIndex, progress);
    if (index === null) continue;
    const owner = blockOwners.get(index);
    if (owner !== undefined && owner !== playerIndex) {
      return true;
    }
  }

  return false;
};

const getMovableTokens = (
  tokens: TokenState[],
  playerIndex: number,
  roll: number
) =>
  tokens.filter((token) => {
    if (token.playerIndex !== playerIndex) return false;
    if (token.progress >= FINISH_PROGRESS) return false;
    if (token.progress < 0) {
      return roll === 6 && !isMoveBlocked(tokens, playerIndex, -1, 0);
    }
    const projected = token.progress + roll;
    if (projected > FINISH_PROGRESS) return false;
    if (token.progress < TRACK_COUNT) {
      return !isMoveBlocked(tokens, playerIndex, token.progress, projected);
    }
    return true;
  });

const getWinnerIndex = (tokens: TokenState[]) => {
  for (let playerIndex = 0; playerIndex < players.length; playerIndex += 1) {
    const finished = tokens.filter(
      (token) =>
        token.playerIndex === playerIndex &&
        token.progress >= FINISH_PROGRESS
    );
    if (finished.length === 4) return playerIndex;
  }
  return null;
};

const chooseAiMove = (
  tokens: TokenState[],
  playerIndex: number,
  roll: number
) => {
  const movable = getMovableTokens(tokens, playerIndex, roll);
  if (!movable.length) return null;

  let bestToken = movable[0];
  let bestScore = -Infinity;

  const blockOwners = getBlockOwners(tokens);

  movable.forEach((token) => {
    const nextProgress = token.progress < 0 ? 0 : token.progress + roll;
    let score = nextProgress;

    if (nextProgress >= FINISH_PROGRESS) {
      score += 200;
    } else if (nextProgress >= TRACK_COUNT) {
      score += 80;
    } else {
      const targetIndex = getTrackIndexFromProgress(playerIndex, nextProgress);
      const canCapture =
        targetIndex !== null &&
        !safeSquares.has(targetIndex) &&
        blockOwners.get(targetIndex) !== playerIndex &&
        tokens.some(
          (other) =>
            other.playerIndex !== playerIndex &&
            getTrackIndexFromProgress(other.playerIndex, other.progress) ===
              targetIndex
        );
      if (canCapture) score += 120;
    }

    if (score > bestScore) {
      bestScore = score;
      bestToken = token;
    }
  });

  return bestToken;
};

export default function Home() {
  const [tokens, setTokens] = useState<TokenState[]>(initialTokens);
  const [currentPlayer, setCurrentPlayer] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [phase, setPhase] = useState<"roll" | "move">("roll");
  const [status, setStatus] = useState("Roll the dice to start the round.");
  const [winner, setWinner] = useState<number | null>(null);

  const movableIds = useMemo(() => {
    if (dice === null || phase !== "move") return new Set<string>();
    return new Set(
      getMovableTokens(tokens, currentPlayer, dice).map((token) => token.id)
    );
  }, [dice, phase, tokens, currentPlayer]);

  const diceDisplay = dice ?? "-";
  const current = players[currentPlayer];

  const applyMove = (tokenId: string, roll: number) => {
    let nextTokens = tokens.map((token) => {
      if (token.id !== tokenId) return token;
      if (token.progress < 0) {
        return { ...token, progress: 0 };
      }
      return { ...token, progress: token.progress + roll };
    });

    const movedToken = nextTokens.find((token) => token.id === tokenId);
    if (!movedToken) return nextTokens;

    if (movedToken.progress < TRACK_COUNT) {
      const targetIndex = getTrackIndexFromProgress(
        movedToken.playerIndex,
        movedToken.progress
      );
      if (targetIndex !== null && !safeSquares.has(targetIndex)) {
        nextTokens = nextTokens.map((token) => {
          if (token.playerIndex === movedToken.playerIndex) return token;
          const tokenIndex = getTrackIndexFromProgress(
            token.playerIndex,
            token.progress
          );
          if (tokenIndex === targetIndex) {
            return { ...token, progress: -1 };
          }
          return token;
        });
      }
    }

    return nextTokens;
  };

  const handleRoll = useCallback(() => {
    if (winner !== null) return;
    if (phase !== "roll") return;
    const value = Math.floor(Math.random() * 6) + 1;
    setDice(value);
    const movable = getMovableTokens(tokens, currentPlayer, value);
    if (movable.length === 0) {
      setStatus("No moves available. Turn passes.");
      setPhase("roll");
      setDice(null);
      setCurrentPlayer((prev) => (prev + 1) % players.length);
      return;
    }
    setPhase("move");
    setStatus("Select a token to move.");
  }, [winner, phase, tokens, currentPlayer]);

  const handleMove = useCallback(
    (tokenId: string, source: "human" | "ai") => {
      if (winner !== null) return;
      if (phase !== "move" || dice === null) return;
      if (source === "human" && currentPlayer !== humanIndex) return;
      if (!movableIds.has(tokenId)) return;

    const tokenToMove = tokens.find((token) => token.id === tokenId);
    const startingProgress = tokenToMove?.progress ?? -1;
    const projectedProgress =
      startingProgress < 0 ? 0 : startingProgress + dice;
    const isFinishingMove = projectedProgress >= FINISH_PROGRESS;

    const nextTokens = applyMove(tokenId, dice);
    setTokens(nextTokens);

    const winnerIndex = getWinnerIndex(nextTokens);
    if (winnerIndex !== null) {
      setWinner(winnerIndex);
      setStatus(`${players[winnerIndex].name} wins the match!`);
      setPhase("roll");
      setDice(null);
      return;
    }

    if (isFinishingMove) {
      setStatus("Token reached the finish zone!");
    } else if (dice === 6) {
      setStatus("Rolled a six. Take another turn.");
    } else {
      setStatus("Turn passes to the next player.");
    }

    if (dice === 6) {
      setPhase("roll");
      setDice(null);
      return;
    }

    setPhase("roll");
    setDice(null);
    setCurrentPlayer((prev) => (prev + 1) % players.length);
    },
    [winner, phase, dice, movableIds, tokens, currentPlayer]
  );

  const resetGame = () => {
    setTokens(initialTokens);
    setCurrentPlayer(0);
    setDice(null);
    setPhase("roll");
    setWinner(null);
    setStatus("Roll the dice to start the round.");
  };

  useEffect(() => {
    if (winner !== null) return;
    if (currentPlayer === humanIndex) return;

    const delay = 700;

    if (phase === "roll") {
      const timeout = setTimeout(() => {
        handleRoll();
      }, delay);
      return () => clearTimeout(timeout);
    }

    if (phase === "move" && dice !== null) {
      const timeout = setTimeout(() => {
        const choice = chooseAiMove(tokens, currentPlayer, dice);
        if (choice) {
          handleMove(choice.id, "ai");
        }
      }, delay);
      return () => clearTimeout(timeout);
    }

    return undefined;
  }, [currentPlayer, phase, dice, tokens, winner, handleRoll, handleMove]);

  const tokensByTrackIndex = useMemo(() => {
    const map = new Map<number, TokenState[]>();
    tokens.forEach((token) => {
      if (token.progress < 0 || token.progress >= TRACK_COUNT) return;
      const index = getTrackIndexFromProgress(token.playerIndex, token.progress);
      if (index === null) return;
      const list = map.get(index) ?? [];
      list.push(token);
      map.set(index, list);
    });
    return map;
  }, [tokens]);

  const tokensByHomeLane = useMemo(() => {
    const map = new Map<string, TokenState[]>();
    tokens.forEach((token) => {
      if (token.progress < TRACK_COUNT) return;
      if (token.progress > FINISH_PROGRESS) return;
      const laneIndex = token.progress - TRACK_COUNT;
      const key = `${token.playerIndex}-${laneIndex}`;
      const list = map.get(key) ?? [];
      list.push(token);
      map.set(key, list);
    });
    return map;
  }, [tokens]);

  const cellPercent = 100 / GRID_SIZE;
  const cellSize = `${cellPercent}%`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f4efe6] via-[#f9f4ea] to-[#e5d4b9]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-12">
        <header className="flex flex-col gap-3">
          <p className="text-sm uppercase tracking-[0.3em] text-[#9c6b2f]">
            Next.js tabletop
          </p>
          <h1 className="font-display text-4xl text-[#2a1b10] sm:text-5xl">
            Ludo Royale
          </h1>
          <p className="max-w-2xl text-base text-[#5b4733]">
            Roll, launch, and race your tokens across the cross-shaped board.
            First player to bring all four tokens home wins.
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
          <section className="flex flex-col gap-6 rounded-3xl bg-white/80 p-6 shadow-xl backdrop-blur">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-[#9c6b2f]">
                  Current Player
                </p>
                <p className="text-2xl font-semibold text-[#2a1b10]">
                  {current.name}
                </p>
                <p className="text-xs text-[#6c5137]">
                  {playerRoles[currentPlayer]}
                </p>
              </div>
              <div
                className="h-12 w-12 rounded-full"
                style={{ background: current.color }}
              />
            </div>

            <div className="rounded-2xl bg-[#f8f0e6] p-5">
              <p className="text-xs uppercase tracking-[0.25em] text-[#9c6b2f]">
                Dice
              </p>
              <div className="mt-4 flex items-center gap-4">
                <div
                  className={`dice-face flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-semibold text-[#2a1b10] ${
                    dice !== null ? "roll-wiggle" : ""
                  }`}
                  key={diceDisplay}
                >
                  {diceDisplay}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    className="rounded-full bg-[#2a1b10] px-5 py-2 text-sm font-semibold text-[#fef8f1] transition hover:bg-[#3a2a1c] disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={handleRoll}
                    disabled={
                      phase !== "roll" ||
                      winner !== null ||
                      currentPlayer !== humanIndex
                    }
                  >
                    Roll Dice
                  </button>
                  <button
                    className="rounded-full border border-[#2a1b10]/30 px-5 py-2 text-sm font-semibold text-[#2a1b10] transition hover:border-[#2a1b10]/60"
                    onClick={resetGame}
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-dashed border-[#c7b398] p-4">
              <p className="text-xs uppercase tracking-[0.25em] text-[#9c6b2f]">
                Status
              </p>
              <p className="mt-3 text-sm text-[#4d3b2b]">{status}</p>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-xs uppercase tracking-[0.25em] text-[#9c6b2f]">
                Roster
              </p>
              <div className="grid grid-cols-2 gap-3">
                {players.map((player, index) => (
                  <div
                    key={player.name}
                    className="rounded-2xl border border-[#e0d2bf] bg-white/70 p-3"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-4 w-4 rounded-full"
                        style={{ background: player.color }}
                      />
                      <span className="text-sm font-semibold text-[#2a1b10]">
                        {player.name}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#6c5137]">
                      {playerRoles[index]}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="flex items-center justify-center">
            <div className="board-shell board-grid relative aspect-square w-full max-w-[640px] rounded-[40px] p-6">
              <div className="absolute inset-0 rounded-[40px] border border-white/70" />

              {homeSquares.map((home) => {
                const player = players[home.playerIndex];
                const homeTokens = tokens.filter(
                  (token) =>
                    token.playerIndex === home.playerIndex && token.progress < 0
                );
                return (
                  <div
                    key={`home-${player.name}`}
                    className="absolute flex h-[40%] w-[40%] flex-wrap content-center items-center justify-center gap-2 rounded-[32px]"
                    style={{
                      background: player.accent,
                      ...home.style,
                    }}
                  >
                    {homeTokens.map((token) => (
                      <button
                        key={token.id}
                        className={`token-chip h-6 w-6 rounded-full transition ${
                          movableIds.has(token.id) &&
                          currentPlayer === humanIndex
                            ? "token-active scale-110"
                            : ""
                        }`}
                        style={{ background: player.color }}
                        onClick={() => handleMove(token.id, "human")}
                      />
                    ))}
                  </div>
                );
              })}

              {homeLanes.map((lane, playerIndex) =>
                lane.map(([x, y], laneIndex) => {
                  const startColor = players[playerIndex].color;
                  const left = `${x * cellPercent + cellPercent / 2}%`;
                  const top = `${y * cellPercent + cellPercent / 2}%`;
                  const key = `${playerIndex}-${laneIndex}`;
                  return (
                    <div
                      key={`lane-${key}`}
                      className="track-cell absolute rounded-lg"
                      style={{
                        left,
                        top,
                        width: cellSize,
                        height: cellSize,
                        transform: "translate(-50%, -50%)",
                        background: `color-mix(in srgb, ${startColor} 35%, #fff7ea)`,
                        borderColor: `color-mix(in srgb, ${startColor} 45%, #000)`,
                      }}
                    />
                  );
                })
              )}

              {mainTrack.map(([x, y], index) => {
                const startPlayerIndex = startIndexToPlayer.get(index);
                const startColor =
                  startPlayerIndex !== undefined
                    ? players[startPlayerIndex].color
                    : undefined;
                const isStar = starSquareSet.has(index);
                return (
                  <div
                    key={`cell-${index}`}
                    className={`track-cell absolute rounded-lg ${
                      startColor ? "track-cell-start" : ""
                    } ${isStar ? "track-cell-safe" : ""}`}
                    style={{
                      left: `${x * cellPercent + cellPercent / 2}%`,
                      top: `${y * cellPercent + cellPercent / 2}%`,
                      width: cellSize,
                      height: cellSize,
                      transform: "translate(-50%, -50%)",
                      ...(startColor ? { "--cell-color": startColor } : {}),
                    }}
                  />
                );
              })}

              {Array.from(tokensByTrackIndex.entries()).map(([index, list]) => {
                const [x, y] = mainTrack[index];
                if (!list.length) return null;
                const stackCount = list.length;
                return (
                  <div
                    key={`token-${index}`}
                    className="absolute flex items-center justify-center"
                    style={{
                      left: `${x * cellPercent + cellPercent / 2}%`,
                      top: `${y * cellPercent + cellPercent / 2}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                  >
                    <div className="relative h-10 w-10">
                      {list.map((token, tokenIndex) => {
                        const offset =
                          (tokenIndex - (stackCount - 1) / 2) * 8;
                        const isMovable =
                          movableIds.has(token.id) &&
                          currentPlayer === humanIndex;
                        return (
                          <button
                            key={token.id}
                            className={`token-chip absolute left-1/2 top-1/2 flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold text-white transition ${
                              isMovable ? "token-active scale-110" : ""
                            }`}
                            style={{
                              background: players[token.playerIndex].color,
                              transform: `translate(calc(-50% + ${offset}px), calc(-50% + ${offset}px))`,
                            }}
                            onClick={() => handleMove(token.id, "human")}
                          />
                        );
                      })}
                      {stackCount > 1 ? (
                        <span className="absolute -right-1 -top-1 rounded-full bg-[#2a1b10] px-1.5 text-[10px] text-white">
                          {stackCount}
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {homeLanes.map((lane, playerIndex) =>
                lane.map(([x, y], laneIndex) => {
                  const key = `${playerIndex}-${laneIndex}`;
                  const laneTokens = tokensByHomeLane.get(key) ?? [];
                  if (!laneTokens.length) return null;
                  return (
                    <div
                      key={`lane-token-${key}`}
                      className="absolute flex items-center justify-center"
                      style={{
                        left: `${x * cellPercent + cellPercent / 2}%`,
                        top: `${y * cellPercent + cellPercent / 2}%`,
                        transform: "translate(-50%, -50%)",
                      }}
                    >
                      <div className="relative h-8 w-8">
                        {laneTokens.map((token, tokenIndex) => {
                          const offset = tokenIndex * 6;
                          return (
                            <div
                              key={token.id}
                              className="token-chip absolute left-1/2 top-1/2 h-6 w-6 rounded-full"
                              style={{
                                background: players[token.playerIndex].color,
                                transform: `translate(calc(-50% + ${offset}px), calc(-50% + ${offset}px))`,
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}

              <div className="absolute left-1/2 top-1/2 flex h-[20%] w-[20%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-3xl border border-[#b79b7b]/60 bg-white/80">
                <div className="grid h-[80%] w-[80%] grid-cols-2 gap-3">
                  {players.map((player, index) => {
                    const finishedCount = tokens.filter(
                      (token) =>
                        token.playerIndex === index &&
                        token.progress >= FINISH_PROGRESS
                    ).length;
                    return (
                      <div
                        key={`finish-${player.name}`}
                        className="flex flex-col items-center justify-center gap-1"
                      >
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ background: player.color }}
                        />
                        <span className="text-[11px] font-semibold text-[#2a1b10]">
                          {finishedCount} home
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
