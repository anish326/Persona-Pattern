import { useState, useRef, useEffect } from 'react';

/**
 * ChallengeModal — Simulated 2FA challenge and force-logout overlay.
 * 
 * Triggered when anomaly score enters caution (0.5–0.75) or alert (0.75–1.0) range.
 */
export default function ChallengeModal({ status, score, onDismiss }) {
  const [otpValues, setOtpValues] = useState(['', '', '', '', '', '']);
  const [verified, setVerified] = useState(false);
  const inputRefs = useRef([]);

  // Reset when modal re-appears
  useEffect(() => {
    setOtpValues(['', '', '', '', '', '']);
    setVerified(false);
  }, [status]);

  if (status !== 'caution' && status !== 'alert') return null;

  const isAlert = status === 'alert';

  const handleOtpChange = (index, value) => {
    if (value.length > 1) value = value.slice(-1);
    if (!/^\d*$/.test(value)) return;

    const newOtp = [...otpValues];
    newOtp[index] = value;
    setOtpValues(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpValues[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = () => {
    // Simulate verification (accept any 6-digit code)
    const code = otpValues.join('');
    if (code.length === 6) {
      setVerified(true);
      setTimeout(() => {
        onDismiss?.();
      }, 1500);
    }
  };

  // Force logout overlay (Alert mode)
  if (isAlert) {
    return (
      <div className="modal-overlay" id="challenge-modal">
        <div className="modal-content alert">
          <div className="modal-icon">🚨</div>
          <h2 className="modal-title" style={{ color: '#ff3355' }}>
            Session Terminated
          </h2>
          <p className="modal-description">
            Critical behavioral anomaly detected (score: {score?.toFixed(2)}).
            Your session has been terminated for security. If this was you,
            please log in again and verify your identity.
          </p>
          <button
            className="modal-btn modal-btn-danger"
            onClick={() => onDismiss?.()}
            id="btn-force-logout"
          >
            Return to Login
          </button>
          <button
            className="modal-btn modal-btn-dismiss"
            onClick={() => onDismiss?.()}
          >
            Dismiss (Demo)
          </button>
        </div>
      </div>
    );
  }

  // 2FA Challenge (Caution mode)
  return (
    <div className="modal-overlay" id="challenge-modal">
      <div className="modal-content caution">
        <div className="modal-icon">🔐</div>
        <h2 className="modal-title" style={{ color: '#ff7733' }}>
          {verified ? 'Verified!' : 'Identity Verification'}
        </h2>
        <p className="modal-description">
          {verified
            ? 'Your identity has been confirmed. Resuming session...'
            : `Behavioral anomaly detected (score: ${score?.toFixed(2)}). 
               Please enter the 6-digit code sent to your device.`
          }
        </p>

        {!verified && (
          <>
            <div className="modal-otp-group">
              {otpValues.map((val, i) => (
                <input
                  key={i}
                  ref={el => (inputRefs.current[i] = el)}
                  className="modal-otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={val}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  id={`otp-input-${i}`}
                />
              ))}
            </div>
            <button
              className="modal-btn modal-btn-primary"
              onClick={handleVerify}
              disabled={otpValues.join('').length < 6}
              id="btn-verify-otp"
            >
              Verify Identity
            </button>
            <button
              className="modal-btn modal-btn-dismiss"
              onClick={() => onDismiss?.()}
            >
              Dismiss (Demo)
            </button>
          </>
        )}
      </div>
    </div>
  );
}
