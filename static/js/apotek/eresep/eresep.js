let sortNoAntrian = "asc";
window.PPN_GLOBAL = 11; // default, samakan dengan config_farmasi


function setTanggalPenjualanDefault() {
    const input = document.getElementById("tglPenjualan");
    if (!input) return;

    const now = new Date();

    // Ambil WIB langsung TANPA toISOString
    const wib = new Date(
        now.toLocaleString("en-US", { timeZone: "Asia/Jakarta" })
    );

    const yyyy = wib.getFullYear();
    const mm   = String(wib.getMonth() + 1).padStart(2, "0");
    const dd   = String(wib.getDate()).padStart(2, "0");
    const hh   = String(wib.getHours()).padStart(2, "0");
    const mi   = String(wib.getMinutes()).padStart(2, "0");

    input.value = `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function parsePercent(value) {
    if (!value) return 0;
    return Number(
        value.toString().replace(",", ".")
    ) || 0;
}


function formatRupiah(value) {
    return new Intl.NumberFormat("id-ID", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(Number(value || 0));
}



document.addEventListener("DOMContentLoaded", () => {

    // Set default tanggal (WIB)
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    document.getElementById("filterStart").value = today;
    document.getElementById("filterEnd").value = today;

    loadData();

    document.getElementById("filterStart").addEventListener("change", loadData);
    document.getElementById("filterEnd").addEventListener("change", loadData);
    document.getElementById("filterSearch").addEventListener("keyup", debounce(loadData, 600));
    document.getElementById("filterStatus").addEventListener("change", loadData);
});

// Debounce agar tidak spam API
function debounce(func, timeout = 500) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => func.apply(this, args), timeout);
    };
}
function loadData() {
    const start  = filterStart.value;
    const end    = filterEnd.value;
    const search = filterSearch.value;
    const status = filterStatus.value;

    const url = `/api/apotek/eresep/list?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&sort_antrian=${sortNoAntrian}`;

    const tbody = document.getElementById("tbodyEresep");
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;">Memuat data...</td></tr>`;

    fetch(url)
        .then(res => res.json())
        .then(res => {
            tbody.innerHTML = "";

            if (!res.data || res.data.length === 0) {
                tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;">Tidak ada data</td></tr>`;
                return;
            }

            let no = 1;

            res.data.forEach(item => {
                const tr = document.createElement("tr");

                const statusClass =
                    item.status === "ANTRIAN" ? "status-antrian" :
                    item.status === "PROSES"  ? "status-diproses" :
                    item.status === "SELESAI" ? "status-selesai" :
                    "status-batal";

                // ===============================
                // 🔐 AKSI (ICON)
                // ===============================
                let aksiHtml = "";

                if (CAN_ADD || CAN_EDIT || CAN_DELETE) {
                    aksiHtml += `
                        <img src="${ICON_DETAIL}" class="action-icon"
                             title="Detail Resep"
                             onclick="detailResep(${item.eresep_id})">
                    `;
                }

                if (CAN_EDIT && item.status === "ANTRIAN") {
                    aksiHtml += `
                        <img src="${ICON_PROSES}" class="action-icon"
                        title="Proses Resep"
                        onclick='openPenjualan(
                            ${JSON.stringify(item.no_rm)},
                            ${JSON.stringify(item.nama_pasien)},
                            ${JSON.stringify(item.dokter)},
                            ${JSON.stringify(item.tanggal)},
                            ${JSON.stringify(item.nomoreresep)},
                            ${JSON.stringify(item.no_kunjungan)},
                            ${JSON.stringify(item.eresep_id)},
                            ${JSON.stringify(item.ruangan)},
                            ${JSON.stringify(item.ruangan_tujuan_id)},
                            ${JSON.stringify(item.pasien_id)},
                            ${JSON.stringify(item.dokter_id)}
                        )'>
                    `;
                }



                if (CAN_DELETE && item.status !== "SELESAI") {
                    aksiHtml += `
                        <img src="${ICON_BATAL}" class="action-icon"
                             title="Batal Resep"
                             onclick="batalResep(${item.eresep_id})">
                    `;
                }

                if (!aksiHtml) aksiHtml = "-";

                tr.innerHTML = `
                    <td>${no++}</td>
                    <td>${item.tanggal}</td>
                    <td>${item.ruangan}</td>
                    <td>${item.ruangantujuan}</td>
                    <td>${item.no_kunjungan}</td>
                    <td>${item.nomoreresep}</td>
                    <td>${item.no_rm}</td>
                    <td>${item.nama_pasien}</td>
                    <td>${item.dokter}</td>
                    <td>${item.no_antrian}</td>
                    <td>${item.status}</td>
                    <td class="aksi-cell">${aksiHtml}</td>
                `;

                tbody.appendChild(tr);
            });
        })
        .catch(err => {
            console.error(err);
            tbody.innerHTML = `<tr><td colspan="11" style="text-align:center;color:red;">Gagal memuat data</td></tr>`;
        });
}



function detailResep(id) {
    Swal.fire({
        title: "Detail E-Resep",
        text: "Detail resep ID: " + id,
        icon: "info"
    });
}


// ===============================
// POPUP PENJUALAN RESEP
// ===============================
function openPenjualan(
    noRm,
    nama,
    dokter,
    tanggalResep,
    nomoreresep,
    no_kunjungan,
    eresep_id,
    ruangan,
    ruangan_tujuan_id,
    pasien_id,
    dokter_id
) {
    const popup = document.getElementById("popupPenjualan");
    if (!popup) return;

    // =================================================
    // 🔥 RESET TOTAL STATE SEBELUM LOAD DATA BARU
    // =================================================
    window.ERESEP_ID = null;
    window.PASIEN_ID = null;
    window.DOKTER_ID = null;
    window.RACIKAN_CACHE = [];

    const tbody = document.getElementById("tbodyPenjualan");
    if (tbody) {
        tbody.innerHTML = ""; // 🔥 BENAR-BENAR KOSONG
    }

    // =================================================
    // SIMPAN GLOBAL ID (WAJIB UNTUK SIMPAN)
    // =================================================
    window.ERESEP_ID = eresep_id;
    window.PASIEN_ID = pasien_id;
    window.DOKTER_ID = dokter_id;

    // =================================================
    // SET RUANGAN TUJUAN (WAJIB)
    // =================================================
    window.RUANGAN_TUJUAN_ID = ruangan_tujuan_id;
    document.getElementById("pj_ruangan_tujuan_id").value = ruangan_tujuan_id;

    // DEBUG (boleh dihapus)
    console.log("RUANGAN_TUJUAN_ID =", window.RUANGAN_TUJUAN_ID);
    console.log("ERESEP_ID =", window.ERESEP_ID);
    console.log("PASIEN_ID =", window.PASIEN_ID);
    console.log("DOKTER_ID =", window.DOKTER_ID);

    // =================================================
    // INFO PASIEN
    // =================================================
    document.getElementById("pj_no_rm").textContent = noRm || "-";
    document.getElementById("pj_nama").textContent = nama || "-";
    document.getElementById("pj_dokter").textContent = dokter || "-";
    document.getElementById("pj_nokunjungan").textContent = no_kunjungan || "-";
    document.getElementById("pj_nomoreresep").textContent = nomoreresep || "-";
    document.getElementById("pj_ruanganorder").textContent = ruangan || "-";

    // =================================================
    // TANGGAL RESEP
    // =================================================
    const tglResepInput = document.getElementById("tglResep");
    if (tglResepInput && tanggalResep) {
        tglResepInput.value = tanggalResep
            .replace(" ", "T")
            .slice(0, 16);
    } else if (tglResepInput) {
        tglResepInput.value = "";
    }

    // =================================================
    // TANGGAL PENJUALAN (DEFAULT WIB)
    // =================================================
    setTanggalPenjualanDefault();

    // =================================================
    // LOAD DATA (SETELAH STATE & RUANGAN SIAP)
    // =================================================
    loadDetailEresep(eresep_id, () => {
        loadRacikanEresep(eresep_id);
    });

    // =================================================
    // TAMPILKAN POPUP
    // =================================================
    popup.classList.remove("hidden");
    popup.setAttribute("aria-hidden", "false");
}





