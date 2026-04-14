/**
 * Feature Extractor — converts raw browser events into a 13-dimension feature vector.
 * 
 * PRIVACY: Raw events are discarded after feature extraction.
 * Only processed feature vectors are transmitted to the backend.
 * 
 * Feature vector dimensions:
 *  0: avg_key_dwell        - Average key press duration (ms)
 *  1: avg_key_flight       - Average time between consecutive key presses (ms)
 *  2: typing_speed_wpm     - Approximate words per minute
 *  3: key_rhythm_std       - Std deviation of key intervals (rhythm consistency)
 *  4: avg_mouse_speed      - Average mouse movement speed (px/ms)
 *  5: mouse_direction_changes - Direction changes per second
 *  6: avg_click_interval   - Average time between clicks (ms)
 *  7: scroll_speed_avg     - Average scroll speed (px/ms)
 *  8: scroll_direction_ratio - Ratio of down-scrolls to total scrolls
 *  9: pause_frequency      - Number of pauses (>1s idle) per minute
 * 10: pause_avg_duration   - Average pause duration (ms)
 * 11: session_activity_ratio - Ratio of active time to total session time
 * 12: interaction_entropy  - Shannon entropy over interaction type distribution
 */

// Pause detection threshold (ms)
const PAUSE_THRESHOLD = 1000;

/**
 * Compute the standard deviation of an array of numbers.
 */
function stdDev(arr) {
  if (arr.length < 2) return 0;
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const squareDiffs = arr.map(v => (v - mean) ** 2);
  return Math.sqrt(squareDiffs.reduce((a, b) => a + b, 0) / arr.length);
}

/**
 * Compute Shannon entropy from a probability distribution.
 */
function shannonEntropy(probabilities) {
  return -probabilities
    .filter(p => p > 0)
    .reduce((sum, p) => sum + p * Math.log2(p), 0);
}

/**
 * Extract a 13-dimension feature vector from buffered raw events.
 * 
 * @param {Object} buffer - Raw event buffers
 * @param {Array} buffer.keydowns - [{key, timestamp}]
 * @param {Array} buffer.keyups - [{key, timestamp}]
 * @param {Array} buffer.mousemoves - [{x, y, timestamp}]
 * @param {Array} buffer.clicks - [{x, y, timestamp}]
 * @param {Array} buffer.scrolls - [{deltaY, timestamp}]
 * @param {number} buffer.windowStart - Start timestamp of the buffer window
 * @param {number} buffer.windowEnd - End timestamp of the buffer window
 * @returns {Object} Feature vector with named keys
 */
