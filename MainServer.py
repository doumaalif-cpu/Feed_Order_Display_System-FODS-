from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pydantic import ConfigDict  # Pydantic v2
from datetime import datetime
import pytesseract
pytesseract.pytesseract.tesseract_cmd = r"C:\TESSERACT_OCR_Setup\tesseract.exe"
from PIL import Image
import io
import pyodbc
import aioodbc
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

# ===== Database Configurations =====
DB_SERVER = "127.0.0.1,1433"
DB_USER = "sa"
DB_PASSWORD = "AlifSQL@2026"
DB_NAME = 'PKF_Data'
DB_USER_TABLE = 'OMS_Users'
DB_ORDER_TABLE = 'OMS_Orders'  # Pastikan jadual ini wujud dan ada kolum di bawah
DB_NOTIFICATION_TABLE = "OMS_Notifications"
DB_RUNNING_TABLE = "Running_Orders"


DSN = (
    f"Driver={{ODBC Driver 17 for SQL Server}};"
    f"Server={DB_SERVER};"
    f"Database={DB_NAME};"
    f"UID={DB_USER};"
    f"PWD={DB_PASSWORD};"
)

# DB Connection
async def get_db_connection():
    try:
        return await aioodbc.connect(dsn=DSN, autocommit=True)
    except Exception as e:
        print(f"Database connection error: {str(e)}")
        return None

# ===== Models =====
class LoginModel(BaseModel):
    Username: str
    Password: str

class UserModel(BaseModel):
    Username: str
    Team: str
    Password: str

class Order(BaseModel):
    numberPlate: str
    productName: str
    type: str
    quantity: int
    eta: str  # ISO 8601