function closePenjualan() {
    const popup = document.getElementById("popupPenjualan");
    if (!popup) return;

    // =============================
    // 🔥 RESET GLOBAL STATE
    // =============================
    window.ERESEP_ID = null;
    window.PASIEN_ID = null;
    window.DOKTER_ID = null;
    window.RUANGAN_TUJUAN_ID = null;
    window.RACIKAN_CACHE = [];

    // =============================
    // 🔥 RESET TABLE PENJUALAN
    // =============================
    const tbody = document.getElementById("tbodyPenjualan");
    if (tbody) {
        tbody.innerHTML = "";
    }

    // =============================
    // 🔥 RESET INPUT FORM (OPSIONAL TAPI AMAN)
    // =============================
    const tglResep = document.getElementById("tglResep");
    if (tglResep) tglResep.value = "";

    const keterangan = document.getElementById("pj_keterangan");
    if (keterangan) keterangan.value = "";

    // =============================
    // TUTUP POPUP
    // =============================
    popup.classList.add("hidden");
    popup.setAttribute("aria-hidden", "true");
}


document.addEventListener("DOMContentLoaded", () => {

    const popup = document.getElementById("popupPenjualan");
    if (!popup) return;

    popup.addEventListener("click", (e) => {
        if (
            e.target.classList.contains("close-btn") ||
            e.target.classList.contains("btn-secondary")
        ) {
            closePenjualan();
        }
    });

});

