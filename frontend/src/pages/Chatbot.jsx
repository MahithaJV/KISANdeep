import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Trash2,
  Bot,
  User,
  Globe2,
  MapPin,
  Copy,
  Check,
  AlertCircle,
  RotateCcw,
  Sparkles,
  Sprout,
  Droplets,
  FlaskConical,
  Layers,
} from 'lucide-react';
import { getChatLanguages, getErrorMessage, sendChatMessage } from '../api';
import MarkdownMessage from '../components/MarkdownMessage';
import {
  DEFAULT_LANGUAGES,
  clearChatHistory,
  getFarmProfile,
  loadChatHistory,
  saveChatHistory,
  saveFarmProfile,
} from '../utils/preferences';

const SUGGESTED_PROMPTS = [
  {
    icon: Sprout,
    label: 'Cultivation Guide',
    prompt: 'Give me a step-by-step cultivation schedule for my active crop from sowing to harvest.',
  },
  {
    icon: Droplets,
    label: 'Irrigation Timing',
    prompt: 'Based on my current weather forecast, how should I plan irrigation this week?',
  },
  {
    icon: FlaskConical,
    label: 'Fertilizer Schedule',
    prompt: 'Suggest a balanced NPK and micronutrient fertilizer plan with split application timing.',
  },
  {
    icon: Layers,
    label: 'Soil Health',
    prompt: 'How can I improve soil organic carbon, moisture retention, and drainage naturally?',
  },
];