class OrderUpdate(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    orderId: int
    numberPlate: str | None = None
    productName: str | None = None
    quantity: int | None = None
    eta: str | None = None
    type: str | None = None

    # --- Status Fields ---
    productionStatus: str | None = None
    loadingArea: str | None = None
    loadingTime: str | None = None
    bin: str | None = None
    packingStatus: str | None = None

    # Arrival & Departure
    actualArrivalTime: str | None = None
    actualDepartureTime: str | None = None

    # 📌 Tambah field ETF
    etf: str | None = None

class NotificationCreate(BaseModel):
    orderId: int
    fromTeam: str
    toTeam: str
    message: str

class Notification(BaseModel):
    NotificationID: int
    OrderID: int
    FromTeam: str
    ToTeam: str
    Message: str
    CreatedAt: str

    # --- Status Fields (alias-ready) ---
    productionStatus: str | None = Field(
        default=None,
        alias="ProductionStatus",
        serialization_alias="ProductionStatus"
    )
    packingStatus: str | None = Field(
        default=None,
        alias="PackingStatus",
        serialization_alias="PackingStatus"
    )

    loadingArea: str | None = None
    loadingTime: str | None = None
    bin: str | None = None
    type: str | None = None

    # Arrival & Departure
    actualArrivalTime: str | None = Field(
        default=None,
        alias="ActualArrivalTime",
        serialization_alias="ActualArrivalTime"
    )
    actualDepartureTime: str | None = Field(
        default=None,
        alias="ActualDepartureTime",
        serialization_alias="ActualDepartureTime"
    )


# ===== User Authentication Functions =====
async def authenticate_user(username: str, password: str, team: str | None = None):
    conn = await get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        async with conn.cursor() as cursor:
            if team:
                await cursor.execute(f"""
                    SELECT Username, Team FROM {DB_USER_TABLE}
                    WHERE Username = ? AND Password = ? AND LOWER(Team) = ?
                """, (username, password, team.lower()))
            else:
                await cursor.execute(f"""
                    SELECT Username, Team FROM {DB_USER_TABLE}
                    WHERE Username = ? AND Password = ?
                """, (username, password))
            user = await cursor.fetchone()
        await conn.close()
        return user
    except Exception as e:
        print(f"Login error: {e}")
        raise HTTPException(status_code=500, detail="Server error")

# ===== OMS_Users Endpoints =====
@app.post("/api/login1")
async def login1(data: LoginModel):
    user = await authenticate_user(data.Username, data.Password)
    if user:
        return {'success': True, 'user': {'Username': user[0]}}
    raise HTTPException(status_code=401, detail="Invalid credentials")

@app.post("/api/login2")
async def login2(data: LoginModel):
    user = await authenticate_user(data.Username, data.Password, team="sales")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not a Sales team member")

@app.post("/api/login3")
async def login3(data: LoginModel):
    user = await authenticate_user(data.Username, data.Password, team="production")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not a Production team member")

@app.post("/api/login4")
async def login4(data: LoginModel):
    user = await authenticate_user(data.Username, data.Password, team="packing")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not a Packing team member")

@app.post("/api/login5")
async def login5(data: LoginModel):
    user = await authenticate_user(data.Username, data.Password, team="admin")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not an Admin team member")

@app.post("/api/login6")
async def login6(data: LoginModel):
    user = await authenticate_user(data.Username, data.Password, team="WeightBridge")
    if user:
        return {'success': True, 'user': {'Username': user[0], 'Team': user[1]}}
    raise HTTPException(status_code=401, detail="Invalid credentials or not an Weight Bridge team member")

@app.post("/register")
async def register(user: UserModel):
    if not all([user.Username, user.Team, user.Password]):
        raise HTTPException(status_code=400, detail="All fields are required")

    conn = await get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")
    try:
        async with conn.cursor() as cursor:
            await cursor.execute(f"SELECT Username FROM {DB_USER_TABLE} WHERE Username = ?", (user.Username,))
            if await cursor.fetchone():
                raise HTTPException(status_code=400, detail="Username already exists")

            await cursor.execute(
                f"INSERT INTO {DB_USER_TABLE} (Username, Team, Password) VALUES (?, ?, ?)",
                (user.Username, user.Team, user.Password)
            )
        await conn.close()
        return {"message": "Registration successful"}
    except Exception as e:
        print(f"Database error: {str(e)}")
        raise HTTPException(status_code=500, detail="Database error occurred")

# ===== OMS_Orders Endpoints =====
@app.post("/save_order")
async def save_order(order: Order):
    try:
        eta = datetime.fromisoformat(order.eta.replace('Z', '+00:00'))
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Connection failed")
        async with conn.cursor() as cursor:
            insert_sql = f"""
                INSERT INTO {DB_ORDER_TABLE} 
                (NumberPlate, ProductName, Type, Quantity, ETA,
                 ProductionStatus, LoadingArea, PackingStatus)
                OUTPUT INSERTED.OrderID
                VALUES (?, ?, ?, ?, ?, 'Planning', NULL, NULL)
            """
            await cursor.execute(insert_sql, (
                order.numberPlate, order.productName, order.type, order.quantity, eta
            ))
            row = await cursor.fetchone()
            new_order_id = row[0]

            # --- Notification Sales → Production (sekali je) ---
            notif_sql1 = f"""
                IF NOT EXISTS (
                    SELECT 1 FROM {DB_NOTIFICATION_TABLE}
                    WHERE OrderID=? AND FromTeam='Sales' AND ToTeam='Production'
                )
                INSERT INTO {DB_NOTIFICATION_TABLE} (OrderID, FromTeam, ToTeam, Message, CreatedAt)
                VALUES (?, 'Sales', 'Production', 'New Order', GETDATE())
            """
            await cursor.execute(notif_sql1, (new_order_id, new_order_id))

            # --- Notification Production → Packing (default Planning) ---
            notif_sql2 = f"""
                INSERT INTO {DB_NOTIFICATION_TABLE} (OrderID, FromTeam, ToTeam, Message, CreatedAt)
                VALUES (?, 'Production', 'Packing', 'Production Status: Planning', GETDATE())
            """
            await cursor.execute(notif_sql2, (new_order_id,))
        
        await sync_running_orders_internal(conn)
        await conn.close()
        return {"message": "Order inserted", "orderId": new_order_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/get_orders")
async def get_orders():
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Database connection failed")
        async with conn.cursor() as cursor:
            sql = f"""
                SELECT OrderID, NumberPlate, ProductName, Quantity, ETA, ProductionStatus,
                       PackingStatus, LoadingTime, LoadingArea, Bin,
                       Type, ActualArrivalTime, ActualDepartureTime, ETF
                FROM {DB_ORDER_TABLE}
            """
            await cursor.execute(sql)
            rows = await cursor.fetchall()
            columns = [column[0] for column in cursor.description]
            orders = []
            for row in rows:
                order = dict(zip(columns, row))
                # Convert datetimes to ISO 8601
                for dt_field in ["ETA", "LoadingTime", "ActualArrivalTime", "ActualDepartureTime", "ETF"]:
                    if order.get(dt_field):
                        order[dt_field] = order[dt_field].isoformat()
                orders.append(order)
        await conn.close()
        return orders
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/delete_order/{order_id}")
async def delete_order(order_id: int):
    conn = await get_db_connection()
    async with conn.cursor() as cursor:
        await cursor.execute("DELETE FROM OMS_Notifications WHERE OrderID = ?", order_id)
        await cursor.execute("DELETE FROM OMS_Orders WHERE OrderID = ?", order_id)
        await conn.commit()
    await conn.close()
    return {"message": f"Order {order_id} deleted"}

@app.put("/update_order_status")
async def update_order_status(data: OrderUpdate):
    """
    Requires: orderId
    Optional updatable fields: numberPlate, productName, quantity, eta, type,
      productionStatus, loadingArea, loadingTime, bin, packingStatus,
      actualArrivalTime, actualDepartureTime, etf

    👉 Update dibahagi dua:
       1. Edit asas (NumberPlate, ProductName, Quantity, ETA, Type)
          - Tidak ganggu ProductionStatus, PackingStatus, Bin, LoadingArea
       2. Edit status (ProductionStatus, PackingStatus, Bin, LoadingArea, dll)
          - Kekalkan data asas
    """
    order_id = data.orderId
    if not order_id:
        return {"status": "error", "message": "orderId is required"}

    # ========== SENARAI FIELDS ==========
    fields_basic, values_basic = [], []
    fields_status, values_status = [], []

    # -------- 🟦 Bahagian Edit Asas --------
    if data.numberPlate is not None:
        fields_basic.append("NumberPlate=?")
        values_basic.append(data.numberPlate)
    if data.productName is not None:
        fields_basic.append("ProductName=?")
        values_basic.append(data.productName)
    if data.quantity is not None:
        fields_basic.append("Quantity=?")
        values_basic.append(int(data.quantity))
    if data.eta is not None and str(data.eta).strip() != "":
        try:
            eta = datetime.fromisoformat(str(data.eta).replace("Z", "+00:00"))
            fields_basic.append("ETA=?")
            values_basic.append(eta)
        except Exception:
            return {"status": "error", "message": "Invalid ETA format"}
    if data.type is not None:
        fields_basic.append("Type=?")
        values_basic.append(data.type)

    # -------- 🟨 Bahagian Status --------
    if data.productionStatus == "Cancel":
        await sync_running_orders_internal(conn)
    if data.loadingArea is not None:
        fields_status.append("LoadingArea=?")
        values_status.append(data.loadingArea)
    if data.loadingTime is not None and str(data.loadingTime).strip() != "":
        try:
            lt = datetime.fromisoformat(str(data.loadingTime).replace("Z", "+00:00"))
            fields_status.append("LoadingTime=?")
            values_status.append(lt)
        except Exception:
            return {"status": "error", "message": "Invalid LoadingTime format"}
    if data.bin is not None:
        fields_status.append("Bin=?")
        values_status.append(data.bin)
    if data.packingStatus is not None:
        fields_status.append("PackingStatus=?")
        values_status.append(data.packingStatus)

    # -------- 🕒 ETF dan Arrival/Departure --------
    # ✅ CASE 1: CLEAR ETF (etf = null dari frontend)
    if data.etf is None:
        fields_status.append("ETF=NULL")

    # ✅ CASE 2: SET / UPDATE ETF (ada value)
    elif str(data.etf).strip() != "":
        try:
            etf_dt = datetime.fromisoformat(str(data.etf).replace("Z", "+00:00"))
            fields_status.append("ETF=?")
            values_status.append(etf_dt)
        except Exception:
            return {"status": "error", "message": "Invalid ETF format"}


    if data.actualArrivalTime is not None and str(data.actualArrivalTime).strip() != "":
        try:
            at = datetime.fromisoformat(str(data.actualArrivalTime).replace("Z", "+00:00"))
            fields_status.append("ActualArrivalTime=?")
            values_status.append(at)
        except Exception:
            return {"status": "error", "message": "Invalid ActualArrivalTime format"}

    if data.actualDepartureTime is not None and str(data.actualDepartureTime).strip() != "":
        try:
            dt = datetime.fromisoformat(str(data.actualDepartureTime).replace("Z", "+00:00"))
            fields_status.append("ActualDepartureTime=?")
            values_status.append(dt)
        except Exception:
            return {"status": "error", "message": "Invalid ActualDepartureTime format"}

    # ========== TIADA APA DIKEMASKINI ==========
    if not fields_basic and not fields_status:
        return {"status": "error", "message": "No fields to update"}

    conn = await get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="Database connection failed")

    try:
        async with conn.cursor() as cursor:
            # Dapatkan status lama (untuk bandingan)
            old_production_status, old_packing_status = None, None
            await cursor.execute(
                f"SELECT ProductionStatus, PackingStatus FROM {DB_ORDER_TABLE} WHERE OrderID=?",
                (order_id,)
            )
            old = await cursor.fetchone()
            if old:
                old_production_status, old_packing_status = old

            # 1️⃣ Update bahagian asas (jika ada)
            rows_updated_basic = 0
            if fields_basic:
                sql_basic = f"UPDATE {DB_ORDER_TABLE} SET {', '.join(fields_basic)} WHERE OrderID=?"
                values_basic.append(order_id)
                await cursor.execute(sql_basic, tuple(values_basic))
                rows_updated_basic = cursor.rowcount
                
                # 🔥 PENTING: Re-sync Running Orders bila ProductName / Quantity / ETA berubah
                await sync_running_orders_internal(conn)

            # 2️⃣ Update bahagian status (jika ada)
            rows_updated_status = 0
            if fields_status:
                sql_status = f"UPDATE {DB_ORDER_TABLE} SET {', '.join(fields_status)} WHERE OrderID=?"
                values_status.append(order_id)
                await cursor.execute(sql_status, tuple(values_status))
                rows_updated_status = cursor.rowcount

                # === Notifikasi hanya jika status berubah ===
                # Production → Packing
                if data.productionStatus is not None and data.productionStatus != old_production_status:
                    notif_msg = f"Production Status: {data.productionStatus}"
                    notif_sql = f"""
                        INSERT INTO {DB_NOTIFICATION_TABLE} (OrderID, FromTeam, ToTeam, Message, CreatedAt)
                        VALUES (?, 'Production', 'Packing', ?, GETDATE())
                    """
                    await cursor.execute(notif_sql, (order_id, notif_msg))

                # Packing → Weight Bridge
                if data.packingStatus is not None and data.packingStatus != old_packing_status:
                    notif_msg = f"Packing Status: {data.packingStatus}"
                    notif_sql = f"""
                        INSERT INTO {DB_NOTIFICATION_TABLE} (OrderID, FromTeam, ToTeam, Message, CreatedAt)
                        VALUES (?, 'Packing', 'Weight Bridge', ?, GETDATE())
                    """
                    await cursor.execute(notif_sql, (order_id, notif_msg))

        await conn.close()
        return {
            "status": "success",
            "rows_updated_basic": rows_updated_basic,
            "rows_updated_status": rows_updated_status,
            "message": "Order updated successfully"
        }

    except Exception as e:
        await conn.close()
        raise HTTPException(status_code=500, detail=str(e))

@app.put("/cancel_order/{order_id}")
async def cancel_order(order_id: int):
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="Database connection failed")

        async with conn.cursor() as cursor:

            # Update status kepada Cancel
            sql = f"""
                UPDATE {DB_ORDER_TABLE}
                SET ProductionStatus = ?
                WHERE OrderID = ?
            """
            await cursor.execute(sql, ("Cancel", order_id))

            if cursor.rowcount == 0:
                raise HTTPException(status_code=404, detail="Order not found")

            # Delete notification
            await cursor.execute(
                f"DELETE FROM {DB_NOTIFICATION_TABLE} WHERE OrderID=?",
                (order_id,)
            )

        # 🔥 PENTING: Re-sync Running Orders
        await sync_running_orders_internal(conn)

        await conn.commit()
        await conn.close()

        return {"message": f"Order {order_id} cancelled successfully"}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ===== Start Update ============================================

