from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime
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
    except Exception as e:
        print(f"Connection error: {e}")
        return None

# Models
class Order(BaseModel):
    numberPlate: str
    productName: str
    type: str
    quantity: int
    eta: str

class OrderUpdate(BaseModel):
    numberPlate: str
    productionStatus: str = ""
    loadingArea: str = ""
    loadingTime: str = ""
    bin: str = ""
    type: str = ""
    packingStatus: str = ""

# DB init check
@app.on_event("startup")
def startup_event():
    try:
        conn = get_db_connection()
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
                PackingStatus VARCHAR(50),
                LoadingTime DATETIME,
                Bin VARCHAR(50),
                ActualArrivalTime DATETIME,
                ActualDepartureTime DATETIME
            )
        """)
        conn.commit()
        cursor.close()
        conn.close()
        print("✅ Database setup complete")
    except Exception as e:
        print("❌", e)

# Save or update order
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

# Get orders with optional filter
@app.get("/get_orders")
def get_orders(mode: str = None):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        sql = """
            SELECT NumberPlate, ProductName, Quantity, ETA, ProductionStatus,
                   PackingStatus, LoadingTime, LoadingArea, Bin,
                   Type, ActualArrivalTime, ActualDepartureTime
            FROM OMS_Orders
        """
        if mode == "ready":
            sql += " WHERE ProductionStatus = 'Ready'"

        cursor.execute(sql)
        rows = cursor.fetchall()
        columns = [column[0] for column in cursor.description]
        orders = []
        for row in rows:
            order = dict(zip(columns, row))
            for dt_field in ["ETA", "LoadingTime", "ActualArrivalTime", "ActualDepartureTime"]:
                if order[dt_field]:
                    order[dt_field] = order[dt_field].isoformat()
            orders.append(order)

        cursor.close()
        conn.close()
        return orders
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Delete order
@app.delete("/delete_order/{number_plate}")
async def delete_order(number_plate: str):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM OMS_Orders WHERE NumberPlate=?", (number_plate,))
        conn.commit()
        cursor.close()
        conn.close()
        return {"message": "Order deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Update order status
@app.put("/update_order_status")
def update_order_status(order: OrderUpdate):
    try:
        conn = get_db_connection()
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
            order.productionStatus, order.loadingArea, loading_time_str,
            order.bin, order.type, order.packingStatus, order.numberPlate
        ))
        conn.commit()
        cursor.close()
        conn.close()
        return {"message": "Order status updated"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
