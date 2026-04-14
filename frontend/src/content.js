import { extractFeatures } from './utils/featureExtractor';

let isTracking = false;
let trackingInterval = null;
let currentStatus = 'training';

const rawMetrics = {
  typing_speed: 0,
  key_rhythm: 0,
  mouse_speed: 0,
  direction_changes: 0,
  scroll_speed: 0,
  pause_frequency: 0,
  activity_ratio: 0,
  entropy: 0
};

// Start tracking immediately in host page
startTracking();

function startTracking() {
  if (isTracking) return;
  isTracking = true;

  // Track raw metrics for Dashboard visualization
  let keyPressCount = 0;
  let mouseMoveCount = 0;
  let scrollCount = 0;
  let lastTime = performance.now();

  const handleKey = () => keyPressCount++;
  const handleMouse = () => mouseMoveCount++;
  const handleScroll = () => scrollCount++;

  window.addEventListener('keydown', handleKey, { capture: true, passive: true });
  window.addEventListener('mousemove', handleMouse, { capture: true, passive: true });
  window.addEventListener('scroll', handleScroll, { capture: true, passive: true });

  trackingInterval = setInterval(() => {
    // 1. Get standardized vector from featureExtractor
    const vector = extractFeatures();

    // 2. Compute rough display metrics for UI
    const now = performance.now();
    const elapsed = (now - lastTime) / 1000;
    
    rawMetrics.typing_speed = (keyPressCount / 5) / (elapsed / 60); // approx WPM
    rawMetrics.mouse_speed = mouseMoveCount / elapsed;
    rawMetrics.scroll_speed = scrollCount / elapsed;
    
    // Estimate activity ratio (~1 if active, ~0 if idle)
    const totalEvents = keyPressCount + mouseMoveCount + scrollCount;
    rawMetrics.activity_ratio = totalEvents > 0 ? 1 : 0;

    // Reset counters
    keyPressCount = 0;
    mouseMoveCount = 0;
    scrollCount = 0;
    lastTime = now;

    // 3. Send to background script
    if (chrome.runtime && chrome.runtime.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'FEATURE_VECTOR',
        payload: { vector, rawMetrics }
      }).catch(err => {
        // Background worker might be asleep
      });
    }
  }, 2000);
}

// ─── Challenge Overlay Rendering ──────────────────────────────────────────

let isModalOpen = false;

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'STATE_UPDATE') {
    currentStatus = message.payload.status;
    
    if ((currentStatus === 'caution' || currentStatus === 'alert') && !isModalOpen) {
      showChallengeOverlay(message.payload.score.score);
    }
  }
});

function showChallengeOverlay(scoreVal) {
  isModalOpen = true;

  // Create overlay container isolated from page CSS
  const overlay = document.createElement('div');
  overlay.id = 'persona-pattern-overlay-root';
  Object.assign(overlay.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '100vw',
    height: '100vh',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    backdropFilter: 'blur(8px)',
    zIndex: '2147483647',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'system-ui, -apple-system, sans-serif'
  });

  const modal = document.createElement('div');
  Object.assign(modal.style, {
    background: '#161b28',
    border: '1px solid #1e2540',
    borderRadius: '16px',
    padding: '32px',
    maxWidth: '400px',
    width: '90%',
    color: '#eef0f6',
    textAlign: 'center',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
  });

  // Icon
  const icon = document.createElement('div');
  Object.assign(icon.style, {
    width: '52px', height: '52px', margin: '0 auto 16px', borderRadius: '12px',
    background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px'
  });
  icon.innerText = currentStatus === 'alert' ? '🚨' : '⚠️';
  modal.appendChild(icon);

  // Title
  const title = document.createElement('h2');
  title.innerText = currentStatus === 'alert' ? 'Session Terminated' : 'Identity Verification Required';
  Object.assign(title.style, { fontSize: '18px', margin: '0 0 8px', color: currentStatus === 'alert' ? '#ef4444' : '#f97316' });
  modal.appendChild(title);

  // Desc
  const desc = document.createElement('p');
  desc.innerText = `Critical behavioral anomaly detected (Score: ${scoreVal?.toFixed(2) || 'High'}). For your security, this active session has been locked.`;
  Object.assign(desc.style, { fontSize: '13px', color: '#8b92a8', lineHeight: '1.5', margin: '0 0 24px' });
  modal.appendChild(desc);

  // Dismiss button (for demo)
  const btn = document.createElement('button');
  btn.innerText = 'Dismiss (Demo)';
  Object.assign(btn.style, {
    width: '100%', padding: '12px', background: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '8px',
    color: '#8b92a8', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold'
  });
  
  btn.onmouseover = () => btn.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
  btn.onmouseleave = () => btn.style.backgroundColor = 'transparent';
  
  btn.onclick = () => {
    document.body.removeChild(overlay);
    isModalOpen = false;
  };
  
  modal.appendChild(btn);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}
