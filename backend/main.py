"""
Persona Pattern — FastAPI Backend
Continuous Identity Verification via Behavioral Biometrics
"""

import json
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from database import init_db, create_user, get_user, delete_user, get_score_history
from models import CreateUserRequest, UserProfile, ScoreHistoryEntry
from websocket_handler import manager
from ml_service import remove_detector

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database on startup."""
    await init_db()
    logger.info("Database initialized")
    yield
    logger.info("Shutting down")


app = FastAPI(
    title="Persona Pattern",
    description="Continuous Identity Verification via Behavioral Biometrics",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── REST Endpoints ──────────────────────────────────────────────────


@app.get("/")
async def root():
    return {"service": "Persona Pattern", "status": "running"}


@app.post("/api/profile", response_model=UserProfile)
async def create_profile(request: CreateUserRequest):
    """Create a new user profile."""
    result = await create_user(request.user_id, request.display_name)
    return UserProfile(
        user_id=result["user_id"],
        display_name=result["display_name"],
        created_at=result["created_at"],
        baseline_samples=0,
        is_baseline_ready=False,
    )


@app.get("/api/profile/{user_id}", response_model=UserProfile)
async def get_profile(user_id: str):
    """Get user profile with baseline status."""
    user = await get_user(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return UserProfile(**user)


@app.delete("/api/profile/{user_id}")
async def delete_profile(user_id: str):
    """Delete user profile and all data (GDPR)."""
    deleted = await delete_user(user_id)
    remove_detector(user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "All user data deleted", "user_id": user_id}


@app.get("/api/score-history/{user_id}")
async def score_history(user_id: str, limit: int = 60):
    """Get recent anomaly score history."""
    history = await get_score_history(user_id, limit)
    return {"user_id": user_id, "history": history}


# ─── WebSocket Endpoint ──────────────────────────────────────────────


@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    """
    WebSocket endpoint for real-time behavioral data streaming.
    
    Client sends: {"type": "features", "data": {...feature_vector...}}
    Server sends: {"type": "score", "data": {...anomaly_result...}}
    """
    # Auto-create user if not exists
    user = await get_user(user_id)
    if not user:
        await create_user(user_id, "Auto User")

    await manager.connect(websocket, user_id)
    try:
        while True:
            raw = await websocket.receive_text()
            try:
                message = json.loads(raw)
                if message.get("type") == "features":
                    await manager.process_features(user_id, message.get("data", {}))
                else:
                    await manager.send_json(user_id, {
                        "type": "error",
                        "data": {"message": f"Unknown message type: {message.get('type')}"},
                    })
            except json.JSONDecodeError:
                await manager.send_json(user_id, {
                    "type": "error",
                    "data": {"message": "Invalid JSON"},
                })
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)
        logger.info(f"Client {user_id} disconnected")
    except Exception as e:
        manager.disconnect(websocket, user_id)
        logger.error(f"WebSocket error for {user_id}: {e}")
