function isObatSudahAda(obatId, currentRow) {
    return [...document.querySelectorAll("#mutasiBody tr")]
        .some(tr => tr !== currentRow && tr.dataset.obatId == obatId);
}

function showWarning(msg) {
    Swal.fire({
        icon: 'warning',
        title: 'Perhatian',
        text: msg,
        confirmButtonText: 'OK'
    });
}

function showSuccess(msg) {
    Swal.fire({
        icon: 'success',
        title: 'Berhasil',
        text: msg,
        confirmButtonText: 'OK'
    });
}

function showError(msg) {
    Swal.fire({
        icon: 'error',
        title: 'Gagal',
        text: msg,
        confirmButtonText: 'OK'
    });
}

/* =======================================================
   Posisi Dropdown Autocomplete
======================================================= */
function positionDropdown(input, dropdown) {
    const rect = input.getBoundingClientRect();
    dropdown.style.position = "fixed";
    dropdown.style.minWidth = rect.width + "px";
    dropdown.style.left = rect.left + "px";
    dropdown.style.top = rect.bottom + "px";
}

/* =======================================================
   Load Ruangan Tujuan
======================================================= */
function loadRuangan() {
    fetch('/api/gudang_farmasi/mutasi_obat/ruangan')
        .then(res => res.json())
        .then(rows => {
            const el = document.getElementById('ruangan_id');
            el.innerHTML = `<option value="">Pilih Ruangan</option>`;
            rows.forEach(r => {
                el.innerHTML += `<option value="${r.id}">${r.text}</option>`;
            });
        })
        .catch(err => console.error("Load Ruangan:", err));
}

/* =======================================================
   Tambah Baris Detail
======================================================= */
let rowCount = 0;
function addRow() {
    rowCount++;
    const tbody = document.getElementById("mutasiBody");

    const tr = `
<tr data-row="${rowCount}">
    <td>${rowCount}</td>
    <td><input type="text" class="kode-obat" readonly></td>
    <td>
        <input type="text" class="nama-obat" placeholder="Cari Obat">
        <div class="suggest-obat"></div>
    </td>
    <td><input type="number" class="qty-tersedia" readonly></td>
    <td><input type="number" class="qty-keluar" min="1" value="0"></td>
    <td><button type="button" class="btn-hapus-row">🗑</button></td>
</tr>`;
    tbody.insertAdjacentHTML("beforeend", tr);
}

/* =======================================================
   Autocomplete Obat — Ambil Stok Gudang
======================================================= */
document.addEventListener("input", async e => {
    if (!e.target.classList.contains("nama-obat")) return;

    const input = e.target;
    const row = input.closest("tr");
    const box = row.querySelector(".suggest-obat");
    const query = input.value.trim();

    if (query.length < 2) {
        box.style.display = "none";
        return;
    }

    const res = await fetch(
        `/api/gudang_farmasi/mutasi_obat/obat/search?q=${encodeURIComponent(query)}`
    );
    const data = await res.json();

    box.innerHTML = "";
    activeIndex = -1;

    if (!data.length) {
        box.style.display = "none";
        return;
    }

    data.forEach(o => {
        const div = document.createElement("div");
        div.className = "item-suggest";
        div.innerHTML = `
            <strong>${o.nama}</strong><br>
            <small>${o.kode} • Stok: ${o.stok}</small>
        `;

        div.onclick = () => {

            // 🚫 VALIDASI OBAT DUPLIKAT (TAMBAHAN SAJA)
            if (isObatSudahAda(o.id, row)) {
                showWarning("Obat sudah ditambahkan di baris lain!");
                box.style.display = "none";
                input.focus();
                return;
            }

            // === KODE LAMA (TIDAK DIUBAH) ===
            row.dataset.obatId = o.id;
            row.querySelector(".kode-obat").value = o.kode;
            row.querySelector(".qty-tersedia").value = o.stok;
            input.value = o.nama;

            box.style.display = "none";
            const qty = row.querySelector(".qty-keluar");
            qty.focus();
            qty.select();
        };

        box.appendChild(div);
    });

    positionDropdown(input, box);
    box.style.display = "block";
});


/* Klik luar dropdown -> hide */
document.addEventListener("click", e => {
    document.querySelectorAll(".suggest-obat").forEach(b => {
        if (!b.contains(e.target) && !e.target.classList.contains("nama-obat")) {
            b.style.display = "none";
        }
    });
});

