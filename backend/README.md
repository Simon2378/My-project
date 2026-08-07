# Python Backend

This backend provides helper APIs for the Expo app.

## Setup

1. Create a Python virtual environment.
2. Install dependencies:
   ```bash
   python -m pip install -r requirements.txt
   ```
3. Run the server:
   ```bash
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```

## Endpoints

- `GET /health` - verifies the backend is running.

