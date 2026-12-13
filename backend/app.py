import os
from datetime import date
from typing import Any, Optional
import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
# Vercel gives every deployment its own URL (…-<hash>-<team>.vercel.app), so an exact-match
# list breaks on preview deployments. This regex covers all deployments of this project.
FRONTEND_ORIGIN_REGEX = os.getenv(
    "FRONTEND_ORIGIN_REGEX",
    r"https://personalized-travel-itinerary-planner-frontend(-[a-z0-9-]+)?\.vercel\.app",
)

app = FastAPI(title="Personalized Travel Itinerary Planner API", version="1.0.0")
# Origins never have a trailing slash; a stray "/" in the env var silently breaks CORS.
origins = [x.strip().rstrip("/") for x in FRONTEND_ORIGIN.split(",") if x.strip()]
origins += ["http://localhost:5173", "http://127.0.0.1:5173"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(set(origins)),
    allow_origin_regex=FRONTEND_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class TripRequest(BaseModel):
    destination: str = Field(min_length=2, max_length=100)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget: Optional[float] = Field(default=None, ge=0)
    travelers: int = Field(default=1, ge=1, le=30)
    travel_style: str = "Balanced"
    interests: list[str] = []
    pace: str = "Moderate"
    notes: str = ""

class SaveTripRequest(BaseModel):
    title: str
    destination: str
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget: Optional[float] = None
    travel_style: str = "Balanced"
    preferences: dict[str, Any] = {}
    itinerary: list[dict[str, Any]] = []

def demo_itinerary(req: TripRequest) -> list[dict[str, Any]]:
    interests = req.interests or ["local highlights", "food"]
    return [
        {"day": 1, "theme": "Arrival & first discoveries", "activities": [
            {"time": "09:00", "name": f"Explore the heart of {req.destination}", "type": "Sightseeing", "description": "Start with a relaxed walk and get familiar with the area.", "estimated_cost": 0},
            {"time": "13:00", "name": "Local lunch stop", "type": "Dining", "description": f"Choose a well-reviewed local place matching your interest in {interests[0]}.", "estimated_cost": 500},
            {"time": "16:00", "name": "Scenic neighbourhood visit", "type": "Experience", "description": "Enjoy a flexible afternoon; adjust based on opening hours and weather.", "estimated_cost": 300}
        ]},
        {"day": 2, "theme": "Signature experiences", "activities": [
            {"time": "09:00", "name": "Top local attraction", "type": "Sightseeing", "description": f"Prioritize a major {req.destination} attraction; check tickets and timings before visiting.", "estimated_cost": 700},
            {"time": "13:00", "name": "Regional food experience", "type": "Dining", "description": "Try a popular regional dish or food market.", "estimated_cost": 600},
            {"time": "16:00", "name": "Choose-your-own-interest activity", "type": "Activity", "description": f"Pick an activity related to: {', '.join(interests)}.", "estimated_cost": 500}
        ]},
        {"day": 3, "theme": "Slow morning & departure", "activities": [
            {"time": "09:00", "name": "Relaxed breakfast", "type": "Dining", "description": "Keep the morning flexible and enjoy a nearby café.", "estimated_cost": 350},
            {"time": "11:00", "name": "Last-minute stop", "type": "Sightseeing", "description": "Visit a nearby market, viewpoint or attraction before departure.", "estimated_cost": 250}
        ]}
    ]

async def generate_with_groq(req: TripRequest):
    prompt = f"""Create a practical personalized travel itinerary as JSON only.
Destination: {req.destination}
Dates: {req.start_date or 'not specified'} to {req.end_date or 'not specified'}
Budget: {req.budget if req.budget is not None else 'not specified'}
Travelers: {req.travelers}
Style: {req.travel_style}; pace: {req.pace}
Interests: {', '.join(req.interests) or 'general highlights'}
Extra notes: {req.notes}
Return a JSON object with key "itinerary", an array of day objects. Each day must have "day", "theme", and "activities". Each activity must have "time", "name", "type", "description", and "estimated_cost". Keep suggestions realistic, group nearby activities, and do not claim live availability or confirmed bookings."""
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"},
            json={"model": GROQ_MODEL, "messages": [
                {"role": "system", "content": "You are a careful travel-planning assistant. Return valid JSON only."},
                {"role": "user", "content": prompt}
            ], "temperature": 0.6, "response_format": {"type": "json_object"}}
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        import json
        parsed = json.loads(content)
        itinerary = parsed.get("itinerary")
        if not isinstance(itinerary, list) or not itinerary:
            raise ValueError("AI returned an invalid itinerary")
        return itinerary

async def get_user_id(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Please sign in to save and access trips.")
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(status_code=503, detail="Supabase is not configured on the backend yet.")
    token = authorization.split(" ", 1)[1].strip()
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"apikey": SUPABASE_SERVICE_ROLE_KEY, "Authorization": f"Bearer {token}"}
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Your session is invalid or expired. Please sign in again.")
    return resp.json()["id"]

async def supabase_request(method: str, path: str, token: str, body=None, params=None):
    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Prefer": "return=representation"
    }
    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.request(method, f"{SUPABASE_URL}/rest/v1/{path}", headers=headers, json=body, params=params)
    if resp.status_code >= 400:
        raise HTTPException(status_code=resp.status_code, detail="Database request failed. Check Supabase setup and schema.")
    return resp.json() if resp.content else None

@app.get("/")
def root():
    return {"name": "Personalized Travel Itinerary Planner API", "status": "running"}

@app.get("/api/health")
def health():
    return {"status": "ok", "supabase_configured": bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY),
            "groq_configured": bool(GROQ_API_KEY)}

@app.post("/api/itinerary")
async def create_itinerary(req: TripRequest):
    if req.start_date and req.end_date and req.end_date < req.start_date:
        raise HTTPException(status_code=400, detail="End date must be on or after start date.")
    if GROQ_API_KEY:
        try:
            return {"itinerary": await generate_with_groq(req), "source": "groq"}
        except Exception:
            return {"itinerary": demo_itinerary(req), "source": "demo_fallback",
                    "notice": "AI generation was unavailable; showing a demo itinerary."}
    return {"itinerary": demo_itinerary(req), "source": "demo",
            "notice": "Add GROQ_API_KEY to enable generative AI."}

@app.get("/api/trips")
async def list_trips(authorization: Optional[str] = Header(default=None)):
    user_id = await get_user_id(authorization)
    token = authorization.split(" ", 1)[1].strip()
    return await supabase_request("GET", "trips", token, params={"select": "*", "user_id": f"eq.{user_id}", "order": "created_at.desc"})

@app.post("/api/trips")
async def save_trip(req: SaveTripRequest, authorization: Optional[str] = Header(default=None)):
    user_id = await get_user_id(authorization)
    token = authorization.split(" ", 1)[1].strip()
    payload = req.model_dump(mode="json")
    payload["user_id"] = user_id
    return await supabase_request("POST", "trips", token, body=payload)

@app.delete("/api/trips/{trip_id}")
async def delete_trip(trip_id: str, authorization: Optional[str] = Header(default=None)):
    user_id = await get_user_id(authorization)
    token = authorization.split(" ", 1)[1].strip()
    return await supabase_request("DELETE", "trips", token, params={"id": f"eq.{trip_id}", "user_id": f"eq.{user_id}"})
