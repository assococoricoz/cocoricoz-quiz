import React, { useState, useEffect, useCallback } from 'react';
import {
  loadAllQuestions, addQuestionToBank, updateQuestionInBank, deleteQuestionFromBank,
  saveQuiz, loadQuizzes, deleteQuizById,
  createEvent, loadEvents,
} from './firebase.js';

// ── Design tokens ──────────────────────────────────────────────
const C = { bg: '#0D1117', card: '#161B22', border: '#21262D', gold: '#F5A623', red: '#ED2939', blue: '#002395', green: '#22C55E', muted: 'rgba(255,255,255,0.35)' };
const DIFF_COLORS = { easy: '#22C55E', medium: '#F59E0B', hard: '#EF4444' };
const DIFF_LABELS = { easy: 'Facile', medium: 'Moyen', hard: 'Difficile' };
const OPTION_COLORS = ['#3B82F6', '#F59E0B', '#22C55E', '#EF4444'];

// ── Shared input style ─────────────────────────────────────────
const inp = { background: '#0D1117', border: '1px solid #21262D', borderRadius: 10, padding: '10px 14px', color: 'white', fontFamily: 'Outfit, sans-serif', fontSize: '0.9rem', outline: 'none', width: '100%', boxSizing: 'border-box' };
const lbl = { display: 'block', color: C.muted, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 5 };

