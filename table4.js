// ==============================
// 📌 CSS TAMBAHAN UNTUK HIGHLIGHT
// ==============================
const style = document.createElement('style');
style.textContent = `
    .highlight-green {
        background-color: green;
        color: white;
        font-weight: bold;
        cursor: pointer;
    }

    .row-complete {
        background-color: lightgrey !important;
    }

    /* Blink untuk Actual Arrival */
    @keyframes blinkGreen {
        0%, 100% { background-color: yellowgreen; }
        50% { background-color: white; }
    }
    .blink-green {
        animation: blinkGreen 5s infinite;
    }

    /* === Melebihi ETA === */
    @keyframes blinkRed {
        0%, 100% { background-color: red; color: white; }
        50% { background-color: transparent; color: black; }
    }
    .blink-red {
        animation: blinkRed 5s infinite;
    }

    @keyframes blinkOrange {
        0%, 100% { background-color: orange; }
        50% { background-color: white; }
    }
    .blink-orange {
        animation: blinkOrange 5s infinite;
    }

    /* 🔹 Sorokkan Loading Area column (tetapi kekalkan fungsi) */
    td:nth-child(9), th:nth-child(9) {
        display: none;
    }

    /* Flex layout untuk summary */
    #summarySection {
        display: flex;
        gap: 20px;
        align-items: flex-start;
    }

    #summaryBulkContainer, #summaryBagContainer {
        flex: 1;
    }

    #summarySection {
        display: flex;
        flex-direction: column;
        gap: 20px;
    }

    #summarySection > div {
        display: flex;
        gap: 20px;
        flex-wrap: wrap;
    }

    #summarySection > div > div {
        flex: 1;
        min-width: 300px;
    }

    #statusColourRef {
        min-width: 350px;
    }

    .summary-table {
        border-collapse: collapse;
        width: 100%;
    }

    .summary-table th, .summary-table td {
        border: 1px solid #ddd;
        padding: 8px;
    }

    .row-delayed {
        background-color: gold !important;
        color: black;
        font-weight: bold;
    }
`;
document.head.appendChild(style);

// ==============================
// 📌 GLOBAL VARIABLES
// ==============================
let orders = [];
let selectedDate = new Date().toISOString().split("T")[0];
let dateFilterTimeout = null;

