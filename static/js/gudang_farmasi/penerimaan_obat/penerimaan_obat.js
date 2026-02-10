let activeIndex = -1;


/* =======================================================
   AUTOCOMPLETE SUPPLIER
======================================================= */
document.addEventListener("DOMContentLoaded", () => {
    const suppInput  = document.getElementById("supplier_input");
    const suppHidden = document.getElementById("supplier_id");
    const suppBox    = document.getElementById("supplier_suggestions");

    if (!suppInput) return;

    let debounce;

    suppInput.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(fetchSupplier, 200);
    });

    async function fetchSupplier() {
        const q = suppInput.value.trim();
        if (!q) return (suppBox.style.display = "none");

        const res = await fetch(`/api/gudang_farmasi/penerimaan_obat/supplier/search?q=${encodeURIComponent(q)}`);
        const list = await res.json();

        suppBox.innerHTML = "";
        if (!list.length) return;

        list.forEach(item => {
            const el = document.createElement("div");
            el.textContent = item.text;
            el.onclick = () => {
                suppInput.value  = item.text;
                suppHidden.value = item.id;
                suppBox.style.display = "none";
            };
            suppBox.appendChild(el);
        });

        positionDropdown(suppInput, suppBox);
        suppBox.style.display = "block";
    }

    document.addEventListener("click", e => {
        if (!suppBox.contains(e.target) && e.target !== suppInput) {
            suppBox.style.display = "none";
        }
    });
});

/* Position helper for dropdown */
function positionDropdown(input, dropdown) {
    const rect = input.getBoundingClientRect();
    dropdown.style.position = "fixed";
    dropdown.style.minWidth = rect.width + "px";
    dropdown.style.left = rect.left + "px";
    dropdown.style.top = rect.bottom + "px";
}


/* =======================================================
   TAMBAH ROW DETAIL OBAT
======================================================= */
let rowCount = 0;

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("btnAddObat").addEventListener("click", addRow);
    addRow(); // buat row pertama otomatis
});

function addRow() {
    rowCount++;
    const tbody = document.getElementById("detailBody");

    const row = `
<tr data-row="${rowCount}">
    <td>${rowCount}</td>

    <td>
        <input type="text" class="kode-obat" readonly>
    </td>

    <td class="cell-obat">
    <input type="text" class="nama-obat" placeholder="Cari Obat">
    <div class="obat-error">Harap pilih obat dari auto lookup</div>
    <div class="suggest-obat"></div>
</td>




    <td>
        <input type="text" class="batch">
    </td>

    <td>
        <input type="date" class="tgl-exp">
    </td>

    <td>
        <input type="text" class="sat-besar" readonly>
    </td>

    <td>
        <input type="text" class="sat-kecil" readonly>
    </td>

    <td>
        <input type="number"
               class="qty-masuk jml"
               value="1"
               min="1"
               disabled>
    </td>

    <td>
        <input type="text" class="harga uang" data-raw="">
    </td>

    <td>
        <input type="text" class="diskon-persen" value="0">
    </td>

    <td>
        <input type="text"
               class="diskon-rp uang readonly"
               data-raw=""
               disabled>
    </td>

    <td>
        <input type="text" class="ppn-persen" value="11">
    </td>

    <td>
        <input type="text"
               class="ppn-rp uang readonly"
               data-raw=""
               disabled>
    </td>

    <td>
        <input type="text" class="pph-persen" value="0">
    </td>

    <td>
        <input type="text"
               class="pph-rp uang readonly"
               data-raw=""
               disabled>
    </td>

    <td>
        <input type="text" class="hpp uang" data-raw="" readonly>
    </td>

    <td>
        <input type="text" class="sub-total uang" data-raw="" readonly>
    </td>
</tr>`;
    
    tbody.insertAdjacentHTML("beforeend", row);
}


