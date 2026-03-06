from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import pyodbc

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_db_connection():
    try:
        conn = pyodbc.connect(
            'Driver={SQL Server};'
            'Server=ALIFAIMAN\\SQLEXPRESS;'
            'Database=PKF_Data;'
            'Trusted_Connection=yes;'
        )
        return conn
    except:
        return None

@app.get("/get_orders")
def get_orders():
    try:
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")

        cursor = conn.cursor()
        cursor.execute("""
            SELECT NumberPlate, ProductName, Quantity, ETA, ProductionStatus,
                   PackingStatus, LoadingTime, LoadingArea, Bin,
                   Type, ActualArrivalTime, ActualDepartureTime
            FROM OMS_Orders
            WHERE ProductionStatus = 'Ready'
        """)
        rows = cursor.fetchall()
        columns = [column[0] for column in cursor.description]
        orders = [dict(zip(columns, row)) for row in rows]

        cursor.close()
        conn.close()
        return orders
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
