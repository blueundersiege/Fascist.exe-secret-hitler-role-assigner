import { useRef, useState, useEffect, useMemo } from "react";

function GameBoard({ players, roomCode, onBack }) {
  const storageKey = `secretHitlerOfflineBoard:${roomCode}`;
  const [revealedPlayerId, setRevealedPlayerId] = useState(null);
  const [boardProgress, setBoardProgress] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (!saved || !Array.isArray(saved.checkedPlayers)) {
        return { checkedPlayers: [], lockUntil: 0, permanentLock: false };
      }
      return {
        checkedPlayers: saved.checkedPlayers,
        lockUntil: Number.isFinite(saved.lockUntil) ? saved.lockUntil : 0,
        permanentLock: Boolean(saved.permanentLock),
      };
    } catch {
      return { checkedPlayers: [], lockUntil: 0, permanentLock: false };
    }
  });
  const checkedPlayers = boardProgress.checkedPlayers;
  const firstCheckLock = boardProgress.lockUntil > Date.now();
  const permanentLock = boardProgress.permanentLock;
  const setCheckedPlayers = (next) => {
    setBoardProgress((previous) => ({
      ...previous,
      checkedPlayers: typeof next === "function" ? next(previous.checkedPlayers) : next,
    }));
  };
  const setPermanentLock = (next) => {
    setBoardProgress((previous) => ({ ...previous, permanentLock: next }));
  };

  const checkedPlayersRef = useRef(checkedPlayers);
  const holdTimer = useRef(null);
  const activePlayerId = useRef(null);

  const checkedPlayerSet = useMemo(() => new Set(checkedPlayers), [checkedPlayers]);

  const isLargeGame = players.length >= 9;
  const isSmallGame = players.length <= 6;

  const isPlayerLocked = (playerId) => {
    if (isSmallGame) return true;
    // Players already investigated are always accessible
    if (checkedPlayerSet.has(playerId)) return false;

    // 5–8 player games: after one check, lock everyone else
    if (!isLargeGame && checkedPlayers.length >= 1) {
      return true;
    }

    // 9–10 player games: after second distinct check,
    // permanently lock everyone who hasn't been checked
    if (isLargeGame && permanentLock) {
      return true;
    }

    // 9–10 player games: after first check, lock others for 2 minutes
    if (isLargeGame && firstCheckLock) {
      return true;
    }

    return false;
  };

  const startHold = (player) => {
    if (isSmallGame || isPlayerLocked(player.id)) return;

    clearTimeout(holdTimer.current);

    activePlayerId.current = player.id;
    setRevealedPlayerId(null);

    holdTimer.current = setTimeout(() => {
      if (activePlayerId.current !== player.id) return;

      setRevealedPlayerId(player.id);

      // Only count a player the first time their affiliation is checked
      if (!checkedPlayersRef.current.includes(player.id)) {
        const updatedChecked = [
          ...checkedPlayersRef.current,
          player.id,
        ];

        checkedPlayersRef.current = updatedChecked;
        setCheckedPlayers(updatedChecked);

        if (!isLargeGame) {
          // 5–8 players: one investigation locks all other players
          // permanently for this game.
        } else if (updatedChecked.length === 1) {
          // 9–10 players: first investigation starts 2-minute lock
          setBoardProgress((previous) => ({
            ...previous,
            lockUntil: Date.now() + 90000,
          }));
        } else if (updatedChecked.length >= 2) {
          // Second distinct investigation:
          // permanently lock all players not yet checked
          setBoardProgress((previous) => ({
            ...previous,
            lockUntil: 0,
            permanentLock: true,
          }));
        }
      }
    }, 500);
  };

  const stopHold = () => {
    clearTimeout(holdTimer.current);
    holdTimer.current = null;
    activePlayerId.current = null;
    setRevealedPlayerId(null);
  };

  useEffect(() => {
    checkedPlayersRef.current = checkedPlayers;
    localStorage.setItem(storageKey, JSON.stringify(boardProgress));
  }, [boardProgress, checkedPlayers, storageKey]);

  useEffect(() => {
    const remaining = boardProgress.lockUntil - Date.now();
    if (remaining <= 0) return undefined;

    const timer = setTimeout(() => {
      setBoardProgress((previous) => ({ ...previous, lockUntil: 0 }));
    }, remaining);

    return () => clearTimeout(timer);
  }, [boardProgress.lockUntil]);

  useEffect(() => {
    return () => clearTimeout(holdTimer.current);
  }, []);

  const getParty = (role) => {
    return role === "Liberal" ? "Liberal" : "Fascist";
  };

  return (
    <div className="game-board-page">
      <header className="game-board-header">
        <img
          className="brand-logo game-board-brand-logo"
          src="/brand/secret-hitler-logo.png"
          alt="Secret Hitler"
        />
        <p>Investigation Board</p>
      </header>

      {(isSmallGame || isLargeGame) && (
        <div className="game-board-status">
          {isSmallGame ? (
            <span>
              Investigation is unavailable in 5–6 player games.
            </span>
          ) : permanentLock ? (
            "🔒 Investigation limit reached"
          ) : firstCheckLock ? (
            "🔒 Other players locked for 2 minutes"
          ) : (
            `${checkedPlayers.length} affiliation(s) checked`
          )}
        </div>
      )}

      <div className="game-board-grid">
        {players.map((player) => {
          const isRevealed = revealedPlayerId === player.id;
          const party = getParty(player.role);
          const locked = isPlayerLocked(player.id);
          const alreadyChecked = checkedPlayerSet.has(player.id);

          return (
            <button
              key={player.id}
              className={`game-board-player ${
                isRevealed ? "party-revealed" : ""
              } ${locked ? "player-locked" : ""}`}
              disabled={locked}
              onPointerDown={() => startHold(player)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onContextMenu={(event) => event.preventDefault()}
            >
              <span className="game-board-player-name">
                {player.name}
              </span>

              {isRevealed ? (
                <span className={`game-board-party ${party}`}>
                  {party.toUpperCase()}
                </span>
              ) : locked ? (
                <span className="game-board-hint">
                  🔒 Locked
                </span>
              ) : (
                <span className="game-board-hint">
                  {alreadyChecked
                    ? "Hold to check again"
                    : "Hold to Reveal 🔍"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button className="game-board-back-button" onClick={onBack}>
        End Game
      </button>
    </div>
  );
}

export default GameBoard;