const formatTime = (isoString) => {
  try {
    return new Date(isoString).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const Chatbot = () => {
  const [profile, setProfile] = useState(getFarmProfile());
  const [messages, setMessages] = useState(() => loadChatHistory());
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState(profile.chatLanguage);
  const [includeContext, setIncludeContext] = useState(profile.includeFarmContext);
  const [languages, setLanguages] = useState(DEFAULT_LANGUAGES);
  const [configured, setConfigured] = useState(null);
  const [modelName, setModelName] = useState('Groq');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const endRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    const sync = () => setProfile(getFarmProfile());
    window.addEventListener('farm-profile-updated', sync);
    return () => window.removeEventListener('farm-profile-updated', sync);
  }, []);

  useEffect(() => {
    getChatLanguages()
      .then((res) => {
        if (Array.isArray(res.languages) && res.languages.length > 0) {
          setLanguages(res.languages);
        }
        setConfigured(Boolean(res.configured));
        if (res.model) setModelName(res.model);
      })
      .catch(() => {
        setConfigured(false);
      });
  }, []);

  useEffect(() => {
    saveChatHistory(messages);
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    saveFarmProfile({ chatLanguage: nextLang });
  };

  const handleContextToggle = () => {
    const next = !includeContext;
    setIncludeContext(next);
    saveFarmProfile({ includeFarmContext: next });
  };

  const handleClear = () => {
    setMessages([]);
    setError(null);
    setLastFailedPrompt(null);
    clearChatHistory();
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const sendMessage = async (textToSend) => {
    const content = (textToSend ?? input).trim();
    if (!content || loading) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setLastFailedPrompt(null);
    setLoading(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      const apiMessages = nextHistory
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-12)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await sendChatMessage({
        messages: apiMessages,
        language,
        include_farm_context: includeContext,
        location: profile.location,
        crop: profile.crop,
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        timestamp: res.timestamp || new Date().toISOString(),
        language_name: res.language_name,
        model: res.model,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not get a response from the AI assistant.'));
      setLastFailedPrompt(content);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    if (!lastFailedPrompt) return;
    // Remove the trailing failed user message before re-sending so history stays clean
    const prompt = lastFailedPrompt;
    setMessages((prev) => {
      const copy = [...prev];
      if (copy.length > 0 && copy[copy.length - 1].role === 'user' && copy[copy.length - 1].content === prompt) {
        copy.pop();
      }
      return copy;
    });
    setError(null);
    setLastFailedPrompt(null);
    setTimeout(() => sendMessage(prompt), 0);
  };

  const handleTextareaInput = (e) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 150)}px`;
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="chat-shell">
      {/* Toolbar */}
      <div className="chat-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span className={`badge ${configured ? 'badge-green' : configured === false ? 'badge-amber' : 'badge-earth'}`}>
            <Sparkles size={12} />
            {configured ? `Groq • ${modelName}` : configured === false ? 'GROQ_API_KEY Not Set' : 'Checking AI...'}
          </span>

          <button
            type="button"
            onClick={handleContextToggle}
            className="btn btn-sm btn-secondary"
            title="Share your saved farm location, active crop, live weather, and latest mandi price with the AI"
            style={{
              background: includeContext ? 'var(--brand-50)' : 'var(--surface)',
              borderColor: includeContext ? 'var(--brand-500)' : 'var(--border-strong)',
              color: includeContext ? 'var(--brand-800)' : 'var(--text-secondary)',
            }}
          >
            <MapPin size={13} />
            {includeContext ? `Context On: ${profile.crop}, ${profile.location}` : 'Context Off'}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <label
            htmlFor="chat-lang"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}
          >
            <Globe2 size={15} color="var(--brand-600)" />
            <select
              id="chat-lang"
              className="select"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              style={{ width: 'auto', padding: '0.38rem 0.65rem', fontSize: '0.83rem' }}
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.native_name} ({lang.name})
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="btn btn-sm btn-danger-outline"
            onClick={handleClear}
            disabled={messages.length === 0 && !error}
          >
            <Trash2 size={14} /> Clear
          </button>
        </div>
      </div>

      {/* Config notice when GROQ_API_KEY is missing */}
      {configured === false && (
        <div
          className="alert-banner alert-warning"
          style={{ margin: '0.9rem 1.25rem 0', fontSize: '0.84rem' }}
        >
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div>
            <strong>Groq API key not configured yet.</strong> Set <code>GROQ_API_KEY</code> in{' '}
            <code>backend/.env</code> and restart the backend server to enable live multilingual replies.
            This app never displays fake or hardcoded AI answers.
          </div>
        </div>
      )}

      {/* Messages area */}
      <div className="chat-messages" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <div
              className="brand-icon"
              style={{ width: '54px', height: '54px', margin: '0 auto 1rem', borderRadius: '1rem' }}
            >
              <Bot size={26} />
            </div>
            <h2 style={{ fontSize: '1.45rem', marginBottom: '0.45rem' }}>
              How can I help your farm today?
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
              Ask about crop cultivation, irrigation timing, fertilizer plans, soil health, pest prevention,
              or government schemes in English or 10 Indian languages.
            </p>

            <div className="chat-prompts-grid">
              {SUGGESTED_PROMPTS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    className="chat-prompt-card"
                    onClick={() => sendMessage(item.prompt)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem', color: 'var(--brand-800)', marginBottom: '0.25rem' }}>
                      <Icon size={16} /> {item.label}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {item.prompt}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={`msg-row ${msg.role}`}>
              <div className={`msg-avatar ${msg.role}`} aria-hidden="true">
                {msg.role === 'assistant' ? <Bot size={18} /> : <User size={17} />}
              </div>
              <div className="msg-bubble-wrap">
                <div className={`msg-bubble ${msg.role}`}>
                  {msg.role === 'assistant' ? (
                    <MarkdownMessage content={msg.content} />
                  ) : (
                    <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                  )}
                </div>
                <div className="msg-meta">
                  <span>{formatTime(msg.timestamp)}</span>
                  {msg.language_name && <span>• {msg.language_name}</span>}
                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      className="msg-copy-btn"
                      onClick={() => handleCopy(msg.id, msg.content)}
                      aria-label="Copy response"
                    >
                      {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === msg.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="msg-row assistant">
            <div className="msg-avatar assistant" aria-hidden="true">
              <Bot size={18} />
            </div>
            <div className="msg-bubble-wrap">
              <div className="msg-bubble assistant" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div className="typing-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  Thinking with Groq AI...
                </span>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="alert-banner alert-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Unable to send message</div>
              <div style={{ fontSize: '0.85rem', marginTop: '0.15rem' }}>{error}</div>
              {lastFailedPrompt && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={handleRetry}
                  style={{ marginTop: '0.6rem' }}
                >
                  <RotateCcw size={13} /> Retry
                </button>
              )}
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Composer (text-only for current version; no dead image upload button) */}
      <div className="chat-composer">
        <div className="chat-input-box">
          <textarea
            ref={textareaRef}
            className="chat-textarea"
            rows={1}
            placeholder={`Ask about ${profile.crop} cultivation, irrigation, fertilizer, or soil health...`}
            value={input}
            onChange={handleTextareaInput}
            onKeyDown={handleKeyDown}
            disabled={loading}
            aria-label="Type your agriculture question"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => sendMessage()}
            disabled={loading || !input.trim()}
            aria-label="Send message"
            style={{ padding: '0.6rem 1rem' }}
          >
            <Send size={16} />
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.45rem', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          <span>Press Enter to send • Shift + Enter for new line</span>
          <span>Powered by Groq • Verify chemical dosages with local KVK</span>
        </div>
      </div>
    </div>
  );
};

export default Chatbot;
