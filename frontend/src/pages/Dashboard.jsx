import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Thermometer,
  Droplets,
  Wind,
  TrendingUp,
  CloudRain,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  MessageSquareText,
  Sprout,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import { getDashboardSummary, getErrorMessage } from '../api';
import { getFarmProfile } from '../utils/preferences';

const ALERT_META = {
  warning: { cls: 'alert-warning', Icon: AlertTriangle },
  success: { cls: 'alert-success', Icon: CheckCircle2 },
  info: { cls: 'alert-info', Icon: Info },
};

const Dashboard = () => {
  const [profile, setProfile] = useState(getFarmProfile());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const sync = () => setProfile(getFarmProfile());
    window.addEventListener('farm-profile-updated', sync);
    return () => window.removeEventListener('farm-profile-updated', sync);
  }, []);

  const loadSummary = useCallback((showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    getDashboardSummary(profile.location, profile.crop)
      .then((res) => setData(res))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [profile.location, profile.crop]);

  useEffect(() => {
    let active = true;
    getDashboardSummary(profile.location, profile.crop)
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile.location, profile.crop]);

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
        <RefreshCw size={24} className="spin" color="var(--brand-600)" />
        <p style={{ marginTop: '0.75rem', color: 'var(--text-secondary)' }}>
          Loading live weather and mandi intelligence for {profile.location}...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card" style={{ borderLeft: '4px solid var(--error)' }}>
        <h3 style={{ color: 'var(--error)' }}>Unable to Load Dashboard</h3>
        <p style={{ marginTop: '0.4rem', color: 'var(--text-secondary)' }}>
          {error || 'Backend server might be offline.'}
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={loadSummary} style={{ marginTop: '1rem' }}>
          <RefreshCw size={15} /> Retry
        </button>
      </div>
    );
  }

  const weather = data.weather || {};
  const market = data.market_summary;
  const forecast7d = weather.forecast_7d || [];
  const totalRain7d = forecast7d.reduce((acc, d) => acc + (d.rainfall_mm || 0), 0);

  return (
    <div>
      {/* Welcome header banner */}
      <div
        className="card"
        style={{
          marginBottom: '1.5rem',
          background: 'linear-gradient(125deg, #065f46 0%, #059669 65%, #10b981 100%)',
          color: '#fff',
          border: 'none',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1.25rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', opacity: 0.9 }}>
            <MapPin size={15} /> {data.location?.resolved || profile.location}
          </div>
          <h2 style={{ color: '#fff', fontSize: '1.55rem', marginTop: '0.35rem' }}>
            Monitoring {data.crop} Across Your Farm
          </h2>
          <p style={{ fontSize: '0.9rem', opacity: 0.9, marginTop: '0.25rem' }}>
            Weather: <strong>{weather.is_live ? 'Live (Open-Meteo)' : 'Offline'}</strong>
            {market && (
              <>
                {' '}• Market baseline: <strong>{market.matched_state}</strong> (AGMARKNET)
              </>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <Link
            to="/chat"
            className="btn"
            style={{ background: '#fff', color: 'var(--brand-800)' }}
          >
            <MessageSquareText size={16} /> Ask AI Assistant
          </Link>
          <button
            type="button"
            className="btn"
            onClick={() => loadSummary(true)}
            style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: '1px solid rgba(255,255,255,0.28)' }}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-header">
            <span className="card-eyebrow">Temperature</span>
            <div className="kpi-icon-box"><Thermometer size={19} /></div>
          </div>
          <div className="kpi-value">{weather.is_live ? `${weather.temperature}°C` : 'N/A'}</div>
          <div className="kpi-sub">{weather.condition}</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-header">
            <span className="card-eyebrow">Humidity</span>
            <div className="kpi-icon-box"><Droplets size={19} /></div>
          </div>
          <div className="kpi-value">{weather.is_live ? `${weather.humidity}%` : 'N/A'}</div>
          <div className="kpi-sub">7-day rain: {weather.is_live ? `${totalRain7d.toFixed(1)} mm` : 'N/A'}</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-header">
            <span className="card-eyebrow">Wind Speed</span>
            <div className="kpi-icon-box"><Wind size={19} /></div>
          </div>
          <div className="kpi-value">{weather.is_live ? `${weather.wind_kmh} km/h` : 'N/A'}</div>
          <div className="kpi-sub">Current rain: {weather.is_live ? `${weather.rainfall_mm} mm` : 'N/A'}</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-header">
            <span className="card-eyebrow">{data.crop} Mandi Price</span>
            <div className="kpi-icon-box"><TrendingUp size={19} /></div>
          </div>
          <div className="kpi-value">{market ? `₹${market.last_price_kg}/kg` : 'N/A'}</div>
          {market ? (
            <div className="kpi-sub">
              ₹{Math.round(market.last_price_quintal)}/qtl •{' '}
              <strong style={{ color: market.trend === 'Falling' ? 'var(--error)' : market.trend === 'Rising' ? 'var(--success)' : 'var(--info)' }}>
                {market.trend} ({market.change_percent >= 0 ? '+' : ''}{market.change_percent}%)
              </strong>
            </div>
          ) : (
            <div className="kpi-sub">{data.market}</div>
          )}
        </div>
      </div>

      {/* 7-day Forecast Strip */}
      {forecast7d.length > 0 && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '1.05rem' }}>
              <CloudRain size={18} color="var(--brand-600)" /> 7-Day Live Forecast
            </h3>
            <Link to="/weather" className="btn btn-ghost btn-sm">
              Full Weather View <ArrowRight size={14} />
            </Link>
          </div>
          <div className="forecast-strip">
            {forecast7d.map((day) => (
              <div key={day.date} className="forecast-tile">
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                </div>
                <div style={{ fontSize: '0.96rem', fontWeight: 700, margin: '0.35rem 0' }}>
                  {day.temp_max}° / {day.temp_min}°
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{day.condition}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--info)', marginTop: '0.2rem', fontWeight: 600 }}>
                  {day.rainfall_mm} mm
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Alerts + Quick Modules */}
      <div className="two-col-grid">
        <div className="card">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '1.05rem', marginBottom: '1rem' }}>
            <AlertTriangle size={18} color="var(--warning)" /> Live Agronomic &amp; Market Alerts
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {(data.alerts || []).map((alert, idx) => {
              const obj = typeof alert === 'string' ? { level: 'info', title: 'Advisory', message: alert } : alert;
              const meta = ALERT_META[obj.level] || ALERT_META.info;
              const Icon = meta.Icon;
              return (
                <div key={idx} className={`alert-banner ${meta.cls}`}>
                  <Icon size={18} style={{ marginTop: '0.1rem', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{obj.title}</div>
                    <div style={{ marginTop: '0.15rem', fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                      {obj.message}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>Quick Actions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <Link to="/chat" className="card card-interactive" style={{ padding: '0.9rem 1rem', display: 'flex', alignItems: 'center', gap: '0.85rem', textDecoration: 'none' }}>
              <div className="kpi-icon-box"><MessageSquareText size={18} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Ask AI Agriculture Chatbot</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Crop care, irrigation, soil &amp; fertilizer advice</div>
              </div>
              <ArrowRight size={16} color="var(--text-muted)" />
            </Link>
            <Link to="/predict" className="card card-interactive" style={{ padding: '0.9rem 1rem', display: 'flex', alignItems: 'center', gap: '0.85rem', textDecoration: 'none' }}>
              <div className="kpi-icon-box"><TrendingUp size={18} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Mandi Price Forecast</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Multi-day RandomForest forecast &amp; revenue estimate</div>
              </div>
              <ArrowRight size={16} color="var(--text-muted)" />
            </Link>
            <Link to="/crops" className="card card-interactive" style={{ padding: '0.9rem 1rem', display: 'flex', alignItems: 'center', gap: '0.85rem', textDecoration: 'none' }}>
              <div className="kpi-icon-box"><Sprout size={18} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Regional Crop Explorer</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Compare actively traded crops in your state</div>
              </div>
              <ArrowRight size={16} color="var(--text-muted)" />
            </Link>
            <Link to="/schemes" className="card card-interactive" style={{ padding: '0.9rem 1rem', display: 'flex', alignItems: 'center', gap: '0.85rem', textDecoration: 'none' }}>
              <div className="kpi-icon-box"><BookOpen size={18} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Govt Schemes &amp; Crop Insurance</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>PM-KISAN, PMFBY, KCC, e-NAM &amp; solar subsidies</div>
              </div>
              <ArrowRight size={16} color="var(--text-muted)" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
