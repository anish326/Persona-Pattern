import { useState, useEffect, useCallback, useMemo } from 'react';
import AnomalyGauge from './AnomalyGauge';
import StatusBanner from './StatusBanner';
import BehaviorMetrics from './BehaviorMetrics';
import ScoreTimeline from './ScoreTimeline';
import GDPRControls from './GDPRControls';

/**
 * Dashboard — Redesigned for Chrome Side Panel.
 */
export default function Dashboard() {
  const userId = 'demo-user-001';
  const [activeTab, setActiveTab] = useState('metrics');

  const [state, setState] = useState({
    isConnected: false,
    score: null,
    status: 'training',
    baselineInfo: { samples: 0, ready: false },
    metrics: null,
    history: []
  });

  useEffect(() => {
    // Check if running in Chrome Extension environment
    if (window.chrome && chrome.runtime && chrome.runtime.sendMessage) {
      // 1. Get initial state
      chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
        if (response) setState(response);
      });

      // 2. Listen for runtime updates from background.js
      const messageListener = (message) => {
        if (message.type === 'STATE_UPDATE') {
          setState(message.payload);
        }
      };
      
      chrome.runtime.onMessage.addListener(messageListener);
      
      return () => {
        chrome.runtime.onMessage.removeListener(messageListener);
      };
    }
  }, []);

  const { isConnected, score, status: currentStatus, baselineInfo, metrics, history: scoreHistory } = state;
  const currentScore = score?.score ?? 0;

  const handleDataDeleted = useCallback(() => {
    // If backend data is wiped, the background script will get disconnected/reconnected naturally
    // or just start showing baseline progress again.
    setTimeout(() => {
      if (window.chrome && chrome.runtime) {
         chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
           if (response) setState(response);
         });
      }
    }, 1000);
  }, []);

  // Build recent activity from score history
  const recentActivity = useMemo(() => {
    return scoreHistory.slice(-8).reverse().map((entry, i) => ({
      status: entry.status,
      text: getActivityText(entry.status, entry.score),
      time: formatTime(entry.timestamp),
    }));
  }, [scoreHistory]);

  const statCards = useMemo(() => [
    {
      icon: '🛡️',
      label: 'Anomaly Score',
      value: currentStatus === 'training' ? '—' : currentScore.toFixed(2),
      period: 'Real-time',
      accent: currentScore < 0.3 ? 'teal' : currentScore < 0.5 ? 'orange' : currentScore < 0.75 ? 'orange' : 'red',
      change: null,
    },
    {
      icon: '📊',
      label: 'Baseline Samples',
      value: baselineInfo.samples.toString(),
      period: 'Total collected',
      accent: 'blue',
      change: baselineInfo.ready ? { direction: 'up', text: 'Ready' } : { direction: 'neutral', text: `${Math.max(0, 20 - baselineInfo.samples)} needed` },
    }
  ], [currentScore, currentStatus, baselineInfo]);

  return (
    <>
      <nav className="top-nav" id="top-nav">
        <div className="nav-brand">
          <div className="nav-logo">🛡️</div>
          <span className="nav-brand-name" style={{ fontSize: '14px' }}>Persona Pattern</span>
        </div>

        <div className="nav-right">
          <div className={`nav-connection ${isConnected ? 'connected' : 'disconnected'}`} id="connection-badge">
            <span className="nav-dot" />
            {isConnected ? 'LIVE' : 'OFFLINE'}
          </div>
        </div>
      </nav>

      <main className="page-container" style={{ padding: '16px', maxWidth: '100%' }}>
        <div className="page-header" style={{ marginBottom: '16px' }}>
          <h1 className="page-title" style={{ fontSize: '18px' }}>Security Panel</h1>
          <p className="page-subtitle" style={{ fontSize: '12px' }}>
            Continuous Background Verification
          </p>
        </div>

        {/* ─── Stat Cards (Side panel optimization: 2 cols) ───────────────── */}
        <div className="stat-cards-row" style={{ gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
          {statCards.map((card, i) => (
            <div className={`stat-card ${card.accent}`} key={i} style={{ padding: '12px' }}>
              <div className="stat-card-top" style={{ marginBottom: '8px' }}>
                <span className="stat-card-period">{card.period}</span>
              </div>
              <div className="stat-card-label" style={{ fontSize: '11px' }}>{card.label}</div>
              <div className="stat-card-value" style={{ fontSize: '20px' }}>{card.value}</div>
            </div>
          ))}
        </div>

        {/* ─── Main Row: Stacked for side-panel ──────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '16px' }}>
          
          <div className="card" id="gauge-card">
            <div className="card-header">
              <span className="card-title">Trust Score</span>
            </div>
            <div style={{ transform: 'scale(0.85)', transformOrigin: 'top center', marginBottom: '-20px' }}>
              <AnomalyGauge score={currentScore} status={currentStatus} />
            </div>

            {!baselineInfo.ready && (
              <div className="baseline-progress">
                <div className="progress-text">
                  <span>Baseline</span>
                  <span>{Math.min(baselineInfo.samples, 20)}/20</span>
                </div>
                <div className="progress-bar-container">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${Math.min((baselineInfo.samples / 20) * 100, 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="card" id="status-card">
            <div className="card-header">
              <span className="card-title">Threat Level</span>
            </div>
            <StatusBanner
              status={currentStatus}
              action={score?.action}
              score={currentScore}
              baselineInfo={baselineInfo}
            />
          </div>

          <ScoreTimeline history={scoreHistory} />
        </div>

        {/* ─── Metrics Section ─────────────── */}
        <div className="card" style={{ marginBottom: '16px' }}>
          <div className="card-header">
            <span className="card-title">Live Metrics</span>
            <span className="card-badge live">● TRACKING</span>
          </div>
          {/* Side panel optimization: 2 cols */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
             <BehaviorMetrics metrics={metrics} />
          </div>
        </div>

        {/* ─── Recent Activity ────── */}
        <div className="card" id="activity-card" style={{ marginBottom: '16px' }}>
          <div className="card-header">
            <span className="card-title">Recent Activity</span>
          </div>
          <div className="activity-list">
            {recentActivity.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '10px 0', color: 'var(--text-muted)', fontSize: '11px' }}>
                Waiting for behavioral events...
              </div>
            ) : (
               /* Limit to 4 max in side panel */
              recentActivity.slice(0, 4).map((item, i) => (
                <div className="activity-item" key={i} style={{ padding: '8px 0' }}>
                  <div className={`activity-icon ${item.status}`} style={{ width: '24px', height: '24px', fontSize: '10px' }}>
                    {getStatusIcon(item.status)}
                  </div>
                  <span className="activity-text" dangerouslySetInnerHTML={{ __html: item.text }} style={{ fontSize: '10px' }} />
                  <span className="activity-time" style={{ fontSize: '9px' }}>{item.time}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ─── GDPR Controls ─────────────────────────── */}
        <GDPRControls userId={userId} onDeleted={handleDataDeleted} />
      </main>
    </>
  );
}

function getStatusIcon(status) {
  const icons = { normal: '✅', monitor: '👁️', caution: '⚠️', alert: '🚨', training: '⏳' };
  return icons[status] || '📊';
}

function getActivityText(status, score) {
  const scoreStr = score.toFixed(2);
  switch (status) {
    case 'normal': return `Identity <strong>verified</strong> (${scoreStr})`;
    case 'monitor': return `Deviation <strong>detected</strong> (${scoreStr})`;
    case 'caution': return `Anomaly <strong>flagged</strong> (${scoreStr})`;
    case 'alert': return `Critical <strong>alert</strong> (${scoreStr})`;
    default: return `Data <strong>collected</strong> (${scoreStr})`;
  }
}

function formatTime(timestamp) {
  try {
    const d = new Date(timestamp);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}