/* =======================================================
   FORMAT UANG
======================================================= */
function toRawNumber(v) {
    return parseFloat(v.replace(/\./g, "").replace(",", ".")) || 0;
}

function formatRupiah(v) {
    return parseFloat(v).toLocaleString("id-ID", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

document.addEventListener("input", e => {
    if (!e.target.classList.contains("uang")) return;
    e.target.dataset.raw = toRawNumber(e.target.value);
});

document.addEventListener("blur", e => {
    if (!e.target.classList.contains("uang")) return;
    e.target.value = formatRupiah(e.target.dataset.raw);
}, true);


/* =======================================================
   HITUNG OTOMATIS PER ROW
======================================================= */
function hitungRow(row) {
    const harga = parseFloat(row.querySelector(".harga")?.dataset.raw) || 0;
    const qty = parseFloat(row.querySelector(".jml")?.value) || 1;

    const dPct  = parseFloat(row.querySelector(".diskon-persen")?.value) || 0;
    const ppnPct = parseFloat(row.querySelector(".ppn-persen")?.value) || 0;
    const pphPct = parseFloat(row.querySelector(".pph-persen")?.value) || 0;

    const diskonPer = harga * dPct / 100;
    const hargaAfterDiskon = harga - diskonPer;

    const ppn = hargaAfterDiskon * ppnPct / 100;
    const pph = hargaAfterDiskon * pphPct / 100;

    const hppPerUnit = hargaAfterDiskon + ppn + pph;

    const diskonTotal = diskonPer * qty;
    const ppnTotal = ppn * qty;
    const pphTotal = pph * qty;
    const hppTotal = hppPerUnit * qty;
    const subtotal = hppTotal;

    updateField(row.querySelector(".diskon-rp"), diskonTotal);
    updateField(row.querySelector(".ppn-rp"), ppnTotal);
    updateField(row.querySelector(".pph-rp"), pphTotal);
    updateField(row.querySelector(".hpp"), hppTotal);
    updateField(row.querySelector(".sub-total"), subtotal);
    hitungTotal();
}

function updateField(el, val) {
    if (!el) return;
    el.dataset.raw = val;
    el.value = formatRupiah(val);
}


document.addEventListener("input", e => {
    const klas = ["harga", "jml", "diskon-persen", "ppn-persen", "pph-persen"];
    if (!klas.some(k => e.target.classList.contains(k))) return;
    hitungRow(e.target.closest("tr"));
});

/* =======================================================
   AUTOCOMPLETE OBAT (WAJIB PILIH DARI LIST)
======================================================= */
document.addEventListener("input", async e => {
    if (!e.target.classList.contains("nama-obat")) return;

    const input    = e.target;
    const q        = input.value.trim();
    const row      = input.closest("tr");
    const box      = row.querySelector(".suggest-obat");
    const qtyInput = row.querySelector(".jml");
    const hInput   = row.querySelector(".harga");
    const error    = row.querySelector(".obat-error");

    /* ===== RESET STATUS SETIAP KETIK ===== */
    delete row.dataset.obatId;
    input.classList.remove("is-valid");
    input.classList.add("is-invalid");
    error.style.display = "none";

    if (qtyInput) {
        qtyInput.disabled = true;
        qtyInput.value = 1;
    }

    if (hInput) {
        hInput.dataset.raw = 0;
        hInput.value = "";
    }

    hitungRow(row);

    if (q.length < 2) {
        box.style.display = "none";
        return;
    }

    /* ===== FETCH AUTOCOMPLETE ===== */
    const res = await fetch(
        `/api/gudang_farmasi/penerimaan_obat/obat/search?q=${encodeURIComponent(q)}`
    );
    const list = await res.json();

    box.innerHTML = "";
    if (!list.length) {
        box.style.display = "none";
        return;
    }

    /* ===== RENDER LIST ===== */
    list.forEach(o => {
        const el = document.createElement("div");
        el.classList.add("item-suggest");
        el.textContent = `${o.kode} - ${o.nama}`;

        el.onclick = () => {

            /* ❌ CEK DUPLIKAT OBAT */
            if (isObatSudahAda(o.id, row)) {
                Swal.fire({
                    icon: "warning",
                    title: "Obat sudah ada",
                    text: "Obat ini sudah dimasukkan ke dalam form"
                });

                input.classList.add("is-invalid");
                input.focus();
                return;
            }

            /* ✅ SET DATA OBAT */
            row.querySelector(".kode-obat").value = o.kode;
            input.value = o.nama;
            row.querySelector(".sat-besar").value = o.satuan_besar_nama;
            row.querySelector(".sat-kecil").value = o.satuan_kecil_nama;

            row.dataset.obatId = o.id;

            /* ✅ STATUS VALID */
            input.classList.remove("is-invalid");
            input.classList.add("is-valid");
            error.style.display = "none";

            const batchInput = row.querySelector(".batch");
            if (qtyInput) {
                qtyInput.disabled = false;
            }
            setTimeout(() => {
                batchInput?.focus();
            }, 50);


            if (hInput) {
                hInput.dataset.raw = o.harga || 0;
                hInput.value = formatRupiah(o.harga || 0);
            }

            box.style.display = "none";
            hitungRow(row);
        };

        box.appendChild(el);
    });

    positionDropdown(input, box);
    box.style.display = "block";
});


document.addEventListener("blur", e => {
    if (!e.target.classList.contains("nama-obat")) return;

    const input = e.target;
    const row = input.closest("tr");
    const error = row.querySelector(".obat-error");

    if (!row.dataset.obatId && input.value.trim() !== "") {
        error.style.display = "block";
    }
}, true);

document.addEventListener("focus", e => {
    if (!e.target.classList.contains("nama-obat")) return;

    const row = e.target.closest("tr");
    const error = row.querySelector(".obat-error");
    error.style.display = "none";
}, true);

document.addEventListener("click", e => {
    document.querySelectorAll(".suggest-obat").forEach(box => {
        if (!box.contains(e.target) && !e.target.classList.contains("nama-obat")) {
            box.style.display = "none";
        }
    });
});

/* =======================================================
   KEYBOARD NAVIGATION AUTOCOMPLETE OBAT
======================================================= */
document.addEventListener("keydown", e => {
    const input = e.target;
    if (!input.classList.contains("nama-obat")) return;

    const row = input.closest("tr");
    const box = row.querySelector(".suggest-obat");
    const items = box.querySelectorAll(".item-suggest");

    if (!items.length || box.style.display !== "block") return;

    if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIndex = (activeIndex + 1) % items.length;
    }

    if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIndex = (activeIndex - 1 + items.length) % items.length;
    }

    if (e.key === "Enter") {
        e.preventDefault();
        if (activeIndex >= 0) {
            items[activeIndex].click(); // 🔥 reuse onclick kamu
        }
        return;
    }

    items.forEach((el, i) => {
        el.classList.toggle("active", i === activeIndex);
    });
});



