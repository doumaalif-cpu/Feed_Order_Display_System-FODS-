from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pyodbc
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database Configuration
DB_SERVER = 'ALIFAIMAN\\SQLEXPRESS'
DB_NAME = 'PKF_Data'
DB_TABLE = 'OMS_Users'

# Connection String
CONNECTION_STRING = (
    f"DRIVER={{SQL Server}};"
    f"SERVER={DB_SERVER};"
    f"DATABASE={DB_NAME};"
    "Trusted_Connection=yes;"
)

# DB Connection
def get_db_connection():
    try:
        return pyodbc.connect(CONNECTION_STRING)
    except pyodbc.Error as e:
        print(f"Database connection error: {str(e)}")
        return None

# Create table if not exists
def create_OMS_Users_table():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(f"""
            IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = '{DB_TABLE}')
            CREATE TABLE {DB_TABLE} (
                UserID INT IDENTITY(1,1) PRIMARY KEY,
                Username NVARCHAR(50) NOT NULL UNIQUE,
                Team NVARCHAR(50),
                Password NVARCHAR(50) NOT NULL
            )
        """)
        conn.commit()

        cursor.execute(f"""
            IF NOT EXISTS (SELECT * FROM {DB_TABLE})
            INSERT INTO {DB_TABLE} (Username, Team, Password)
            VALUES (?, ?, ?)
        """, ('test', 'Dev', 'test123'))
        conn.commit()
        cursor.close()
        conn.close()
        print("Table setup completed.")
    except Exception as e:
        print(f"Error setting up table: {e}")

# ===== Models =====
class LoginModel(BaseModel):
    Username: str
    Password: str

class UserModel(BaseModel):
    Username: str
    Team: str
    Password: str

# ===== Generic login function =====
def authenticate_user(username: str, password: str, team: str = None):
    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cursor = conn.cursor()
        if team:
            cursor.execute(f"""
                SELECT Username, Team
                FROM {DB_TABLE}
                WHERE Username = ? AND Password = ? AND LOWER(Team) = ?
            """, (username, password, team.lower()))
        else:
            cursor.execute(f"""
                SELECT Username, Team
                FROM {DB_TABLE}
                WHERE Username = ? AND Password = ?
            """, (username, password))
        user = cursor.fetchone()
        cursor.close()
        conn.close()
        return user
    except Exception as e:
        print(f"Login error: {e}")
        raise HTTPException(status_code=500, detail="Server error")

# ===== Endpoints =====

# Login 1 - Any user
@app.post("/api/login1")
async def login1(data: LoginModel):
    user = authenticate_user(data.Username, data.Password)
    if user:
        return {'success': True, 'user': {'Username': user[0]}}
    raise HTTPException(status_code=401, detail="Invalid credentials")

# Login 2 - Sales team
@app.post("/api/login2")
async def login2(data: LoginModel):
    user = authenticate_user(data.Username, data.Password, team="sales")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not a Sales team member")

# Login 3 - Production team
@app.post("/api/login3")
async def login3(data: LoginModel):
    user = authenticate_user(data.Username, data.Password, team="production")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not a Production team member")

# Login 4 - Packing team
@app.post("/api/login4")
async def login4(data: LoginModel):
    user = authenticate_user(data.Username, data.Password, team="packing")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not a Packing team member")

# Login 5 - Basic duplicate of login1 (for other purpose if needed)
@app.post("/api/login5")
async def login5(data: LoginModel):
    user = authenticate_user(data.Username, data.Password)
    if user:
        return {'success': True, 'user': {'Username': user[0]}}
    raise HTTPException(status_code=401, detail="Invalid credentials")

# Register
@app.post("/register")
async def register(user: UserModel):
    if not all([user.Username, user.Team, user.Password]):
        raise HTTPException(status_code=400, detail="All fields are required")

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT Username FROM {DB_TABLE} WHERE Username = ?", (user.Username,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Username already exists")

        cursor.execute(
            f"INSERT INTO {DB_TABLE} (Username, Team, Password) VALUES (?, ?, ?)",
            (user.Username, user.Team, user.Password)
        )
        conn.commit()
        cursor.close()
        conn.close()
        return {"message": "Registration successful"}
    except pyodbc.Error as e:
        print(f"Database error: {str(e)}")
        raise HTTPException(status_code=500, detail="Database error occurred")

# ===== Startup Event =====
@app.on_event("startup")
def on_startup():
    conn = get_db_connection()
    if conn:
        print("✅ Database connection successful on startup")
        conn.close()
    else:
        print("⚠️ Could not connect to database on startup")
    create_OMS_Users_table()
