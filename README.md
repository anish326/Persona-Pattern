<<<<<<< HEAD
# Persona-Pattern1
=======
# Persona Pattern — Continuous Identity Verification

A browser-based MVP that continuously verifies user identity through behavioral biometrics using real-time anomaly detection.

## 🏗 Architecture

```
Browser (React) → WebSocket → FastAPI Backend → ML Module (scikit-learn)
                                    ↓
                              SQLite Database
```

## 🧠 How It Works

1. **Behavioral Capture**: The browser captures keystroke dynamics, mouse movements, clicks, and scroll patterns
2. **Feature Extraction**: Raw events are converted to a 13-dimension feature vector *in the browser* — no raw data leaves the client
3. **Anomaly Detection**: An Isolation Forest + Local Outlier Factor ensemble scores each vector
4. **Scoring**: `final_score = 0.7 × IF_score + 0.3 × LOF_score` (normalized 0–1)
5. **Response**: Score-based actions from silent logging to 2FA challenges

## 📊 Scoring Thresholds

| Score | Status | Action |
|-------|--------|--------|
| 0.0–0.3 | ✅ Normal | No action |
| 0.3–0.5 | 👁 Monitor | Silent logging |
| 0.5–0.75 | ⚠️ Caution | 2FA challenge |
| 0.75–1.0 | 🚨 Alert | Force logout |

## 🚀 Quick Start

### Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173 and start typing, moving your mouse, and scrolling. The system will build your behavioral baseline (first 20 samples) and then begin anomaly detection.

## 🔒 Privacy

- ❌ No raw keystrokes stored
- ❌ No mouse coordinates stored  
- ✅ Only anonymized feature vectors
- ✅ GDPR delete support
- ✅ Data export simulation

## 📁 Structure

```
persona-pattern/
├── backend/
│   ├── main.py              # FastAPI + WebSocket endpoints
│   ├── websocket_handler.py # Real-time connection manager
│   ├── ml_service.py        # Isolation Forest + LOF ensemble
│   ├── database.py          # SQLite operations
│   ├── models.py            # Pydantic schemas
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/      # React UI components
│   │   ├── hooks/           # WebSocket + Behavior tracker hooks
│   │   └── utils/           # Feature extraction logic
│   └── ...
└── README.md
```

## 🛠 Tech Stack

- **Frontend**: React + Vite
- **Backend**: FastAPI + WebSocket
- **ML**: scikit-learn (Isolation Forest + LOF)
- **Storage**: SQLite
- **Real-time**: WebSocket (bidirectional)
>>>>>>> 5879277 (Initial commit)
