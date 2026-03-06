// ======================================================
// 📌 GLOBAL STATE
// ======================================================

let selectedDate = null;


// ======================================================
// 📅 DATE HELPERS
// ======================================================

const getTodayDateString = () => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const formatDateMY = d => {
  const date = new Date(d);
  return `${String(date.getDate()).padStart(2,"0")}/${String(date.getMonth()+1).padStart(2,"0")}/${date.getFullYear()}`;
};

// ======================================================
// 🎨 RENDER BULK TABLE
// ======================================================

// ======================================================
// 🎨 RENDER BULK TABLE (DISPLAY ONLY)
// ======================================================

async function displayOrders() {

  const bulkBody = document.querySelector("#bulkTable tbody");
  if (!bulkBody || !selectedDate) return;

  const [dd, mm, yyyy] = selectedDate.split("/");
  const sqlDate = `${yyyy}-${mm}-${dd}`;

  try {

    const res = await fetch(`http://localhost:8080/get_bulk_by_date?date=${sqlDate}`);
    const data = await res.json();

    bulkBody.innerHTML = "";

    const palletA = data.filter(r => r.PM === "A");
    const palletB = data.filter(r => r.PM === "B");
    const palletC = data.filter(r => r.PM === "C");

    const maxRows = Math.max(palletA.length, palletB.length, palletC.length);

    for (let i = 0; i < maxRows; i++) {

      const tr = document.createElement("tr");

      function createFeedCell(rowData) {
        if (!rowData) return `<td></td>`;

        const statusClass =
          rowData.Next_Run === "Run"
            ? "run-active"   // hijau
            : "run-stop";    // kuning

        return `
          <td class="${statusClass}">
            ${rowData.ProductName || ""}
          </td>
        `;
      }

      function createRunCell(rowData) {
        if (!rowData) return `<td></td>`;
        return `
          <td style="font-weight:bold;">
            ${rowData.Run ?? 0}
          </td>
        `;
      }

      function createQtyCell(rowData) {
        if (!rowData) return `<td></td>`;
        return `
          <td>
            ${rowData.Total_Quantity?.toLocaleString() || ""}
          </td>
        `;
      }

      tr.innerHTML = `
        ${createFeedCell(palletA[i])}
        ${createRunCell(palletA[i])}
        ${createQtyCell(palletA[i])}

        ${createFeedCell(palletB[i])}
        ${createRunCell(palletB[i])}
        ${createQtyCell(palletB[i])}

        ${createFeedCell(palletC[i])}
        ${createRunCell(palletC[i])}
        ${createQtyCell(palletC[i])}
      `;

      bulkBody.appendChild(tr);
    }

  } catch (err) {
    console.error("Bulk refresh error:", err);
  }
}

// ======================================================
// 📅 DATE PICKER
// ======================================================

const selectDayEl = document.getElementById("selectDay");

if (selectDayEl) {
  selectDayEl.addEventListener("change", function () {

    if (this.value) {
      const [yyyy, mm, dd] = this.value.split("-");
      selectedDate = `${dd}/${mm}/${yyyy}`;
    } else {
      selectedDate = null;
    }

    displayOrders();
  });
}

// ======================================================
// 🔄 RESET BUTTON
// ======================================================

const resetDayBtn = document.getElementById("resetDay");

if (resetDayBtn) {
  resetDayBtn.addEventListener("click", function () {

    const today = getTodayDateString();
    const selectDay = document.getElementById("selectDay");

    if (selectDay) selectDay.value = today;
    selectedDate = formatDateMY(today);

    displayOrders();
  });
}

// ======================================================
// 🚀 INIT
// ======================================================

window.addEventListener("DOMContentLoaded", () => {

  const today = getTodayDateString();
  const selectDay = document.getElementById("selectDay");

  if (selectDay) selectDay.value = today;
  selectedDate = formatDateMY(today);

  displayOrders();
});

// Auto refresh bulk setiap 5 saat
setInterval(async () => {
  if (!selectedDate) return;
  await displayOrders();
}, 5000);

// ======================================================
// 📅 AUTO SWITCH ONLY IF VIEWING TODAY
// ======================================================

let lastKnownDay = getTodayDateString();

setInterval(() => {

  const currentDay = getTodayDateString();

  if (currentDay !== lastKnownDay) {

    lastKnownDay = currentDay;

    const todayFormatted = formatDateMY(currentDay);

    // Hanya update jika user memang tengah view hari ini
    if (selectedDate === todayFormatted) {

      const selectDay = document.getElementById("selectDay");
      if (selectDay) selectDay.value = currentDay;

      selectedDate = todayFormatted;

      console.log("📅 Auto switched to new day:", todayFormatted);

      displayOrders();
    }

  }

}, 5000);