function loadDetailEresep(eresep_id, callback) {
    const tbody = document.getElementById("tbodyPenjualan");
    if (!tbody) return;

    // ==============================
    // RESET TABLE + LOADING
    // ==============================
    tbody.innerHTML = `
        <tr>
            <td colspan="13" style="text-align:center">Memuat...</td>
        </tr>
    `;

    fetch(`/api/apotek/eresep/${eresep_id}/detail`)
        .then(res => res.json())
        .then(res => {
            // ==============================
            // CLEAR LOADING
            // ==============================
            tbody.innerHTML = "";

            if (!res.success || !res.data || res.data.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="13" style="text-align:center">
                            Tidak ada detail obat
                        </td>
                    </tr>
                `;

                // 🔥 tetap panggil callback agar racikan (jika ada) tetap jalan
                if (typeof callback === "function") callback();
                return;
            }

            // ==============================
            // RENDER DETAIL NON-RACIKAN
            // ==============================
            res.data.forEach(item => {
                const qtyResep = Number(item.qty_resep) || 0;
                const stok     = Number(item.stok) || 0;
                const qtyAwal = Math.min(qtyResep, stok);



                const tr = document.createElement("tr");
                tr.dataset.obatId = item.obat_id;
                tr.dataset.eresepDetailId = item.detail_id;

                if (stok === 0) {
                    tr.classList.add("stok-habis");
                }

                tr.innerHTML = `
                    <!-- OBAT -->
                    <td>
                        <div class="obat-wrapper">
                            <input type="text"
                                   class="input-obat"
                                   value="${item.nama_obat}"
                                   placeholder="Cari obat..."
                                   autocomplete="off">
                        </div>
                    </td>

                    <!-- QTY RESEP -->
                    <td class="col-qty-resep" style="text-align:center">
                        ${formatDecimal2(qtyResep)}
                    </td>

                    <!-- QTY DILAYANI -->
                    <td class="col-qty" style="text-align:center">
                        <input type="number"
                               class="input-qty"
                               min="0"
                               max="${stok}"
                               step="0.01"
                               value="${formatDecimal2(qtyAwal)}">
                    </td>

                    <!-- SISA STOK -->
                    <td class="col-stok" style="text-align:center">
                        ${formatDecimal2(stok)}
                    </td>

                    <!-- HARGA SATUAN -->
                    <td class="harga-satuan text-right">
                        0,00
                    </td>

                    <!-- HARGA TOTAL -->
                    <td class="harga col-harga text-right">
                        0,00
                    </td>

                    <!-- DISKON % -->
                    <td class="col-diskon" style="text-align:center">
                        <input type="number"
                               class="input-diskon-persen"
                               min="0"
                               max="100"
                               step="0.01"
                               value="0"
                               style="width:60px;text-align:center">
                    </td>

                    <!-- DISKON RP -->
                    <td class="diskon-rp col-diskon-rp text-right">
                        0
                    </td>

                    <!-- PPN % -->
                    <td class="col-ppn" style="text-align:center">
                        ${item.ppn_persen}
                    </td>

                    <!-- PPN RP -->
                    <td class="ppn-rp col-ppn-rp text-right">
                        0
                    </td>

                    <!-- SIGNA -->
                    <td class="col-signa">
                        <input type="text"
                               class="input-signa"
                               value="${item.signa ?? ''}"
                               placeholder="-">
                    </td>

                    <!-- SUBTOTAL -->
                    <td class="subtotal col-subtotal text-right">
                        0
                    </td>

                    <!-- HAPUS -->
                    <td style="text-align:center">
                        <span style="cursor:pointer;color:red;font-weight:bold;"
                              onclick="hapusBaris(this.closest('tr'))"
                              title="Hapus obat">✖</span>
                    </td>
                `;

                tbody.appendChild(tr);

                // ==============================
                // INIT HITUNG FIFO (NON-RACIKAN)
                // ==============================
                if (qtyAwal > 0) {
                    fetch("/api/apotek/eresep/hitung-harga", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            obat_id: item.obat_id,
                            ruangan_id: window.RUANGAN_TUJUAN_ID,
                            qty: qtyAwal
                        })
                    })
                    .then(r => r.json())
                    .then(h => {
                        if (!h.success) return;

                        const hargaTotal  = Number(h.harga) || 0;
                        const hargaSatuan = qtyAwal > 0
                            ? hargaTotal / qtyAwal
                            : 0;

                        tr.querySelector(".harga-satuan").innerText =
                            formatRupiah(hargaSatuan);

                        tr.querySelector(".harga").innerText =
                            formatRupiah(hargaTotal);

                        tr.querySelector(".ppn-rp").innerText =
                            formatRupiah(h.ppn_rp);

                        tr.querySelector(".subtotal").innerText =
                            formatRupiah(h.subtotal);

                        hitungGrandTotal();
                    });
                }
            });

            // ==============================
            // INIT BEHAVIOR
            // ==============================
            aktifkanHitungUlang();
            aktifkanAutocompleteObat();
            aktifkanQtyBehavior();
            aktifkanHapusBaris();

            // 🔥 BARU BOLEH LANJUT KE RACIKAN
            if (typeof callback === "function") callback();
        })
        .catch(err => {
            console.error(err);
            tbody.innerHTML = `
                <tr>
                    <td colspan="13" style="color:red;text-align:center">
                        Gagal memuat detail resep
                    </td>
                </tr>
            `;

            // tetap lanjut callback supaya UI tidak macet
            if (typeof callback === "function") callback();
        });
}



function aktifkanHitungUlang() {

    // ===============================
    // QTY DILAYANI
    // ===============================
    document.querySelectorAll(".input-qty").forEach(input => {

        // auto select saat fokus
        input.addEventListener("focus", function () {
            this.select();
        });

        // ENTER → pindah ke Diskon
        input.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();

                const tr = this.closest("tr");
                const diskon = tr.querySelector(".input-diskon-persen");

                if (diskon) {
                    diskon.focus();
                    diskon.select();
                }
            }
        });

        // ===============================
        // SAAT NGETIK → JANGAN FORMAT
        // ===============================
        input.addEventListener("input", function () {
            const tr = this.closest("tr");
            const obatId = tr.dataset.obatId;

            // izinkan koma & titik
            let raw = this.value.replace(",", ".");
            let qty = Number(raw);

            if (isNaN(qty)) return;

            const stok = Number(
                tr.querySelector("td:nth-child(4)")?.innerText.replace(",", ".")
            ) || 0;

            if (qty > stok) {
                alert("Qty dilayani tidak boleh lebih dari sisa stok");
                this.value = stok;
                qty = stok;
            }

            if (!obatId || qty <= 0) {
                tr.querySelector(".harga").innerText  = formatRupiah(0);
                tr.querySelector(".ppn-rp").innerText = formatRupiah(0);
                hitungUlangBaris(tr);
                return;
            }

            fetch("/api/apotek/eresep/hitung-harga", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    obat_id: obatId,
                    ruangan_id: window.RUANGAN_TUJUAN_ID,
                    qty: qty
                })
            })
            .then(res => res.json())
            .then(res => {
                if (!res.success) return;

                const hargaTotal = Number(res.harga) || 0;
                const hargaSatuan = qty > 0 ? hargaTotal / qty : 0;

                tr.querySelector(".harga-satuan").innerText =
                    formatRupiah(hargaSatuan);
                tr.querySelector(".harga").innerText =
                    formatRupiah(hargaTotal);
                tr.querySelector(".ppn-rp").innerText =
                    formatRupiah(res.ppn_rp);

                hitungUlangBaris(tr);
            });
        });

        // ===============================
        // SAAT KELUAR INPUT → FORMAT
        // ===============================
        input.addEventListener("blur", function () {
            let val = this.value.replace(",", ".");
            let qty = Number(val);

            if (isNaN(qty) || qty <= 0) {
                this.value = "";
                return;
            }

            this.value = formatDecimal2(qty);
        });

    });

    // ===============================
    // DISKON PERSEN
    // ===============================
    document.querySelectorAll(".input-diskon-persen").forEach(input => {

        input.addEventListener("focus", function () {
            this.select();
        });

        input.addEventListener("input", function () {
            const tr = this.closest("tr");
            hitungUlangBaris(tr);
        });

        input.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                const tr = this.closest("tr");
                const signa = tr.querySelector(".input-signa");
                if (signa) {
                    signa.focus();
                    signa.select();
                }
            }
        });
    });

    // ===============================
    // SIGNA
    // ===============================
    document.querySelectorAll(".input-signa").forEach(input => {

        input.addEventListener("focus", function () {
            this.select();
        });

        input.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                tambahBarisKosong();
            }
        });
    });
}





function parseRupiah(text) {
    if (!text) return 0;
    return Number(
        text.replace(/\./g, "").replace(",", ".")
    ) || 0;
}

// ==============================
// HITUNG GRAND TOTAL
// ==============================
function hitungGrandTotal() {
    let totalHarga   = 0;
    let totalDiskon  = 0;
    let totalPPN     = 0;
    let grandTotal   = 0;

    document.querySelectorAll("#tbodyPenjualan tr").forEach(tr => {

        // ❌ SKIP DETAIL RACIKAN
        if (tr.classList.contains("racikan-detail-item")) return;
        if (tr.classList.contains("racikan-detail-row")) return;

        totalHarga += parseRupiah(
            tr.querySelector(".harga")?.innerText
        );

        totalDiskon += parseRupiah(
            tr.querySelector(".diskon-rp")?.innerText
        );

        totalPPN += parseRupiah(
            tr.querySelector(".ppn-rp")?.innerText
        );

        grandTotal += parseRupiah(
            tr.querySelector(".subtotal")?.innerText
        );
    });

    const totalBox = document.querySelector(".total-box");
    if (!totalBox) return;

    totalBox.querySelectorAll(".row")[0]
        .querySelector(".value").innerText = formatRupiah(totalHarga);

    totalBox.querySelectorAll(".row")[1]
        .querySelector(".value").innerText = formatRupiah(totalDiskon);

    totalBox.querySelectorAll(".row")[2]
        .querySelector(".value").innerText = formatRupiah(totalPPN);

    totalBox.querySelector(".grand-total .value")
        .innerText = formatRupiah(grandTotal);
}






function hitungUlangBaris(tr) {
    const hargaDasar = parseRupiah(
        tr.querySelector(".harga")?.innerText
    );

    const diskonPersen = parsePercent(
        tr.querySelector(".input-diskon-persen")?.value
    );

    const ppnPersen = Number(
        tr.querySelector(".col-ppn")?.innerText
    ) || 0;

    // 1️⃣ Diskon
    const diskonRp = hargaDasar * (diskonPersen / 100);

    // 2️⃣ DPP (harga setelah diskon)
    const dpp = hargaDasar - diskonRp;

    // 3️⃣ PPN dari DPP
    const ppnRp = dpp * (ppnPersen / 100);

    // 🔥 4️⃣ SUBTOTAL BARIS (SUDAH TERMASUK PPN)
    const subtotalFinal = dpp + ppnRp;

    // Update UI
    tr.querySelector(".diskon-rp").innerText = formatRupiah(diskonRp);
    tr.querySelector(".ppn-rp").innerText    = formatRupiah(ppnRp);
    tr.querySelector(".subtotal").innerText  = formatRupiah(subtotalFinal);

    hitungGrandTotal();
}



function aktifkanAutocompleteObat() {
    document.querySelectorAll(".input-obat").forEach(input => {

        let dropdown;
        let selectedIndex = -1;

        input.addEventListener("input", async function () {
            const keyword = this.value.trim();
            if (keyword.length < 2) {
                if (dropdown) dropdown.remove();
                return;
            }

            const res = await fetch(
                `/api/apotek/eresep/obat/search?q=${encodeURIComponent(keyword)}&ruangan_id=${window.RUANGAN_TUJUAN_ID}`
            );
            const data = await res.json();

            if (dropdown) dropdown.remove();
            selectedIndex = -1;

            dropdown = document.createElement("div");
            dropdown.className = "autocomplete-list";

            // 🔥 POSISI ABSOLUTE KE BODY (INI KUNCI)
            const rect = input.getBoundingClientRect();
            dropdown.style.position = "fixed";
            dropdown.style.top  = (rect.bottom + 2) + "px";
            dropdown.style.left = rect.left + "px";
            dropdown.style.width = rect.width + "px";
            dropdown.style.zIndex = 999999;

            data.forEach((obat, index) => {
                const item = document.createElement("div");
                item.className = "autocomplete-item";
                item.textContent = obat.nama;
                item.dataset.id = obat.id;

                item.addEventListener("mousedown", e => {
                    e.preventDefault();
                    pilihObatDanFokusQty(input.closest("tr"), obat);
                    dropdown.remove();
                });

                dropdown.appendChild(item);
            });

            document.body.appendChild(dropdown);
        });

        // ⌨️ NAVIGASI KEYBOARD
        input.addEventListener("keydown", e => {
            if (!dropdown) return;

            const items = dropdown.querySelectorAll(".autocomplete-item");

            if (e.key === "ArrowDown") {
                e.preventDefault();
                selectedIndex = (selectedIndex + 1) % items.length;
            } 
            else if (e.key === "ArrowUp") {
                e.preventDefault();
                selectedIndex = (selectedIndex - 1 + items.length) % items.length;
            } 
            else if (e.key === "Enter") {
                e.preventDefault();
                if (selectedIndex >= 0) {
                    const obat = {
                        nama: items[selectedIndex].innerText,
                        id: items[selectedIndex].dataset.id
                    };
                    if (obatSudahAda(obat.id)) {
                        Swal.fire({
                            icon: "warning",
                            title: "Obat sudah diinput",
                            text: "Silakan ubah Qty pada baris yang sudah ada",
                            timer: 1600,
                            showConfirmButton: false
                        });

            // 🔥 TETAP DI AUTOCOMPLETE
            input.focus();
            input.select();
            return;
        }
                    pilihObatDanFokusQty(input.closest("tr"), obat);
                    dropdown.remove();
                }
                return;
            }

            items.forEach((el, i) => {
                el.classList.toggle("active", i === selectedIndex);
            });
        });

        document.addEventListener("click", e => {
            if (dropdown && !dropdown.contains(e.target) && e.target !== input) {
                dropdown.remove();
            }
        });
    });
}


function pilihObat(tr, obat) {

    tr.querySelector(".input-obat").value = obat.nama;
    tr.dataset.obatId = obat.id;

    // reset nilai
    const qtyInput = tr.querySelector(".input-qty");
    if (qtyInput) {
        qtyInput.value = "";
    }
    const elHarga    = tr.querySelector(".harga");
    const elPpnRp    = tr.querySelector(".ppn-rp");
    const elDiskonRp = tr.querySelector(".diskon-rp");
    const elSubtotal = tr.querySelector(".subtotal");

    if (elHarga)    elHarga.innerText    = formatRupiah(0);
    if (elPpnRp)    elPpnRp.innerText    = formatRupiah(0);
    if (elDiskonRp) elDiskonRp.innerText = formatRupiah(0);
    if (elSubtotal) elSubtotal.innerText = formatRupiah(0);


    // 🔥 AMBIL STOK FIFO SAJA
    fetch(`/api/apotek/eresep/obat/stok?obat_id=${obat.id}&ruangan_id=${window.RUANGAN_TUJUAN_ID}`)
        .then(r => r.json())
        .then(res => {
            if (!res.success) return;

            const stok = res.stok;

            tr.querySelector("td:nth-child(4)").innerText = stok;

            const qtyInput = tr.querySelector(".input-qty");
            qtyInput.max = stok;

            tr.classList.toggle("stok-habis", stok === 0);
        });

    hitungGrandTotal();
}
function pilihObatRacikan(tr, obat) {

    // =========================
    // SET OBAT
    // =========================
    tr.querySelector(".input-obat").value = obat.nama;
    tr.dataset.obatId = obat.id;

    // =========================
    // RESET QTY
    // =========================
    const qtyInput = tr.querySelector(".qty-racikan");
    if (qtyInput) {
        qtyInput.value = formatDecimal2(0);
        qtyInput.readOnly = false;
    }

    // =========================
    // RESET NILAI RUPIAH RACIKAN
    // =========================
    const elHarga    = tr.querySelector(".harga-r");
    const elSubtotal = tr.querySelector(".subtotal-r");
    const elPpnRp    = tr.querySelector(".ppn-rp-r");
    const elDiskonRp = tr.querySelector(".diskon-rp-r");

    if (elHarga)    elHarga.innerText    = formatRupiah(0);
    if (elSubtotal) elSubtotal.innerText = formatRupiah(0);
    if (elPpnRp)    elPpnRp.innerText    = formatRupiah(0);
    if (elDiskonRp) elDiskonRp.innerText = formatRupiah(0);

    // =========================
    // FETCH STOK → KOLOM SISA STOK
    // =========================
    fetch(`/api/apotek/eresep/obat/stok?obat_id=${obat.id}&ruangan_id=${window.RUANGAN_TUJUAN_ID}`)
        .then(r => r.json())
        .then(res => {
            if (!res.success) return;

            const stok = Number(res.stok || 0);

            const elSisaStok = tr.querySelector(".sisa-stok");
            if (elSisaStok) {
                elSisaStok.innerText = formatDecimal2(stok);
            }

            // stok habis
            if (stok <= 0) {
                tr.classList.add("stok-habis");
                if (qtyInput) qtyInput.readOnly = true;
            } else {
                tr.classList.remove("stok-habis");
                if (qtyInput) qtyInput.readOnly = false;
            }

            // 🔥 PENTING: update harga & grand total
            const container = tr.closest(".racikan-detail-row");
            if (container) {
                hitungHargaRacikanDetail(container.id);
            }

            hitungGrandTotal();
        });
}



function dataCariId(nama, items) {
    for (const item of items) {
        if (item.innerText === nama && item.dataset?.id) {
            return item.dataset.id;
        }
    }
    return null;
}
function pilihObatDanFokusQty(tr, obat) {

    // set nama & obat id
    tr.querySelector(".input-obat").value = obat.nama;
    tr.dataset.obatId = obat.id;

    // ============================
    // 🔥 JIKA RACIKAN
    // ============================
    if (tr.dataset.racikan === "1") {

        // ✅ KHUSUS RACIKAN (STRUKTUR SENDIRI)
        pilihObatRacikan(tr, obat);

        const qtyInput = tr.querySelector(".qty-racikan");
        if (qtyInput) {
            qtyInput.focus();
            qtyInput.select();
        }

        return;
    }

    // ============================
    // 🔥 NON-RACIKAN
    // ============================
    pilihObat(tr, obat);

    setTimeout(() => {
        const qtyInput = tr.querySelector(".input-qty");
        if (qtyInput) {
            qtyInput.focus();
            qtyInput.select();
        }
    }, 50);
}



function aktifkanQtyBehavior() {
    document.querySelectorAll(".input-qty").forEach(input => {

        // Saat fokus → bersihkan 0
        input.addEventListener("focus", function () {
            if (this.value === "0") {
                this.value = "";
            }
            this.select();
        });

        // Saat ngetik → HAPUS LEADING ZERO (INI YANG FIX 03)
        input.addEventListener("input", function () {

            // 🔒 Jangan rusak angka desimal (0.x)
            if (
                this.value.startsWith("0") &&
                !this.value.startsWith("0.") &&
                this.value.length > 1
            ) {
                this.value = this.value.replace(/^0+/, "");
            }
        });
    });
}



function aktifkanHapusBaris() {
    document.querySelectorAll(".btn-hapus-baris").forEach(btn => {
        btn.addEventListener("click", function () {
            const tr = this.closest("tr");

            if (!tr) return;

            if (!confirm("Hapus obat ini dari penjualan?")) return;

            tr.remove();
            hitungGrandTotal(); // 🔁 update total
        });
    });
}

function hapusBaris(tr) {
    Swal.fire({
        title: "Hapus obat?",
        text: "Hapus obat ini dari penjualan?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Ya, hapus",
        cancelButtonText: "Batal",
        confirmButtonColor: "#d33",
        cancelButtonColor: "#3085d6",
        allowOutsideClick: false,
        allowEscapeKey: true,
        position: "center"   // 🔥 FIX: selalu di tengah
    }).then((result) => {
        if (result.isConfirmed) {
            tr.remove();
            hitungGrandTotal();
        }
    });
}
function tambahBarisKosong() {
    const tbody = document.getElementById("tbodyPenjualan");
    if (!tbody) return;

    const tr = document.createElement("tr");

    tr.innerHTML = `
        <!-- OBAT -->
        <td>
            <div class="obat-wrapper">
                <input type="text"
                       class="input-obat"
                       placeholder="Cari obat..."
                       autocomplete="off">
            </div>
        </td>

        <!-- QTY RESEP -->
        <td class="col-qty-resep" style="text-align:center">0</td>

        <!-- QTY DILAYANI -->
        <td class="col-qty" style="text-align:center">
            <input type="number"
                   class="input-qty"
                   min="0"
                   value="">
        </td>

        <!-- SISA STOK -->
        <td class="col-stok" style="text-align:center">0</td>

        <!-- 🔥 HARGA SATUAN (WAJIB ADA) -->
        <td class="harga-satuan text-right">0,00</td>

        <!-- HARGA TOTAL -->
        <td class="harga text-right">0,00</td>

        <!-- DISKON % -->
        <td class="col-diskon" style="text-align:center">
            <input type="number"
                   class="input-diskon-persen"
                   min="0"
                   max="100"
                   step="0.01"
                   value="0"
                   style="width:60px;text-align:center">
        </td>

        <!-- DISKON RP -->
        <td class="diskon-rp text-right">0,00</td>

        <!-- 🔥 PPN % (WAJIB CLASS) -->
        <td class="col-ppn" style="text-align:center">11</td>

        <!-- PPN RP -->
        <td class="ppn-rp text-right">0,00</td>

        <!-- SIGNA -->
        <td class="col-signa">
            <input type="text"
                   class="input-signa"
                   placeholder="Signa">
        </td>

        <!-- SUBTOTAL -->
        <td class="subtotal text-right col-subtotal">0,00</td>

        <!-- HAPUS -->
        <td style="text-align:center">
            <span style="cursor:pointer;color:red;font-weight:bold;"
                  title="Hapus obat"
                  onclick="hapusBaris(this.closest('tr'))">
                ✖
            </span>
        </td>
    `;

    tbody.appendChild(tr);

    // 🔁 Aktifkan ulang event
    aktifkanAutocompleteObat();
    aktifkanHitungUlang();

    // 🎯 Fokus ke input obat
    setTimeout(() => {
        tr.querySelector(".input-obat")?.focus();
    }, 50);
}



function obatSudahAda(obatId) {
    let found = false;

    document.querySelectorAll("#tbodyPenjualan tr").forEach(tr => {
        if (tr.dataset.obatId == obatId) {
            found = true;
        }
    });

    return found;
}

function validasiSebelumSimpan() {

    // ambil semua baris merah
    const barisError = document.querySelectorAll(
        "#tbodyPenjualan tr.stok-habis"
    );

    // bersihkan highlight lama
    document.querySelectorAll("#tbodyPenjualan tr")
        .forEach(tr => tr.classList.remove("tr-error-highlight"));

    if (barisError.length > 0) {

        // 🔥 HIGHLIGHT SEMUA BARIS ERROR
        barisError.forEach(tr => {
            tr.classList.add("tr-error-highlight");
        });

        // 🔥 SCROLL KE BARIS ERROR PERTAMA
        barisError[0].scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        Swal.fire({
            icon: "error",
            title: "Tidak bisa simpan",
            html: `
                Masih ada <b>${barisError.length}</b> obat bermasalah.
                <br><br>
                <small style="color:#666">
                    Baris yang error sudah ditandai merah.
                </small>
            `,
            confirmButtonText: "OK",
            allowOutsideClick: false
        });

        return false;
    }

    return true;
}
async function handleSimpan() {

    // 🔐 VALIDASI GRID
    if (!validasiSebelumSimpan()) return;

    // 🔐 VALIDASI HEADER WAJIB
    if (
        !window.ERESEP_ID ||
        !window.PASIEN_ID ||
        !window.DOKTER_ID ||
        !window.RUANGAN_TUJUAN_ID
    ) {
        Swal.fire({
            icon: "error",
            title: "Data belum lengkap",
            text: "Pasien / Dokter / Ruangan belum ter-set"
        });
        return;
    }

    // 🔄 LOADING
    Swal.fire({
        title: "Menyimpan...",
        text: "Mohon tunggu",
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    // ============================
    // 🔥 HEADER
    // ============================
    const payload = {
        header: {
            eresep_id: Number(window.ERESEP_ID),
            ruangan_farmasi_id: Number(window.RUANGAN_TUJUAN_ID),
            tanggal_penjualan: document.getElementById("tglPenjualan").value,
            pasien_id: Number(window.PASIEN_ID),
            dokter_id: Number(window.DOKTER_ID),

            total_subtotal: parseRupiah(
                document.querySelector(".total-box .row:nth-child(1) .value").innerText
            ),
            total_diskon: parseRupiah(
                document.querySelector(".total-box .row:nth-child(2) .value").innerText
            ),
            total_ppn: parseRupiah(
                document.querySelector(".total-box .row:nth-child(3) .value").innerText
            ),
            grand_total: parseRupiah(
                document.querySelector(".grand-total .value").innerText
            ),

            keterangan: document.getElementById("keterangan")?.value || ""
        },
        items: []
    };

    // ============================
    // 🔥 DETAIL NON-RACIKAN
    // ============================
    document.querySelectorAll("#tbodyPenjualan tr").forEach(tr => {

        // ❌ skip baris racikan
        if (tr.classList.contains("racikan-row")) return;
        if (tr.classList.contains("racikan-detail-row")) return;

        const obatId = Number(tr.dataset.obatId);
        const qty    = Number(tr.querySelector(".input-qty")?.value) || 0;

        if (!obatId || qty <= 0) return;

        const eresepDetailId = tr.dataset.eresepDetailId
            ? Number(tr.dataset.eresepDetailId)
            : null;

        payload.items.push({
            eresep_detail_id: eresepDetailId,
            obat_id: obatId,

            qty_resep: Number(
                tr.querySelector(".col-qty-resep")?.innerText
            ) || 0,

            qty_dilayani: qty,

            harga_satuan: parseRupiah(
                tr.querySelector(".harga-satuan")?.innerText
            ),

            harga_jual: parseRupiah(
                tr.querySelector(".harga")?.innerText
            ),

            diskon_persen: parsePercent(
                tr.querySelector(".input-diskon-persen")?.value
            ),

            diskon_rp: parseRupiah(
                tr.querySelector(".diskon-rp")?.innerText
            ),

            ppn_persen: Number(
                tr.querySelector(".col-ppn")?.innerText
            ) || 0,

            ppn_rp: parseRupiah(
                tr.querySelector(".ppn-rp")?.innerText
            ),

            subtotal: parseRupiah(
                tr.querySelector(".subtotal")?.innerText
            ),

            signa: tr.querySelector(".input-signa")?.value || "",

            is_racikan: false
        });
    });

    // ============================
    // 🔥 DETAIL RACIKAN (PER BAHAN)
    // ============================
    document.querySelectorAll("tr[data-racikan='1']").forEach(tr => {
    
        const obatId = Number(tr.dataset.obatId);
        if (!obatId) return;
    
        const qty = Number(
            tr.querySelector(".qty-racikan")?.value
        ) || 0;
    
        if (qty <= 0) return;
    
        const parentRow = tr.closest(".racikan-detail-row")
            ?.previousElementSibling;
    
        if (!parentRow) return;
    
        const racikanGroupId = Number(
            parentRow.dataset.racikanGroup
        );
    
        payload.items.push({
            eresep_detail_id: null,
            obat_id: obatId,
        
            qty_resep: Number(
                tr.querySelector(".qty-resep-racikan")?.innerText
            ) || 0,
        
            qty_dilayani: qty,
        
            is_racikan: true,
            racikan_group_id: racikanGroupId,
            nama_racikan: parentRow.querySelector("a")?.innerText || null,
        
            kekuatan_total: Number(
                tr.querySelector(".kekuatan-racikan")?.innerText
                    .replace(/[^\d.]/g, "")
            ) || null,
        
            satuan_kekuatan: tr.querySelector(".kekuatan-racikan")
                ?.dataset.satuan || null,
        
            qty_diminta_racikan: Number(
                parentRow.querySelector(".input-qty-racikan-header")?.value
            ) || 0,
        
            harga_satuan: parseRupiah(
                tr.querySelector(".harga-satuan")?.innerText
            ),
        
            harga_jual: parseRupiah(
                tr.querySelector(".harga")?.innerText
            ),
        
            diskon_persen: Number(
                tr.querySelector(".diskon-persen")?.value
            ) || 0,
        
            diskon_rp: parseRupiah(
                tr.querySelector(".diskon-rp")?.innerText
            ),
        
            ppn_persen: Number(
                tr.querySelector(".ppn-persen")?.innerText
            ) || 0,
        
            ppn_rp: parseRupiah(
                tr.querySelector(".ppn-rp")?.innerText
            ),
        
            subtotal: parseRupiah(
                tr.querySelector(".subtotal")?.innerText
            ),
        
            signa: parentRow.querySelector(".input-signa-racikan")?.value || ""
        });
    });


    // 🚫 CEGAH KIRIM KOSONG
    if (payload.items.length === 0) {
        Swal.fire({
            icon: "warning",
            title: "Tidak ada item",
            text: "Tidak ada obat valid untuk disimpan"
        });
        return;
    }
    console.log("PAYLOAD ITEMS:", payload.items);

    // ============================
    // 🚀 KIRIM KE API
    // ============================
    try {
        const res = await fetch("/api/apotek/eresep/simpan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (!data.success) {
            throw new Error(data.message || "Gagal menyimpan");
        }

        Swal.fire({
            icon: "success",
            title: "Berhasil",
            text: "Penjualan resep berhasil disimpan"
        }).then(() => {
            location.reload();
        });

    } catch (err) {
        Swal.fire({
            icon: "error",
            title: "Gagal",
            text: err.message || "Terjadi kesalahan saat menyimpan"
        });
    }
}


document.addEventListener("DOMContentLoaded", () => {
    const th = document.getElementById("thNoAntrian");
    const icon = document.getElementById("sortIcon");

    if (!th) return;

    th.addEventListener("click", () => {
        sortNoAntrian = sortNoAntrian === "asc" ? "desc" : "asc";
        icon.textContent = sortNoAntrian === "asc" ? "↑" : "↓";
        loadData();
    });
});

function loadRacikanEresep(eresep_id) {
    fetch(`/api/apotek/eresep/${eresep_id}/racikan`)
        .then(res => res.json())
        .then(res => {
            if (!res.success || !res.racikan.length) return;

            window.RACIKAN_CACHE = res.racikan;

            res.racikan.forEach(r => {
                renderRacikanRow(r);
            });
            // 🔥 AUTO OPEN RACIKAN SETELAH RENDER SELESAI
            setTimeout(() => {
                autoOpenRacikanIfAny();
            }, 0);
        });
}

function renderRacikanRow(r) {
    const html = `
        <tr class="table-warning racikan-row"
            data-racikan-group="${r.racikan_group_id}">

            <!-- NAMA RACIKAN -->
            <td>
                <a href="javascript:void(0)"
                   class="fw-bold text-decoration-none text-primary"
                   onclick="showDetailRacikan(${r.racikan_group_id})">
                    ${r.nama_racikan}
                </a>
                <span class="badge bg-info ms-1">Racikan</span>
            </td>

            <!-- QTY RESEP -->
            <td class="text-center qty-racikan">  ${formatDecimal2(r.qty_racikan)}

            </td>

            <!-- QTY DILAYANI (DEFAULT = QTY RESEP RACIKAN) -->
            <td class="text-center">
                <input type="number"
                       class="input-qty-racikan-header"
                       value="${formatDecimal2(r.qty_racikan)}"
                       min="0"
                       step="0.01"
                       style="width:70px;text-align:center"
                       readonly>
            </td>


            <!-- SISA STOK -->
            <td class="text-center">
            </td>

            <!-- HARGA SATUAN (R) → hasil agregasi detail -->
            <td class="text-end harga-satuan-racikan">
            </td>

            <!-- HARGA (R) -->
            <td class="text-end harga-racikan">
                —
            </td>

            <!-- DISKON % (R) -->
            <td class="text-center diskon-persen-racikan">
                —
            </td>

            <!-- DISKON RP (R) -->
            <td class="text-end diskon-rp-racikan">
                —
            </td>

            <!-- PPN % (R) -->
            <td class="text-center ppn-persen-racikan">
                —
            </td>

            <!-- PPN RP (R) -->
            <td class="text-end ppn-rp-racikan">
                —
            </td>

            <!-- SIGNA -->
            <td class="col-signa">
                <input type="text"
                       class="input-signa-racikan"
                       value="${r.signa || ''}">
            </td>


            <!-- SUBTOTAL (R) → SUM dari detail racikan -->
            <td class="text-end subtotal-racikan">
                —
            </td>

            <!-- HAPUS -->
            <td class="text-center">
                —
            </td>
        </tr>
    `;

    const tbody = document.getElementById('tbodyPenjualan');
    if (!tbody) {
        console.error('tbodyPenjualan tidak ditemukan');
        return;
    }

    tbody.insertAdjacentHTML('beforeend', html);
}


function showDetailRacikan(racikanGroupId) {
    const racikan = window.RACIKAN_CACHE.find(
        r => r.racikan_group_id == racikanGroupId
    );
    if (!racikan) return;

    const rowId = `racikan-detail-${racikanGroupId}`;

    // toggle
    const existing = document.getElementById(rowId);
    if (existing) {
        existing.remove();
        return;
    }

    let html = `
        <tr id="${rowId}" class="bg-light racikan-detail-row">
            <td colspan="13">
            <div class="racikan-detail-scroll">
                <table class="table table-sm mb-0">
                    <thead>
                        <tr class="table-secondary">
                            <th>Nama Obat</th>
                            <th>Kekuatan</th>
                            <th style="width:90px">Qty Resep (R)</th>
                            <th style="width:90px">Qty (R)</th>
                            <th style="width:90px">Sisa Stok</th>
                            <th class="text-end">Harga Satuan (R)</th>
                            <th class="text-end">Harga (R)</th>
                            <th style="width:90px">Diskon % (R)</th>
                            <th class="text-end">Diskon Rp (R)</th>
                            <th style="width:90px">PPN % (R)</th>
                            <th class="text-end">PPN Rp (R)</th>
                            <th class="text-end">Subtotal (R)</th>
                            <th style="width:40px">Hapus</th>
                        </tr>
                    </thead>
                    <tbody>
    `;

    racikan.items.forEach(item => {
        html += `
            <tr data-obat-id="${item.obat_id}" data-racikan="1">
                <td>
                  <div class="obat-wrapper">
                    <input type="text"
                           class="input-obat"
                           value="${item.nama_obat}"
                           placeholder="Cari obat..."
                           autocomplete="off">
                  </div>
                </td>


                <td class="kekuatan-racikan"
                    data-kekuatan-obat="${item.kekuatan_obat}"
                    data-satuan="${item.satuan_kekuatan_obat}">
                    ${formatKekuatan(item.kekuatan_total, item.satuan_kekuatan)}
                </td>

                <!-- QTY RESEP (R) - READ ONLY -->
                <td class="text-center qty-resep-racikan">
                    ${formatDecimal2(item.qty_per_racikan)}
                </td>

                <td>
                    <input type="number"
                        class="form-control form-control-sm qty-racikan"
                         value="${formatDecimal2(item.qty_per_racikan)}"
                        step="0.01">
                </td>
                <td class="sisa-stok text-center">-</td>

                <td class="text-end harga-satuan">0,00</td>
                <td class="text-end harga">0,00</td>

                <td>
                    <input type="number"
                        class="form-control form-control-sm diskon-persen"
                        value="0">
                </td>

                <td class="text-end diskon-rp">0,00</td>

                <td class="text-center ppn-persen">0,00
                </td>


                <td class="text-end ppn-rp">0,00</td>

                <td class="text-end subtotal">0,00</td>

                <td class="text-center">
                    <span class="hapus-racikan"
                          title="Hapus"
                          onclick="hapusBaris(this.closest('tr'))">
                        ✖
                    </span>
                </td>
            </tr>
        `;
    });

    html += `
                    </tbody>
                </table>
                </div>
            </td>
        </tr>
    `;

    const parentRow = document.querySelector(
        `[data-racikan-group="${racikanGroupId}"]`
    );
    if (!parentRow) {
        console.error("Parent racikan tidak ditemukan", racikanGroupId);
        return;
    }

    parentRow.insertAdjacentHTML("afterend", html);

    // 🔥 trigger hitung FIFO & harga
    hitungHargaRacikanDetail(rowId);
    // 🔁 AKTIFKAN HITUNG ULANG
    aktifkanHitungUlangRacikan(rowId);
    // 🔥 AKTIFKAN AUTOCOMPLETE UNTUK RACIKAN
    aktifkanAutocompleteObat();

}

function hitungHargaRacikanDetail(rowId) {
    const container = document.getElementById(rowId);
    if (!container) return;

    const parentRow = container.previousElementSibling;
    const rows = container.querySelectorAll("tbody tr");

    // ============================
    // RESET HEADER
    // ============================
    parentRow.querySelector(".harga-racikan").innerText    = formatRupiah(0);
    parentRow.querySelector(".ppn-rp-racikan").innerText   = formatRupiah(0);
    parentRow.querySelector(".subtotal-racikan").innerText = formatRupiah(0);

    let promises = [];

    rows.forEach(tr => {
        const obatId   = tr.dataset.obatId;
        const qtyInput = tr.querySelector(".qty-racikan");
        if (!obatId || !qtyInput) return;

        const qty = Number(qtyInput.value || 0);
        if (qty <= 0) return;

        // ============================
        // STOK (INFO SAJA)
        // ============================
        fetch(`/api/apotek/eresep/obat/stok?obat_id=${obatId}&ruangan_id=${window.RUANGAN_TUJUAN_ID}`)
           .then(r => r.json())
           .then(res => {
               if (!res.success) return;

               const stok = Number(res.stok || 0);
               const elStok = tr.querySelector(".sisa-stok");
               const qtyInput = tr.querySelector(".qty-racikan");

               if (elStok) elStok.innerText = formatDecimal2(stok);

               // 🔥 INI FIX UTAMA
               if (stok <= 0) {
                    qtyInput.value = formatDecimal2(0);
                    qtyInput.readOnly = true;
                            
                    // 🔥 TANDAI BARIS MERAH (DETAIL RACIKAN)
                    tr.classList.add("stok-habis");
                } else {
                    const qty = Number(qtyInput.value || 0);
                    if (qty > stok) {
                        qtyInput.value = formatDecimal2(stok);
                    }
                
                    qtyInput.readOnly = false;
                    tr.classList.remove("stok-habis");
                }

           });


        // ============================
        // FIFO RACIKAN (TOTAL-BASED)
        // ============================
        const p = fetch("/api/apotek/eresep/hitung-harga-racikan", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                obat_id: obatId,
                ruangan_id: window.RUANGAN_TUJUAN_ID,
                qty_racikan: qty
            })
        })
        .then(r => r.json())
        .then(res => {
            if (!res.success) {
                return { harga: 0, ppn: 0, subtotal: 0, diskon: 0 };
            }

            // ============================
            // DATA DASAR
            // ============================
            const hargaTotal = Number(res.harga || 0);

            // ============================
            // DISKON DETAIL (DARI UI)
            // ============================
            const diskonPersen = Number(
                tr.querySelector(".diskon-persen")?.value || 0
            );

            const diskonRp = hargaTotal * (diskonPersen / 100);

            // ============================
            // DPP → PPN → SUBTOTAL
            // ============================
            const dpp      = hargaTotal - diskonRp;
            const ppnRp    = dpp * 0.10; // PPN 10%
            const subtotal = dpp + ppnRp;

            // ============================
            // HARGA SATUAN RACIKAN
            // ============================
            const hargaSatuan = qty > 0 ? hargaTotal / qty : 0;

            // ============================
            // UPDATE DETAIL ROW (GUARD)
            // ============================
            const elHargaSatuan = tr.querySelector(".harga-satuan");
            const elHarga       = tr.querySelector(".harga");
            const elDiskonRp    = tr.querySelector(".diskon-rp");
            const elPpnPersen   = tr.querySelector(".ppn-persen");
            const elPpnRp       = tr.querySelector(".ppn-rp");
            const elSubtotal    = tr.querySelector(".subtotal");

            if (elHargaSatuan) elHargaSatuan.innerText = formatRupiah(hargaSatuan);
            if (elHarga)       elHarga.innerText       = formatRupiah(hargaTotal);
            if (elDiskonRp)    elDiskonRp.innerText    = formatRupiah(diskonRp);
            if (elPpnPersen)   elPpnPersen.innerText   = "10";
            if (elPpnRp)       elPpnRp.innerText       = formatRupiah(ppnRp);
            if (elSubtotal)    elSubtotal.innerText    = formatRupiah(subtotal);

            // ============================
            // RETURN UNTUK HEADER
            // ============================
            return {
                harga: hargaTotal,
                ppn: ppnRp,
                subtotal: subtotal,
                diskon: diskonRp
            };
        });

        promises.push(p);
    });

    // ============================
    // HEADER (SETELAH SEMUA DETAIL)
    // ============================
    Promise.all(promises).then(results => {
        let totalHarga  = 0;
        let totalPPN    = 0;
        let totalSub    = 0;
        let totalDiskon = 0;

        results.forEach(r => {
            totalHarga  += r.harga;
            totalPPN    += r.ppn;
            totalSub    += r.subtotal;
            totalDiskon += r.diskon;
        });

        parentRow.querySelector(".harga-racikan").innerText =
            formatRupiah(totalHarga);

        parentRow.querySelector(".diskon-rp-racikan").innerText =
            formatRupiah(totalDiskon);


        parentRow.querySelector(".ppn-rp-racikan").innerText =
            formatRupiah(totalPPN);

        parentRow.querySelector(".subtotal-racikan").innerText =
            formatRupiah(totalSub);

        hitungGrandTotal();
    });
}






function autoOpenRacikanIfAny() {
    const racikanRows = document.querySelectorAll('tr.racikan-row');

    racikanRows.forEach(row => {
        const racikanGroupId = row.dataset.racikanGroup;
        if (racikanGroupId) {
            showDetailRacikan(racikanGroupId);
        }
    });
}

function formatKekuatan(value, satuan = 'MG') {
    const num = parseFloat(value);
    if (isNaN(num)) return '';

    // hilangkan .00, tapi tetap tampilkan desimal kalau ada
    const formatted = Number.isInteger(num)
        ? num.toString()
        : num.toString().replace(/\.?0+$/, '');

    return `${formatted} ${satuan}`;
}

function formatDecimal2(value) {
    const num = Number(value);
    if (isNaN(num)) return "0.00";
    return num.toFixed(2);
}


function aktifkanHitungUlangRacikan(rowId) {
    const container = document.getElementById(rowId);
    if (!container) return;

    // ===============================
    // QTY RACIKAN
    // ===============================
    container.querySelectorAll(".qty-racikan").forEach(input => {

        input.addEventListener("focus", function () {
            this.select();
        });

        input.addEventListener("input", function () {
            const tr = this.closest("tr");
                
            // ============================
            // 🔥 AMBIL SISA STOK
            // ============================
            const stokText = tr.querySelector(".sisa-stok")?.innerText || "0";
            const stok = Number(stokText.replace(",", ".")) || 0;
                
            let qty = Number(this.value.replace(",", ".")) || 0;
                
            // ============================
            // 🔒 JIKA STOK KOSONG
            // ============================
            if (stok <= 0) {
                if (qty !== 0) {
                    alert("Stok kosong, Qty tidak boleh diisi");
                }
            
                this.value = formatDecimal2(0);
            
                hitungKekuatanRacikan(tr);
                hitungHargaRacikanDetail(rowId);
                return; // ⛔ STOP DI SINI
            }
        
            // ============================
            // 🔥 VALIDASI QTY > STOK
            // ============================
            if (qty > stok) {
                alert("Qty dilayani tidak boleh lebih dari sisa stok");

                this.value = formatDecimal2(stok);
                qty = stok;

                tr.classList.add("racikan-error");
            } else {
                // ✅ kalau sudah valid → bersihkan merah
                tr.classList.remove("racikan-error");
            }
        
            // ============================
            // LANJUT PROSES NORMAL
            // ============================
            hitungKekuatanRacikan(tr);
            hitungHargaRacikanDetail(rowId);
        });



        input.addEventListener("blur", function () {
            let val = this.value.replace(",", ".");
            let num = Number(val);
            if (isNaN(num) || num <= 0) {
                this.value = "0.00";
            } else {
                this.value = formatDecimal2(num);
            }
        });
    });

    // ===============================
    // DISKON RACIKAN (KALAU DIPAKAI)
    // ===============================
    container.querySelectorAll(".diskon-persen").forEach(input => {
        input.addEventListener("input", function () {
            hitungHargaRacikanDetail(rowId);
        });
    });
}

function hitungKekuatanRacikan(tr) {
    const el = tr.querySelector(".kekuatan-racikan");
    if (!el) return;

    const kekuatanPerUnit = Number(el.dataset.kekuatanObat || 0);
    const satuan          = el.dataset.satuan || "";
    const qty             = Number(tr.querySelector(".qty-racikan")?.value || 0);

    if (!kekuatanPerUnit || qty <= 0) return;

    const kekuatanBaru = kekuatanPerUnit * qty;

    el.innerText = formatKekuatan(kekuatanBaru, satuan);
}