/* =======================================================
   Validasi Qty Keluar
======================================================= */
document.addEventListener("input", e => {
    if (!e.target.classList.contains("qty-keluar")) return;

    const row = e.target.closest("tr");
    const max = parseInt(row.querySelector(".qty-tersedia").value) || 0;
    let qty = parseInt(e.target.value) || 0;

    if (qty > max) {
        showWarning("Qty keluar tidak boleh melebihi stok tersedia!");
        qty = max;
    }
    if (qty < 1) qty = 1;

    e.target.value = qty;
});

/* =======================================================
   Hapus Baris
======================================================= */
document.addEventListener("click", e => {
    if (e.target.classList.contains("btn-hapus-row")) {
        e.target.closest("tr").remove();
    }
});

/* =======================================================
   SIMPAN KE API (FIFO Proses di Backend)
======================================================= */
async function simpanMutasi() {
    const ruangan_id = document.getElementById("ruangan_id").value;
    const tanggal_mutasi = document.getElementById("tanggal_mutasi").value;
    const keterangan = document.getElementById("keterangan").value;

    if (!ruangan_id) {
    showWarning("Pilih ruangan tujuan dulu!");
    return;
    }
                    
    if (!tanggal_mutasi) {
    showWarning("Pilih tanggal mutasi!");
    return;
    }


    const detail = [];
    document.querySelectorAll("#mutasiBody tr").forEach(row => {
        const obat_id = row.dataset.obatId;
        const qty = parseInt(row.querySelector(".qty-keluar").value) || 0;

        if (obat_id && qty > 0) {
            detail.push({
                obat_id: parseInt(obat_id),
                qty_keluar: qty
            });
        }
    });

    if (!detail.length) {
    showWarning("Tidak ada obat yang dimutasi!");
    return;
    }

    const payload = {
        ruangan_id,
        tanggal_mutasi,
        keterangan,
        detail
    };

    console.log("📤 Payload:", payload);

    const res = await fetch('/api/gudang_farmasi/mutasi_obat/save', {
        method: "POST",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    const result = await res.json();
    console.log("📥 Response:", result);

   if (result.status === "success") {
    showSuccess("Mutasi berhasil disimpan!");
    setTimeout(() => location.reload(), 1200);
    } else {
    showError(result.message || "Gagal menyimpan data");
    }

}

/* =======================================================
   INIT
======================================================= */


function openModal() {
    const modal = document.getElementById("modalMutasi");
    modal.classList.add("show");

    document.getElementById("formMutasi").reset();

    const tbody = document.getElementById("mutasiBody");
    tbody.innerHTML = "";
    rowCount = 0;

    addRow();
}

function closeModal() {
    document.getElementById("modalMutasi")
        .classList.remove("show");
}


document.addEventListener("DOMContentLoaded", () => {
    const btnOpen = document.getElementById("btnOpenModal");
    if (btnOpen) {
        btnOpen.addEventListener("click", openModal);
    }
});

document.addEventListener("DOMContentLoaded", () => {

    // tombol X
    const btnClose = document.getElementById("btnCloseModal");
    if (btnClose) {
        btnClose.addEventListener("click", closeModal);
    }

    // tombol Batal
    const btnBatal = document.getElementById("btnBatal");
    if (btnBatal) {
        btnBatal.addEventListener("click", closeModal);
    }

});

document.addEventListener("click", e => {
    const modal = document.getElementById("modalMutasi");
    if (e.target === modal) {
        closeModal();
    }
});
/* =======================================================
   KEYBOARD AUTOCOMPLETE (↑ ↓ ENTER ESC)
======================================================= */
document.addEventListener("keydown", e => {
    const input = document.activeElement;

    // hanya aktif di input nama obat
    if (!input || !input.classList.contains("nama-obat")) return;

    const row = input.closest("tr");
    if (!row) return;

    const box = row.querySelector(".suggest-obat");
    if (!box || box.style.display === "none") return;

    const items = box.querySelectorAll(".item-suggest");
    if (!items.length) return;

    // ↓ ARROW DOWN
    if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIndex = (activeIndex + 1) % items.length;
    }

    // ↑ ARROW UP
    else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIndex = (activeIndex - 1 + items.length) % items.length;
    }

    // ENTER → pilih item
    else if (e.key === "Enter") {
        e.preventDefault();
        if (activeIndex >= 0 && items[activeIndex]) {
            items[activeIndex].click();
        }
        return;
    }

    // ESC → tutup dropdown
    else if (e.key === "Escape") {
        box.style.display = "none";
        activeIndex = -1;
        return;
    } else {
        return;
    }

    // reset semua active
    items.forEach(item => item.classList.remove("active"));

    // set active baru
    const activeItem = items[activeIndex];
    if (!activeItem) return;

    activeItem.classList.add("active");

    // auto scroll supaya item aktif terlihat
    activeItem.scrollIntoView({
        block: "nearest"
    });
});


