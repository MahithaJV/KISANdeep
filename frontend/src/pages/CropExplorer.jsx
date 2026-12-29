import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sprout,
  Search,
  MapPin,
  Loader2,
  CheckCircle2,
  TrendingUp,
  Database,
} from 'lucide-react';
import { getErrorMessage, suggestCrops } from '../api';
import { getFarmProfile, saveFarmProfile } from '../utils/preferences';

const CropExplorer = () => {
  const navigate = useNavigate();
  const profile = getFarmProfile();
  const [query, setQuery] = useState(profile.location);
  const [activeCrop, setActiveCrop] = useState(profile.crop);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadCrops = (loc) => {
    setLoading(true);
    setError(null);
    suggestCrops(loc)
      .then((res) => setData(res))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCrops(profile.location);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    loadCrops(query.trim());
  };

  const handleSetPrimary = (cropName) => {
    setActiveCrop(cropName);
    saveFarmProfile({ location: query.trim() || profile.location, crop: cropName });
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <form
          onSubmit={handleSubmit}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <div>
            <h2 style={{ fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Sprout size={20} color="var(--brand-600)" /> Regional Crop Explorer
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
              Ranked by real AGMARKNET trading volume across 2024–2026 (market activity, not soil NPK lab analysis).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', minWidth: '280px' }}>
            <input
              type="text"
              className="input"
              placeholder="e.g. Punjab, Pune, Hyderabad..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>
              {loading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
              Explore
            </button>
          </div>
        </form>
      </div>

      {error && <div className="alert-banner alert-error" style={{ marginBottom: '1.5rem' }}>{error}</div>}

      {data && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            <MapPin size={15} color="var(--brand-600)" />
            <span>
              Resolved region: <strong>{data.resolved_location}</strong> → State baseline:{' '}
              <strong>{data.state}</strong>
            </span>
            {data.used_all_india_fallback && (
              <span className="badge badge-amber">All-India Fallback</span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: '1.15rem' }}>
            {(data.suggested_crops || []).map((item, idx) => {
              const isSelected = activeCrop === item.crop;
              return (
                <div
                  key={item.crop}
                  className="card card-interactive"
                  style={{
                    borderColor: isSelected ? 'var(--brand-600)' : 'var(--border)',
                    borderWidth: isSelected ? '2px' : '1px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <span className="badge badge-earth" style={{ marginBottom: '0.4rem' }}>
                        Rank #{idx + 1}
                      </span>
                      <h3 style={{ fontSize: '1.2rem' }}>{item.crop}</h3>
                    </div>
                    {isSelected && (
                      <span className="badge badge-green">
                        <CheckCircle2 size={12} /> Active
                      </span>
                    )}
                  </div>

                  <div style={{ background: 'var(--surface-muted)', borderRadius: '0.75rem', padding: '0.85rem' }}>
                    <div className="card-eyebrow">Latest Observed Price</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: '0.15rem' }}>
                      ₹{item.latest_price_kg}/kg
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      ₹{Math.round(item.latest_price_quintal)}/quintal • as of {item.last_date}
                    </div>
                  </div>

                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Database size={13} /> {item.records_total} daily state records tracked
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isSelected ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ flex: 1 }}
                      onClick={() => handleSetPrimary(item.crop)}
                      disabled={isSelected}
                    >
                      {isSelected ? 'Selected Crop' : 'Set as Active'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => {
                        handleSetPrimary(item.crop);
                        navigate('/predict');
                      }}
                    >
                      <TrendingUp size={14} /> Forecast
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default CropExplorer;
