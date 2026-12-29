import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CloudSun,
  Thermometer,
  Droplets,
  Wind,
  CloudRain,
  Search,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
} from 'lucide-react';
import { getErrorMessage, getWeather } from '../api';
import { getFarmProfile } from '../utils/preferences';

const ALERT_META = {
  warning: { cls: 'alert-warning', Icon: AlertTriangle },
  success: { cls: 'alert-success', Icon: CheckCircle2 },
  info: { cls: 'alert-info', Icon: Info },
};

const Weather = () => {
  const profile = getFarmProfile();
  const [query, setQuery] = useState(profile.location);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadWeather = (targetLocation) => {
    setLoading(true);
    setError(null);
    getWeather(targetLocation, profile.crop)
      .then((res) => setData(res))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadWeather(profile.location);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    loadWeather(query.trim());
  };

  const weather = data?.weather || {};
  const forecast7d = weather.forecast_7d || [];
  const totalRain7d = forecast7d.reduce((acc, d) => acc + (d.rainfall_mm || 0), 0);

  const chartData = forecast7d.map((d) => ({
    label: new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
    }),
    max: d.temp_max,
    min: d.temp_min,
    rain: d.rainfall_mm,
  }));

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <div>
            <h2 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <CloudSun size={20} color="var(--brand-600)" /> Live Weather &amp; 7-Day Forecast
            </h2>
            {data?.location?.resolved && (
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <MapPin size={14} /> {data.location.resolved} •{' '}
                <strong style={{ color: weather.is_live ? 'var(--success)' : 'var(--error)' }}>
                  {weather.is_live ? 'Open-Meteo Live' : 'Offline'}
                </strong>
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', minWidth: '280px' }}>
            <input
              type="text"
              className="input"
              placeholder="Search Indian city or state..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
              {loading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
              Check
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="alert-banner alert-error" style={{ marginBottom: '1.5rem' }}>
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <Loader2 size={24} className="spin" color="var(--brand-600)" />
          <p style={{ marginTop: '0.75rem', color: 'var(--text-secondary)' }}>Fetching live Open-Meteo telemetry...</p>
        </div>
      )}

      {data && (
        <>
          <div className="kpi-grid">
            <div className="card kpi-card">
              <div className="kpi-header">
                <span className="card-eyebrow">Current Temperature</span>
                <div className="kpi-icon-box"><Thermometer size={19} /></div>
              </div>
              <div className="kpi-value">{weather.is_live ? `${weather.temperature}°C` : 'N/A'}</div>
              <div className="kpi-sub">
                {weather.feels_like !== null && weather.feels_like !== undefined
                  ? `Feels like ${weather.feels_like}°C • ${weather.condition}`
                  : weather.condition}
              </div>
            </div>

            <div className="card kpi-card">
              <div className="kpi-header">
                <span className="card-eyebrow">Relative Humidity</span>
                <div className="kpi-icon-box"><Droplets size={19} /></div>
              </div>
              <div className="kpi-value">{weather.is_live ? `${weather.humidity}%` : 'N/A'}</div>
              <div className="kpi-sub">
                {weather.humidity >= 75 ? 'Elevated fungal risk' : 'Normal canopy moisture'}
              </div>
            </div>

            <div className="card kpi-card">
              <div className="kpi-header">
                <span className="card-eyebrow">7-Day Rainfall</span>
                <div className="kpi-icon-box"><CloudRain size={19} /></div>
              </div>
              <div className="kpi-value">{weather.is_live ? `${totalRain7d.toFixed(1)} mm` : 'N/A'}</div>
              <div className="kpi-sub">Current rate: {weather.is_live ? `${weather.rainfall_mm} mm` : 'N/A'}</div>
            </div>

            <div className="card kpi-card">
              <div className="kpi-header">
                <span className="card-eyebrow">Wind Speed</span>
                <div className="kpi-icon-box"><Wind size={19} /></div>
              </div>
              <div className="kpi-value">{weather.is_live ? `${weather.wind_kmh} km/h` : 'N/A'}</div>
              <div className="kpi-sub">
                {weather.wind_kmh >= 25 ? 'Avoid spraying due to drift' : 'Good spraying window'}
              </div>
            </div>
          </div>

          {chartData.length > 0 && (
            <div className="card" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>
                Temperature (°C) &amp; Rainfall (mm) — Next 7 Days
              </h3>
              <div style={{ height: '300px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4ebe6" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="temp" tickFormatter={(v) => `${v}°`} tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="rain" orientation="right" tickFormatter={(v) => `${v}mm`} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar yAxisId="rain" dataKey="rain" name="Rainfall (mm)" fill="#93c5fd" radius={[6, 6, 0, 0]} />
                    <Line yAxisId="temp" type="monotone" dataKey="max" name="Max Temp (°C)" stroke="#d97706" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line yAxisId="temp" type="monotone" dataKey="min" name="Min Temp (°C)" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {forecast7d.length > 0 && (
            <div className="card" style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>Daily Breakdown</h3>
              <div className="forecast-strip">
                {forecast7d.map((d) => (
                  <div key={d.date} className="forecast-tile">
                    <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </div>
                    <div style={{ fontSize: '1rem', fontWeight: 800, margin: '0.35rem 0' }}>
                      {d.temp_max}° / {d.temp_min}°
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{d.condition}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--info)', marginTop: '0.25rem', fontWeight: 600 }}>
                      {d.rainfall_mm} mm
                      {d.rain_probability !== null && d.rain_probability !== undefined ? ` (${d.rain_probability}%)` : ''}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                      RH {d.humidity}% • {d.wind_kmh} km/h
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <h3 style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>
              Weather-Driven Advisories for {data.crop}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {(data.alerts || []).map((alert, idx) => {
                const meta = ALERT_META[alert.level] || ALERT_META.info;
                const Icon = meta.Icon;
                return (
                  <div key={idx} className={`alert-banner ${meta.cls}`}>
                    <Icon size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{alert.title}</div>
                      <div style={{ fontSize: '0.86rem', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                        {alert.message}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Weather;
