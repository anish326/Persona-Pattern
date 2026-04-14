import { useRef, useEffect, useCallback } from 'react';

/**
 * BehaviorMetrics — Horizontal row of metric cards with sparklines
 * (like the Memory/Disk Usage stat cards from reference).
 */
export default function BehaviorMetrics({ metrics }) {
  const metricDefs = [
    { key: 'typing_speed', label: 'Typing Speed', unit: 'WPM', color: '#2dd4a8' },
    { key: 'key_rhythm', label: 'Key Rhythm', unit: 'σ', color: '#8b5cf6' },
    { key: 'mouse_speed', label: 'Mouse Speed', unit: 'px/ms', color: '#3b82f6' },
    { key: 'direction_changes', label: 'Dir. Changes', unit: '/s', color: '#f59e0b' },
    { key: 'scroll_speed', label: 'Scroll Speed', unit: 'px/ms', color: '#f97316' },
    { key: 'pause_frequency', label: 'Pause Freq.', unit: '/min', color: '#ef4444' },
    { key: 'activity_ratio', label: 'Activity Ratio', unit: '%', color: '#06b6d4' },
    { key: 'entropy', label: 'Entropy', unit: 'bits', color: '#8b5cf6' },
  ];

  const historyRef = useRef(
    Object.fromEntries(metricDefs.map(def => [def.key, []]))
  );

  useEffect(() => {
    if (!metrics) return;
    for (const def of metricDefs) {
      const arr = historyRef.current[def.key];
      arr.push(metrics[def.key] || 0);
      if (arr.length > 20) arr.shift();
    }
  }, [metrics]);

  return (
    <div className="metrics-cards-row">
      {metricDefs.map((def) => {
        const value = metrics?.[def.key] ?? 0;
        const displayValue = def.key === 'activity_ratio'
          ? (value * 100).toFixed(0)
          : value.toFixed(1);

        return (
          <div className="metric-card" key={def.key} id={`metric-${def.key}`}>
            <div className="metric-card-label">
              <span className="metric-card-label-dot" style={{ background: def.color }} />
              {def.label}
            </div>
            <div className="metric-card-value">
              {displayValue}
              <span className="metric-card-unit">{def.unit}</span>
            </div>
            <Sparkline data={historyRef.current[def.key]} color={def.color} />
          </div>
        );
      })}
    </div>
  );
}

function Sparkline({ data, color }) {
  const canvasRef = useRef(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length < 2) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const pad = 1;

    ctx.clearRect(0, 0, w, h);

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const xStep = (w - pad * 2) / (data.length - 1);

    // Line
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';

    for (let i = 0; i < data.length; i++) {
      const x = pad + i * xStep;
      const y = h - pad - ((data[i] - min) / range) * (h - pad * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Gradient fill
    const lastX = pad + (data.length - 1) * xStep;
    ctx.lineTo(lastX, h);
    ctx.lineTo(pad, h);
    ctx.closePath();

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, color + '25');
    gradient.addColorStop(1, color + '00');
    ctx.fillStyle = gradient;
    ctx.fill();
  }, [data, color]);

  useEffect(() => { draw(); }, [draw, data.length]);

  return (
    <div className="metric-card-sparkline">
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