document.addEventListener("DOMContentLoaded", () => {
    const btnSimpan = document.getElementById("btnSimpan");
    if (!btnSimpan) return;

    btnSimpan.addEventListener("click", async () => {

        btnSimpan.disabled = true;
        const oldText = btnSimpan.textContent;
        btnSimpan.textContent = "Menyimpan...";

        try {
            const supplier_id   = document.getElementById("supplier_id").value;
            const tanggal_masuk = document.getElementById("tanggal_masuk").value;
            const nomorFakturInput = document.getElementById("nomor_faktur");
            const nomor_faktur = nomorFakturInput.value.trim();

            /* ===============================
               VALIDASI HEADER (WAJIB)
            =============================== */
            if (!supplier_id || !tanggal_masuk) {
                Swal.fire({
                    icon: "warning",
                    title: "Data belum lengkap",
                    text: "Supplier & Tanggal Terima wajib diisi"
                });
                return;
            }

            if (!nomor_faktur) {
                nomorFakturInput.classList.add("is-invalid");

                Swal.fire({
                    icon: "warning",
                    title: "Data belum lengkap",
                    text: "Nomor Faktur wajib diisi"
                });

                nomorFakturInput.focus();
                return;
            } else {
                nomorFakturInput.classList.remove("is-invalid");
            }

            /* ===============================
               VALIDASI DETAIL
            =============================== */
            const detail = [];
            const rows = document.querySelectorAll("#detailBody tr");

            for (const row of rows) {
                const namaInput = row.querySelector(".nama-obat");
                const nama = namaInput?.value.trim();

                if (!nama) continue;

                // ❌ wajib pilih dari autocomplete
                if (!row.dataset.obatId || namaInput.classList.contains("is-invalid")) {
                    Swal.fire({
                        icon: "error",
                        title: "Obat tidak valid",
                        text: "Harap pilih Nama Obat dari daftar autocomplete"
                    });
                    namaInput.focus();
                    return;
                }

                const batch_no = row.querySelector(".batch").value.trim();
                const exp_date = row.querySelector(".tgl-exp").value;
                const qty      = parseFloat(row.querySelector(".jml").value) || 0;

                if (!batch_no || !exp_date) {
                    Swal.fire({
                        icon: "warning",
                        title: "Data belum lengkap",
                        text: "No Batch & Tgl Kadaluarsa wajib diisi"
                    });
                    return;
                }

                if (qty <= 0) {
                    Swal.fire({
                        icon: "warning",
                        title: "Qty tidak valid",
                        text: "Qty Masuk harus lebih dari 0"
                    });
                    return;
                }

                detail.push({
                    obat_id   : row.dataset.obatId,
                    batch_no,
                    exp_date,
                    qty,
                    harga     : parseFloat(row.querySelector(".harga")?.dataset?.raw || 0),
                    diskon_rp : parseFloat(row.querySelector(".diskon-rp")?.dataset?.raw || 0),
                    ppn_rp    : parseFloat(row.querySelector(".ppn-rp")?.dataset?.raw || 0),
                    pph_rp    : parseFloat(row.querySelector(".pph-rp")?.dataset?.raw || 0),
                    subtotal  : parseFloat(row.querySelector(".sub-total")?.dataset?.raw || 0)
                });
            }

            if (detail.length === 0) {
                Swal.fire({
                    icon: "warning",
                    title: "Detail kosong",
                    text: "Tambah minimal 1 obat"
                });
                return;
            }

            /* ===============================
               PAYLOAD & SAVE
            =============================== */
            const payload = {
                supplier_id,
                nomor_faktur,
                keterangan   : document.getElementById("keterangan").value,
                tanggal_masuk,
                detail
            };

            Swal.fire({
                title: "Menyimpan data",
                text: "Mohon tunggu...",
                allowOutsideClick: false,
                allowEscapeKey: false,
                didOpen: () => Swal.showLoading()
            });

            const res = await fetch("/api/gudang_farmasi/penerimaan_obat/save", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!res.ok) throw new Error("Server error");

            const result = await res.json();

            if (result.status === "success") {
                Swal.fire({
                    icon: "success",
                    title: "Berhasil disimpan",
                    html: `
                        <div style="text-align:left">
                            <b>Nomor Penerimaan:</b><br>
                            ${result.nomor_penerimaan}
                        </div>
                    `,
                    confirmButtonText: "OK"
                }).then(() => location.reload());
            } else {
                Swal.fire({
                    icon: "error",
                    title: "Gagal menyimpan",
                    text: result.message || "Terjadi kesalahan"
                });
            }

        } catch (err) {
            console.error(err);
            Swal.fire({
                icon: "error",
                title: "Error",
                text: "Terjadi kesalahan server"
            });
        } finally {
            btnSimpan.disabled = false;
            btnSimpan.textContent = oldText;
        }
    });
});