export function extractFeatures(buffer) {
  const {
    keydowns = [],
    keyups = [],
    mousemoves = [],
    clicks = [],
    scrolls = [],
    windowStart,
    windowEnd,
  } = buffer;

  const windowDuration = (windowEnd - windowStart) || 1; // ms
  const windowDurationMin = windowDuration / 60000; // minutes

  // ─── Keystroke features ────────────────────────────────────────────
  
  // Key dwell times: time between keydown and corresponding keyup
  const dwellTimes = [];
  const keyupMap = new Map();
  for (const ku of keyups) {
    keyupMap.set(ku.key, ku.timestamp);
  }
  for (const kd of keydowns) {
    const upTime = keyupMap.get(kd.key);
    if (upTime && upTime > kd.timestamp) {
      dwellTimes.push(upTime - kd.timestamp);
    }
  }
  const avg_key_dwell = dwellTimes.length > 0
    ? dwellTimes.reduce((a, b) => a + b, 0) / dwellTimes.length
    : 0;

  // Key flight times: time between consecutive keydowns
  const flightTimes = [];
  for (let i = 1; i < keydowns.length; i++) {
    flightTimes.push(keydowns[i].timestamp - keydowns[i - 1].timestamp);
  }
  const avg_key_flight = flightTimes.length > 0
    ? flightTimes.reduce((a, b) => a + b, 0) / flightTimes.length
    : 0;

  // WPM (roughly: 5 characters = 1 word)
  const charCount = keydowns.length;
  const typing_speed_wpm = windowDurationMin > 0
    ? (charCount / 5) / windowDurationMin
    : 0;

  // Rhythm consistency
  const key_rhythm_std = stdDev(flightTimes);

  // ─── Mouse features ────────────────────────────────────────────────

  const mouseSpeeds = [];
  const mouseDirections = [];
  let directionChanges = 0;

  for (let i = 1; i < mousemoves.length; i++) {
    const dx = mousemoves[i].x - mousemoves[i - 1].x;
    const dy = mousemoves[i].y - mousemoves[i - 1].y;
    const dt = mousemoves[i].timestamp - mousemoves[i - 1].timestamp;
    if (dt > 0) {
      const distance = Math.sqrt(dx * dx + dy * dy);
      mouseSpeeds.push(distance / dt);

      const angle = Math.atan2(dy, dx);
      mouseDirections.push(angle);

      if (mouseDirections.length >= 2) {
        const prevAngle = mouseDirections[mouseDirections.length - 2];
        const angleDiff = Math.abs(angle - prevAngle);
        if (angleDiff > Math.PI / 4) { // ~45 degree change
          directionChanges++;
        }
      }
    }
  }

  const avg_mouse_speed = mouseSpeeds.length > 0
    ? mouseSpeeds.reduce((a, b) => a + b, 0) / mouseSpeeds.length
    : 0;

  const windowDurationSec = windowDuration / 1000;
  const mouse_direction_changes = windowDurationSec > 0
    ? directionChanges / windowDurationSec
    : 0;

  // Click intervals
  const clickIntervals = [];
  for (let i = 1; i < clicks.length; i++) {
    clickIntervals.push(clicks[i].timestamp - clicks[i - 1].timestamp);
  }
  const avg_click_interval = clickIntervals.length > 0
    ? clickIntervals.reduce((a, b) => a + b, 0) / clickIntervals.length
    : 0;

  // ─── Scroll features ──────────────────────────────────────────────

  const scrollSpeeds = [];
  let downScrolls = 0;
  for (let i = 0; i < scrolls.length; i++) {
    if (scrolls[i].deltaY > 0) downScrolls++;
    if (i > 0) {
      const dt = scrolls[i].timestamp - scrolls[i - 1].timestamp;
      if (dt > 0) {
        scrollSpeeds.push(Math.abs(scrolls[i].deltaY) / dt);
      }
    }
  }

  const scroll_speed_avg = scrollSpeeds.length > 0
    ? scrollSpeeds.reduce((a, b) => a + b, 0) / scrollSpeeds.length
    : 0;

  const scroll_direction_ratio = scrolls.length > 0
    ? downScrolls / scrolls.length
    : 0.5;

  // ─── Activity & Pause features ─────────────────────────────────────

  // Merge all event timestamps to find pauses
  const allTimestamps = [
    ...keydowns.map(e => e.timestamp),
    ...mousemoves.map(e => e.timestamp),
    ...clicks.map(e => e.timestamp),
    ...scrolls.map(e => e.timestamp),
  ].sort((a, b) => a - b);

  let pauseCount = 0;
  let totalPauseDuration = 0;
  let activeTime = 0;

  for (let i = 1; i < allTimestamps.length; i++) {
    const gap = allTimestamps[i] - allTimestamps[i - 1];
    if (gap > PAUSE_THRESHOLD) {
      pauseCount++;
      totalPauseDuration += gap;
    } else {
      activeTime += gap;
    }
  }

  const pause_frequency = windowDurationMin > 0
    ? pauseCount / windowDurationMin
    : 0;

  const pause_avg_duration = pauseCount > 0
    ? totalPauseDuration / pauseCount
    : 0;

  const session_activity_ratio = windowDuration > 0
    ? Math.min(activeTime / windowDuration, 1.0)
    : 0;

  // ─── Interaction entropy ───────────────────────────────────────────

  const totalEvents = keydowns.length + mousemoves.length + clicks.length + scrolls.length;
  let interaction_entropy = 0;

  if (totalEvents > 0) {
    const probs = [
      keydowns.length / totalEvents,
      mousemoves.length / totalEvents,
      clicks.length / totalEvents,
      scrolls.length / totalEvents,
    ];
    interaction_entropy = shannonEntropy(probs);
  }

  // ─── Return named feature vector ───────────────────────────────────

  return {
    avg_key_dwell: round(avg_key_dwell),
    avg_key_flight: round(avg_key_flight),
    typing_speed_wpm: round(typing_speed_wpm),
    key_rhythm_std: round(key_rhythm_std),
    avg_mouse_speed: round(avg_mouse_speed),
    mouse_direction_changes: round(mouse_direction_changes),
    avg_click_interval: round(avg_click_interval),
    scroll_speed_avg: round(scroll_speed_avg),
    scroll_direction_ratio: round(scroll_direction_ratio),
    pause_frequency: round(pause_frequency),
    pause_avg_duration: round(pause_avg_duration),
    session_activity_ratio: round(session_activity_ratio),
    interaction_entropy: round(interaction_entropy),
  };
}

function round(val, decimals = 4) {
  return Math.round(val * 10 ** decimals) / 10 ** decimals;
}
