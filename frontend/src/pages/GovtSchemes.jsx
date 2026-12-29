import React, { useState, useEffect } from 'react';
import { ExternalLink, ShieldCheck, Loader2 } from 'lucide-react';
import { getErrorMessage, getSchemes } from '../api';

const GovtSchemes = () => {
  const [schemes, setSchemes] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getSchemes()
      .then((data) => setSchemes(data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const categories = ['All', ...Array.from(new Set(schemes.map((s) => s.category).filter(Boolean)))];
  const filtered =
    activeCategory === 'All' ? schemes : schemes.filter((s) => s.category === activeCategory);

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.35rem', marginBottom: '0.35rem' }}>
          Government Schemes &amp; Crop Insurance
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '1rem' }}>
          Verified Central Government programs linking directly to official portals, including PMFBY crop insurance.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`btn btn-sm ${activeCategory === cat ? 'btn-primary' : 'btn-secondary'}`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <Loader2 size={24} className="spin" color="var(--brand-600)" />
          <p style={{ marginTop: '0.75rem', color: 'var(--text-secondary)' }}>Loading schemes...</p>
        </div>
      )}

      {error && <div className="alert-banner alert-error">{error}</div>}

      {!loading && !error && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '1.25rem' }}>
          {filtered.map((scheme) => (
            <div key={scheme.id} className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem' }}>
                <div className="kpi-icon-box">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: '0.3rem' }}>{scheme.name}</h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <span className="badge badge-green">{scheme.amount}</span>
                    {scheme.category && <span className="badge badge-blue">{scheme.category}</span>}
                  </div>
                </div>
              </div>

              <p style={{ color: 'var(--text-secondary)', lineHeight: 1.55, fontSize: '0.9rem', flex: 1 }}>
                {scheme.description}
              </p>

              {scheme.eligibility && (
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', background: 'var(--surface-muted)', padding: '0.65rem 0.85rem', borderRadius: '0.6rem', border: '1px solid var(--border)' }}>
                  <strong>Eligibility:</strong> {scheme.eligibility}
                </p>
              )}

              <a
                href={scheme.link}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
                style={{ width: '100%' }}
              >
                Visit Official Portal <ExternalLink size={15} />
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GovtSchemes;
