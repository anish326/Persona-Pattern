/**
 * StatusBanner — Redesigned as a vertical panel of status cards
 * (like Quick Action panel from reference).
 */
export default function StatusBanner({ status = 'training', action = '', score = 0, baselineInfo = {} }) {
  const levels = [
    {
      key: 'normal',
      icon: '✅',
      title: 'Normal',
      desc: 'Score 0.0 – 0.3',
      range: [0, 0.3],
    },
    {
      key: 'monitor',
      icon: '👁️',
      title: 'Monitor',
      desc: 'Score 0.3 – 0.5',
      range: [0.3, 0.5],
    },
    {
      key: 'caution',
      icon: '⚠️',
      title: 'Caution',
      desc: 'Score 0.5 – 0.75',
      range: [0.5, 0.75],
    },
    {
      key: 'alert',
      icon: '🚨',
      title: 'Alert',
      desc: 'Score 0.75 – 1.0',
      range: [0.75, 1.0],
    },
  ];

  if (status === 'training') {
    return (
      <div className="status-panel" id="status-banner">
        <div className="status-card active">
          <div className="status-card-icon training">⏳</div>
          <div className="status-card-text">
            <div className="status-card-title" style={{ color: '#3b82f6' }}>Building Baseline</div>
            <div className="status-card-desc">{baselineInfo.samples || 0}/20 samples collected</div>
          </div>
        </div>
        {levels.map(l => (
          <div className="status-card" key={l.key}>
            <div className={`status-card-icon ${l.key}`}>{l.icon}</div>
            <div className="status-card-text">
              <div className="status-card-title">{l.title}</div>
              <div className="status-card-desc">{l.desc}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="status-panel" id="status-banner">
      {levels.map(l => {
        const isActive = status === l.key;
        return (
          <div
            className={`status-card ${isActive ? `active ${l.key}` : ''}`}
            key={l.key}
          >
            <div className={`status-card-icon ${l.key}`}>{l.icon}</div>
            <div className="status-card-text">
              <div className="status-card-title" style={isActive ? { color: getColor(l.key) } : {}}>
                {l.title}
              </div>
              <div className="status-card-desc">
                {isActive ? (action || l.desc) : l.desc}
              </div>
            </div>
            {isActive && (
              <span className="status-card-score" style={{ color: getColor(l.key) }}>
                {score.toFixed(2)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function getColor(key) {
  const colors = {
    normal: '#2dd4a8',
    monitor: '#f59e0b',
    caution: '#f97316',
    alert: '#ef4444',
  };
  return colors[key] || '#8b92a8';
}
