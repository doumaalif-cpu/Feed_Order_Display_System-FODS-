from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime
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

class OrderUpdate(BaseModel):
    numberPlate: str
    productionStatus: str
    loadingArea: str
    loadingTime: str
    bin: str
    type: str
    packingStatus: str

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

@app.put("/update_order_status")
def update_order_status3(order: OrderUpdate):
    try:
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")

        cursor = conn.cursor()

        loading_time_str = None
        if order.loadingTime:
            try:
                parsed_time = datetime.fromisoformat(order.loadingTime.replace("Z", "+00:00"))
                loading_time_str = parsed_time.strftime('%Y-%m-%d %H:%M:%S')
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid LoadingTime format")

        update_sql = """
            UPDATE OMS_Orders SET
                ProductionStatus = ?,
                LoadingArea = ?,
                LoadingTime = ?,
                Bin = ?,
                Type = ?,
                PackingStatus = ?
            WHERE NumberPlate = ?
        """
        cursor.execute(update_sql, (
            order.productionStatus,
            order.loadingArea,
            loading_time_str,
            order.bin,
            order.type,
            order.packingStatus,
            order.numberPlate
        ))

        conn.commit()
        cursor.close()
        conn.close()
        return {"message": "Order status updated"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
