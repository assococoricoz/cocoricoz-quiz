import { initializeApp } from 'firebase/app';
import {
  getDatabase, ref, set, get, update, onValue, increment
} from 'firebase/database';

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL:       import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

// ── Constants ─────────────────────────────────────────────────
const MAX_PLAYERS      = 50;
const MAX_NAME_LENGTH  = 20;
const CODE_REGEX       = /^[A-Z2-9]{5}$/;

// ── Helpers ───────────────────────────────────────────────────
export function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export function generateId() {
  return Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
}

export function sanitizeName(name) {
  return name.trim().slice(0, MAX_NAME_LENGTH).replace(/[<>'"&]/g, '');
}

// ── Questions CRUD ────────────────────────────────────────────
export async function loadQuizQuestions(type) {
  const snap = await get(ref(db, `quizData/${type}/questions`));
  if (!snap.exists()) return null;
  const data = snap.val();
  return Object.entries(data)
    .map(([id, q]) => ({ ...q, _id: id }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export async function initializeQuestions(type, questions) {
  const data = {};
  questions.forEach((q, i) => {
    const id = generateId();
    const { id: _staticId, ...rest } = q;
    data[id] = { ...rest, order: i };
  });
  await set(ref(db, `quizData/${type}/questions`), data);
}

export async function addQuestion(type, questionData) {
  const id = generateId();
  const snap = await get(ref(db, `quizData/${type}/questions`));
  const count = snap.exists() ? Object.keys(snap.val()).length : 0;
  await set(ref(db, `quizData/${type}/questions/${id}`), {
    ...questionData,
    order: count,
  });
  return id;
}

export async function updateQuestion(type, id, questionData) {
  await update(ref(db, `quizData/${type}/questions/${id}`), questionData);
}

export async function deleteQuestion(type, id) {
  await set(ref(db, `quizData/${type}/questions/${id}`), null);
}

// ── Session ───────────────────────────────────────────────────
export async function createSession(code, hostId, quizType = 'franco') {
  await set(ref(db, `sessions/${code}`), {
    status: 'lobby', currentQuestion: -1, questionStartTime: 0,
    hostId, createdAt: Date.now(), quizType,
  });
}

export async function sessionExists(code) {
  if (!CODE_REGEX.test(code)) return false;
  const snap = await get(ref(db, `sessions/${code}`));
  return snap.exists() && snap.val()?.status !== 'finished';
}

export async function joinSession(code, playerId, name) {
  // Check session is still open and not full
  const snap = await get(ref(db, `sessions/${code}`));
  if (!snap.exists()) throw new Error('Session introuvable.');
  const session = snap.val();
  if (session.status !== 'lobby') throw new Error('La partie a déjà commencé.');
  const playerCount = session.players ? Object.keys(session.players).length : 0;
  if (playerCount >= MAX_PLAYERS) throw new Error(`Session complète (max ${MAX_PLAYERS} joueurs).`);

  const safeName = sanitizeName(name);
  if (!safeName) throw new Error('Prénom invalide.');

  await set(ref(db, `sessions/${code}/players/${playerId}`), {
    name: safeName, score: 0, joinedAt: Date.now(),
  });

  return session; // Return session data so caller knows quizType
}

// ── Host controls ─────────────────────────────────────────────
export async function startQuestion(code, questionIndex) {
  await update(ref(db, `sessions/${code}`), {
    status: 'question', currentQuestion: questionIndex, questionStartTime: Date.now(),
  });
}

export async function revealAnswer(code) {
  await update(ref(db, `sessions/${code}`), { status: 'reveal' });
}

export async function showLeaderboard(code) {
  await update(ref(db, `sessions/${code}`), { status: 'leaderboard' });
}

export async function nextQuestion(code, nextIndex) {
  await startQuestion(code, nextIndex);
}

export async function finishGame(code) {
  await update(ref(db, `sessions/${code}`), { status: 'finished' });
}

// ── Player answer ─────────────────────────────────────────────
export async function submitAnswer(code, playerId, questionIndex, answerIndex, correct, timeMs, points) {
  // Validate all values before sending to Firebase
  if (answerIndex < 0 || answerIndex > 3)   return;
  if (points < 0      || points > 1000)      return;
  if (timeMs < 0)                            return;

  const answerRef = ref(db, `sessions/${code}/players/${playerId}/answers/${questionIndex}`);

  // Prevent double submission (client-side guard + Firebase rules)
  const existing = await get(answerRef);
  if (existing.exists()) return;

  await set(answerRef, {
    answerIndex,
    correct:    !!correct,
    timeMs:     Math.round(timeMs),
    points:     Math.round(points),
  });

  if (points > 0) {
    await update(ref(db, `sessions/${code}/players/${playerId}`), { score: increment(Math.round(points)) });
  }
}

// ── Realtime listener ─────────────────────────────────────────
export function listenToSession(code, callback) {
  return onValue(ref(db, `sessions/${code}`), (snap) => { callback(snap.val()); });
}

// ═══════════════════════════════════════════════════════════════
// QUESTION BANK
// ═══════════════════════════════════════════════════════════════

export async function seedQuestionsIfEmpty(francoQs, expertQs) {
  const snap = await get(ref(db, 'questions'));
  if (snap.exists() && Object.keys(snap.val()).length > 0) return false;
  const batch = {};
  francoQs.forEach((q, i) => {
    const id = generateId();
    batch[id] = { text: q.question, options: q.options, correct: q.correct,
      category: q.category, difficulty: 'medium', lang: 'en',
      createdAt: Date.now() + i, usedInQuizzes: [] };
  });
  expertQs.forEach((q, i) => {
    const id = generateId();
    batch[id] = { text: q.question, options: q.options, correct: q.correct,
      category: q.category, difficulty: 'hard', lang: 'fr',
      createdAt: Date.now() + 10000 + i, usedInQuizzes: [] };
  });
  await set(ref(db, 'questions'), batch);
  return true;
}

export async function loadAllQuestions() {
  const snap = await get(ref(db, 'questions'));
  if (!snap.exists()) return [];
  return Object.entries(snap.val())
    .map(([id, q]) => ({ ...q, _id: id, question: q.text }))
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export async function addQuestionToBank(data) {
  const id = generateId();
  await set(ref(db, `questions/${id}`), { ...data, createdAt: Date.now(), usedInQuizzes: [] });
  return id;
}

export async function updateQuestionInBank(id, data) {
  await update(ref(db, `questions/${id}`), data);
}

export async function deleteQuestionFromBank(id) {
  await set(ref(db, `questions/${id}`), null);
}

export async function getQuestionsByIds(ids) {
  const results = await Promise.all(ids.map(async id => {
    const s = await get(ref(db, `questions/${id}`));
    return s.exists() ? { ...s.val(), _id: id, question: s.val().text } : null;
  }));
  return results.filter(Boolean);
}

// ═══════════════════════════════════════════════════════════════
// QUIZZES
// ═══════════════════════════════════════════════════════════════

export async function saveQuiz(data) {
  const id = generateId();
  await set(ref(db, `quizzes/${id}`), { ...data, createdAt: Date.now(), lastPlayed: null });
  return id;
}

export async function loadQuizzes() {
  const snap = await get(ref(db, 'quizzes'));
  if (!snap.exists()) return [];
  return Object.entries(snap.val())
    .map(([id, q]) => ({ ...q, _id: id }))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function deleteQuizById(id) {
  await set(ref(db, `quizzes/${id}`), null);
}

export async function markQuizPlayed(quizId) {
  await update(ref(db, `quizzes/${quizId}`), { lastPlayed: Date.now() });
}

// ═══════════════════════════════════════════════════════════════
// EVENTS (Festival mode)
// ═══════════════════════════════════════════════════════════════

export function normalizePlayerKey(firstName, lastName) {
  return `${firstName}-${lastName}`
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

export async function createEvent(data) {
  const id = generateId();
  await set(ref(db, `events/${id}`), { ...data, status: 'pending', players: {}, createdAt: Date.now() });
  return id;
}

export async function loadEvents() {
  const snap = await get(ref(db, 'events'));
  if (!snap.exists()) return [];
  return Object.entries(snap.val())
    .map(([id, e]) => ({ ...e, _id: id }))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function getEvent(id) {
  const s = await get(ref(db, `events/${id}`));
  return s.exists() ? { ...s.val(), _id: id } : null;
}

export async function checkFestivalPlayer(eventId, playerKey) {
  const s = await get(ref(db, `events/${eventId}/players/${playerKey}`));
  return s.exists() ? s.val() : null;
}

export async function registerOrGetFestivalPlayer(eventId, playerKey, firstName, lastName) {
  const existing = await checkFestivalPlayer(eventId, playerKey);
  if (existing) return existing;
  const data = { firstName, lastName, scoreJ1: 0, scoreJ2: 0, total: 0, playedJ1: false, playedJ2: false };
  await set(ref(db, `events/${eventId}/players/${playerKey}`), data);
  return data;
}

export async function updateFestivalScore(eventId, playerKey, day, score) {
  const s = await get(ref(db, `events/${eventId}/players/${playerKey}`));
  const p = s.exists() ? s.val() : { scoreJ1: 0, scoreJ2: 0 };
  const newJ1 = day === 'j1' ? score : (p.scoreJ1 || 0);
  const newJ2 = day === 'j2' ? score : (p.scoreJ2 || 0);
  await update(ref(db, `events/${eventId}/players/${playerKey}`), {
    [`score${day === 'j1' ? 'J1' : 'J2'}`]: score,
    [`played${day === 'j1' ? 'J1' : 'J2'}`]: true,
    total: newJ1 + newJ2,
  });
}

export async function updateFestivalScoresFromSession(eventId, day, sessionPlayers) {
  // Map session players (firstName/lastName stored in their playerData) to festival scores
  const updates = {};
  Object.values(sessionPlayers || {}).forEach(p => {
    if (!p.firstName || !p.lastName) return;
    const key = normalizePlayerKey(p.firstName, p.lastName);
    const field = day === 'j1' ? 'scoreJ1' : 'scoreJ2';
    const playedField = day === 'j1' ? 'playedJ1' : 'playedJ2';
    updates[`events/${eventId}/players/${key}/${field}`] = p.score || 0;
    updates[`events/${eventId}/players/${key}/${playedField}`] = true;
    updates[`events/${eventId}/players/${key}/total`] = (p.score || 0); // will recalc below
  });
  if (Object.keys(updates).length > 0) await update(ref(db), updates);
  // Recalculate totals
  const snap = await get(ref(db, `events/${eventId}/players`));
  if (!snap.exists()) return;
  const recalc = {};
  Object.entries(snap.val()).forEach(([key, p]) => {
    recalc[`events/${eventId}/players/${key}/total`] = (p.scoreJ1 || 0) + (p.scoreJ2 || 0);
  });
  if (Object.keys(recalc).length > 0) await update(ref(db), recalc);
}

export function listenToFestivalPlayers(eventId, callback) {
  return onValue(ref(db, `events/${eventId}/players`), snap => callback(snap.val() ?? {}));
}
