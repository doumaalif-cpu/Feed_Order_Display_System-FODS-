from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pyodbc

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database config
DB_SERVER = 'ALIFAIMAN\\SQLEXPRESS'
DB_NAME = 'PKF_Data'
DB_TABLE = 'OMS_Users'

# DB connection
def get_db_connection():
    try:
        conn = pyodbc.connect(
            'Driver={SQL Server};'
            f'Server={DB_SERVER};'
            f'Database={DB_NAME};'
            'Trusted_Connection=yes;'
        )
        return conn
    except pyodbc.Error as e:
        print(f"Database connection error: {str(e)}")
        return None

# Request model
class UserModel(BaseModel):
    Username: str
    Team: str
    Password: str

# /register endpoint
@app.post("/register")
async def register(user: UserModel):
    Username = user.Username
    Team = user.Team
    Password = user.Password

    if not all([Username, Team, Password]):
        raise HTTPException(status_code=400, detail="All fields are required")

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")

    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT Username FROM {DB_TABLE} WHERE Username = ?", (Username,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Username already exists")

        cursor.execute(
            f"INSERT INTO {DB_TABLE} (Username, Team, Password) VALUES (?, ?, ?)",
            (Username, Team, Password)
        )
        conn.commit()

        return {"message": "Registration successful"}
    except pyodbc.Error as e:
        print(f"Database error: {str(e)}")
        raise HTTPException(status_code=500, detail="Database error occurred")
    finally:
        cursor.close()
        conn.close()

# Optional test DB connection on startup
@app.on_event("startup")
def test_db_connection():
    conn = get_db_connection()
    if conn:
        print("Database connection successful!")
        conn.close()
    else:
        print("Warning: Could not connect to database on startup!")
