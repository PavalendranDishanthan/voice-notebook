import React, { useState, useEffect, useRef } from 'react';
import {
  Mic, Square, Plus, Home,
  BarChart2, Settings,
  X, Check, HelpCircle,
  ShoppingCart, Trash2, Volume2,
  ChevronLeft
} from 'lucide-react';

const API_BASE = '/api';

const LANGUAGES = [
  { code: 'ta', label: 'Tamil',       tag: 'ta-IN', flag: '🇮🇳', abbr: 'TA', color: '#FF9933' },
  { code: 'en', label: 'English (US)',tag: 'en-US',  flag: '🇺🇸', abbr: 'EN', color: '#2563EB' },
  { code: 'si', label: 'Sinhala',     tag: 'si-LK',  flag: '🇱🇰', abbr: 'SI', color: '#10B981' },
];
function getLang(code) { return LANGUAGES.find(l => l.code === code) || LANGUAGES[1]; }

/* ── Waveform ── */
function Waveform({ active, barCount = 48 }) {
  return (
    <div className="wf">
      {Array.from({ length: barCount }).map((_, i) => (
        <span key={i} className={`wf__bar${active ? ' wf__bar--live' : ''}`}
          style={{ animationDelay: `${((i * 0.06) % 1.2).toFixed(2)}s`,
                   height: `${20 + Math.abs(Math.sin(i * 0.5)) * 40}px` }} />
      ))}
      {/* Blue gradient overlay */}
      {active && <div className="wf__overlay" />}
    </div>
  );
}