/* =======================================================
   OPEN MODAL PENERIMAAN (WAJIB ADA)
======================================================= */
document.addEventListener("DOMContentLoaded", () => {
    const btnOpen = document.getElementById("btnOpenModal");
    const modal   = document.getElementById("modalPenerimaan");

    if (!btnOpen || !modal) {
        console.warn("❌ btnOpenModal / modalPenerimaan tidak ditemukan");
        return;
    }

    btnOpen.addEventListener("click", () => {
        console.log("✅ Tombol Tambah diklik");
        modal.style.display = "flex";
    });
});


/* =======================================================
   LOAD LIST PENERIMAAN OBAT
======================================================= */
/*document.addEventListener("DOMContentLoaded", loadListPenerimaan);
/* =======================================================
   LOAD LIST PENERIMAAN + FILTER
======================================================= */
async function loadListPenerimaan() {
    const tbody = document.getElementById("listPenerimaan");
    if (!tbody) return;

    const start = document.getElementById("filterStart")?.value;
    const end   = document.getElementById("filterEnd")?.value;
    const q     = document.getElementById("filterSearch")?.value;

    const params = new URLSearchParams();
    if (start) params.append("start", start);
    if (end)   params.append("end", end);
    if (q)     params.append("q", q);

    tbody.innerHTML = `
        <tr>
            <td colspan="13" style="text-align:center;">Loading...</td>
        </tr>
    `;

    try {
        const res = await fetch(
            "/api/gudang_farmasi/penerimaan_obat?" + params.toString()
        );
        const json = await res.json();

        if (json.status !== "success") {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align:center;color:red;">
                        Gagal memuat data
                    </td>
                </tr>
            `;
            return;
        }

        if (json.data.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="13" style="text-align:center;">
                        Data tidak ditemukan
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = "";
        let no = 1;

        json.data.forEach(row => {
            tbody.insertAdjacentHTML("beforeend", `
                <tr>
                <td>${no++}</td>
                <td>${row.nomor_penerimaan}</td>
                <td>${row.tanggal_terima}</td>
                <td>${row.supplier}</td>
                <td>${row.nomor_faktur}</td>
                <td style="text-align:right;">
                ${formatRupiah(row.total_harga)}
                </td>
                <td style="text-align:right;">
                ${formatRupiah(row.total_diskon)}
                </td>
                <td style="text-align:right;">
                ${formatRupiah(row.total_ppn)}
                </td>
                <td style="text-align:right;">
                ${formatRupiah(row.total_pph)}
                </td>
                <td style="text-align:right;">
                ${formatRupiah(row.total_hpp)}
                </td>
                <td style="text-align:right;">
                ${formatRupiah(row.total_nilai)}
                </td>
                <td>${row.user}</td>
                <td style="text-align:center;">
                <button class="btn btn-sm btn-info"
                onclick="lihatDetail(${row.penerimaan_id})">
                Detail
                </button>
                </td>
                </tr>
                `);
            });


    } catch (err) {
        console.error(err);
        tbody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align:center;color:red;">
                    Error server
                </td>
            </tr>
        `;
    }
}


/* =======================================================
   FORMAT RUPIAH (PAKAI YANG SAMA)
======================================================= */
function formatRupiah(val) {
    return Number(val || 0).toLocaleString("id-ID", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

/* =======================================================
   ACTION DETAIL (placeholder)
======================================================= */
function lihatDetail(id) {
    Swal.fire({
        icon: "info",
        title: "Detail Penerimaan",
        text: "ID: " + id
    });
}

/* =======================================================
   DEFAULT FILTER TANGGAL = HARI INI
======================================================= */
/* =======================================================
   EVENT FILTER
======================================================= */
document.addEventListener("DOMContentLoaded", () => {
    const start  = document.getElementById("filterStart");
    const end    = document.getElementById("filterEnd");
    const search = document.getElementById("filterSearch");

    let debounce;

    function reload() {
        clearTimeout(debounce);
        debounce = setTimeout(loadListPenerimaan, 300);
    }

    if (start)  start.addEventListener("change", reload);
    if (end)    end.addEventListener("change", reload);
    if (search) search.addEventListener("input", reload);

    // ❌ JANGAN load di sini
    // loadListPenerimaan();
});


/* =======================================================
   DEFAULT FILTER TANGGAL = HARI INI
======================================================= */
function todayLocal() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}
document.addEventListener("DOMContentLoaded", () => {
    const start = document.getElementById("filterStart");
    const end   = document.getElementById("filterEnd");

    if (!start || !end) return;

    const today = todayLocal();

    if (!start.value) start.value = today;
    if (!end.value)   end.value   = today;

    loadListPenerimaan();
});

function isObatSudahAda(obatId, currentRow) {
    const rows = document.querySelectorAll("#detailBody tr");

    for (const row of rows) {
        if (row === currentRow) continue;
        if (row.dataset.obatId === String(obatId)) {
            return true;
        }
    }
    return false;
}

/* =======================================================
   FLOW ENTER DETAIL OBAT
======================================================= */
/* =======================================================
   FLOW ENTER DETAIL OBAT (REVISI)
======================================================= */
document.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;

    const el = e.target;
    const row = el.closest("tr");
    if (!row) return;

    const batch = row.querySelector(".batch");
    const exp   = row.querySelector(".tgl-exp");
    const qty   = row.querySelector(".jml");
    const harga = row.querySelector(".harga");
    const diskon = row.querySelector(".diskon-persen");
    const pph   = row.querySelector(".pph-persen");

    // === FLOW ENTER ===
    if (el === batch) {
        e.preventDefault();
        exp?.focus();
        return;
    }

    if (el === exp) {
        e.preventDefault();
        qty?.focus();
        qty?.select();
        return;
    }

    if (el === qty) {
        e.preventDefault();
        harga?.focus();
        harga?.select();
        return;
    }

    if (el === harga) {
        e.preventDefault();
        diskon?.focus();
        diskon?.select();
        return;
    }

    if (el === diskon) {
        e.preventDefault();
        pph?.focus();
        pph?.select();
        return;
    }

    if (el === pph) {
        e.preventDefault();

        addRow();

        const rows = document.querySelectorAll("#detailBody tr");
        const lastRow = rows[rows.length - 1];
        const namaObat = lastRow.querySelector(".nama-obat");

        setTimeout(() => {
            namaObat?.focus();
        }, 50);
    }
});