async def sync_running_orders_internal(conn):
    """
    Auto-sync Running_Orders from OMS_Orders
    TANPA reset PM, Run, Flow_Run, Next_Run
    """

    async with conn.cursor() as cursor:

        # 1️⃣ Ambil summary OMS_Orders
        await cursor.execute(f"""
            SELECT 
                ProductName,
                CAST(ETA AS DATE) AS OrderDate,
                SUM(Quantity) AS TotalQty
            FROM {DB_ORDER_TABLE}
            WHERE ProductName IS NOT NULL
              AND ETA IS NOT NULL
              AND ProductionStatus <> 'Cancel'
            GROUP BY ProductName, CAST(ETA AS DATE)
        """)

        oms_rows = await cursor.fetchall()

        # convert untuk check
        oms_set = set()

        for row in oms_rows:

            product_name = row[0]
            order_date = row[1]
            total_qty = row[2]

            oms_set.add((product_name, order_date))

            # 2️⃣ Check jika sudah ada dalam Running_Orders
            await cursor.execute(f"""
                SELECT RunningID
                FROM {DB_RUNNING_TABLE}
                WHERE ProductName = ?
                  AND [Date] = ?
            """, (product_name, order_date))

            existing = await cursor.fetchone()

            # 3️⃣ Kalau ada → UPDATE Quantity sahaja
            if existing:

                await cursor.execute(f"""
                    UPDATE {DB_RUNNING_TABLE}
                    SET Total_Quantity = ?
                    WHERE ProductName = ?
                      AND [Date] = ?
                """, (
                    total_qty,
                    product_name,
                    order_date
                ))

            # 4️⃣ Kalau tiada → INSERT baru
            else:

                await cursor.execute(f"""
                    INSERT INTO {DB_RUNNING_TABLE}
                    (ProductName, Total_Quantity, [Date], PM, Run, Flow_Run, Next_Run)
                    VALUES (?, ?, ?, NULL, 0, 0, 'Stop')
                """, (
                    product_name,
                    total_qty,
                    order_date
                ))

        # 5️⃣ Delete Running Orders yang sudah tiada dalam OMS
        await cursor.execute(f"""
            SELECT ProductName, [Date]
            FROM {DB_RUNNING_TABLE}
        """)

        running_rows = await cursor.fetchall()

        for row in running_rows:

            product_name = row[0]
            order_date = row[1]

            if (product_name, order_date) not in oms_set:

                await cursor.execute(f"""
                    DELETE FROM {DB_RUNNING_TABLE}
                    WHERE ProductName = ?
                      AND [Date] = ?
                """, (product_name, order_date))

