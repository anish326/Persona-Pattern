import { useRef, useEffect, useCallback } from 'react';

/**
 * ScoreTimeline — Area chart with gradient fill and threshold zones
 * (like the Active Memory chart from reference).
 */
export default function ScoreTimeline({ history = [] }) {
  const canvasRef = useRef(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const padLeft = 44;
    const padRight = 12;
    const padTop = 16;
    const padBottom = 28;
    const chartW = w - padLeft - padRight;
    const chartH = h - padTop - padBottom;

    ctx.clearRect(0, 0, w, h);

    // ─── Threshold zone bands ──────────
    const zones = [
      { yStart: 0, yEnd: 0.3, color: 'rgba(45, 212, 168, 0.03)' },
      { yStart: 0.3, yEnd: 0.5, color: 'rgba(245, 158, 11, 0.03)' },
      { yStart: 0.5, yEnd: 0.75, color: 'rgba(249, 115, 22, 0.04)' },
      { yStart: 0.75, yEnd: 1.0, color: 'rgba(239, 68, 68, 0.05)' },
    ];

    for (const zone of zones) {
      const y1 = padTop + (1 - zone.yEnd) * chartH;
      const y2 = padTop + (1 - zone.yStart) * chartH;
      ctx.fillStyle = zone.color;
      ctx.fillRect(padLeft, y1, chartW, y2 - y1);
    }

    // ─── Horizontal grid lines + labels ──────
    ctx.textAlign = 'right';
    ctx.font = '10px "JetBrains Mono", monospace';

    for (let v = 0; v <= 1; v += 0.25) {
      const y = padTop + (1 - v) * chartH;

      // Grid line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + chartW, y);
      ctx.stroke();

      // Label
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillText(v.toFixed(2), padLeft - 8, y + 3);
    }

    // ─── Threshold dashed lines ──────
    const thresholds = [0.3, 0.5, 0.75];
    const thresholdColors = [
      'rgba(245, 158, 11, 0.2)',
      'rgba(249, 115, 22, 0.2)',
      'rgba(239, 68, 68, 0.2)',
    ];

    for (let i = 0; i < thresholds.length; i++) {
      const y = padTop + (1 - thresholds[i]) * chartH;
      ctx.strokeStyle = thresholdColors[i];
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + chartW, y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Threshold label
      ctx.fillStyle = thresholdColors[i];
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        thresholds[i] === 0.3 ? 'MONITOR' : thresholds[i] === 0.5 ? 'CAUTION' : 'ALERT',
        padLeft + chartW - 46,
        y - 4
      );
      ctx.textAlign = 'right';
    }

    // ─── "No data" state ──────
    if (history.length < 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.font = '12px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Waiting for behavioral data...', w / 2, h / 2);
      return;
    }

    // ─── Data line + area fill ──────
    const maxPoints = 60;
    const data = history.slice(-maxPoints);
    const xStep = chartW / (maxPoints - 1);

    // Build path
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = padLeft + i * xStep;
      const y = padTop + (1 - Math.min(data[i].score, 1)) * chartH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    // Stroke
    const lastScore = data[data.length - 1].score;
    let lineColor;
    if (lastScore < 0.3) lineColor = '#2dd4a8';
    else if (lastScore < 0.5) lineColor = '#f59e0b';
    else if (lastScore < 0.75) lineColor = '#f97316';
    else lineColor = '#ef4444';

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Area fill
    const lastX = padLeft + (data.length - 1) * xStep;
    const bottomY = padTop + chartH;
    ctx.lineTo(lastX, bottomY);
    ctx.lineTo(padLeft, bottomY);
    ctx.closePath();

    const fillGradient = ctx.createLinearGradient(0, padTop, 0, bottomY);
    fillGradient.addColorStop(0, lineColor + '20');
    fillGradient.addColorStop(1, lineColor + '02');
    ctx.fillStyle = fillGradient;
    ctx.fill();

    // ─── "Maximum usage" style label showing latest score ──────
    if (data.length > 0) {
      const lx = padLeft + (data.length - 1) * xStep;
      const ly = padTop + (1 - lastScore) * chartH;

      // Dot
      ctx.beginPath();
      ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.strokeStyle = lineColor + '60';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tooltip box
      const tooltipW = 80;
      const tooltipH = 28;
      const tx = Math.min(lx - tooltipW / 2, w - padRight - tooltipW);
      const ty = ly - tooltipH - 12;

      ctx.fillStyle = 'rgba(22, 27, 40, 0.92)';
      ctx.strokeStyle = lineColor + '40';
      ctx.lineWidth = 1;
      roundRect(ctx, tx, ty, tooltipW, tooltipH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Score: ${lastScore.toFixed(2)}`, tx + tooltipW / 2, ty + 18);
    }

    // X-axis label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.font = '10px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Time →', w / 2, h - 6);
  }, [history]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    const handleResize = () => draw();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [draw]);

  return (
    <div className="card timeline-container" id="score-timeline">
      <div className="card-header">
        <span className="card-title">Anomaly Score Timeline</span>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span className="card-badge live">● LIVE</span>
          <span className="card-badge">{history.length} points</span>
        </div>
      </div>
      <div className="timeline-canvas-wrapper">
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
