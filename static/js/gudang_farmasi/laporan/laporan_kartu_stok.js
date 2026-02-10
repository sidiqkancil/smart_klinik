let saldoBerjalan = 0;


/* ============================
   LOAD RUANGAN
============================ */
function loadRuangan() {
    fetch("/api/gudang_farmasi/mutasi_obat/ruangan")
        .then(res => res.json())
        .then(data => {
            const select = document.getElementById("ruanganId");
            select.innerHTML = `<option value="">Pilih Ruangan</option>`;

            data.forEach(r => {
                const opt = document.createElement("option");
                opt.value = r.id;
                opt.textContent = r.text;
                select.appendChild(opt);
            });
        })
        .catch(err => {
            console.error("Gagal load ruangan:", err);
        });
}

/* ============================
   AUTOCOMPLETE OBAT
============================ */
function initLookupObat() {
    const input = document.getElementById("lookupObat");
    const hiddenId = document.getElementById("obatId");
    const box = document.getElementById("obatSuggestion");
    const ruanganSelect = document.getElementById("ruanganId");

    let timer = null;
    let items = [];
    let selectedIndex = -1;

    /* =========================
       INPUT TYPING
    ========================= */
    input.addEventListener("input", () => {
        const q = input.value.trim();
        hiddenId.value = "";
        selectedIndex = -1;

        if (timer) clearTimeout(timer);

        if (q.length < 2) {
            box.style.display = "none";
            return;
        }

        timer = setTimeout(() => {
            fetch(`/api/gudang_farmasi/mutasi_obat/obat/search?q=${encodeURIComponent(q)}`)
                .then(res => res.json())
                .then(data => {
                    box.innerHTML = "";
                    items = [];
                    selectedIndex = -1;

                    if (!data.length) {
                        box.innerHTML =
                            `<div class="suggestion-item empty">Tidak ditemukan</div>`;
                        box.style.display = "block";
                        return;
                    }

                    data.forEach((o, index) => {
                        const div = document.createElement("div");
                        div.className = "suggestion-item";
                        div.innerHTML = `<strong>${o.kode}</strong> - ${o.nama}`;

                        div.addEventListener("mouseenter", () => {
                            selectedIndex = index;
                            updateActive();
                        });

                        div.addEventListener("click", () => {
                            pilihObat(o);
                        });

                        box.appendChild(div);
                        items.push({ element: div, data: o });
                    });

                    box.style.display = "block";
                })
                .catch(err => console.error("Lookup obat error:", err));
        }, 300);
    });

    /* =========================
       KEYBOARD NAVIGATION (FIX TOTAL)
    ========================= */
    input.addEventListener("keydown", e => {
        if (!items.length || box.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            selectedIndex = (selectedIndex + 1) % items.length;
            updateActive();
            return;
        }

        if (e.key === "ArrowUp") {
            e.preventDefault();
            selectedIndex = (selectedIndex - 1 + items.length) % items.length;
            updateActive();
            return;
        }

        if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();   // ⛔ stop bubbling
            e.stopImmediatePropagation();

            if (selectedIndex >= 0) {
                pilihObat(items[selectedIndex].data);
            }

            // ❗ PENTING: JANGAN PINDAH FOKUS KE RUANGAN
            input.blur();
            setTimeout(() => input.focus(), 0);

            return false;
        }

        if (e.key === "Escape") {
            e.preventDefault();
            box.style.display = "none";
        }
    });

    /* =========================
       HELPER
    ========================= */
    function updateActive() {
        items.forEach((item, i) => {
            item.element.classList.toggle("active", i === selectedIndex);
        });

        if (items[selectedIndex]) {
            items[selectedIndex].element.scrollIntoView({
                block: "nearest"
            });
        }
    }

    function pilihObat(o) {
        input.value = `${o.kode} - ${o.nama}`;
        hiddenId.value = o.id;
        box.style.display = "none";
    }

    document.addEventListener("click", e => {
        if (!box.contains(e.target) && e.target !== input) {
            box.style.display = "none";
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    loadRuangan();
    initLookupObat();

    const btn = document.getElementById("btnTampilkan");
    if (btn) {
        btn.addEventListener("click", handleTampilkan);
    }
});
function fetchKartuStok(obatId, ruanganId, startDate, endDate) {
    const tbody = document.getElementById("listKartuStok");
    saldoBerjalan = 0;

    let url = `/api/laporan/persediaan/kartu-stok?obat_id=${obatId}&ruangan_id=${ruanganId}`;

    if (startDate && endDate) {
        url += `&start_date=${startDate}&end_date=${endDate}`;
    }

    tbody.innerHTML = `
        <tr>
            <td colspan="11" class="empty-state">Memuat data...</td>
        </tr>
    `;

    fetch(url)
        .then(res => res.json())
        .then(res => {
            tbody.innerHTML = "";

            if (!res.success || !Array.isArray(res.data) || res.data.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="11" class="empty-state">
                            Data kartu stok tidak ditemukan
                        </td>
                    </tr>
                `;
                return;
            }

            let no = 1;

            /* =========================
               🔹 SALDO AWAL (JIKA ADA PERIODE)
            ========================= */
            if (startDate && typeof res.saldo_awal !== "undefined") {
                saldoBerjalan = Number(res.saldo_awal || 0);

                const trSaldoAwal = document.createElement("tr");
                trSaldoAwal.className = "row-saldo-awal";

                trSaldoAwal.innerHTML = `
                    <td colspan="10" class="text-right"><strong>SALDO AWAL</strong></td>
                    <td class="text-center"><strong>${formatNumber(saldoBerjalan)}</strong></td>
                `;

                tbody.appendChild(trSaldoAwal);
            }

            /* =========================
               DATA TRANSAKSI
            ========================= */
            res.data.forEach(row => {
                saldoBerjalan += Number(row.qty_masuk || 0) - Number(row.qty_keluar || 0);

                const tr = document.createElement("tr");

                tr.innerHTML = `
                    <td class="text-center">${no++}</td>
                    <td class="text-center">${row.ruangan_nama || "-"}</td>
                    <td class="text-center">${row.kode_obat || "-"}</td>
                    <td class="text-left">${row.nama_obat || "-"}</td>

                    <td class="text-center">${formatTanggal(row.tanggal)}</td>
                    <td class="text-center">${row.nomor_batch || "-"}</td>
                    <td class="text-center">${formatTanggal(row.exp_date)}</td>

                    <td class="col-keterangan">${row.keterangan || "-"}</td>

                    <td class="text-center">${formatNumber(row.qty_masuk)}</td>
                    <td class="text-center">${formatNumber(row.qty_keluar)}</td>
                    <td class="text-center"><strong>${formatNumber(saldoBerjalan)}</strong></td>
                `;

                tbody.appendChild(tr);
            });

            /* =========================
               ROW TOTAL (TETAP SAMA)
            ========================= */
            const totalMasuk = Number(res.total?.total_masuk || 0);
            const totalKeluar = Number(res.total?.total_keluar || 0);
            const sisaStok = saldoBerjalan;

            const trTotal = document.createElement("tr");
            trTotal.className = "row-total";

            trTotal.innerHTML = `
                <td colspan="8" class="text-right"><strong>TOTAL</strong></td>
                <td class="text-center"><strong>${formatNumber(totalMasuk)}</strong></td>
                <td class="text-center"><strong>${formatNumber(totalKeluar)}</strong></td>
                <td class="text-center"><strong>${formatNumber(sisaStok)}</strong></td>
            `;

            tbody.appendChild(trTotal);
        })
        .catch(err => {
            console.error("❌ fetchKartuStok error:", err);
            tbody.innerHTML = `
                <tr>
                    <td colspan="11" class="empty-state">
                        Terjadi kesalahan saat memuat data
                    </td>
                </tr>
            `;
        });
}




function formatTanggal(dt) {
    if (!dt) return "-";

    const d = new Date(dt);

    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();

    return `${day}-${month}-${year}`;
}


function formatNumber(val) {
    if (!val) return "0";
    return Number(val).toLocaleString("id-ID");
}

function handleTampilkan() {
    const obatId = document.getElementById("obatId").value;
    const ruanganId = document.getElementById("ruanganId").value;
    const startDate = document.getElementById("filterStartDate").value;
    const endDate = document.getElementById("filterEndDate").value;

    if (!obatId) {
        alert("Silakan pilih obat terlebih dahulu");
        return;
    }

    if (!ruanganId) {
        alert("Silakan pilih ruangan terlebih dahulu");
        return;
    }

    fetchKartuStok(obatId, ruanganId, startDate, endDate);
}