@app.get("/get_running_orders")
async def get_running_orders(date: str):
    """
    Ambil data dari Running_Orders ikut tarikh
    """

    conn = await get_db_connection()
    async with conn.cursor() as cursor:

        query = f"""
            SELECT RunningID, ProductName, Total_Quantity, PM
            FROM {DB_RUNNING_TABLE}
            WHERE [Date] = ?
        """

        await cursor.execute(query, (date,))
        rows = await cursor.fetchall()

    await conn.close()

    return [
        {
            "RunningID": r[0],
            "ProductName": r[1],
            "Total_Quantity": float(r[2]),
            "PM": r[3]
        }
        for r in rows
    ]

@app.post("/update_pallet")
async def update_pallet(data: dict):

    running_id = data.get("running_id")
    pallet = data.get("pallet")

    conn = await get_db_connection()

    async with conn.cursor() as cursor:

        await cursor.execute(f"""
            UPDATE {DB_RUNNING_TABLE}
            SET PM = ?
            WHERE RunningID = ?
        """, (pallet, running_id))

    await conn.commit()
    await conn.close()

    return {"status": "success"}

@app.get("/get_bulk_by_date")
async def get_bulk_by_date(date: str):

    conn = await get_db_connection()

    async with conn.cursor() as cursor:

        await cursor.execute(f"""
            SELECT RunningID, ProductName, Total_Quantity, 
                   PM, Run, Flow_Run, Next_Run
            FROM {DB_RUNNING_TABLE}
            WHERE [Date] = ?
              AND PM IS NOT NULL
            ORDER BY PM, Flow_Run
        """, (date,))

        rows = await cursor.fetchall()

    await conn.close()

    return [
        {
            "RunningID": r[0],
            "ProductName": r[1],
            "Total_Quantity": float(r[2]),
            "PM": r[3],
            "Run": r[4] or 0,
            "Flow_Run": r[5] or 0,
            "Next_Run": r[6] or "Stop"
        }
        for r in rows
    ]
    
