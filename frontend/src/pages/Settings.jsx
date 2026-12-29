import React, { useEffect, useState } from 'react';
import {
  UserCog,
  Save,
  CheckCircle2,
  Trash2,
  Server,
  Sparkles,
  Database,
} from 'lucide-react';
import { getModelInfo } from '../api';
import {
  DEFAULT_LANGUAGES,
  SUPPORTED_CROPS,
  clearChatHistory,
  getFarmProfile,
  saveFarmProfile,
} from '../utils/preferences';

const Settings = () => {
  const initial = getFarmProfile();
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    getModelInfo()
      .then((res) => setInfo(res))
      .catch(() => setInfo(null));
  }, []);

  const handleSave = (e) => {
    e.preventDefault();
    saveFarmProfile(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  const handleClearChat = () => {
    clearChatHistory();
    setCleared(true);
    setTimeout(() => setCleared(false), 2200);
  };

  return (
    <div className="two-col-grid">
      <div className="card">
        <h2 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
          <UserCog size={20} color="var(--brand-600)" /> Farm Profile &amp; Preferences
        </h2>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '1.35rem' }}>
          Saved locally in your browser. Used automatically across Dashboard, Weather, Price Forecast, and the AI Chatbot.
        </p>

        <form onSubmit={handleSave}>
          <div className="form-group">
            <label htmlFor="pref-location">Default Farm Location</label>
            <input
              id="pref-location"
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Ludhiana, Pune, Delhi"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="pref-crop">Primary Crop</label>
            <select
              id="pref-crop"
              value={form.crop}
              onChange={(e) => setForm({ ...form, crop: e.target.value })}
            >
              {SUPPORTED_CROPS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="pref-lang">Preferred Chatbot Language</label>
            <select
              id="pref-lang"
              value={form.chatLanguage}
              onChange={(e) => setForm({ ...form, chatLanguage: e.target.value })}
            >
              {DEFAULT_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native_name} ({l.name})
                </option>
              ))}
            </select>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem', marginBottom: '1.35rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.includeFarmContext}
              onChange={(e) => setForm({ ...form, includeFarmContext: e.target.checked })}
            />
            Share live weather &amp; mandi context with AI Chatbot
          </label>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary">
              <Save size={16} /> Save Preferences
            </button>
            <button type="button" className="btn btn-danger-outline" onClick={handleClearChat}>
              <Trash2 size={15} /> Clear Chat History
            </button>
          </div>

          {saved && (
            <div className="alert-banner alert-success" style={{ marginTop: '1rem', fontSize: '0.86rem' }}>
              <CheckCircle2 size={16} /> Preferences saved successfully.
            </div>
          )}
          {cleared && (
            <div className="alert-banner alert-info" style={{ marginTop: '1rem', fontSize: '0.86rem' }}>
              Local chat conversation history cleared.
            </div>
          )}
        </form>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className="card">
          <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.9rem' }}>
            <Server size={18} color="var(--brand-600)" /> System &amp; Service Status
          </h3>
          {!info ? (
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Could not reach backend `/api/model_info`. Ensure FastAPI is running.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.88rem' }}>
              <div style={{ padding: '0.85rem', background: 'var(--surface-muted)', borderRadius: '0.7rem', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Sparkles size={14} color="var(--brand-600)" /> AI Chatbot ({info.chatbot?.provider})
                  </strong>
                  <span className={`badge ${info.chatbot?.configured ? 'badge-green' : 'badge-amber'}`}>
                    {info.chatbot?.configured ? 'Configured' : 'Key Missing'}
                  </span>
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                  Model: {info.chatbot?.model} • Multimodal image uploads: Disabled (architecture ready)
                </div>
              </div>

              <div style={{ padding: '0.85rem', background: 'var(--surface-muted)', borderRadius: '0.7rem', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Database size={14} color="var(--brand-600)" /> Mandi Price Model
                  </strong>
                  <span className="badge badge-green">Loaded</span>
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                  {info.price_model?.model_type}
                  {info.price_model?.holdout_2026 && (
                    <> • MAE ₹{info.price_model.holdout_2026.mae_rs_per_kg}/kg, R² {info.price_model.holdout_2026.r2}</>
                  )}
                </div>
                {info.price_model?.dataset && (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '0.2rem' }}>
                    Data: {info.price_model.dataset.date_min} to {info.price_model.dataset.date_max} ({info.price_model.dataset.aggregated_daily_rows?.toLocaleString('en-IN')} rows)
                  </div>
                )}
              </div>

              <div style={{ padding: '0.85rem', background: 'var(--surface-muted)', borderRadius: '0.7rem', border: '1px solid var(--border)' }}>
                <strong>Weather Source</strong>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '0.2rem' }}>
                  {info.weather_source}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="card" style={{ background: 'var(--earth-100)', borderColor: 'var(--earth-200)' }}>
          <h3 style={{ fontSize: '0.98rem', marginBottom: '0.4rem' }}>Future Roadmap: Chatbot Image Analysis</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            The backend already exposes reusable image validation and pluggable{' '}
            <code>VisionModelProvider</code> / <code>StorageBackend</code> interfaces in{' '}
            <code>backend/services/media_service.py</code> so a vision-capable model can be connected
            later without rewriting the chat API. No non-functional upload button is shown today.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Settings;
