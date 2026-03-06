from fastapi import FastAPI, Request, HTTPException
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

# Database configuration
SERVER_NAME = 'ALIFAIMAN\\SQLEXPRESS'  # Update with your actual SQL Server name
DATABASE_NAME = 'PKF_Data'

# Connection string for Windows Authentication
CONNECTION_STRING = (
    f"DRIVER={{SQL Server}};"
    f"SERVER={SERVER_NAME};"
    f"DATABASE={DATABASE_NAME};"
    "Trusted_Connection=yes;"
)

# Pydantic model for login input
class LoginModel(BaseModel):
    Username: str
    Password: str

# Function to create table if not exists
def create_OMS_Users_table():
    try:
        conn = pyodbc.connect(CONNECTION_STRING)
        cursor = conn.cursor()

        cursor.execute("""
            IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'OMS_Users')
            CREATE TABLE OMS_Users (
                UserID INT IDENTITY(1,1) PRIMARY KEY,
                Username NVARCHAR(50) NOT NULL UNIQUE,
                Password NVARCHAR(50) NOT NULL
            )
        """)
        conn.commit()

        # Insert test user if table is empty
        cursor.execute("IF NOT EXISTS (SELECT * FROM OMS_Users) INSERT INTO OMS_Users (Username, Password) VALUES (?, ?)",
                       ('test', 'test123'))
        conn.commit()

        cursor.close()
        conn.close()
        print("Database and table setup completed successfully")
    except Exception as e:
        print(f"Error setting up database: {e}")

# Function to connect to DB
def get_db_connection():
    try:
        conn = pyodbc.connect(CONNECTION_STRING)
        return conn
    except Exception as e:
        print(f"Error connecting to database: {e}")
        return None

# Login endpoint
@app.post("/api/login1")
async def login1(data: LoginModel):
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
            SELECT Username 
            FROM OMS_Users 
            WHERE Username = ? AND Password = ?
        """
        cursor.execute(query, (Username, Password))
        user = cursor.fetchone()
        cursor.close()
        conn.close()

        if user:
            return {
                'success': True,
                'user': {'Username': user[0]}
            }
        else:
            raise HTTPException(status_code=401, detail="Invalid credentials")

    except Exception as e:
        print(f"Login error: {e}")
        raise HTTPException(status_code=500, detail="Server error")


