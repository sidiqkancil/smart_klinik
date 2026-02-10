document.addEventListener("DOMContentLoaded", () => {
    const btnTampilkan = document.getElementById("btnTampilkan");
    const inputSearch = document.getElementById("filterSearch");

    // ❗ hanya daftar event, BELUM load data
    btnTampilkan.addEventListener("click", loadPersediaan);

    inputSearch.addEventListener("keyup", (e) => {
        if (e.key === "Enter") {
            loadPersediaan();
        }
    });
});
async function loadPersediaan() {
    const search = document.getElementById("filterSearch").value.trim();
    const startDate = document.getElementById("filterStartDate").value;
    const endDate = document.getElementById("filterEndDate").value;

    const tbody = document.getElementById("listPersediaan");
    const emptyState = document.getElementById("emptyState");

    tbody.innerHTML = "";
    emptyState.style.display = "none";

    // VALIDASI WAJIB
    if (!startDate || !endDate) {
        alert("Tanggal awal dan akhir wajib diisi");
        return;
    }

    const ruanganId = document.getElementById("filterRuangan").value;
    if (!ruanganId) {
        alert("Ruangan wajib dipilih");
        return;
    }

    const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        ruangan_id: ruanganId
    });

    if (search) {
        params.append("search", search);
    }

    const url = "/api/laporan/persediaan?" + params.toString();

    try {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Gagal memuat laporan persediaan");
        }

        const data = await response.json();

        if (!Array.isArray(data) || data.length === 0) {
            emptyState.style.display = "block";
            return;
        }

        data.forEach((row, index) => {
            const tr = document.createElement("tr");

            tr.innerHTML = `
                <td style="text-align:center">${row.no ?? index + 1}</td>
                <td>${row.kode_obat_alkes ?? "-"}</td>
                <td>${row.nama_obat_alkes ?? "-"}</td>
                <td>${row.jenis ?? "-"}</td>
                <td>${row.kategori ?? "-"}</td>

                <td style="text-align:right">${formatNumber(row.saldo_awal)}</td>
                <td style="text-align:right">${formatNumber(row.stok_masuk)}</td>
                <td style="text-align:right">${formatNumber(row.mutasi_masuk)}</td>
                <td style="text-align:right">${formatNumber(row.stok_keluar)}</td>
                <td style="text-align:right">${formatNumber(row.mutasi_keluar)}</td>

                <td style="text-align:right">${formatNumber(row.stok_akhir)}</td>
                <td style="text-align:right">${formatNumber(row.hpp_avg)}</td>
                <td style="text-align:right">${formatNumber(row.nilai_persediaan)}</td>
            `;

            tbody.appendChild(tr);
        });

    } catch (error) {
        console.error("ERROR LOAD LAPORAN PERSEDIAAN:", error);
        alert("Terjadi kesalahan saat memuat laporan persediaan");
    }
}



function formatNumber(value) {
    const num = Number(value || 0);
    return num.toLocaleString("id-ID");
}

document.addEventListener("DOMContentLoaded", () => {
    const today = new Date().toISOString().split("T")[0];

    document.getElementById("filterStartDate").value = today;
    document.getElementById("filterEndDate").value = today;
    document.getElementById("emptyState").style.display = "block";

});
document.addEventListener("DOMContentLoaded", () => {
    const btnPdf = document.getElementById("btnPdf");
    const btnExcel = document.getElementById("btnExcel");

    if (btnPdf) {
        btnPdf.addEventListener("click", () => {
            console.log("PDF CLICKED");
            exportLaporan("pdf");
        });
    }

    if (btnExcel) {
        btnExcel.addEventListener("click", () => {
            console.log("EXCEL CLICKED");
            exportLaporan("excel");
        });
    }
});

function exportLaporan(type) {
    const startDate = document.getElementById("filterStartDate").value;
    const endDate = document.getElementById("filterEndDate").value;
    const search = document.getElementById("filterSearch").value.trim();
    const ruanganId = document.getElementById("filterRuangan").value;

    if (!startDate || !endDate) {
        alert("Tanggal wajib diisi");
        return;
    }

    if (!ruanganId) {
        alert("Ruangan wajib dipilih");
        return;
    }

    const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        ruangan_id: ruanganId   // 🔥 INI KUNCI
    });

    if (search) params.append("search", search);

    const url = `/api/laporan/persediaan/export/${type}?${params.toString()}`;

    console.log("OPEN:", url);
    window.open(url, "_blank");
}


/* ============================
   LOAD RUANGAN (SAMA DENGAN KARTU STOK)
============================ */
function loadRuangan() {
    fetch("/api/gudang_farmasi/mutasi_obat/ruangan")
        .then(res => res.json())
        .then(data => {
            const select = document.getElementById("filterRuangan");
            select.innerHTML = `<option value="">Pilih Ruangan</option>`;

            data.forEach(r => {
                const opt = document.createElement("option");
                opt.value = r.id;      // ← PENTING
                opt.textContent = r.text;
                select.appendChild(opt);
            });
        })
        .catch(err => {
            console.error("Gagal load ruangan:", err);
        });
}

document.addEventListener("DOMContentLoaded", loadRuangan);
