import os
import secrets
import time
from typing import Dict, Optional
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr

load_dotenv()

app = FastAPI(
    title="BernyTrack Backend",
    description="Backend API for BernyTrack App",
    version="1.0.0",
)

ussd_codes: Dict[str, Dict[str, object]] = {}

class UssdRegisterRequest(BaseModel):
    sessionId: str
    courseId: str
    lecturerId: str
    expiresAt: int

class UssdSubmitRequest(BaseModel):
    code: str
    sessionId: str
    studentId: str

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health():
    return {"status": "ok"}

@app.post("/attendance/ussd/register")
async def register_ussd(req: UssdRegisterRequest):
    code = f"{secrets.randbelow(900000) + 100000}"
    ussd_codes[code] = {
        "sessionId": req.sessionId,
        "courseId": req.courseId,
        "lecturerId": req.lecturerId,
        "expiresAt": req.expiresAt,
        "createdAt": int(time.time() * 1000),
    }
    return {
        "ok": True,
        "code": code,
        "dialString": f"*120*{code}#",
        "instructions": "Dial the code from any basic phone to mark attendance for this class.",
    }

@app.post("/attendance/ussd/submit")
async def submit_ussd(req: UssdSubmitRequest):
    entry = ussd_codes.get(req.code)
    if not entry:
        raise HTTPException(status_code=404, detail="USSD code not found or expired.")

    expires_at = int(entry.get("expiresAt", 0))
    if expires_at <= int(time.time() * 1000):
        ussd_codes.pop(req.code, None)
        raise HTTPException(status_code=410, detail="USSD code has expired.")

    ussd_codes.pop(req.code, None)
    return {
        "ok": True,
        "sessionId": entry.get("sessionId"),
        "studentId": req.studentId,
        "verificationMethod": "ussd",
    }

