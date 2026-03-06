import pyodbc
import sys
import subprocess

def check_sql_server():
    """Check SQL Server status and configuration"""
    print("=== SQL Server Connection Test ===")
    
    # 1. Check available drivers
    print("\n1. Checking available ODBC drivers:")
    drivers = [x for x in pyodbc.drivers() if x.startswith('SQL Server')]
    if drivers:
        print(f"Found SQL Server drivers: {drivers}")
    else:
        print("ERROR: No SQL Server drivers found!")
        return False

    # 2. Test basic connection
    print("\n2. Testing connection to SQL Server:")
    try:
        conn = pyodbc.connect(
            'Driver={SQL Server};'
            'Server=ALIFAIMAN\\SQLEXPRESS;'
            'Database=PKF_Data;'
            'Trusted_Connection=yes;'
        )
        print("Connection successful!")
        
        # 3. Check server version
        cursor = conn.cursor()
        cursor.execute("SELECT @@VERSION")
        version = cursor.fetchone()[0]
        print(f"\n3. SQL Server version:\n{version}")
        
        # 4. Check if database exists
        print("\n4. Checking database:")
        cursor.execute("SELECT name FROM sys.databases WHERE name = 'PKF_Data'")
        if cursor.fetchone():
            print("Database 'PKF_Data' exists")
        else:
            print("ERROR: Database 'PKF_Data' not found!")
            return False
        
        # 5. Check table
        print("\n5. Checking table:")
        cursor.execute("""
            SELECT TABLE_NAME 
            FROM PKF_Data.INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_NAME = 'OMS_Orders'
        """)
        if cursor.fetchone():
            print("Table 'OMS_Orders' exists")
            
            # Check table structure
            cursor.execute("SELECT * FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'OMS_Orders'")
            columns = cursor.fetchall()
            print("\nTable structure:")
            for col in columns:
                print(f"- {col.COLUMN_NAME}: {col.DATA_TYPE}({col.CHARACTER_MAXIMUM_LENGTH if col.CHARACTER_MAXIMUM_LENGTH else 'N/A'})")
        else:
            print("Table 'OMS_Orders' does not exist - will be created on server start")
        
        cursor.close()
        conn.close()
        return True
        
    except Exception as e:
        print(f"Connection Error: {str(e)}")
        return False

def check_network():
    """Check network connectivity to SQL Server"""
    print("\n=== Network Connectivity Test ===")
    try:
        # Ping the server
        result = subprocess.run(['ping', 'ALIFAIMAN'], capture_output=True, text=True)
        if result.returncode == 0:
            print("Network connection to server is OK")
        else:
            print("WARNING: Cannot ping server. Network issues may exist.")
        return True
    except Exception as e:
        print(f"Network test failed: {str(e)}")
        return False

if __name__ == "__main__":
    print("Starting diagnostic tests...")
    
    network_ok = check_network()
    sql_ok = check_sql_server()
    
    if network_ok and sql_ok:
        print("\n✅ All tests passed! The system should work correctly.")
        sys.exit(0)
    else:
        print("\n❌ Some tests failed. Please fix the issues above.")
        sys.exit(1) 