// ── Toast ──────────────────────────────────────────────────────
function Toast({ msg }) {
  if (!msg) return null;
  const isErr = msg.startsWith('❌');
  return (
    <div style={{ position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)', background: isErr ? '#EF4444' : C.green, color: 'white', padding: '10px 22px', borderRadius: 999, fontWeight: 800, zIndex: 300, fontSize: '0.88rem', boxShadow: '0 4px 20px rgba(0,0,0,0.4)', animation: 'slideDown 0.25s ease', whiteSpace: 'nowrap' }}>
      {msg}
    </div>
  );
}

// ── Question Form Modal ────────────────────────────────────────
function QuestionFormModal({ initial, onSave, onCancel }) {
  // Normalize options to always be an array (Firebase may return object)
  const normalizeOptions = (opts) => {
    if (!opts) return ['', '', '', ''];
    if (Array.isArray(opts)) return opts.length === 4 ? opts : ['', '', '', ''].map((_, i) => opts[i] || '');
    return [0, 1, 2, 3].map(i => opts[i] || '');
  };

  const [form, setForm] = useState(() => {
    if (!initial) return { text: '', options: ['', '', '', ''], correct: 0, category: '', difficulty: 'medium', lang: 'fr' };
    return { ...initial, options: normalizeOptions(initial.options), text: initial.text || initial.question || '' };
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const setOpt = (i, v) => setForm(f => { const o = [...f.options]; o[i] = v; return { ...f, options: o }; });

  const handleSave = async () => {
    setFormError('');
    // Explicit validation with clear messages
    if (!form.text.trim() || form.text.trim().length < 3) {
      setFormError('❌ La question doit faire au moins 3 caractères.');
      return;
    }
    if (!form.category.trim()) {
      setFormError('❌ La catégorie est obligatoire.');
      return;
    }
    const emptyOpts = form.options.map((o, i) => !o.trim() ? ['A','B','C','D'][i] : null).filter(Boolean);
    if (emptyOpts.length > 0) {
      setFormError(`❌ Remplis la réponse ${emptyOpts.join(', ')}.`);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        text: form.text.trim(),
        options: form.options.map(o => o.trim()),
        correct: form.correct,
        category: form.category.trim(),
        difficulty: form.difficulty,
        lang: form.lang,
      });
    } catch (e) {
      setFormError('❌ Erreur Firebase : ' + (e?.message || 'réessaie'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '16px', overflowY: 'auto', zIndex: 200 }}>
      <div style={{ background: C.card, borderRadius: 20, padding: 24, width: '100%', maxWidth: 520, border: `1px solid ${C.border}`, marginTop: 16 }}>
        <h3 style={{ color: 'white', fontFamily: 'var(--font-display)', fontSize: '1.2rem', marginBottom: 18 }}>
          {initial ? '✏️ Modifier' : '➕ Nouvelle question'}
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
          <div>
            <label style={lbl}>Langue</label>
            <select style={inp} value={form.lang} onChange={e => setForm(f => ({ ...f, lang: e.target.value }))}>
              <option value="fr">🇫🇷 Français</option>
              <option value="en">🇦🇺 English</option>
            </select>
          </div>
          <div>
            <label style={lbl}>Difficulté</label>
            <select style={inp} value={form.difficulty} onChange={e => setForm(f => ({ ...f, difficulty: e.target.value }))}>
              <option value="easy">Facile</option>
              <option value="medium">Moyen</option>
              <option value="hard">Difficile</option>
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <label style={lbl}>Catégorie</label>
          <input style={inp} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="🥐 Gastronomie, 🗺️ Géographie..." />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={lbl}>Question</label>
          <textarea style={{ ...inp, minHeight: 70, resize: 'vertical' }} value={form.text} onChange={e => setForm(f => ({ ...f, text: e.target.value }))} placeholder="Écris ta question..." />
        </div>

        <div style={{ marginBottom: 6 }}>
          <label style={lbl}>Réponses — clique la lettre pour marquer la bonne réponse</label>
          {form.options.map((opt, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div onClick={() => setForm(f => ({ ...f, correct: i }))} style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, background: form.correct === i ? OPTION_COLORS[i] : 'rgba(255,255,255,0.08)', color: 'white', fontWeight: 900, fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', border: `2px solid ${form.correct === i ? OPTION_COLORS[i] : 'transparent'}`, transition: 'all 0.15s' }}>
                {['A','B','C','D'][i]}
              </div>
              <input style={{ ...inp, borderColor: form.correct === i ? OPTION_COLORS[i] : C.border }} value={opt} onChange={e => setOpt(i, e.target.value)} placeholder={`Réponse ${['A','B','C','D'][i]}`} />
            </div>
          ))}
        </div>

        {formError && (
          <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: 10, padding: '10px 14px', color: '#FCA5A5', fontSize: '0.85rem', fontWeight: 700, marginBottom: 12 }}>
            {formError}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button onClick={onCancel} style={{ flex: 1, padding: 12, borderRadius: 10, background: 'transparent', border: `1px solid ${C.border}`, color: C.muted, cursor: 'pointer', fontFamily: 'Outfit,sans-serif', fontWeight: 700 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ flex: 2, padding: 12, borderRadius: 10, background: C.green, color: 'white', border: 'none', cursor: saving ? 'wait' : 'pointer', fontFamily: 'Outfit,sans-serif', fontWeight: 800, opacity: saving ? 0.7 : 1 }}>
            {saving ? '⏳ Sauvegarde...' : '✅ Sauvegarder'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ╔═══════════════════════════════════════╗
// ║  TAB 1 — BIBLIOTHÈQUE                ║
// ╚═══════════════════════════════════════╝
function LibraryTab({ allQuestions, onRefresh, showToast }) {
  const [filters, setFilters] = useState({ lang: 'all', difficulty: 'all', search: '' });
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);

  const filtered = allQuestions.filter(q => {
    if (filters.lang !== 'all' && q.lang !== filters.lang) return false;
    if (filters.difficulty !== 'all' && q.difficulty !== filters.difficulty) return false;
    if (filters.search && !q.text?.toLowerCase().includes(filters.search.toLowerCase()) && !q.category?.toLowerCase().includes(filters.search.toLowerCase())) return false;
    return true;
  });

  const categories = [...new Set(allQuestions.map(q => q.category))].sort();

  const handleAdd = async (data) => {
    try {
      await addQuestionToBank(data);
      await onRefresh();
      setShowForm(false);
      showToast('✅ Question ajoutée !');
    } catch (e) {
      console.error('addQuestion error:', e);
      showToast('❌ Erreur : ' + (e?.message || 'impossible de sauvegarder'));
    }
  };
  const handleEdit = async (data) => {
    try {
      await updateQuestionInBank(editing._id, data);
      await onRefresh();
      setEditing(null);
      showToast('✅ Question modifiée !');
    } catch (e) {
      console.error('updateQuestion error:', e);
      showToast('❌ Erreur : ' + (e?.message || 'impossible de modifier'));
    }
  };
  const handleDelete = async (id) => {
    try {
      await deleteQuestionFromBank(id);
      await onRefresh();
      setConfirmDel(null);
      showToast('🗑️ Supprimée');
    } catch (e) {
      showToast('❌ Erreur suppression');
    }
  };

  return (
    <div>
      {showForm && <QuestionFormModal onSave={handleAdd} onCancel={() => setShowForm(false)} />}
      {editing   && <QuestionFormModal initial={editing} onSave={handleEdit} onCancel={() => setEditing(null)} />}

      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input style={{ ...inp, flex: '1 1 160px' }} placeholder="🔍 Rechercher..." value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} />
        <select style={{ ...inp, flex: '0 0 auto', width: 'auto' }} value={filters.lang} onChange={e => setFilters(f => ({ ...f, lang: e.target.value }))}>
          <option value="all">Toutes langues</option>
          <option value="fr">🇫🇷 Français</option>
          <option value="en">🇦🇺 Anglais</option>
        </select>
        <select style={{ ...inp, flex: '0 0 auto', width: 'auto' }} value={filters.difficulty} onChange={e => setFilters(f => ({ ...f, difficulty: e.target.value }))}>
          <option value="all">Toutes niveaux</option>
          <option value="easy">Facile</option>
          <option value="medium">Moyen</option>
          <option value="hard">Difficile</option>
        </select>
        <button onClick={() => setShowForm(true)} style={{ background: C.green, color: 'white', border: 'none', borderRadius: 10, padding: '10px 16px', fontFamily: 'Outfit,sans-serif', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>+ Ajouter</button>
      </div>

      <p style={{ color: C.muted, fontSize: '0.78rem', marginBottom: 10 }}>{filtered.length} / {allQuestions.length} questions</p>

      {filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px 0', color: C.muted }}>
          <div style={{ fontSize: '2rem', marginBottom: 8 }}>📭</div>
          <p style={{ fontWeight: 700 }}>{allQuestions.length === 0 ? 'Banque vide — ajoute ta première question !' : 'Aucun résultat'}</p>
        </div>
      ) : filtered.map(q => (
        <div key={q._id} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 14px', marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 6, marginBottom: 5, flexWrap: 'wrap' }}>
                <span style={{ background: `${DIFF_COLORS[q.difficulty]}20`, color: DIFF_COLORS[q.difficulty], borderRadius: 999, padding: '2px 8px', fontSize: '0.7rem', fontWeight: 800 }}>{DIFF_LABELS[q.difficulty]}</span>
                <span style={{ background: 'rgba(255,255,255,0.06)', color: C.muted, borderRadius: 999, padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700 }}>{q.lang === 'fr' ? '🇫🇷' : '🇦🇺'} {q.category}</span>
              </div>
              <p style={{ color: 'white', fontWeight: 700, fontSize: '0.88rem', marginBottom: 6, lineHeight: 1.4 }}>{q.text}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {q.options?.map((opt, i) => (
                  <span key={i} style={{ background: i === q.correct ? `${OPTION_COLORS[i]}20` : 'rgba(255,255,255,0.04)', border: `1px solid ${i === q.correct ? OPTION_COLORS[i] : C.border}`, borderRadius: 6, padding: '2px 8px', fontSize: '0.72rem', color: i === q.correct ? OPTION_COLORS[i] : C.muted, fontWeight: i === q.correct ? 800 : 600 }}>
                    {['A','B','C','D'][i]} {opt}{i === q.correct ? ' ✓' : ''}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
              <button onClick={() => setEditing(q)} style={{ background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', borderRadius: 8, padding: '5px 10px', color: '#3B82F6', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 800 }}>✏️</button>
              {confirmDel === q._id
                ? <button onClick={() => handleDelete(q._id)} style={{ background: 'rgba(239,68,68,0.2)', border: '1px solid #EF4444', borderRadius: 8, padding: '5px 10px', color: '#EF4444', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 800 }}>Sûr ?</button>
                : <button onClick={() => setConfirmDel(q._id)} style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '5px 10px', color: '#EF4444', cursor: 'pointer', fontSize: '0.8rem' }}>🗑️</button>
              }
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ╔═══════════════════════════════════════╗
// ║  TAB 2 — COMPOSER UN QUIZ            ║
// ╚═══════════════════════════════════════╝
function ComposeTab({ allQuestions, showToast, onQuizSaved }) {
  const [mode, setMode] = useState('manual'); // manual | auto
  const [title, setTitle] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [filters, setFilters] = useState({ lang: 'all', difficulty: 'all', category: 'all' });
  // Auto mode
  const [autoLang, setAutoLang] = useState('fr');
  const [autoDiff, setAutoDiff] = useState('all');
  const [categoryCounts, setCategoryCounts] = useState({});
  const [generated, setGenerated] = useState(null);
  const [saving, setSaving] = useState(false);

  const categories = [...new Set(allQuestions.map(q => q.category))].sort();

  const filteredManual = allQuestions.filter(q => {
    if (filters.lang !== 'all' && q.lang !== filters.lang) return false;
    if (filters.difficulty !== 'all' && q.difficulty !== filters.difficulty) return false;
    if (filters.category !== 'all' && q.category !== filters.category) return false;
    return true;
  });

  const toggleSelect = (id) => setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  // Auto generate
  const handleGenerate = () => {
    const pool = allQuestions.filter(q => {
      if (autoLang !== 'all' && q.lang !== autoLang) return false;
      if (autoDiff !== 'all' && q.difficulty !== autoDiff) return false;
      return true;
    });
    const result = [];
    Object.entries(categoryCounts).forEach(([cat, count]) => {
      const catPool = pool.filter(q => q.category === cat);
      const shuffled = [...catPool].sort(() => Math.random() - 0.5);
      result.push(...shuffled.slice(0, Math.min(count, shuffled.length)));
    });
    // If no category counts set, just take random
    if (result.length === 0) {
      const total = Object.values(categoryCounts).reduce((s, v) => s + v, 0) || 10;
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      result.push(...shuffled.slice(0, total));
    }
    setGenerated(result.sort(() => Math.random() - 0.5));
  };

  const [saveError, setSaveError] = useState('');

  const handleSave = async (questionIds) => {
    setSaveError('');
    if (!title.trim()) {
      setSaveError('❌ Entre un titre pour le quiz (ex: "Soirée Juin 2026")');
      return;
    }
    if (questionIds.length === 0) {
      setSaveError('❌ Sélectionne au moins une question.');
      return;
    }
    setSaving(true);
    try {
      await saveQuiz({ title: title.trim(), questionIds, lang: 'both', difficulty: 'mixed', questionCount: questionIds.length });
      setTitle(''); setSelected(new Set()); setGenerated(null);
      showToast('✅ Quiz sauvegardé !');
      onQuizSaved();
    } catch (e) {
      console.error('saveQuiz error:', e);
      setSaveError('❌ Erreur Firebase : ' + (e?.message || 'réessaie'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {[['manual','🎯 Sélection manuelle'],['auto','⚡ Génération auto']].map(([k, l]) => (
          <button key={k} onClick={() => setMode(k)} style={{ flex: 1, padding: '10px', borderRadius: 10, border: 'none', fontFamily: 'Outfit,sans-serif', fontWeight: 800, cursor: 'pointer', fontSize: '0.85rem', background: mode === k ? C.gold : 'rgba(255,255,255,0.06)', color: mode === k ? '#0D1117' : C.muted, transition: 'all 0.2s' }}>{l}</button>
        ))}
      </div>

      {/* Title */}
      <div style={{ marginBottom: 14 }}>
        <label style={lbl}>Titre du quiz</label>
        <input style={inp} value={title} onChange={e => setTitle(e.target.value)} placeholder='ex: "Soirée Juin 2026"' />
      </div>

      {mode === 'manual' ? (
        <>
          {/* Filters */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
            {[['lang','all','Toutes langues',[['all','Toutes'],['fr','🇫🇷 FR'],['en','🇦🇺 EN']]],
              ['difficulty','all','Niveau',[['all','Tous'],['easy','Facile'],['medium','Moyen'],['hard','Difficile']]],
              ['category','all','Catégorie',[['all','Toutes'],...categories.map(c => [c,c])]]
            ].map(([key, , , opts]) => (
              <select key={key} style={{ ...inp, flex: '0 0 auto', width: 'auto' }} value={filters[key]} onChange={e => setFilters(f => ({ ...f, [key]: e.target.value }))}>
                {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <p style={{ color: C.muted, fontSize: '0.78rem' }}>{selected.size} sélectionnée{selected.size > 1 ? 's' : ''} / {filteredManual.length} visibles</p>
            {filteredManual.length > 0 && <button onClick={() => setSelected(s => { const n = new Set(s); filteredManual.forEach(q => n.has(q._id) ? n.delete(q._id) : n.add(q._id)); return n; })} style={{ background: 'none', border: 'none', color: C.gold, fontSize: '0.78rem', cursor: 'pointer', fontWeight: 700 }}>Tout sélectionner</button>}
          </div>
          <div style={{ maxHeight: 340, overflowY: 'auto', borderRadius: 10, border: `1px solid ${C.border}`, marginBottom: 14 }}>
            {filteredManual.map(q => (
              <div key={q._id} onClick={() => toggleSelect(q._id)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: `1px solid ${C.border}`, cursor: 'pointer', background: selected.has(q._id) ? 'rgba(245,158,11,0.08)' : 'transparent', transition: 'background 0.15s' }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, border: `2px solid ${selected.has(q._id) ? C.gold : C.border}`, background: selected.has(q._id) ? C.gold : 'transparent', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0D1117', fontWeight: 900, fontSize: '0.7rem' }}>{selected.has(q._id) ? '✓' : ''}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ color: 'white', fontSize: '0.83rem', fontWeight: 600, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.text}</p>
                  <p style={{ color: C.muted, fontSize: '0.7rem', margin: 0 }}>{q.category} · {DIFF_LABELS[q.difficulty]}</p>
                </div>
              </div>
            ))}
          </div>
          {saveError && (
            <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: 10, padding: '10px 14px', color: '#FCA5A5', fontSize: '0.85rem', fontWeight: 700, marginBottom: 10 }}>
              {saveError}
            </div>
          )}
          <button onClick={() => handleSave([...selected])} disabled={saving} style={{ width: '100%', padding: '14px', borderRadius: 12, background: C.green, color: 'white', border: 'none', fontFamily: 'Outfit,sans-serif', fontWeight: 800, fontSize: '0.95rem', cursor: saving ? 'wait' : 'pointer', opacity: saving ? 0.7 : 1 }}>
            {saving ? '⏳ Sauvegarde...' : `💾 Sauvegarder${selected.size > 0 ? ` (${selected.size} questions)` : ''}`}
          </button>
        </>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
            <div>
              <label style={lbl}>Langue</label>
              <select style={inp} value={autoLang} onChange={e => setAutoLang(e.target.value)}>
                <option value="all">Toutes</option><option value="fr">🇫🇷 Français</option><option value="en">🇦🇺 Anglais</option>
              </select>
            </div>
            <div>
              <label style={lbl}>Difficulté</label>
              <select style={inp} value={autoDiff} onChange={e => setAutoDiff(e.target.value)}>
                <option value="all">Mixte</option><option value="easy">Facile</option><option value="medium">Moyen</option><option value="hard">Difficile</option>
              </select>
            </div>
          </div>

          <label style={lbl}>Questions par catégorie</label>
          <div style={{ background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, padding: '12px', marginBottom: 14 }}>
            {categories.map(cat => {
              const available = allQuestions.filter(q => q.category === cat && (autoLang === 'all' || q.lang === autoLang) && (autoDiff === 'all' || q.difficulty === autoDiff)).length;
              return (
                <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ flex: 1, color: 'white', fontSize: '0.83rem', fontWeight: 600 }}>{cat}</span>
                  <span style={{ color: C.muted, fontSize: '0.72rem', minWidth: 50, textAlign: 'right' }}>{available} dispo</span>
                  <input type="number" min="0" max={available} style={{ ...inp, width: 60, textAlign: 'center' }} value={categoryCounts[cat] ?? 0} onChange={e => setCategoryCounts(c => ({ ...c, [cat]: Math.min(available, Math.max(0, +e.target.value)) }))} />
                </div>
              );
            })}
            <p style={{ color: C.muted, fontSize: '0.75rem', marginTop: 6 }}>Total : {Object.values(categoryCounts).reduce((s, v) => s + v, 0)} questions</p>
          </div>

          <button onClick={handleGenerate} style={{ width: '100%', padding: 12, borderRadius: 10, background: C.blue, color: 'white', border: 'none', fontFamily: 'Outfit,sans-serif', fontWeight: 800, cursor: 'pointer', marginBottom: 12 }}>⚡ Générer le quiz</button>

          {generated && (
            <div style={{ marginBottom: 14 }}>
              <p style={{ color: C.gold, fontWeight: 800, marginBottom: 8 }}>✨ {generated.length} questions générées :</p>
              <div style={{ maxHeight: 200, overflowY: 'auto', border: `1px solid ${C.border}`, borderRadius: 10 }}>
                {generated.map((q, i) => (
                  <div key={q._id} style={{ padding: '8px 12px', borderBottom: `1px solid ${C.border}`, color: 'white', fontSize: '0.83rem' }}>
                    <span style={{ color: C.muted, marginRight: 8 }}>{i + 1}.</span>{q.text}
                  </div>
                ))}
              </div>
              {saveError && (
                <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.5)', borderRadius: 10, padding: '10px 14px', color: '#FCA5A5', fontSize: '0.85rem', fontWeight: 700, marginBottom: 8 }}>
                  {saveError}
                </div>
              )}
              <button onClick={() => handleSave(generated.map(q => q._id))} disabled={saving} style={{ width: '100%', padding: '14px', marginTop: 4, borderRadius: 12, background: C.green, color: 'white', border: 'none', fontFamily: 'Outfit,sans-serif', fontWeight: 800, cursor: saving ? 'wait' : 'pointer', opacity: saving ? 0.7 : 1 }}>
                {saving ? '⏳ Sauvegarde...' : '💾 Sauvegarder ce quiz'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ╔═══════════════════════════════════════╗
// ║  TAB 3 — LANCER                      ║
// ╚═══════════════════════════════════════╝
function LaunchTab({ quizzes, allQuestions, onRefresh, showToast, onLaunch }) {
  const [festivalQuizId, setFestivalQuizId] = useState(null);
  const [festivalForm, setFestivalForm] = useState({ title: '', dateJ1: '', dateJ2: '', quizJ1: '', quizJ2: '' });
  const [savingFestival, setSavingFestival] = useState(false);
  const [events, setEvents] = useState([]);
  const [confirmDel, setConfirmDel] = useState(null);

  useEffect(() => { loadEvents().then(setEvents); }, []);

  const handleDelete = async (id) => {
    await deleteQuizById(id);
    await onRefresh();
    setConfirmDel(null);
    showToast('🗑️ Quiz supprimé');
  };

  const handleCreateFestival = async () => {
    const { title, dateJ1, dateJ2, quizJ1, quizJ2 } = festivalForm;
    if (!title || !dateJ1 || !dateJ2 || !quizJ1 || !quizJ2) { showToast('❌ Remplis tous les champs Festival'); return; }
    setSavingFestival(true);
    const eventId = await createEvent({ title, dateJ1, dateJ2, quizJ1, quizJ2 });
    setSavingFestival(false);
    setFestivalQuizId(null);
    setFestivalForm({ title: '', dateJ1: '', dateJ2: '', quizJ1: '', quizJ2: '' });
    loadEvents().then(setEvents);
    showToast('🎪 Événement Festival créé !');
  };

  const today = new Date().toISOString().split('T')[0];

  return (
    <div>
      {/* Quiz list */}
      <h3 style={{ color: 'white', fontWeight: 800, marginBottom: 12, fontSize: '0.95rem' }}>📋 Quiz sauvegardés ({quizzes.length})</h3>
      {quizzes.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '30px 0', color: C.muted }}>
          <p>Aucun quiz — compose-en un dans l'onglet <strong>Composer</strong></p>
        </div>
      ) : quizzes.map(quiz => (
        <div key={quiz._id} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ color: 'white', fontWeight: 800, margin: 0, fontSize: '0.95rem' }}>{quiz.title}</p>
              <p style={{ color: C.muted, fontSize: '0.75rem', margin: '3px 0 0' }}>
                {quiz.questionCount ?? quiz.questionIds?.length ?? '?'} questions
                {quiz.lastPlayed ? ` · Joué ${new Date(quiz.lastPlayed).toLocaleDateString('fr-FR')}` : ' · Jamais joué'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button onClick={() => setFestivalQuizId(festivalQuizId === quiz._id ? null : quiz._id)} style={{ background: festivalQuizId === quiz._id ? 'rgba(237,41,57,0.2)' : 'rgba(255,255,255,0.06)', border: `1px solid ${festivalQuizId === quiz._id ? C.red : C.border}`, borderRadius: 8, padding: '6px 10px', color: festivalQuizId === quiz._id ? C.red : C.muted, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 800 }}>🎪</button>
              <button onClick={() => onLaunch(quiz)} style={{ background: C.red, border: 'none', borderRadius: 8, padding: '8px 14px', color: 'white', cursor: 'pointer', fontFamily: 'Outfit,sans-serif', fontWeight: 800, fontSize: '0.85rem' }}>🚀 Lancer</button>
              {confirmDel === quiz._id
                ? <button onClick={() => handleDelete(quiz._id)} style={{ background: 'rgba(239,68,68,0.2)', border: '1px solid #EF4444', borderRadius: 8, padding: '6px 10px', color: '#EF4444', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 800 }}>Sûr ?</button>
                : <button onClick={() => setConfirmDel(quiz._id)} style={{ background: 'transparent', border: `1px solid ${C.border}`, borderRadius: 8, padding: '6px 8px', color: C.muted, cursor: 'pointer', fontSize: '0.85rem' }}>🗑️</button>
              }
            </div>
          </div>
        </div>
      ))}

      {/* Festival config (inline when 🎪 clicked) */}
      {festivalQuizId && (
        <div style={{ background: 'rgba(237,41,57,0.08)', border: `1px solid ${C.red}`, borderRadius: 14, padding: 16, marginBottom: 16 }}>
          <h4 style={{ color: C.red, fontWeight: 800, marginBottom: 14, fontSize: '0.95rem' }}>🎪 Configuration Festival</h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={lbl}>Nom de l'événement</label>
              <input style={inp} value={festivalForm.title} onChange={e => setFestivalForm(f => ({ ...f, title: e.target.value }))} placeholder="French Festival Brisbane 2026" />
            </div>
            <div>
              <label style={lbl}>Date J1 (Samedi)</label>
              <input type="date" style={inp} value={festivalForm.dateJ1} onChange={e => setFestivalForm(f => ({ ...f, dateJ1: e.target.value }))} />
            </div>
            <div>
              <label style={lbl}>Date J2 (Dimanche)</label>
              <input type="date" style={inp} value={festivalForm.dateJ2} onChange={e => setFestivalForm(f => ({ ...f, dateJ2: e.target.value }))} />
            </div>
            <div>
              <label style={lbl}>Quiz Jour 1</label>
              <select style={inp} value={festivalForm.quizJ1} onChange={e => setFestivalForm(f => ({ ...f, quizJ1: e.target.value }))}>
                <option value="">— Choisir —</option>
                {quizzes.map(q => <option key={q._id} value={q._id}>{q.title}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>Quiz Jour 2</label>
              <select style={inp} value={festivalForm.quizJ2} onChange={e => setFestivalForm(f => ({ ...f, quizJ2: e.target.value }))}>
                <option value="">— Choisir —</option>
                {quizzes.map(q => <option key={q._id} value={q._id}>{q.title}</option>)}
              </select>
            </div>
          </div>
          <button onClick={handleCreateFestival} disabled={savingFestival} style={{ width: '100%', padding: 12, borderRadius: 10, background: C.red, color: 'white', border: 'none', fontFamily: 'Outfit,sans-serif', fontWeight: 800, cursor: 'pointer' }}>
            {savingFestival ? '⏳...' : '🎪 Créer l\'événement Festival'}
          </button>
        </div>
      )}

      {/* Active events */}
      {events.length > 0 && (
        <>
          <h3 style={{ color: 'white', fontWeight: 800, margin: '20px 0 10px', fontSize: '0.95rem' }}>🎪 Événements Festival ({events.length})</h3>
          {events.map(ev => {
            const isJ1 = today === ev.dateJ1;
            const isJ2 = today === ev.dateJ2;
            const dayLabel = isJ1 ? '📅 C\'est J1 aujourd\'hui !' : isJ2 ? '📅 C\'est J2 aujourd\'hui !' : '';
            const quizForToday = isJ1 ? quizzes.find(q => q._id === ev.quizJ1) : isJ2 ? quizzes.find(q => q._id === ev.quizJ2) : null;
            const day = isJ1 ? 'j1' : 'j2';
            return (
              <div key={ev._id} style={{ background: 'rgba(237,41,57,0.06)', border: `1px solid ${C.red}40`, borderRadius: 14, padding: '14px 16px', marginBottom: 10 }}>
                <p style={{ color: 'white', fontWeight: 800, margin: '0 0 4px' }}>{ev.title}</p>
                <p style={{ color: C.muted, fontSize: '0.75rem', margin: '0 0 8px' }}>
                  J1 : {ev.dateJ1} · J2 : {ev.dateJ2}
                </p>
                {dayLabel && <p style={{ color: C.gold, fontSize: '0.8rem', fontWeight: 800, margin: '0 0 8px' }}>{dayLabel}</p>}
                {quizForToday && (
                  <button onClick={() => onLaunch(quizForToday, { festivalMode: true, eventId: ev._id, day, eventTitle: ev.title })} style={{ background: C.red, border: 'none', borderRadius: 8, padding: '8px 16px', color: 'white', cursor: 'pointer', fontFamily: 'Outfit,sans-serif', fontWeight: 800, fontSize: '0.85rem' }}>
                    🎪 Lancer {day.toUpperCase()} — {quizForToday.title}
                  </button>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

// ╔═══════════════════════════════════════╗
// ║  MAIN AdminView                      ║
// ╚═══════════════════════════════════════╝
export default function AdminView({ onBack, onLaunchQuiz }) {
  const [tab, setTab] = useState('library');
  const [allQuestions, setAllQuestions] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2500); };

  const refreshQuestions = useCallback(async () => {
    const qs = await loadAllQuestions();
    setAllQuestions(qs);
  }, []);

  const refreshQuizzes = useCallback(async () => {
    const qz = await loadQuizzes();
    setQuizzes(qz);
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([refreshQuestions(), refreshQuizzes()])
      .catch(err => showToast(`❌ ${err.message}`))
      .finally(() => setLoading(false));
  }, []);

  const TABS = [
    { key: 'library', label: '📚 Bibliothèque' },
    { key: 'compose', label: '🎯 Composer' },
    { key: 'launch',  label: '🚀 Lancer' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: 'Outfit, sans-serif' }}>
      <style>{`@keyframes slideDown{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}} @keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}`}</style>
      <Toast msg={toast} />

      {/* Header */}
      <div style={{ position: 'sticky', top: 0, background: C.bg, zIndex: 50, borderBottom: `1px solid ${C.border}`, padding: '12px 16px' }}>
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
            <button onClick={onBack} style={{ background: 'none', border: 'none', color: C.muted, fontSize: '1.3rem', cursor: 'pointer', padding: 4 }}>←</button>
            <div>
              <h1 style={{ color: 'white', fontFamily: 'var(--font-display)', fontSize: '1.2rem', margin: 0 }}>⚙️ Interface Admin</h1>
              <p style={{ color: C.muted, fontSize: '0.72rem', margin: 0 }}>
                {allQuestions.length} questions · {quizzes.length} quiz
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)} style={{ flex: 1, padding: '8px 4px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'Outfit,sans-serif', fontWeight: 700, fontSize: '0.78rem', background: tab === t.key ? C.gold : 'rgba(255,255,255,0.06)', color: tab === t.key ? '#0D1117' : C.muted, transition: 'all 0.2s' }}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '16px 16px 60px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: C.muted }}>
            <div style={{ fontSize: '2rem', marginBottom: 8 }}>⏳</div>
            <p style={{ fontWeight: 700 }}>Chargement...</p>
          </div>
        ) : (
          <>
            {tab === 'library' && <LibraryTab allQuestions={allQuestions} onRefresh={refreshQuestions} showToast={showToast} />}
            {tab === 'compose' && <ComposeTab allQuestions={allQuestions} showToast={showToast} onQuizSaved={refreshQuizzes} />}
            {tab === 'launch'  && <LaunchTab quizzes={quizzes} allQuestions={allQuestions} onRefresh={refreshQuizzes} showToast={showToast} onLaunch={onLaunchQuiz} />}
          </>
        )}
      </div>
    </div>
  );
}
