from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pyodbc
import os
from dotenv import load_dotenv

# Load environment variables (optional)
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

# Database config
DB_SERVER = 'ALIFAIMAN\\SQLEXPRESS'
DB_NAME = 'PKF_Data'
DB_TABLE = 'OMS_Users'

# Connection string
CONNECTION_STRING = (
    f"DRIVER={{SQL Server}};"
    f"SERVER={DB_SERVER};"
    f"DATABASE={DB_NAME};"
    "Trusted_Connection=yes;"
)

# DB connection
def get_db_connection():
    try:
        conn = pyodbc.connect(CONNECTION_STRING)
        return conn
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

        # Insert test user if table is empty
        cursor.execute(f"IF NOT EXISTS (SELECT * FROM {DB_TABLE}) INSERT INTO {DB_TABLE} (Username, Team, Password) VALUES (?, ?, ?)",
                       ('test', 'Dev', 'test123'))
        conn.commit()
        cursor.close()
        conn.close()
        print("Table setup completed.")
    except Exception as e:
        print(f"Error setting up table: {e}")

# Pydantic models
class LoginModel3(BaseModel):
    Username: str
    Password: str

# ===== LOGIN ENDPOINT =====
@app.post("/api/login3")
async def login3(data: LoginModel3):
    Username = data.Username
    Password = data.Password

    if not Username or not Password:
        raise HTTPException(status_code=400, detail="Username and password are required")

    conn = get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")

    try:
        cursor = conn.cursor()
        query = """
            SELECT Username, Team
            FROM OMS_Users
            WHERE Username = ? AND Password = ? AND LOWER(Team) = 'production'
        """
        cursor.execute(query, (Username, Password))
        user = cursor.fetchone()
        cursor.close()
        conn.close()

        if user:
            return {
                'success': True,
                'user': {
                    'Username': user[0],
                    'Team': user[1]
                }
            }
        else:
            raise HTTPException(status_code=401, detail="Invalid credentials or not a Sales team member")

    except Exception as e:
        print(f"Login error: {e}")
        raise HTTPException(status_code=500, detail="Server error")

