import { useMemo } from 'react';

/**
 * Donut-style gauge (like Camera Status / Disk Usage from reference designs).
 */
export default function AnomalyGauge({ score = 0, status = 'training' }) {
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const cx = 90;
  const cy = 90;

  const progress = Math.min(Math.max(score, 0), 1);
  const normalProgress = Math.min(Math.max(1 - score, 0), 1);
  const offset = circumference - normalProgress * circumference;

  const { color, bgColor, label, subLabel } = useMemo(() => {
    if (status === 'training') return {
      color: '#3b82f6',
      bgColor: 'rgba(59, 130, 246, 0.15)',
      label: '—',
      subLabel: 'Building Baseline',
    };
    
    let c, bg, l;
    if (score < 0.3) {
      c = '#2dd4a8'; bg = 'rgba(45, 212, 168, 0.15)'; l = 'Normal';
    } else if (score < 0.5) {
      c = '#f59e0b'; bg = 'rgba(245, 158, 11, 0.15)'; l = 'Monitor';
    } else if (score < 0.75) {
      c = '#f97316'; bg = 'rgba(249, 115, 22, 0.15)'; l = 'Caution';
    } else {
      c = '#ef4444'; bg = 'rgba(239, 68, 68, 0.15)'; l = 'Alert';
    }
    
    return {
      color: c,
      bgColor: bg,
      label: `${(normalProgress * 100).toFixed(0)}%`,
      subLabel: l,
    };
  }, [score, status, normalProgress]);

  return (
    <div className="donut-gauge-wrapper">
      <div className="donut-gauge">
        <svg viewBox="0 0 180 180">
          {/* Background ring */}
          <circle
            className="donut-bg"
            cx={cx} cy={cy} r={radius}
          />
          {/* Progress ring (shows "safe" percentage) */}
          <circle
            className="donut-progress"
            cx={cx} cy={cy} r={radius}
            stroke={color}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="donut-center">
          <span className="donut-label-small">
            {status === 'training' ? 'TRAINING' : 'TRUST'}
          </span>
          <span className="donut-value" style={{ color }}>
            {label}
          </span>
          <span className="donut-sub">{subLabel}</span>
        </div>
      </div>

      <div className="donut-legend">
        <div className="donut-legend-item">
          <span className="donut-legend-dot" style={{ background: color }} />
          <span>Trust Level</span>
        </div>
        <div className="donut-legend-item">
          <span className="donut-legend-dot" style={{ background: 'rgba(255,255,255,0.08)' }} />
          <span>Risk</span>
        </div>
      </div>
    </div>
  );
}
