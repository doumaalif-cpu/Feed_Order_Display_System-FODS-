from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import pyodbc
from datetime import datetime

app = FastAPI()

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class Order(BaseModel):
    numberPlate: str
    productName: str
    type: str
    quantity: int
    eta: str

def test_database():
    try:
        conn = pyodbc.connect(
            'Driver={SQL Server};'
            'Server=ALIFAIMAN\\SQLEXPRESS;'
            'Database=PKF_Data;'
            'Trusted_Connection=yes;'
        )
        cursor = conn.cursor()
        cursor.execute("""
            IF NOT EXISTS (
                SELECT * FROM sys.tables WHERE name = 'OMS_Orders'
            )
            CREATE TABLE OMS_Orders (
                NumberPlate VARCHAR(50) PRIMARY KEY,
                ProductName VARCHAR(100),
                Type VARCHAR(50),
                Quantity INT,
                ETA DATETIME,
                ProductionStatus VARCHAR(50),
                LoadingArea VARCHAR(50),
                PackingStatus VARCHAR(50)
            )
        """)
        conn.commit()
        cursor.close()
        conn.close()
        return True, "Database setup complete"
    except Exception as e:
        return False, str(e)

def get_db_connection():
    try:
        conn = pyodbc.connect(
            'Driver={SQL Server};'
            'Server=ALIFAIMAN\\SQLEXPRESS;'
            'Database=PKF_Data;'
            'Trusted_Connection=yes;'
        )
        return conn
    except Exception as e:
        print(f"Connection error: {e}")
        return None

@app.post("/save_order")
async def save_order(order: Order):
    try:
        eta = datetime.fromisoformat(order.eta.replace('Z', '+00:00'))
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")
        cursor = conn.cursor()

        check_sql = "SELECT COUNT(*) FROM OMS_Orders WHERE NumberPlate = ?"
        cursor.execute(check_sql, (order.numberPlate,))
        exists = cursor.fetchone()[0] > 0

        if exists:
            update_sql = """
                UPDATE OMS_Orders SET ProductName=?, Type=?, Quantity=?, ETA=?, 
                ProductionStatus=NULL, LoadingArea=NULL, PackingStatus=NULL
                WHERE NumberPlate=?
            """
            cursor.execute(update_sql, (
                order.productName, order.type, order.quantity, eta, order.numberPlate
            ))
            message = "Order updated"
        else:
            insert_sql = """
                INSERT INTO OMS_Orders (NumberPlate, ProductName, Type, Quantity, ETA,
                ProductionStatus, LoadingArea, PackingStatus)
                VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL)
            """
            cursor.execute(insert_sql, (
                order.numberPlate, order.productName, order.type, order.quantity, eta
            ))
            message = "Order inserted"

        conn.commit()
        cursor.close()
        conn.close()
        return {"message": message}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/get_orders")
async def get_orders():
    try:
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")
        cursor = conn.cursor()
        cursor.execute("SELECT NumberPlate, ProductName, Type, Quantity, ETA FROM OMS_Orders")
        rows = cursor.fetchall()
        columns = [desc[0] for desc in cursor.description]
        data = []
        for row in rows:
            record = dict(zip(columns, row))
            record['ETA'] = record['ETA'].isoformat() if record['ETA'] else None
            data.append(record)
        cursor.close()
        conn.close()
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/delete_order/{number_plate}")
async def delete_order(number_plate: str):
    try:
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")
        cursor = conn.cursor()
        cursor.execute("DELETE FROM OMS_Orders WHERE NumberPlate=?", (number_plate,))
        conn.commit()
        cursor.close()
        conn.close()
        return {"message": "Order deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Run database test on startup
ok, msg = test_database()
if ok:
    print("✅", msg)
else:
    print("❌", msg)
