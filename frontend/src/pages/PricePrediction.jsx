import React, { useState } from 'react';
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { TrendingUp, Database, MapPin, Loader2 } from 'lucide-react';
import { getErrorMessage, predictPrice } from '../api';
import { SUPPORTED_CROPS, getFarmProfile } from '../utils/preferences';

const PricePrediction = () => {
  const profile = getFarmProfile();

  const [formData, setFormData] = useState({
    crop_name: profile.crop,
    mandi_location: profile.location,
    quantity_kg: 500,
    number_of_days: 7,
  });

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleChange = (e) => {
    const val = e.target.type === 'number' ? parseFloat(e.target.value) : e.target.value;
    setFormData({ ...formData, [e.target.name]: val });
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await predictPrice(formData);
      setResult(res);
    } catch (err) {
      setError(getErrorMessage(err, 'Prediction failed. Is the backend running?'));
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const chartData = result
    ? [
        ...(result.history_data || []).slice(-14).map((h) => ({
          label: h.date.slice(5),
          historical: h.price_per_kg,
          forecast: null,
          range: null,
        })),
        ...(result.graph_data || []).map((f) => ({
          label: f.date.slice(5),
          historical: null,
          forecast: f.price,
          range: [f.low, f.high],
        })),
      ]
    : [];

  const splitDate = result?.last_observed_date?.slice(5);
  const trendColor =
    result?.trend === 'Falling' ? '#dc2626' : result?.trend === 'Rising' ? '#059669' : '#2563eb';

  return (
    <div className="split-grid">
      <div className="card">
        <h2 style={{ fontSize: '1.15rem', marginBottom: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <TrendingUp color="var(--brand-600)" size={19} /> Forecast Parameters
        </h2>
        <form onSubmit={handlePredict}>
          <div className="form-group">
            <label htmlFor="crop_name">Crop Type</label>
            <select id="crop_name" name="crop_name" value={formData.crop_name} onChange={handleChange}>
              {SUPPORTED_CROPS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="mandi_location">Mandi City / State</label>
            <input
              id="mandi_location"
              type="text"
              name="mandi_location"
              value={formData.mandi_location}
              onChange={handleChange}
              placeholder="e.g. Ludhiana, Pune, Delhi"
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="quantity_kg">Quantity (kg)</label>
            <input
              id="quantity_kg"
              type="number"
              name="quantity_kg"
              value={formData.quantity_kg}
              onChange={handleChange}
              required
              min="1"
            />
          </div>
          <div className="form-group">
            <label htmlFor="number_of_days">Forecast Horizon (Days)</label>
            <input
              id="number_of_days"
              type="number"
              name="number_of_days"
              value={formData.number_of_days}
              onChange={handleChange}
              required
              min="1"
              max="60"
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '0.4rem' }}
            disabled={loading}
          >
            {loading ? <Loader2 size={16} className="spin" /> : <TrendingUp size={16} />}
            {loading ? 'Forecasting...' : 'Forecast Mandi Price'}
          </button>
        </form>

        <div style={{ marginTop: '1.35rem', paddingTop: '1rem', borderTop: '1px solid var(--border)', fontSize: '0.79rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
            <Database size={13} /> Official Historical Source
          </div>
          Trained on cleaned AGMARKNET mandi data (2024–2026-04-20) across 27 states + All-India &amp; 7 major crops.
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {error && (
          <div className="alert-banner alert-error">
            <strong>Error:</strong>&nbsp;{error}
          </div>
        )}

        {!result && !error && (
          <div className="card" style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '3.5rem 2rem' }}>
            <TrendingUp size={32} color="var(--brand-500)" style={{ marginBottom: '0.75rem' }} />
            <h3 style={{ marginBottom: '0.4rem' }}>Ready to Forecast</h3>
            <p style={{ fontSize: '0.92rem' }}>
              Choose a crop, Indian city or state, and horizon, then click <strong>Forecast Mandi Price</strong> to view real historical actuals alongside RandomForest predictions.
            </p>
          </div>
        )}

        {result && (
          <>
            <div className="card" style={{ borderTop: `4px solid ${trendColor}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <h3 style={{ fontSize: '1.2rem' }}>
                    {result.crop_name} — {result.matched_state}
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <MapPin size={14} /> {result.resolved_location}
                    {result.is_state_fallback ? ' (All-India fallback)' : ''}
                    {' '}• Latest actual: {result.last_observed_date} ({result.last_markets_reporting} mandis)
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span
                    className={`badge ${
                      result.trend === 'Falling' ? 'badge-red' : result.trend === 'Rising' ? 'badge-green' : 'badge-blue'
                    }`}
                  >
                    {result.trend} ({result.change_percent >= 0 ? '+' : ''}{result.change_percent}%)
                  </span>
                  <div style={{ fontWeight: 800, fontSize: '1.02rem', marginTop: '0.3rem' }}>
                    Action: {result.action}
                  </div>
                </div>
              </div>

              <div className="kpi-grid" style={{ marginBottom: '1.15rem' }}>
                <div style={{ background: 'var(--surface-muted)', padding: '0.9rem', borderRadius: '0.75rem', border: '1px solid var(--border)' }}>
                  <div className="card-eyebrow">Latest Observed</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.2rem' }}>₹{result.last_observed_price_kg}/kg</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>₹{Math.round(result.last_observed_price_quintal)}/qtl</div>
                </div>
                <div style={{ background: 'var(--surface-muted)', padding: '0.9rem', borderRadius: '0.75rem', border: '1px solid var(--border)' }}>
                  <div className="card-eyebrow">Day {result.target_day} Forecast</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.2rem' }}>₹{result.target_day_price}/kg</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>₹{Math.round(result.target_day_price_quintal)}/qtl</div>
                </div>
                <div style={{ background: 'var(--surface-muted)', padding: '0.9rem', borderRadius: '0.75rem', border: '1px solid var(--border)' }}>
                  <div className="card-eyebrow">Est. Value ({result.quantity_kg} kg)</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.2rem' }}>
                    ₹{result.estimated_value_target.toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: result.total_profit_loss < 0 ? 'var(--error)' : 'var(--success)' }}>
                    {result.total_profit_loss >= 0 ? '+' : ''}₹{result.total_profit_loss.toLocaleString('en-IN')} vs latest
                  </div>
                </div>
              </div>

              <div
                className={`alert-banner ${
                  result.trend === 'Falling' ? 'alert-error' : result.trend === 'Rising' ? 'alert-success' : 'alert-info'
                }`}
                style={{ marginBottom: '0.9rem' }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>Recommendation: {result.recommendation}</div>
                  <div style={{ fontSize: '0.86rem', marginTop: '0.15rem', color: 'var(--text-primary)' }}>
                    {result.reason}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                <span>Ensemble confidence: <strong>{result.confidence}</strong></span>
                {result.model_metrics?.overall_holdout_2026 && (
                  <span>
                    1-day-ahead 2026 holdout: <strong>MAE ₹{result.model_metrics.overall_holdout_2026.mae_rs_per_kg}/kg</strong>
                    {' '}• <strong>R² {result.model_metrics.overall_holdout_2026.r2}</strong>
                  </span>
                )}
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.05rem' }}>Actual Mandi Prices vs. ML Forecast (₹/kg)</h3>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Solid blue = AGMARKNET actuals • Dashed = RF forecast + uncertainty band
                </span>
              </div>
              <div style={{ height: '320px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4ebe6" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis domain={['auto', 'auto']} tickFormatter={(v) => `₹${v}`} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val, name) => {
                        if (Array.isArray(val)) return [`₹${val[0]} – ₹${val[1]}/kg`, 'Uncertainty Band'];
                        return [`₹${val}/kg`, name];
                      }}
                    />
                    <Legend />
                    {splitDate && (
                      <ReferenceLine
                        x={splitDate}
                        stroke="#6f8279"
                        strokeDasharray="4 4"
                        label={{ value: 'Forecast →', position: 'top', fontSize: 11 }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="range"
                      fill={trendColor}
                      fillOpacity={0.14}
                      stroke="none"
                      name="Uncertainty Band"
                    />
                    <Line
                      type="monotone"
                      dataKey="historical"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      dot={{ r: 2.5 }}
                      name="Actual Mandi Price"
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecast"
                      stroke={trendColor}
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      dot={{ r: 3 }}
                      name="ML Forecast"
                      connectNulls={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default PricePrediction;