/* =======================================================
   ENTER DI QTY KELUAR → TAMBAH BARIS & FOCUS NAMA OBAT
======================================================= */
document.addEventListener("keydown", e => {

    if (e.key !== "Enter") return;

    const input = e.target;
    if (!input.classList.contains("qty-keluar")) return;

    e.preventDefault();

    const row = input.closest("tr");
    if (!row) return;

    const qty = parseInt(input.value) || 0;
    if (qty < 1) {
        showWarning("Qty keluar harus lebih dari 0");
        return;
    }

    // tambah baris baru
    addRow();

    // fokus ke nama obat di baris terakhir
    const rows = document.querySelectorAll("#mutasiBody tr");
    const lastRow = rows[rows.length - 1];
    const namaObatInput = lastRow.querySelector(".nama-obat");

    if (namaObatInput) {
        namaObatInput.focus();
    }
});

/* =======================================================
   LOAD LIST MUTASI OBAT
======================================================= */
function loadListMutasi() {
    const start = document.getElementById("filterStart")?.value || "";
    const end   = document.getElementById("filterEnd")?.value || "";
    const search = document.getElementById("filterSearch")?.value || "";

    const params = new URLSearchParams({
        start,
        end,
        search
    });

    fetch(`/api/gudang_farmasi/mutasi_obat/list?${params.toString()}`)
        .then(res => res.json())
        .then(rows => {
            const tbody = document.getElementById("listMutasi");
            tbody.innerHTML = "";

            if (!rows.length) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="6" style="text-align:center;">
                            Data mutasi tidak ditemukan
                        </td>
                    </tr>
                `;
                return;
            }

            rows.forEach((r, i) => {
                tbody.innerHTML += `
                    <tr>
                        <td>${i + 1}</td>
                        <td>${r.tanggal}</td>
                        <td>${r.ruangan_asal}</td>
                        <td>${r.ruangan_tujuan}</td>
                        <td>${r.user}</td>
                        <td style="text-align:center;">
                            <button class="btn-secondary btn-sm"
                                    onclick="lihatDetailMutasi(${r.id})">
                                Detail
                            </button>
                        </td>
                    </tr>
                `;
            });
        })
        .catch(err => {
            console.error(err);
            showError("Gagal memuat data mutasi");
        });
}

function debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

function todayISO() {
    const d = new Date();
    return d.toISOString().split("T")[0];
}
document.addEventListener("DOMContentLoaded", () => {

    // ===== SET DEFAULT TANGGAL HARI INI =====
    const start = document.getElementById("filterStart");
    const end   = document.getElementById("filterEnd");

    if (start && end) {
        const today = todayISO();
        start.value = today;
        end.value = today;
    }

    // ===== LOAD AWAL =====
    loadRuangan();
    loadListMutasi();

    // ===== FILTER EVENTS =====
    start?.addEventListener("change", loadListMutasi);
    end?.addEventListener("change", loadListMutasi);

    const searchInput = document.getElementById("filterSearch");
    if (searchInput) {
        searchInput.addEventListener("input", debounce(loadListMutasi, 500));
    }

    // ===== BUTTON =====
    document.getElementById("btnTambahObat")
        ?.addEventListener("click", addRow);

    document.getElementById("btnSimpanMutasi")
        ?.addEventListener("click", simpanMutasi);

    document.getElementById("btnCloseModal")
        ?.addEventListener("click", closeModal);

    document.getElementById("btnBatal")
        ?.addEventListener("click", closeModal);
});