@app.post("/update_run")
async def update_run(data: dict):

    running_id = data.get("running_id")
    new_run = int(data.get("run", 0))

    conn = await get_db_connection()

    async with conn.cursor() as cursor:

        # 1️⃣ Update Run
        await cursor.execute(f"""
            UPDATE {DB_RUNNING_TABLE}
            SET Run = ?
            WHERE RunningID = ?
        """, (new_run, running_id))

        # 2️⃣ Ambil ProductName & Date
        await cursor.execute(f"""
            SELECT ProductName, [Date]
            FROM {DB_RUNNING_TABLE}
            WHERE RunningID = ?
        """, (running_id,))

        row = await cursor.fetchone()
        if not row:
            await conn.close()
            return {"status": "error"}

        product_name, order_date = row

        remaining_run = new_run

        # 3️⃣ Ambil semua OMS order ikut ETA ASC
        await cursor.execute(f"""
            SELECT OrderID, Quantity
            FROM {DB_ORDER_TABLE}
            WHERE ProductName = ?
              AND CAST(ETA AS DATE) = ?
              AND ProductionStatus <> 'Cancel'
            ORDER BY ETA ASC
        """, (product_name, order_date))

        orders = await cursor.fetchall()

        # 4️⃣ Loop FIFO logic
        for order_id, qty in orders:

            if remaining_run <= 0:
                status = "Planning"

            elif remaining_run >= qty:
                status = "Ready"
                remaining_run -= qty

            else:
                status = "Preparing"
                remaining_run = 0

            await cursor.execute(f"""
                UPDATE {DB_ORDER_TABLE}
                SET ProductionStatus = ?
                WHERE OrderID = ?
            """, (status, order_id))

    await conn.commit()
    await conn.close()

    return {"status": "success"}

@app.post("/update_flow_run")
async def update_flow_run(data: dict):

    date = data.get("date")
    pm = data.get("pm")
    order_list = data.get("order")  # list of RunningID ikut susunan baru

    conn = await get_db_connection()

    async with conn.cursor() as cursor:

        for index, running_id in enumerate(order_list, start=1):
            await cursor.execute(f"""
                UPDATE {DB_RUNNING_TABLE}
                SET Flow_Run = ?
                WHERE RunningID = ?
                  AND PM = ?
                  AND [Date] = ?
            """, (index, running_id, pm, date))

    await conn.commit()
    await conn.close()

    return {"status": "success"}