/* ── Timer ── */
function useTimer(running) {
  const [elapsed, setElapsed] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    if (running) { setElapsed(0); ref.current = setInterval(() => setElapsed(e => e + 1), 1000); }
    else clearInterval(ref.current);
    return () => clearInterval(ref.current);
  }, [running]);
  const h = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const s = String(elapsed % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/* ── Item card ── */
function ItemCard({ item, onMark, onDelete }) {
  const timeStr = item.created_at
    ? new Date(item.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';
  return (
    <div className="feed-card">
      <div className="feed-card__top">
        <div className="feed-card__avatar">{item.item_name[0]?.toUpperCase() || '?'}</div>
        <div className="feed-card__meta">
          <div className="feed-card__name">{item.item_name}</div>
          <div className="feed-card__time">{timeStr || 'Just added'}</div>
        </div>
        <button
          className="feed-card__delete"
          onClick={() => onDelete(item.id)}
          title="Remove item"
        >
          <Trash2 size={14} /> Remove
        </button>
      </div>
      <div className="feed-card__body">
        <span className="feed-card__qty-pill">Qty: {item.quantity}</span>
        {item.price && <span className="feed-card__price">Rs. {item.price}</span>}
        {item.status === 'bought' && <span className="feed-card__done">✓ Bought</span>}
      </div>
      {item.status === 'to_buy' && (
        <button className="feed-card__btn" onClick={() => onMark(item)}>
          ✓ Mark as Bought
        </button>
      )}
    </div>
  );
}

export default function App() {
  const [items, setItems]           = useState([]);
  const [summary, setSummary]       = useState(null);
  const [textInput, setTextInput]   = useState('');
  const [language, setLanguage]     = useState('en');
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading]       = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [transcript, setTranscript] = useState('');
  const [assistantReply, setAssistantReply] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [activeItemForPrice, setActiveItemForPrice] = useState(null);
  const [enteredPrice, setEnteredPrice] = useState('');
  const [screen, setScreen]         = useState('home');
  const [navTab, setNavTab]         = useState('home');
  const [filterChip, setFilterChip] = useState('All');
  const [showGuide, setShowGuide]   = useState(true);

  const recognitionRef = useRef(null);
  const timer = useTimer(isRecording);

  const fetchData = async () => {
    try {
      const [iR, sR] = await Promise.all([fetch(`${API_BASE}/items`), fetch(`${API_BASE}/summary`)]);
      setItems(await iR.json().then(d => Array.isArray(d) ? d : []));
      setSummary(await sR.json());
    } catch (e) { console.error(e); }
  };
  useEffect(() => { fetchData(); }, []);

  const speakText = (msg) => {
    if (msg && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(msg);
      u.rate = 0.85;
      u.lang = getLang(language).tag;
      window.speechSynthesis.speak(u);
    }
  };

  const addItemDirectly = async (text) => {
    if (!text?.trim()) return;
    setLoading(true); setStatusMessage('Processing…');
    try {
      const res = await fetch(`${API_BASE}/process-text`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), language }),
      });
      if (res.ok) {
        const data = await res.json();
        const reply = data.speechText || '✓ Done!';
        setStatusMessage(reply);
        setAssistantReply(reply);
        speakText(reply);
        if (data.type === 'NAVIGATE') {
          if (data.target === 'to_buy') { setNavTab('home'); setFilterChip('To Buy'); }
          else if (data.target === 'bought') setNavTab('projects');
          else if (data.target === 'summary') setNavTab('category');
        }
        await fetchData();
        setTimeout(() => setStatusMessage(''), 5000);
      } else {
        setStatusMessage('Server error — please try again.');
      }
    } catch { setStatusMessage('Network error — check backend'); }
    finally { setLoading(false); }
  };

  const deleteItem = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/items/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setStatusMessage('🗑️ Item removed');
        await fetchData();
        setTimeout(() => setStatusMessage(''), 2500);
      }
    } catch (e) { console.error(e); }
  };

  const startRecording = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert('Use Chrome or Edge for voice.'); return; }
    try {
      const r = new SR();
      r.continuous = false; r.interimResults = true; r.lang = getLang(language).tag;
      r.onstart = () => { setIsRecording(true); setLiveTranscript(''); setTranscript(''); setAssistantReply(''); setScreen('recording'); };
      r.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) interim += e.results[i][0].transcript;
        setLiveTranscript(interim);
        if (e.results[e.resultIndex]?.isFinal) {
          const spoken = e.results[e.resultIndex][0].transcript;
          setTranscript(spoken); addItemDirectly(spoken);
        }
      };
      r.onerror = () => { setIsRecording(false); setScreen('home'); };
      r.onend   = () => { setIsRecording(false); };
      recognitionRef.current = r; r.start();
    } catch (e) { console.error(e); setIsRecording(false); }
  };

  const stopRecording = () => {
    recognitionRef.current?.stop(); setIsRecording(false); setScreen('home');
  };

  const handleTextSubmit = async (e) => {
    e.preventDefault(); if (!textInput.trim()) return;
    await addItemDirectly(textInput); setTextInput('');
  };

  const confirmBought = async () => {
    if (!activeItemForPrice) return;
    try {
      await fetch(`${API_BASE}/items/${activeItemForPrice.id}/mark-bought`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ price: enteredPrice ? parseFloat(enteredPrice) : null }),
      });
      setActiveItemForPrice(null); setEnteredPrice(''); await fetchData();
    } catch (e) { console.error(e); }
  };

  const toBuy  = items.filter(i => i.status === 'to_buy');
  const bought = items.filter(i => i.status === 'bought');

  const displayItems = filterChip === 'Bought' ? bought
    : filterChip === 'To Buy' ? toBuy : items;

  /* ── Nav content ── */
  const renderContent = () => {
    if (navTab === 'home') return (
      <>
        {/* Friendly Voice Guide Sticker Card */}
        {showGuide && (
          <div className="guide-card">
            <div className="guide-card__hdr">
              <span>💡 Quick Voice Guide</span>
              <button className="guide-card__close" onClick={() => setShowGuide(false)} title="Hide guide">
                <X size={14} />
              </button>
            </div>
            <p className="guide-card__sub">Tap the blue <strong>🎤 Mic</strong> button below and say:</p>
            <div className="guide-stickers">
              <div className="guide-sticker"><span>🛒</span> <span>"Buy 2kg rice"</span></div>
              <div className="guide-sticker"><span>✅</span> <span>"I bought rice"</span></div>
              <div className="guide-sticker"><span>🗑️</span> <span>"Remove rice"</span></div>
              <div className="guide-sticker"><span>💰</span> <span>"Spent this month?"</span></div>
            </div>
          </div>
        )}

        {/* Item composer */}
        <div className="composer">
          <div className="composer__avatar">🛒</div>
          <form className="composer__form" onSubmit={handleTextSubmit}>
            <input
              className="composer__input"
              placeholder="Type item (e.g. 2kg rice)…"
              value={textInput}
              onChange={e => setTextInput(e.target.value)}
            />
          </form>
          <button
            className="cta-pill cta-pill--primary"
            onClick={handleTextSubmit}
            disabled={loading || !textInput.trim()}
            title="Add item to your list"
          >
            <Plus size={16} /> Add
          </button>
        </div>

        {statusMessage && <div className="status-pill-light">{statusMessage}</div>}

        {/* Filter chips */}
        <div className="filter-chips">
          {['All', 'To Buy', 'Bought'].map(c => (
            <button key={c} className={`fchip${filterChip === c ? ' fchip--active' : ''}`}
              onClick={() => setFilterChip(c)}>{c}</button>
          ))}
        </div>

        {/* Feed */}
        {displayItems.length === 0
          ? <div className="empty-feed">🎤 Tap the blue mic button below or type above to add your first item!</div>
          : displayItems.map(item => (
              <ItemCard key={item.id} item={item} onMark={setActiveItemForPrice} onDelete={deleteItem} />
            ))}
      </>
    );

    if (navTab === 'projects') return (
      <>
        <div className="section-title">Bought Items ({bought.length})</div>
        {bought.length === 0
          ? <div className="empty-feed">Nothing bought yet. Mark items as bought from My List!</div>
          : bought.map(item => <ItemCard key={item.id} item={item} onMark={() => {}} onDelete={deleteItem} />)
        }
      </>
    );

    if (navTab === 'category') return (
      <>
        <div className="section-title-row">
          <div className="section-title">Spending Summary</div>
          <button
            className="speak-summary-btn"
            onClick={() => addItemDirectly('summarize what I bought and my total spending')}
            disabled={loading}
          >
            <Volume2 size={15} /> Hear Summary
          </button>
        </div>
        {statusMessage && <div className="status-pill-light" style={{ marginBottom: 10 }}>{statusMessage}</div>}
        {summary?.grandTotal > 0 && (
          <div className="summary-total-card">
            <span>💰 Total Spent</span>
            <span className="stc__amount">Rs. {summary.grandTotal}</span>
          </div>
        )}
        {summary?.breakdown && !Array.isArray(summary.breakdown) && Object.keys(summary.breakdown).length > 0
          ? Object.keys(summary.breakdown).map(date => (
              <div key={date} className="sum-block">
                <div className="sum-block__date">
                  {new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </div>
                {(Array.isArray(summary.breakdown[date]) ? summary.breakdown[date] : []).map((row, i) => (
                  <div key={i} className="sum-block__row">
                    <div className="sum-block__icon">🛒</div>
                    <span className="sum-block__name">{row.item_name}</span>
                    <span className="sum-block__detail">
                      {row.total_bought_count}× {row.item_total_spent ? `Rs.${row.item_total_spent}` : ''}
                    </span>
                    <Check size={14} className="sum-block__check" />
                  </div>
                ))}
              </div>
            ))
          : Array.isArray(summary?.breakdown) && summary.breakdown.length > 0
            ? (
              <div className="sum-block">
                {summary.breakdown.map((row, i) => (
                  <div key={i} className="sum-block__row">
                    <div className="sum-block__icon">🛒</div>
                    <span className="sum-block__name">{row.item_name}</span>
                    <span className="sum-block__detail">
                      {row.total_bought_count}× {row.item_total_spent ? `Rs.${row.item_total_spent}` : ''}
                    </span>
                    <Check size={14} className="sum-block__check" />
                  </div>
                ))}
              </div>
            )
            : <div className="empty-feed">No spending data yet.</div>
        }
      </>
    );

    if (navTab === 'settings') return (
      <>
        <div className="section-title">Feed Personalization</div>
        <div className="pref-section">
          <div className="pref-label">Voice Language</div>
          {LANGUAGES.map(l => (
            <div key={l.code} className={`pref-row${language === l.code ? ' pref-row--active' : ''}`}
              onClick={() => { setLanguage(l.code); setTimeout(() => setNavTab('home'), 300); }}>
              <div className="pref-row__icon" style={{ background: l.color + '20', color: l.color }}>
                {l.flag}
              </div>
              <span className="pref-row__name">{l.label}</span>
              {language === l.code && <Check size={16} className="pref-row__check" style={{ color: l.color }} />}
            </div>
          ))}
        </div>

      </>
    );
  };

  return (
    <div className="shell">
      <div className="phone">

        {/* ════════ RECORDING SCREEN ════════ */}
        {screen === 'recording' && (
          <div className="rec-screen">
            <div className="rec-topbar">
              <button className="icon-btn-light" onClick={stopRecording}>
                <ChevronLeft size={20} />
              </button>
              <span className="rec-title">New Recording</span>
              <button className="pill-btn" onClick={stopRecording}>Done</button>
            </div>

            {/* User info */}
            <div className="rec-user">
              <div className="rec-user__avatar">🎙️</div>
              <div>
                <div className="rec-user__name">Voice Notebook</div>
                <div className="rec-user__sub">{getLang(language).flag} {getLang(language).label}</div>
              </div>
            </div>

            {/* Transcript */}
            <div className="rec-transcript">
              <div className="rec-bubble-label">🗣️ You</div>
              <p>{liveTranscript || transcript || 'Speak now — ask about spending, add items, or mark bought…'}</p>
            </div>

            {/* Assistant Reply */}
            {(loading || assistantReply) && (
              <div className="rec-assistant-reply">
                <div className="rec-bubble-hdr">
                  <span className="rec-bubble-label">🤖 Assistant</span>
                  {assistantReply && !loading && (
                    <button className="rec-replay-btn" onClick={() => speakText(assistantReply)} title="Hear again">
                      <Volume2 size={14} /> Replay
                    </button>
                  )}
                </div>
                <p>{loading ? 'Thinking…' : assistantReply}</p>
              </div>
            )}

            {/* Timer */}
            <div className="rec-timer">{timer}</div>
            <div className="rec-rec-label">
              {isRecording ? <><span className="rec-dot" /> Listening…</> : 'Tap Mic to speak again or Done'}
            </div>

            {/* Stop / Ask Another button */}
            <div className="rec-stop-wrap">
              {isRecording ? (
                <button className="stop-btn" onClick={stopRecording} title="Stop listening">
                  <Square size={24} fill="#fff" />
                </button>
              ) : (
                <button className="stop-btn" onClick={startRecording} disabled={loading} title="Ask another question">
                  <Mic size={24} />
                </button>
              )}
            </div>

            {/* Waveform */}
            <div className="rec-waveform-wrap">
              <Waveform active={isRecording} barCount={50} />
              <div className="wf-timeline">
                {['0:01','0:02','0:03','0:04','0:05','0:06','0:07','0:08','0:09'].map(t => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </div>

            {/* Bottom toolbar */}
            <div className="rec-toolbar">
              <span className="rec-hint-text">🎙️ Speak clearly, then tap Done</span>
              <div style={{ flex: 1 }} />
              <button className="tb-mic" onClick={stopRecording} title="Finish recording">
                <Check size={22} />
              </button>
            </div>
          </div>
        )}

        {/* ════════ HOME SCREEN ════════ */}
        {screen === 'home' && (
          <div className="home-screen">

            {/* ── Header ── */}
            <div className="home-header">
              <div className="home-header__left">
                <div className="app-logo">🛒</div>
                <span className="app-brand">Voice Notebook</span>
              </div>
              <div className="home-header__right">
                <button
                  className="hdr-lang-btn"
                  onClick={() => setNavTab('settings')}
                  title="Change voice language"
                >
                  {getLang(language).flag} {getLang(language).abbr}
                </button>
                <button
                  className={`hdr-guide-btn${showGuide ? ' hdr-guide-btn--active' : ''}`}
                  onClick={() => { setNavTab('home'); setShowGuide(g => !g); }}
                  title="Show or hide voice guide"
                >
                  <HelpCircle size={15} /> Guide
                </button>
              </div>
            </div>

            {/* ── Scrollable body ── */}
            <div className="home-body">
              {renderContent()}
              <div style={{ height: 16 }} />
            </div>

            {/* ── Bottom Nav ── */}
            <nav className="bottom-nav">
              {[
                { id: 'home',     icon: <Home size={21} />,           label: 'My List' },
                { id: 'projects', icon: <ShoppingCart size={21} />,   label: 'Bought' },
                { id: 'record',   icon: null, label: '' },
                { id: 'category', icon: <BarChart2 size={21} />,     label: 'Summary' },
                { id: 'settings', icon: <Settings size={21} />,      label: 'Settings' },
              ].map(tab => {
                if (tab.id === 'record') return (
                  <button key="record"
                    className={`nav-mic${isRecording ? ' nav-mic--active' : ''}`}
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={loading}>
                    {isRecording ? <Square size={20} fill="#fff" /> : <Mic size={22} />}
                  </button>
                );
                return (
                  <button key={tab.id}
                    className={`nav-btn${navTab === tab.id ? ' nav-btn--active' : ''}`}
                    onClick={() => setNavTab(tab.id)}>
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* ════════ PRICE DIALOG ════════ */}
        {activeItemForPrice && (
          <div className="overlay">
            <div className="dialog">
              <button className="dialog-close" onClick={() => { setActiveItemForPrice(null); setEnteredPrice(''); }}>
                <X size={18} />
              </button>
              <div className="dialog-icon">🛍️</div>
              <h3 className="dialog__title">{activeItemForPrice.item_name}</h3>
              <p className="dialog__qty">Qty: {activeItemForPrice.quantity}</p>
              <p className="dialog__sub">Enter price (optional)</p>
              <div className="price-row">
                <span className="price-prefix">Rs.</span>
                <input type="number" step="0.01" autoFocus value={enteredPrice}
                  onChange={e => setEnteredPrice(e.target.value)} placeholder="0.00"
                  className="price-input" onKeyDown={e => e.key === 'Enter' && confirmBought()} />
              </div>
              <div className="dialog-actions">
                <button className="dbtn dbtn--ghost" onClick={() => { setActiveItemForPrice(null); setEnteredPrice(''); }}>Cancel</button>
                <button className="dbtn dbtn--primary" onClick={confirmBought}>Mark Bought ✓</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
