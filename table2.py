from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pyodbc

app = FastAPI()

# CORS settings
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database connection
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

# Pydantic model
class OrderUpdate(BaseModel):
    numberPlate: str
    productionStatus: str
    loadingArea: str
    loadingTime: str
    bin: str
    type: str

@app.get("/get_orders")
def get_orders():
    try:
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")

        cursor = conn.cursor()
        cursor.execute("""
            SELECT NumberPlate, ProductName, Quantity, ETA, ProductionStatus,
                   LoadingArea, Bin, Type
            FROM OMS_Orders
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
def update_order_status(order: OrderUpdate):
    try:
        conn = get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")

        cursor = conn.cursor()
        update_sql = """
            UPDATE OMS_Orders SET
                ProductionStatus = ?,
                LoadingArea = ?,
                Bin = ?,
                Type = ?
            WHERE NumberPlate = ?
        """
        cursor.execute(update_sql, (
            order.productionStatus,
            order.loadingArea,
            order.bin,
            order.type,
            order.numberPlate
        ))
        conn.commit()
        cursor.close()
        conn.close()
        return {"message": "Order status updated"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