function hitungTotal() {
    let totHarga   = 0;
    let totDiskon  = 0;
    let totPPN     = 0;
    let totPPh     = 0;
    let totHPP     = 0;
    let totSub     = 0;

    document.querySelectorAll("#detailBody tr").forEach(row => {
        totHarga  += parseFloat(row.querySelector(".harga")?.dataset.raw || 0);
        totDiskon += parseFloat(row.querySelector(".diskon-rp")?.dataset.raw || 0);
        totPPN    += parseFloat(row.querySelector(".ppn-rp")?.dataset.raw || 0);
        totPPh    += parseFloat(row.querySelector(".pph-rp")?.dataset.raw || 0);
        totHPP    += parseFloat(row.querySelector(".hpp")?.dataset.raw || 0);
        totSub    += parseFloat(row.querySelector(".sub-total")?.dataset.raw || 0);
    });

    setTotal("#tot_harga", totHarga);
    setTotal("#tot_diskon_rp", totDiskon);
    setTotal("#tot_ppn_rp", totPPN);
    setTotal("#tot_pph_rp", totPPh);
    setTotal("#tot_hpp", totHPP);
    setTotal("#tot_subtotal", totSub);
}

function setTotal(selector, value) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.dataset.raw = value;
    el.value = formatRupiah(value);
}
