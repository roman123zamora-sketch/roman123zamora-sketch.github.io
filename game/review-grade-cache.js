import { reviewVersion } from "./move-review.js";
import { moveBadges } from "./winning-odds.js";

const format = 1;
const maxGames = 32; // Profile retains 20 per source; older cache entries may be reanalyzed.
const maxPlies = 900;
const maxGameChars = 220_000;
const maxCacheChars = 900_000;
const maxGradeChars = 5_000;
const maxRemoved = 160;
const square = /^[a-h][1-8]$/;

function canonical(_key, value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value;
}

// A live match and its saved record share startedAt, mode, side and setup, but
// not the same id. Side also isolates independent histories/human perspectives.
export function reviewGradeMatchKey(match) {
  if (!match || (match.variant && match.variant !== "chess") || (match.v && match.v !== "chess")) return null;
  const mode = typeof match.mode === "string" ? match.mode : "";
  const startedAt = match.startedAt == null ? NaN : Number(match.startedAt);
  const identity = Number.isFinite(startedAt) && startedAt > 0
    ? ["startedAt", startedAt] : ["id", match.matchId ?? match.id];
  if (identity[1] == null || identity[1] === "") return null;
  try {
    const key = JSON.stringify([mode, identity, match.side ?? "", match.setup ?? null], canonical);
    return key.length <= 3_000 ? key : null;
  } catch { return null; }
}

function moveToken(move) {
  const from = move?.from ?? move?.f;
  const to = move?.to ?? move?.t;
  const promotion = move?.promotion ?? move?.p ?? "";
  return typeof from === "string" && square.test(from) &&
    typeof to === "string" && square.test(to) && typeof promotion === "string" &&
    /^(?:[qrbn])?$/i.test(promotion) ? from + to + promotion.toLowerCase() : undefined;
}
function prefixMatch(tokens, moves) {
  let count = 0;
  while (count < tokens.length && count < moves.length && tokens[count] === moveToken(moves[count])) count++;
  return count;
}
function matchingGrade(data, move) {
  return Boolean(data && Object.hasOwn(moveBadges, data.grade?.name) && ["w", "b"].includes(data.grade?.color) &&
    data.grade.square === (move?.to ?? move?.t) &&
    (!(move?.color ?? move?.c) || data.grade.color === (move.color ?? move.c)) &&
    data.confidence !== "provisional" && !data.odds?.provisional &&
    (!data.odds?.avoidableMate || moveToken(data.odds.mateReply)) &&
    (!data.odds?.materialError || moveToken(data.odds.materialError.reply)));
}

