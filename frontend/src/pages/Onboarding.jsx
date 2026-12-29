import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Leaf,
  MapPin,
  Sprout,
  ArrowRight,
  Search,
  Loader2,
  MessageSquareText,
  CloudSun,
  TrendingUp,
  BookOpen,
  Globe2,
  CheckCircle2,
} from 'lucide-react';
import { suggestCrops, getErrorMessage } from '../api';
import { getFarmProfile, saveFarmProfile } from '../utils/preferences';

const FEATURES = [
  {
    icon: MessageSquareText,
    title: 'Multilingual AI Chatbot',
    desc: 'Ask cultivation, irrigation, fertilizer, and soil health questions in English and 10 Indian languages powered by Groq.',
  },
  {
    icon: CloudSun,
    title: 'Live Weather Intelligence',
    desc: 'Real-time Open-Meteo telemetry, 7-day forecasts, and automated agronomic alerts for rain, heat stress, and fungal risk.',
  },
  {
    icon: TrendingUp,
    title: 'AGMARKNET Price Forecasting',
    desc: 'RandomForest model trained on 2M+ official Indian mandi records with uncertainty bands and 2026 holdout metrics.',
  },
  {
    icon: BookOpen,
    title: 'Schemes & Crop Insurance',
    desc: 'Direct access to verified Central Government programs including PM-KISAN, PMFBY crop insurance, KCC, and e-NAM.',
  },
];

const Onboarding = () => {
  const navigate = useNavigate();
  const initial = getFarmProfile();
  const [location, setLocation] = useState(initial.location === 'Delhi' && !localStorage.getItem('userLocation') ? '' : initial.location);
  const [resolvedInfo, setResolvedInfo] = useState(null);
  const [suggestedCrops, setSuggestedCrops] = useState([]);
  const [selectedCrop, setSelectedCrop] = useState(initial.crop || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchSuggestions = async (queryText) => {
    const trimmed = (queryText ?? location).trim();
    if (!trimmed) {
      setSuggestedCrops([]);
      setResolvedInfo(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await suggestCrops(trimmed);
      setResolvedInfo(data);
      const crops = data.suggested_crops || [];
      setSuggestedCrops(crops);
      if (crops.length > 0) {
        const stillValid = crops.some((c) => c.crop === selectedCrop);
        setSelectedCrop(stillValid ? selectedCrop : crops[0].crop);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Could not reach the backend server.'));
      setSuggestedCrops([]);
    } finally {
      setLoading(false);
    }
  };

  const handleProceed = () => {
    const loc = location.trim() || 'Delhi';
    const crop = selectedCrop || 'Wheat';
    saveFarmProfile({ location: loc, crop });
    navigate('/dashboard');
  };

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <div className="brand-mark">
          <div className="brand-icon">
            <Leaf size={20} />
          </div>
          <div>
            <div className="brand-title">SmartAgri</div>
            <div className="brand-sub">AI Farming Platform</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
          <Link to="/chat" className="btn btn-secondary btn-sm">
            <MessageSquareText size={15} /> Open AI Chat
          </Link>
          <Link to="/dashboard" className="btn btn-primary btn-sm">
            Dashboard <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <section className="landing-hero">
        <div>
          <span className="badge badge-green">
            <Globe2 size={13} /> Powered by Groq • Open-Meteo • AGMARKNET
          </span>
          <h1 className="landing-headline">
            Smarter Decisions for Every Indian Farm
          </h1>
          <p className="landing-lead">
            Your multilingual AI agriculture assistant paired with real-time weather forecasts,
            historical AGMARKNET mandi price intelligence, and verified government scheme access.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '2rem' }}>
            <Link to="/chat" className="btn btn-primary btn-lg">
              <MessageSquareText size={18} /> Ask SmartAgri AI
            </Link>
            <Link to="/predict" className="btn btn-secondary btn-lg">
              <TrendingUp size={18} /> Forecast Mandi Prices
            </Link>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <CheckCircle2 size={15} color="var(--brand-600)" /> 11 Indian languages supported
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <CheckCircle2 size={15} color="var(--brand-600)" /> Live 7-day weather alerts
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <CheckCircle2 size={15} color="var(--brand-600)" /> 2M+ real mandi records
            </span>
          </div>
        </div>

        <div className="card" style={{ padding: '2rem', boxShadow: 'var(--shadow-lg)' }}>
          <h2 style={{ fontSize: '1.3rem', marginBottom: '0.35rem' }}>Personalize Your Farm</h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1.35rem' }}>
            Set your city or state to load localized weather and regional mandi benchmarks.
          </p>

          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <MapPin size={15} color="var(--brand-600)" /> Farm Location (City or State)
            </label>
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <input
                type="text"
                placeholder="e.g. Ludhiana, Pune, Hyderabad, Delhi"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    fetchSuggestions(location);
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fetchSuggestions(location)}
                disabled={loading || !location.trim()}
              >
                {loading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
                Find
              </button>
            </div>
            {resolvedInfo && (
              <p style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Matched: <strong>{resolvedInfo.resolved_location}</strong> →{' '}
                <strong>{resolvedInfo.state}</strong>
                {resolvedInfo.used_all_india_fallback ? ' (All-India fallback)' : ''}
              </p>
            )}
          </div>

          {error && (
            <div className="alert-banner alert-error" style={{ marginBottom: '1rem', fontSize: '0.85rem' }}>
              {error}
            </div>
          )}

          {suggestedCrops.length > 0 && (
            <div style={{ marginBottom: '1.25rem' }}>
              <div className="card-eyebrow" style={{ marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Sprout size={14} color="var(--brand-600)" /> Select Primary Crop
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))', gap: '0.55rem' }}>
                {suggestedCrops.map((item) => {
                  const active = selectedCrop === item.crop;
                  return (
                    <button
                      key={item.crop}
                      type="button"
                      onClick={() => setSelectedCrop(item.crop)}
                      style={{
                        padding: '0.6rem 0.7rem',
                        borderRadius: '0.65rem',
                        border: active ? '2px solid var(--brand-600)' : '1px solid var(--border)',
                        background: active ? 'var(--brand-50)' : 'var(--surface)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: active ? 'var(--brand-800)' : 'var(--text-primary)' }}>
                        {item.crop}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        ₹{item.latest_price_kg}/kg
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button type="button" className="btn btn-primary btn-lg" style={{ width: '100%' }} onClick={handleProceed}>
            Launch Dashboard <ArrowRight size={17} />
          </button>
        </div>
      </section>

      <section className="landing-features">
        {FEATURES.map((feat) => {
          const Icon = feat.icon;
          return (
            <div key={feat.title} className="card card-interactive">
              <div className="kpi-icon-box" style={{ marginBottom: '0.9rem' }}>
                <Icon size={20} />
              </div>
              <h3 style={{ fontSize: '1.05rem', marginBottom: '0.45rem' }}>{feat.title}</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{feat.desc}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
};

export default Onboarding;