@app.post("/update_next_run")
async def update_next_run(data: dict):

    running_id = data.get("running_id")
    pm = data.get("pm")
    date = data.get("date")

    conn = await get_db_connection()

    async with conn.cursor() as cursor:

        # 1️⃣ Check current status
        await cursor.execute(f"""
            SELECT Next_Run
            FROM {DB_RUNNING_TABLE}
            WHERE RunningID = ?
        """, (running_id,))

        row = await cursor.fetchone()
        current_status = row[0] if row else "Stop"

        # 2️⃣ Kalau sudah RUN → tukar jadi STOP sahaja
        if current_status == "Run":

            await cursor.execute(f"""
                UPDATE {DB_RUNNING_TABLE}
                SET Next_Run = 'Stop'
                WHERE RunningID = ?
            """, (running_id,))

        else:
            # 3️⃣ Kalau STOP → STOP semua dalam PM & Date
            await cursor.execute(f"""
                UPDATE {DB_RUNNING_TABLE}
                SET Next_Run = 'Stop'
                WHERE PM = ?
                  AND [Date] = ?
            """, (pm, date))

            # 4️⃣ Set yang dipilih jadi RUN
            await cursor.execute(f"""
                UPDATE {DB_RUNNING_TABLE}
                SET Next_Run = 'Run'
                WHERE RunningID = ?
            """, (running_id,))

    await conn.commit()
    await conn.close()

    return {"status": "success"}
    
# ===== Stop Update ================================================

