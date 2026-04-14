const WS_URL = 'ws://localhost:8000/ws/demo-user-001';

let ws = null;
let isConnected = false;
let reconnectTimer = null;
let latestState = {
  score: null,
  status: 'training',
  baselineInfo: { samples: 0, ready: false },
  metrics: null,
  history: []
};

// Start side panel on click
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

function connectWebSocket() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    console.log('Backend connected');
    isConnected = true;
    broadcastState();
    if (reconnectTimer) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
    }
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'score_update') {
        const newScore = data.data;
        latestState.score = newScore;
        latestState.status = newScore.status;
        latestState.history.push({
          score: newScore.score,
          status: newScore.status,
          timestamp: Date.now(),
        });
        
        // Keep last 100 max in memory
        if (latestState.history.length > 100) {
          latestState.history.shift();
        }
        
        broadcastState();
      } else if (data.type === 'baseline_progress') {
        latestState.baselineInfo = data.data;
        broadcastState();
      }
    } catch (e) {
      console.error('Error parsing WS message', e);
    }
  };

  ws.onclose = () => {
    console.log('Backend disconnected');
    isConnected = false;
    ws = null;
    broadcastState();
    
    // Auto reconnect
    if (!reconnectTimer) {
      reconnectTimer = setInterval(connectWebSocket, 5000);
    }
  };

  ws.onerror = (err) => {
    console.error('WebSocket error:', err);
    ws.close();
  };
}

function broadcastState() {
  const stateUpdate = {
    type: 'STATE_UPDATE',
    payload: {
      isConnected,
      ...latestState
    }
  };
  
  // Broadcast to any open side panels or popups
  chrome.runtime.sendMessage(stateUpdate).catch(() => {});
  
  // If alert, broadcast to content scripts to show modal
  if (latestState.status === 'caution' || latestState.status === 'alert') {
    chrome.tabs.query({}, (tabs) => {
      for (const tab of tabs) {
        chrome.tabs.sendMessage(tab.id, stateUpdate).catch(() => {});
      }
    });
  }
}

// Listen for messages from content scripts (features) or popup (initial state request)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_STATE') {
    sendResponse({
      isConnected,
      ...latestState
    });
    return true;
  }
  
  if (message.type === 'FEATURE_VECTOR') {
    latestState.metrics = message.payload.rawMetrics;
    broadcastState(); // Update UI with latest raw metrics
    
    // Forward to backend
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        source: 'browser_extension',
        vector: message.payload.vector
      }));
    }
  }
});

// Initialize
connectWebSocket();
