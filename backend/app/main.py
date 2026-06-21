from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import websockets

app = FastAPI(title="Engine Room API")

# Configure CORS to allow the Vite frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"], # Standard Vite development port
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Attach the WebSocket routing logic
app.include_router(websockets.router)

@app.get("/")
def health_check():
    return {"status": "Engine Room API is Online and ready for binary streams."}