@app.post("/notifications")
async def create_notification(data: NotificationCreate):
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")
        async with conn.cursor() as cursor:
            sql = f"""
                INSERT INTO {DB_NOTIFICATION_TABLE} (OrderID, FromTeam, ToTeam, Message, CreatedAt)
                OUTPUT INSERTED.NotificationID
                VALUES (?, ?, ?, ?, GETDATE())
            """
            await cursor.execute(sql, (data.orderId, data.fromTeam, data.toTeam, data.message))
            row = await cursor.fetchone()
            notif_id = row[0]
        await conn.close()
        return {"message": "Notification created", "notificationId": notif_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/notifications")
async def get_notifications():
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")
        async with conn.cursor() as cursor:
            sql = f"""
                SELECT 
                    N.NotificationID, N.OrderID, N.FromTeam, N.ToTeam, N.Message, N.CreatedAt,
                    O.Type, O.NumberPlate
                FROM {DB_NOTIFICATION_TABLE} N
                JOIN {DB_ORDER_TABLE} O ON N.OrderID = O.OrderID
                WHERE 
                    -- kalau bukan New Order, tunjuk semua
                    (N.Message <> 'New Order')
                    OR
                    -- kalau New Order, hanya tunjuk jika ProductionStatus NULL atau Planning
                    (N.Message = 'New Order' AND (O.ProductionStatus IS NULL OR O.ProductionStatus = 'Planning'))
                ORDER BY N.CreatedAt DESC
            """
            await cursor.execute(sql)
            rows = await cursor.fetchall()
            cols = [c[0] for c in cursor.description]
            result = [dict(zip(cols, r)) for r in rows]
            for r in result:
                if isinstance(r["CreatedAt"], datetime):
                    r["CreatedAt"] = r["CreatedAt"].isoformat()
        await conn.close()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/notifications/{order_id}")
async def get_notifications_by_order(order_id: int):
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")
        async with conn.cursor() as cursor:
            sql = f"""
                SELECT NotificationID, OrderID, FromTeam, ToTeam, Message, CreatedAt
                FROM {DB_NOTIFICATION_TABLE}
                WHERE OrderID = ?
                ORDER BY CreatedAt DESC
            """
            await cursor.execute(sql, (order_id,))
            rows = await cursor.fetchall()
            cols = [c[0] for c in cursor.description]
            result = [dict(zip(cols, r)) for r in rows]
            for r in result:
                if isinstance(r["CreatedAt"], datetime):
                    r["CreatedAt"] = r["CreatedAt"].isoformat()
        await conn.close()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/notifications/{notification_id}")
async def delete_notification(notification_id: int):
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")
        async with conn.cursor() as cursor:
            sql = f"DELETE FROM {DB_NOTIFICATION_TABLE} WHERE NotificationID = ?"
            await cursor.execute(sql, (notification_id,))
            if cursor.rowcount == 0:
                raise HTTPException(status_code=404, detail="Notification not found")
        await conn.close()
        return {"message": f"Notification {notification_id} deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ===== Suggestions API =====

@app.get("/suggestions/numberplates")
async def get_numberplates():
    """
    Return senarai unik NumberPlate dari OMS_Orders
    """
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")
        async with conn.cursor() as cursor:
            sql = f"SELECT DISTINCT NumberPlate FROM {DB_ORDER_TABLE} WHERE NumberPlate IS NOT NULL ORDER BY NumberPlate"
            await cursor.execute(sql)
            rows = await cursor.fetchall()
            results = [r[0] for r in rows if r[0]]
        await conn.close()
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/suggestions/productnames")
async def get_productnames():
    """
    Return senarai unik ProductName (Feed Code) dari OMS_Orders
    """
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")
        async with conn.cursor() as cursor:
            sql = f"SELECT DISTINCT ProductName FROM {DB_ORDER_TABLE} WHERE ProductName IS NOT NULL ORDER BY ProductName"
            await cursor.execute(sql)
            rows = await cursor.fetchall()
            results = [r[0] for r in rows if r[0]]
        await conn.close()
        return results
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/scan_qr/{order_id}")
async def scan_qr(order_id: int):
    """
    - 1st scan: updates ActualArrivalTime if empty.
    - 2nd scan (after >=5 minutes): updates ActualDepartureTime and marks ProductionStatus = 'Complete'.
    - Prevents spamming (repeated scans <5 mins only refresh arrival time).
    """
    from datetime import datetime, timedelta
    import pytz

    malaysia = pytz.timezone("Asia/Kuala_Lumpur")
    now = datetime.now(malaysia)

    conn = await get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="❌ Database connection failed")

    try:
        async with conn.cursor() as cursor:
            # 🔍 1. Check current record
            await cursor.execute(f"SELECT ActualArrivalTime, ActualDepartureTime, ProductionStatus FROM {DB_ORDER_TABLE} WHERE OrderID = ?", (order_id,))
            row = await cursor.fetchone()

            if not row:
                raise HTTPException(status_code=404, detail=f"Order ID {order_id} not found")

            actual_arrival, actual_departure, production_status = row
            message = ""

            # 2️⃣ CASE 1: First scan (arrival not set yet)
            if not actual_arrival:
                sql = f"UPDATE {DB_ORDER_TABLE} SET ActualArrivalTime = ? WHERE OrderID = ?"
                await cursor.execute(sql, (now, order_id))
                message = "🚚 Arrival recorded successfully."
                print(f"✅ ActualArrivalTime set for OrderID {order_id} at {now}")

            # 3️⃣ CASE 2: Arrival already set, but departure not yet
            elif actual_arrival and not actual_departure:
                arrival_time = actual_arrival.astimezone(malaysia) if actual_arrival.tzinfo else malaysia.localize(actual_arrival)
                time_diff = now - arrival_time

                # ⏳ if more than 5 minutes -> allow departure update
                if time_diff >= timedelta(minutes=5):
                    sql = f"UPDATE {DB_ORDER_TABLE} SET ActualDepartureTime = ?, ProductionStatus = ? WHERE OrderID = ?"
                    await cursor.execute(sql, (now, "Complete", order_id))
                    message = "🏁 Departure recorded & Production marked as Complete."
                    print(f"✅ ActualDepartureTime + Complete status updated for OrderID {order_id}")
                else:
                    message = f"⏱ Too early for departure update. Only {int(time_diff.total_seconds() // 60)} minute(s) since arrival."
                    print(f"⚠️ Scan too early for departure (OrderID {order_id})")

            # 4️⃣ CASE 3: Both already set (just acknowledge)
            elif actual_departure:
                message = "✅ Already marked as departed earlier."
                print(f"ℹ️ OrderID {order_id} already has ActualDepartureTime recorded.")

        await conn.commit()
        await conn.close()

        return {
            "status": "success",
            "order_id": order_id,
            "current_time": now.isoformat(),
            "message": message
        }

    except Exception as e:
        import traceback
        traceback.print_exc()
        await conn.close()
        raise HTTPException(status_code=500, detail=f"❌ Error in scan_qr: {str(e)}")


@app.get("/suggestions/usernames")
async def get_usernames():
    try:
        conn = await get_db_connection()
        if not conn:
            raise HTTPException(status_code=500, detail="DB connection failed")

        async with conn.cursor() as cursor:
            await cursor.execute("SELECT Username, Team FROM OMS_Users ORDER BY Username")
            rows = await cursor.fetchall()
            result = [{"Username": r[0], "Team": r[1]} for r in rows if r[0]]
        await conn.close()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


import re
from datetime import datetime, time

@app.post("/ocr_preview_bulk")
async def ocr_preview_bulk(image: UploadFile = File(...)):
    contents = await image.read()
    pil_image = Image.open(io.BytesIO(contents))

    text = pytesseract.image_to_string(pil_image)
    lines = [l.strip() for l in text.split("\n") if l.strip()]

    # ===============================
    # 1️⃣ EXTRACT DATE
    # ===============================
    ocr_date = None
    for l in lines:
        if "DATE" in l.upper():
            m = re.search(r"\d{2}/\d{2}/\d{2}", l)
            if m:
                ocr_date = datetime.strptime(m.group(), "%d/%m/%y").date()
            break

    if not ocr_date:
        ocr_date = datetime.now().date()

    extracted_orders = []

    # ===============================
    # 2️⃣ REGEX (STRICT & SAFE)
    # ===============================
    plate_regex = re.compile(r"\b("r"[A-Z]{1,3}\d{3,4}"r"|"r"\d{3,4}"r"|"r"[A-Z]{4,10}"r")\b")
    feed_regex = re.compile(r"\b\d{3,4}[A-Z]{1,3}\b|\b\d{3}\b")  # 511 / 511CC
    tonnage_regex = re.compile(r"\b\d{1,2}(\.\d)?\b")
    time_regex = re.compile(r"\b\d{1,2}(AM|PM)\b", re.IGNORECASE)

    last_plate = None
    last_time = None

    # ===============================
    # 3️⃣ LOOP OCR LINES
    # ===============================
    for line in lines:
        line = line.upper()

        # --- Plate ---
        plate_match = plate_regex.search(line)
        if plate_match:
            plate = plate_match.group().replace(" ", "")
            last_plate = plate
            line_wo_plate = line.replace(plate_match.group(), "")
        else:
            plate = last_plate
            line_wo_plate = line

        # --- Time ---
        time_match = time_regex.search(line)
        if time_match:
            time_str = time_match.group().upper()
            last_time = time_str
        else:
            time_str = last_time

        # --- Feed (AFTER plate removed) ---
        feed_match = feed_regex.search(line_wo_plate)
        ton_match = tonnage_regex.search(line_wo_plate)

        if not (plate and time_str and feed_match and ton_match):
            continue

        # Build ETA
        try:
            eta = datetime.strptime(
                f"{ocr_date} {time_str}",
                "%Y-%m-%d %I%p"
            )
        except:
            continue

        if not time(6, 0) <= eta.time() <= time(19, 0):
            continue

        extracted_orders.append({
            "NumberPlate": plate,
            "ProductName": feed_match.group(),
            "Quantity": int(float(ton_match.group())),
            "ETA": eta
        })

    if not extracted_orders:
        return {"success": False, "message": "No valid OCR rows detected"}

    extracted_orders.sort(key=lambda x: x["ETA"])

    for o in extracted_orders:
        o["ETA"] = o["ETA"].strftime("%Y-%m-%d %H:%M")

    return {
        "success": True,
        "orders": extracted_orders
    }

async def create_notification_internal(
    conn,
    order_id: int,
    from_team: str = "Sales",
    to_team: str = "Production",
    message: str = "New Order"
):
    async with conn.cursor() as cursor:
        await cursor.execute(f"""
            INSERT INTO {DB_NOTIFICATION_TABLE}
            (OrderID, FromTeam, ToTeam, Message, CreatedAt)
            VALUES (?, ?, ?, ?, GETDATE())
        """, (order_id, from_team, to_team, message))

@app.post("/ocr_insert_bulk_manual")
async def ocr_insert_bulk_manual(payload: dict):
    orders = payload.get("orders", [])
    if not orders:
        raise HTTPException(status_code=400, detail="No orders provided")

    conn = await get_db_connection()
    if not conn:
        raise HTTPException(status_code=500, detail="DB connection failed")

    inserted_order_ids = []

    try:
        async with conn.cursor() as cursor:
            for o in orders:
                # 1️⃣ INSERT ORDER (PackingStatus CONFIRM NULL)
                await cursor.execute(f"""
                    INSERT INTO {DB_ORDER_TABLE}
                    (NumberPlate, ProductName, Type, Quantity, ETA, ProductionStatus, PackingStatus)
                    OUTPUT INSERTED.OrderID
                    VALUES (?, ?, 'Bulk', ?, ?, 'Planning', NULL)
                """, (
                    o["NumberPlate"],
                    o["ProductName"],
                    o["Quantity"],
                    o["ETA"]
                ))

                row = await cursor.fetchone()
                order_id = row[0]
                inserted_order_ids.append(order_id)

                # 2️⃣ Notification: Sales → Production
                await create_notification_internal(
                    conn=conn,
                    order_id=order_id,
                    from_team="Sales",
                    to_team="Production",
                    message="New Order"
                )

                # 3️⃣ Notification: Production → Packing (Planning)
                await create_notification_internal(
                    conn=conn,
                    order_id=order_id,
                    from_team="Production",
                    to_team="Packing",
                    message="Production Status: Planning"
                )

        await sync_running_orders_internal(conn)
        await conn.commit()
        await conn.close()

        return {
            "success": True,
            "insertedOrders": inserted_order_ids
        }

    except Exception as e:
        await conn.close()
        raise HTTPException(status_code=500, detail=str(e))