// Caller passes an already account-scoped storageKey. No writes should be made
// for live competitive play: this cache is readable by the local browser user.
export function createReviewGradeCache(storageKey, storage) {
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { /* Storage may be disabled. */ }
  }
  const root = storageKey + ":grade-cache";
  const indexKey = root + ":index";
  const locallyRemoved = new Set();
  const fresh = () => ({ format, version: reviewVersion, games: [], removed: [] });
  const read = (key, limit) => {
    try {
      const raw = storage?.getItem(key);
      return raw && raw.length <= limit ? JSON.parse(raw) : null;
    } catch { return null; }
  };
  const write = (key, text) => {
    try {
      if (!storage) return false;
      storage.setItem(key, text);
      return true;
    } catch { return false; }
  };
  const erase = key => { try { storage?.removeItem(key); } catch {} };
  const gameKey = key => root + ":game:" + key;
  function readIndex() {
    const index = read(indexKey, 680_000);
    if (index?.format !== format || !Array.isArray(index.games) || !Array.isArray(index.removed)) return fresh();
    const games = index.games.filter(entry => entry &&
      typeof entry.key === "string" && entry.key.length <= 3_000 && Number.isInteger(entry.size) &&
      entry.size >= 0 && entry.size <= maxGameChars).slice(-maxGames);
    if (index.version !== reviewVersion) {
      for (const { key } of games) erase(gameKey(key));
      const updated = fresh();
      write(indexKey, JSON.stringify(updated));
      return updated;
    }
    return { ...index, games, removed: index.removed.filter(key => typeof key === "string" && key.length <= 3_000).slice(-maxRemoved) };
  }
  const readGame = key => {
    const data = read(gameKey(key), maxGameChars);
    if (data?.format !== format || data.version !== reviewVersion ||
      !Array.isArray(data.moves) || data.moves.length > maxPlies ||
      !data.grades || typeof data.grades !== "object" || Array.isArray(data.grades)) return null;
    return data;
  };
  const removed = (index, key) => locallyRemoved.has(key) || index.removed.includes(key);
  const rememberRemoval = key => {
    locallyRemoved.add(key);
    if (locallyRemoved.size > maxRemoved) locallyRemoved.delete(locallyRemoved.values().next().value);
  };
  function removeKeys(index, keys) {
    if (!keys.size) return;
    for (const key of keys) {
      rememberRemoval(key);
      erase(gameKey(key));
    }
    index.games = index.games.filter(entry => !keys.has(entry.key));
    index.removed = [...index.removed.filter(key => !keys.has(key)), ...keys].slice(-maxRemoved);
    write(indexKey, JSON.stringify(index));
  }

  return {
    load(match, moves) {
      const key = reviewGradeMatchKey(match);
      if (!key || !Array.isArray(moves)) return [];
      const index = readIndex();
      if (removed(index, key) || !index.games.some(entry => entry.key === key)) return [];
      const data = readGame(key);
      if (!data) return [];
      const through = prefixMatch(data.moves, moves);
      const grades = [];
      for (let ply = 1; ply <= through; ply++) {
        const grade = data.grades[ply];
        if (matchingGrade(grade, moves[ply - 1])) grades[ply] = grade;
      }
      return grades;
    },

    save(match, moves, ply, grade) {
      return this.saveMany(match, moves, [[ply, grade]]);
    },

    saveMany(match, moves, entries) {
      const key = reviewGradeMatchKey(match);
      if (!key || !Array.isArray(moves)) return false;
      try {
        const accepted = entries.filter(([ply, grade]) => Number.isInteger(ply) && ply >= 1 &&
          ply <= moves.length && ply <= maxPlies && matchingGrade(grade, moves[ply - 1]) &&
          JSON.stringify(grade).length <= maxGradeChars);
        if (!accepted.length) return false;
        const lastPly = Math.max(...accepted.map(([ply]) => ply));
        const index = readIndex();
        if (removed(index, key)) return false;
        const prior = index.games.some(entry => entry.key === key) ? readGame(key) : null;
        const tokens = moves.slice(0, Math.max(lastPly, Math.min(prior?.moves.length ?? 0, moves.length))).map(moveToken);
        if (tokens.includes(undefined)) return false;
        const common = prior ? prefixMatch(prior.moves, moves) : 0;
        const grades = {};
        for (let i = 1; i <= common; i++) if (matchingGrade(prior.grades[i], moves[i - 1])) grades[i] = prior.grades[i];
        // A stale shorter snapshot still shares its prefix. Preserve the longer
        // one until a worker observes a genuinely different move at a ply.
        const samePrefix = prior && common === moves.length && prior.moves.length > moves.length;
        if (samePrefix) Object.assign(grades, prior.grades);
        for (const [ply, grade] of accepted) grades[ply] = grade;
        const text = JSON.stringify({ format, version: reviewVersion, moves: samePrefix ? prior.moves : tokens, grades });
        if (text.length > maxGameChars) return false;
        const games = index.games.filter(entry => entry.key !== key);
        let chars = text.length + games.reduce((total, entry) => total + entry.size, 0);
        while (games.length >= maxGames || chars > maxCacheChars) {
          const oldest = games.shift();
          if (!oldest) break;
          erase(gameKey(oldest.key));
          chars -= oldest.size;
        }
        games.push({ key, size: text.length, mode: match.mode ?? "" });
        if (!write(gameKey(key), text)) return false;
        if (write(indexKey, JSON.stringify({ ...index, games }))) return true;
        // If indexing a new entry fails, don't leave an untracked game behind.
        if (!index.games.some(entry => entry.key === key)) erase(gameKey(key));
        return false;
      } catch { return false; }
    },

    remove(match) {
      const key = reviewGradeMatchKey(match);
      if (key) removeKeys(readIndex(), new Set([key]));
    },

    clear(mode) {
      const index = readIndex();
      removeKeys(index, new Set(index.games.filter(entry => mode == null || entry.mode === mode).map(entry => entry.key)));
    },

    // Use only after authority confirms a history snapshot; supply the active
    // match too when preserving current unfinished work.
    prune(records) {
      const keys = new Set([...records].map(reviewGradeMatchKey).filter(Boolean));
      const index = readIndex();
      removeKeys(index, new Set(index.games.filter(entry => !keys.has(entry.key)).map(entry => entry.key)));
    }
  };
}
