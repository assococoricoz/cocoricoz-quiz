import React, { useState, useEffect } from 'react';
import Landing from './Landing.jsx';
import HostView from './HostView.jsx';
import PlayerView from './PlayerView.jsx';
import AdminView from './AdminView.jsx';
import { QUESTIONS } from './questions.js';
import { QUESTIONS_FR } from './questions_fr.js';
import { seedQuestionsIfEmpty, getQuestionsByIds } from './firebase.js';

const PIN = '1996';

// ── PIN Screen ────────────────────────────────────────────────
function PinScreen({ onSuccess, onCancel }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);

  const handleKey = (digit) => {
    if (value.length >= 4) return;
    const next = value + digit;
    setValue(next);
    if (next.length === 4) {
      if (next === PIN) { setTimeout(() => onSuccess(), 200); }
      else { setError(true); setTimeout(() => { setValue(''); setError(false); }, 800); }
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(160deg, #001a6e 0%, #002395 40%, #ED2939 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'var(--font-body)' }}>
      <div style={{ textAlign: 'center', maxWidth: 340, width: '100%' }}>
        <div style={{ fontSize: '2.5rem', marginBottom: 8 }}>🔐</div>
        <h2 style={{ color: 'white', fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: 6 }}>Code animateur</h2>
        <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.85rem', marginBottom: 28, fontWeight: 600 }}>Code PIN à 4 chiffres</p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginBottom: 32 }}>
          {[0,1,2,3].map(i => (
            <div key={i} style={{ width: 18, height: 18, borderRadius: '50%', background: i < value.length ? (error ? '#EF4444' : '#F5A623') : 'rgba(255,255,255,0.2)', border: `2px solid ${i < value.length ? (error ? '#EF4444' : '#F5A623') : 'rgba(255,255,255,0.3)'}`, transition: 'all 0.15s', animation: error ? 'shake 0.4s ease' : 'none' }} />
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
          {[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map((k, i) => (
            <button key={i} onClick={() => { if (k === '⌫') { setValue(v => v.slice(0,-1)); setError(false); } else if (k !== '') handleKey(String(k)); }} disabled={k === ''} style={{ height: 64, borderRadius: 14, background: k === '' ? 'transparent' : 'rgba(255,255,255,0.1)', border: k === '' ? 'none' : '1px solid rgba(255,255,255,0.15)', color: 'white', fontSize: k === '⌫' ? '1.2rem' : '1.4rem', fontWeight: 700, cursor: k === '' ? 'default' : 'pointer', transition: 'background 0.15s', fontFamily: 'var(--font-body)' }}
              onMouseEnter={e => { if (k !== '') e.currentTarget.style.background = 'rgba(255,255,255,0.2)'; }}
              onMouseLeave={e => { if (k !== '') e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}>
              {k}
            </button>
          ))}
        </div>
        <button onClick={onCancel} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.4)', fontSize: '0.9rem', cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600 }}>← Retour</button>
        {error && <p style={{ color: '#EF4444', fontWeight: 700, marginTop: 12, fontSize: '0.85rem' }}>Code incorrect</p>}
      </div>
      <style>{`@keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-6px)}80%{transform:translateX(6px)}}`}</style>
    </div>
  );
}

// ── App Root ──────────────────────────────────────────────────
export default function App() {
  const [view, setView]         = useState('landing');
  const [hostQuestions, setHostQuestions] = useState(null);
  const [hostConfig, setHostConfig]       = useState(null); // { quizId, festivalMode, eventId, day }

  // Seed Firebase from static files on first load
  useEffect(() => {
    seedQuestionsIfEmpty(QUESTIONS, QUESTIONS_FR).catch(console.error);
  }, []);

  const handleLaunchQuiz = async (quiz, festivalConfig = null) => {
    // Load question objects from Firebase by IDs
    const ids = quiz.questionIds ?? [];
    let questions = ids.length > 0 ? await getQuestionsByIds(ids) : QUESTIONS;
    if (!questions || questions.length === 0) questions = QUESTIONS;
    setHostQuestions(questions);
    setHostConfig({ quizId: quiz._id, ...(festivalConfig || {}) });
    setView('host');
  };

  if (view === 'pin')    return <PinScreen onSuccess={() => setView('admin')} onCancel={() => setView('landing')} />;
  if (view === 'admin')  return <AdminView onBack={() => setView('landing')} onLaunchQuiz={handleLaunchQuiz} />;
  if (view === 'host')   return <HostView questions={hostQuestions ?? QUESTIONS} quizConfig={hostConfig} onBack={() => setView('landing')} />;
  if (view === 'player') return <PlayerView onBack={() => setView('landing')} />;

  return <Landing onHost={() => setView('pin')} onPlay={() => setView('player')} />;
}