// ==============================
// 📌 HELPER FUNGSI FORMAT TARIKH
// ==============================
function formatDateTime(dateString) {
    if (!dateString) return "";
    const d = new Date(dateString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const time = d.toLocaleTimeString();
    return `${day}/${month}/${year}, ${time}`;
}

function formatDateOnly(dateString) {
    if (!dateString) return "";
    const d = new Date(dateString);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
}

// ==============================
// 📌 SYNC DATA
// ==============================
async function syncWithDatabase() {
    const response = await fetch('http://localhost:8080/get_orders');
    orders = await response.json();
    displayOrders();
}

// ==============================
// 📌 PAPAR TABLE ORDER (VERSI WARNA STATUS)
// ==============================
function displayOrders() {
    const bulkBody = document.querySelector('#bulkTable tbody');
    const bagBody = document.querySelector('#bagTable tbody');
    bulkBody.innerHTML = '';
    bagBody.innerHTML = '';

    const startOfDay = new Date(selectedDate + "T00:00:00+08:00");
    const endOfDay = new Date(selectedDate + "T23:59:59+08:00");

    let filteredOrders = orders.filter(order => {
    if (!order.ETA) return false;
    if ((order.ProductionStatus || '').toLowerCase() === 'cancel') return false;

    const etaDate = new Date(order.ETA);

    // 🔴 FIX MINIMUM DI SINI
    if ((order.ProductionStatus || '').toLowerCase() === 'delayed') {
        return true;
    }

        return etaDate >= startOfDay && etaDate <= endOfDay;
    });

    filteredOrders.sort((a, b) => {
        const aComplete = (a.ProductionStatus?.toLowerCase() === 'complete') ? 1 : 0;
        const bComplete = (b.ProductionStatus?.toLowerCase() === 'complete') ? 1 : 0;
        if (aComplete !== bComplete) return aComplete - bComplete;
        return new Date(a.ETA) - new Date(b.ETA);
    });

    filteredOrders.forEach(order => {
        const row = document.createElement('tr');
        if ((order.ProductionStatus || '').toLowerCase() === 'complete') {
            row.classList.add('row-complete');
        }

    const statusLower = (order.ProductionStatus || '').toLowerCase();

if (statusLower === 'delayed') {
    row.classList.add('row-delayed');
} 
else if (statusLower === 'complete') {
    row.classList.add('row-complete');
}


        // ==============================
        // 📌 Column Number Plate
        // ==============================
        const tdNumber = document.createElement('td');
        tdNumber.textContent = order.NumberPlate;

        const now = new Date();
        const eta = new Date(order.ETA);
        const actualArrival = order.ActualArrivalTime ? new Date(order.ActualArrivalTime) : null;

// ==============================
// 📌 LOGIC WARNA NUMBER PLATE (FIXED)
// ==============================

if (actualArrival && eta) {

    // 🟢 Arrival dibuat SEBELUM / SAMA ETA → KEKAL HIJAU
    if (actualArrival <= eta) {
        tdNumber.classList.add('blink-green');
    }
    // 🟠 Arrival dibuat SELEPAS ETA
    else {
    // 🟡 Arrival dibuat selepas ETA → ORANGE BLINK
    tdNumber.classList.add('blink-orange');
    }
}

// 🔴 ETA lepas + tiada arrival
else if (!actualArrival && eta < now) {
    tdNumber.classList.add('blink-red');
}

        // ==============================
        // 📌 Column lain
        // ==============================
        const tdProduct = document.createElement('td');
        tdProduct.textContent = order.ProductName;

        const tdQty = document.createElement('td');
        tdQty.textContent = order.Quantity;

        const tdEta = document.createElement('td');
        tdEta.textContent = formatDateTime(order.ETA);

        const tdArrival = document.createElement('td');
        tdArrival.textContent = order.ActualArrivalTime ? formatDateTime(order.ActualArrivalTime) : '';

        const tdDeparture = document.createElement('td');
        tdDeparture.textContent = order.ActualDepartureTime ? formatDateTime(order.ActualDepartureTime) : '';

        // ==============================
        // 📌 Production Status (warna ikut stage)
        // ==============================
        const tdProd = document.createElement('td');
        const prod = (order.ProductionStatus || '').toLowerCase();
        tdProd.textContent = order.ProductionStatus || '';

        switch (prod) {
            case 'planning':
                tdProd.style.backgroundColor = 'orange';
                tdProd.style.color = 'black';
                tdProd.style.fontWeight = 'bold';
                break;
            case 'preparing':
                tdProd.style.backgroundColor = 'yellow';
                tdProd.style.color = 'black';
                tdProd.style.fontWeight = 'bold';
                break;
            case 'ready':
                tdProd.style.backgroundColor = 'yellowgreen';
                tdProd.style.color = 'black';
                tdProd.style.fontWeight = 'bold';
                break;
            case 'complete':
                tdProd.style.backgroundColor = 'plum';
                tdProd.style.color = 'black';
                tdProd.style.fontWeight = 'bold';
                break;
        }

        // ==============================
        // 📌 Packing Status (warna ikut stage)
        // ==============================
        const tdPack = document.createElement('td');
        const pack = (order.PackingStatus || '').toLowerCase();
        tdPack.textContent = order.PackingStatus || '';

        switch (pack) {
            case 'planning':
                tdPack.style.backgroundColor = 'rgb(0, 123, 189)';
                tdPack.style.color = 'white';
                tdPack.style.fontWeight = 'bold';
                break;
            case 'packing':
                tdPack.style.backgroundColor = 'paleturquoise';
                tdPack.style.color = 'black';
                tdPack.style.fontWeight = 'bold';
                break;
            case 'loading':
                tdPack.style.backgroundColor = 'green';
                tdPack.style.color = 'white';
                tdPack.style.fontWeight = 'bold';
                break;
            case 'complete':
                tdPack.style.backgroundColor = 'rgb(120, 82, 169)';
                tdPack.style.color = 'white';
                tdPack.style.fontWeight = 'bold';
                break;
        }

        // ==============================
        // 📌 Column lain (fungsi KEKAL tapi Loading Area hidden via CSS)
        // ==============================
        const tdArea = document.createElement('td');
        tdArea.textContent = order.LoadingArea || '';

        const tdLoadTime = document.createElement('td');
        tdLoadTime.textContent = order.LoadingTime ? formatDateTime(order.LoadingTime) : '';

        const tdBin = document.createElement('td');
        tdBin.textContent = order.Bin || '';

        const tdETF = document.createElement('td');
        tdETF.textContent = order.ETF ? formatDateTime(order.ETF) : '';

        // Append semua column
        row.append(
            tdNumber, tdProduct, tdQty, tdEta, tdArrival, tdDeparture,
            tdProd, tdPack, tdArea, tdLoadTime, tdBin, tdETF
        );

        if (order.Type && order.Type.toLowerCase() === 'bulk') {
            bulkBody.appendChild(row);
        } else {
            bagBody.appendChild(row);
        }
    });
}

// ==============================
// 📌 SUMMARY & DETAIL FUNCTIONS
// ==============================
function showSummary() {
    document.getElementById('fullTables').style.display = 'none';
    document.getElementById('summarySection').style.display = 'flex';

    const bulkSummaryBody = document.querySelector('#summaryBulk tbody');
    const bagSummaryBody = document.querySelector('#summaryBag tbody');
    bulkSummaryBody.innerHTML = '';
    bagSummaryBody.innerHTML = '';

    const getRowColor = (order, type) => {
        const prod = (order.ProductionStatus || '').toLowerCase();
        const pack = (order.PackingStatus || '').toLowerCase();
        if (prod === 'delayed') return 'gold';
        if (prod === 'complete') return 'plum';
        if (prod === 'ready') {
            if (pack === 'complete') return 'rgb(120, 82, 169)';
            if (pack === 'loading') return 'green';
            if (pack === 'packing') return 'paleturquoise';
            if (pack === 'planning') return 'rgb(0, 123, 189)';
            return 'yellowgreen';
        }
        if (type === 'bulk') {
            if (prod === 'planning') return 'orange';
            if (prod === 'preparing') return 'yellow';
            if (prod === 'ready') return 'yellowgreen';
            if (pack === 'planning') return 'rgb(0, 123, 189)';
            if (pack === 'loading') return 'green';
            if (pack === 'complete') return 'rgb(120, 82, 169)';
        } else {
            if (prod === 'planning') return 'orange';
            if (prod === 'preparing') return 'yellow';
            if (prod === 'ready') return 'yellowgreen';
            if (pack === 'planning') return 'rgb(0, 123, 189)';
            if (pack === 'packing') return 'paleturquoise';
            if (pack === 'loading') return 'green';
            if (pack === 'complete') return 'rgb(120, 82, 169)';
        }
        return '';
    };

    const startOfDay = new Date(selectedDate + "T00:00:00+08:00");
    const endOfDay = new Date(selectedDate + "T23:59:59+08:00");

    let filteredOrders = orders.filter(order => {
    if (!order.ETA) return false;
    if ((order.ProductionStatus || '').toLowerCase() === 'cancel') return false;

    const statusLower = (order.ProductionStatus || '').toLowerCase();
    const etaDate = new Date(order.ETA);

    // 🔴 FIX MINIMUM:
    // Jika status DELAYED → papar walaupun ETA bukan hari dipilih
    if (statusLower === 'delayed') {
        return true;
    }

        // Selain delayed → ikut filter tarikh
        return etaDate >= startOfDay && etaDate <= endOfDay;
    });

    filteredOrders.sort((a, b) => {
        const aComplete = (a.ProductionStatus?.toLowerCase() === 'complete') ? 1 : 0;
        const bComplete = (b.ProductionStatus?.toLowerCase() === 'complete') ? 1 : 0;
        if (aComplete !== bComplete) return aComplete - bComplete;
        return new Date(a.ETA) - new Date(b.ETA);
    });

    filteredOrders.forEach(order => {
        const row = document.createElement('tr');
        row.style.backgroundColor = getRowColor(order, order.Type?.toLowerCase());
        row.addEventListener('click', () => row.classList.toggle('highlight-green'));

        const tdNumber = document.createElement('td');
        tdNumber.textContent = order.NumberPlate;
        tdNumber.style.cursor = "pointer";
        tdNumber.addEventListener('click', (e) => {
            e.stopPropagation();
            showOrderDetail(order);
        });

        const tdEta = document.createElement('td');
        tdEta.textContent = formatDateTime(order.ETA);
        tdEta.style.cursor = "pointer";
        tdEta.addEventListener('click', (e) => {
            e.stopPropagation();
            showOrderDetail(order);
        });

        row.append(tdNumber, tdEta);

        if (order.Type && order.Type.toLowerCase() === 'bulk') bulkSummaryBody.appendChild(row);
        else bagSummaryBody.appendChild(row);
    });
}

function showOrderDetail(order) {
    const modal = document.getElementById('orderDetailModal');
    const content = document.getElementById('orderDetailContent');
    content.innerHTML = `
    <table class="detail-table">
        <tbody>
            <tr><td class="label">Number Plate</td><td>${order.NumberPlate || '-'}</td></tr>
            <tr><td class="label">Product Name</td><td>${order.ProductName || '-'}</td></tr>
            <tr><td class="label">Quantity</td><td>${order.Quantity || '-'}</td></tr>
            <tr><td class="label">ETA</td><td>${order.ETA ? formatDateTime(order.ETA) : '-'}</td></tr>
            <tr><td class="label">Actual Arrival Time</td><td>${order.ActualArrivalTime ? formatDateTime(order.ActualArrivalTime) : '-'}</td></tr>
            <tr><td class="label">Actual Departure Time</td><td>${order.ActualDepartureTime ? formatDateTime(order.ActualDepartureTime) : '-'}</td></tr>
            <tr><td class="label">Production Status</td><td>${order.ProductionStatus || '-'}</td></tr>
            <tr><td class="label">Packing Status</td><td>${order.PackingStatus || '-'}</td></tr>
            <tr><td class="label">Loading Area</td><td>${order.LoadingArea || '-'}</td></tr>
            <tr><td class="label">Loading Time</td><td>${order.LoadingTime ? formatDateTime(order.LoadingTime) : '-'}</td></tr>
            <tr><td class="label">Bin</td><td>${order.Bin || '-'}</td></tr>
            <tr><td class="label">ETF</td><td>${order.ETF ? formatDateTime(order.ETF) : '-'}</td></tr>
            <tr><td class="label">Type</td><td>${order.Type || '-'}</td></tr>
        </tbody>
    </table>`;
    modal.style.display = 'flex';
}

// ==============================
// 📌 MODAL CONTROL
// ==============================
document.querySelector('.close-btn').addEventListener('click', () => {
    document.getElementById('orderDetailModal').style.display = 'none';
});

window.addEventListener('click', (e) => {
    const modal = document.getElementById('orderDetailModal');
    if (e.target === modal) modal.style.display = 'none';
});

// ==============================
// 📌 DATE FILTER & INIT
// ==============================
function backToFull() {
    document.getElementById('summarySection').style.display = 'none';
    document.getElementById('fullTables').style.display = 'flex';
}

document.getElementById("selectDay").addEventListener("change", handleDateChange);
document.getElementById("resetDay").addEventListener("click", resetDate);

function handleDateChange() {
    if (this.value) {
        const d = new Date(this.value);
        this.setAttribute("data-display", `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`);
        selectedDate = this.value;
    }
    refreshDisplay();
}

function resetDate() {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayIso = `${yyyy}-${mm}-${dd}`;
    document.getElementById("selectDay").value = todayIso;
    selectedDate = todayIso;
    document.getElementById("selectDay").setAttribute("data-display", `${dd}/${mm}/${yyyy}`);
    refreshDisplay();
}

function refreshDisplay() {
    clearTimeout(dateFilterTimeout);
    dateFilterTimeout = setTimeout(() => {
        if (document.getElementById("summarySection").style.display === "flex") showSummary();
        else displayOrders();
    }, 1000);
}

// --- INIT SELECT DAY ---
const selectDayInput = document.getElementById("selectDay");
const today = new Date();
const yyyy = today.getFullYear();
const mm = String(today.getMonth() + 1).padStart(2, '0');
const dd = String(today.getDate()).padStart(2, '0');
const todayIso = `${yyyy}-${mm}-${dd}`;
selectDayInput.value = todayIso;
selectedDate = todayIso;
selectDayInput.setAttribute("data-display", `${dd}/${mm}/${yyyy}`);

selectDayInput.addEventListener("change", handleDateChange);

// ==============================
// 📌 AUTO REFRESH
// ==============================
syncWithDatabase();
setInterval(syncWithDatabase, 3000);
