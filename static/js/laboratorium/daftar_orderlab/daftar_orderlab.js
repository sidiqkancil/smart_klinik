

// =========================
// STATE GRID PEMERIKSAAN
// =========================
let selectedLabs = new Map();


document.addEventListener("DOMContentLoaded", () => {

    const today = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Jakarta"
    });

    filterStart.value = today;
    filterEnd.value   = today;

    filterStart.addEventListener("change", loadData);
    filterEnd.addEventListener("change", loadData);
    filterSearch.addEventListener("keyup", debounce(loadData, 500));
    filterStatus.addEventListener("change", loadData);

    loadData();
});



function debounce(fn, delay) {
    let t;
    return () => {
        clearTimeout(t);
        t = setTimeout(fn, delay);
    };
}

function loadData() {
    const start  = filterStart?.value || "";
    const end    = filterEnd?.value || "";
    const search = filterSearch?.value || "";
    const status = filterStatus?.value || "";

    const url =
        `/api/laboratorium/orderlab/list?` +
        `start_date=${start}&end_date=${end}` +
        `&search=${encodeURIComponent(search)}` +
        `&status=${status}`;

    const tbody = document.getElementById("tbodyLab");
    tbody.innerHTML =
        `<tr><td colspan="10" style="text-align:center">Memuat data...</td></tr>`;

    fetch(url)
        .then(r => r.json())
        .then(res => {
            tbody.innerHTML = "";

            if (!res.success || res.data.length === 0) {
                tbody.innerHTML =
                    `<tr><td colspan="10" style="text-align:center">Tidak ada data</td></tr>`;
                return;
            }

            let no = 1;

            res.data.forEach(d => {

                const statusClass =
                    d.status === "ANTRIAN" ? "status-antrian" :
                    d.status === "PROSES"  ? "status-proses"  :
                    d.status === "SELESAI" ? "status-selesai" :
                    "status-batal";

              // =========================
              // AKSI (ROLE-BASED + STATUS)
              // =========================
              let aksiHtml = "";
                          
              // =========================
              // ICON VIEW (HANYA SETELAH VERIFIED)
              // =========================
              if (d.status === "VERIFIED") {
                  aksiHtml += `
                      <img src="${ICON_DETAIL}"
                           class="action-icon"
                           title="Lihat Hasil Lab"
                           onclick="openDetail(${d.lab_order_id})">
                  `;
              }
              
              // =========================
              // ICON EDIT / VERIFIKASI
              // (HANYA SEBELUM VERIFIED)
              // =========================
              if (
                  d.status !== "VERIFIED" &&
                  typeof CAN_EDIT !== "undefined" &&
                  CAN_EDIT
              ) {
                  aksiHtml += `
                      <img src="${ICON_EDIT}"
                           class="action-icon"
                           title="Verifikasi Lab"
                           onclick='openVerifikasiLab(${JSON.stringify(d)})'>
                  `;
              }
              
              // =========================
              // ICON DELETE (BOLEH SEMUA STATUS)
              // =========================
              if (typeof CAN_DELETE !== "undefined" && CAN_DELETE) {
                  aksiHtml += `
                      <img src="${ICON_DELETE}"
                           class="action-icon danger"
                           title="Hapus"
                           onclick="deleteOrder(${d.lab_order_id})">
                  `;
              }


                // =========================
                // RENDER ROW
                // =========================
                tbody.insertAdjacentHTML("beforeend", `
                    <tr>
                        <td>${no++}</td>
                        <td>${d.tanggal}</td>
                        <td>${d.ruangan}</td>
                        <td>${d.no_kunjungan}</td>
                        <td>${d.nomor_order_lab}</td>
                        <td>${d.no_rm}</td>
                        <td>${d.nama_pasien}</td>
                        <td>${d.dokter}</td>
                        <td>
                            <span class="${statusClass}">
                                ${d.status}
                            </span>
                        </td>
                        <td class="aksi-cell">
                            ${aksiHtml}
                        </td>
                    </tr>
                `);
            });
        })
        .catch(err => {
            console.error(err);
            tbody.innerHTML =
                `<tr><td colspan="10" style="text-align:center;color:red">
                    Gagal memuat data
                </td></tr>`;
        });
}


function openDetail(id) {
    // next step → buka popup + load detail
    console.log("OPEN DETAIL:", id);
}

function openVerifikasiLab(d) {
    console.log('DATA OPEN MODAL:', d);

    // =========================
    // TAMPILKAN DATA (UI)
    // =========================
    const elNoRm        = document.getElementById("v_no_rm");
    const elNamaPasien  = document.getElementById("v_nama_pasien");
    const elDokter      = document.getElementById("v_dokter");
    const elNoKunjungan = document.getElementById("v_no_kunjungan");
    const elNoOrderLab  = document.getElementById("v_no_order_lab");

    elNoRm.innerText        = d.no_rm;
    elNamaPasien.innerText  = d.nama_pasien;
    elDokter.innerText      = d.dokter;
    elNoKunjungan.innerText = d.no_kunjungan;
    elNoOrderLab.innerText  = d.nomor_order_lab;

    // =========================
    // 🔥 SIMPAN ID KE DATASET
    // (dipakai saat SIMPAN)
    // =========================
    elNoRm.dataset.pasienId         = d.pasien_id;
    elNoKunjungan.dataset.kunjunganId = d.kunjungan_id;
    elNoOrderLab.dataset.labOrderId = d.lab_order_id;

    // =========================
    // TANGGAL PERMINTAAN
    // =========================
    if (d.tanggal) {
        document.getElementById("v_tgl_permintaan").innerText =
            formatTanggalPermintaan(d.tanggal);
        document.getElementById("order_sep").style.display = "inline";
    } else {
        document.getElementById("v_tgl_permintaan").innerText = "";
        document.getElementById("order_sep").style.display = "none";
    }

    // =========================
    // RUANGAN
    // =========================
    document.getElementById("v_ruangan").innerText = d.ruangan;

    // =========================
    // LOAD GRID PEMERIKSAAN
    // =========================
    loadLabGrid(d.kunjungan_id, d.lab_order_id);

    // =========================
    // SET TANGGAL VERIFIKASI
    // =========================
    setTanggalVerifikasiNow();

    // =========================
    // BUKA MODAL
    // =========================
    document
        .getElementById("modalVerifikasiLab")
        .classList.remove("hidden");
}





function loadLabGrid(kunjunganId, labOrderId) {

    const container = document.getElementById("labGroupContainer");
    container.innerHTML = "Memuat pemeriksaan...";

    // =========================
    // 1️⃣ AMBIL DETAIL ORDER LAB (TRX)
    // =========================
    fetch(`/api/laboratorium/orderlab/detail?lab_order_id=${labOrderId}`)
        .then(r => r.json())
        .then(resDetail => {

            if (!resDetail.success) {
                throw "Gagal ambil detail order lab";
            }

            // 🔥 bikin Set biar cepat cek
            const checkedSet = new Set(
                resDetail.data.map(d => Number(d.pemeriksaan_lab_id))
            );

            // =========================
            // 2️⃣ AMBIL MASTER LAB
            // =========================
            return fetch(`/api/klinik/tarif/lab?kunjungan_id=${kunjunganId}`)
                .then(r => r.json())
                .then(master => ({ master, checkedSet }));
        })
        .then(({ master, checkedSet }) => {

            container.innerHTML = "";

            if (!Array.isArray(master) || master.length === 0) {
                container.innerHTML = "<div>Tidak ada pemeriksaan lab</div>";
                return;
            }

            // =========================
            // GROUP BY KELOMPOK
            // =========================
            const grouped = {};
            master.forEach(item => {
                const key = item.kelompok_lab || "LAINNYA";
                if (!grouped[key]) grouped[key] = [];
                grouped[key].push(item);
            });

            // =========================
            // RENDER CHECKBOX (AS IS)
            // =========================
            Object.keys(grouped).forEach(kelompok => {

                let html = `
                    <div class="lab-group">
                        <div class="lab-group-title">${kelompok}</div>
                        <div class="lab-grid">
                `;

                grouped[kelompok].forEach(lab => {

                    const checked =
                        checkedSet.has(Number(lab.pemeriksaan_lab_id))
                            ? "checked"
                            : "";

                    html += `
                        <label class="lab-item">
                            <input type="checkbox"
                                   class="lab-checkbox"
                                   ${checked}
                                   data-pemeriksaan-id="${lab.pemeriksaan_lab_id}"
                                   data-tindakan-id="${lab.tindakan_id}"
                                   data-tarif-tindakan-id="${lab.tarif_tindakan_id}">
                            <span class="lab-nama">
                                ${lab.kode} - ${lab.nama}
                            </span>
                            <span class="lab-harga">
                                Rp ${Number(lab.tarif).toLocaleString("id-ID")}
                            </span>
                        </label>
                    `;
                });

                html += `
                        </div>
                    </div>
                `;

                container.insertAdjacentHTML("beforeend", html);
            });

            // =================================================
            // 🔥 TAMBAHAN GRID PEMERIKSAAN TERPILIH (BARU)
            // =================================================

            // reset state
            selectedLabs.clear();

            // wiring checkbox ↔ grid
            document.querySelectorAll('.lab-checkbox').forEach(cb => {

                // init dari order awal
                if (cb.checked) {
                    addToSelected(cb);
                }

                // sync saat user klik
                cb.addEventListener('change', function () {
                    if (this.checked) {
                        addToSelected(this);
                    } else {
                        removeFromSelected(this.dataset.pemeriksaanId);
                    }
                    renderSelectedGrid();
                });
            });

            // render pertama
            renderSelectedGrid();

        })
        .catch(err => {
            console.error(err);
            container.innerHTML =
                "<div style='color:red'>Gagal memuat data lab</div>";
        });
}



function closeVerifikasiLab() {
    document.getElementById("modalVerifikasiLab").classList.add("hidden");
}

function addToSelected(cb) {
    const id = cb.dataset.pemeriksaanId;

    selectedLabs.set(id, {
        id,
        kelompok: cb.closest('.lab-group')
                    .querySelector('.lab-group-title').innerText,
        nama: cb.closest('.lab-item')
                .querySelector('.lab-nama').innerText,
        harga: cb.closest('.lab-item')
                 .querySelector('.lab-harga').innerText
    });
}
function removeFromSelected(id) {
    selectedLabs.delete(id);

    // sinkron ke checkbox
    const cb = document.querySelector(
        `.lab-checkbox[data-pemeriksaan-id="${id}"]`
    );
    if (cb) cb.checked = false;

    renderSelectedGrid();
}

function renderSelectedGrid() {
    const tbody = document.getElementById('selectedLabBody');
    tbody.innerHTML = '';

    if (selectedLabs.size === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center;color:#777;">
                    Tidak ada pemeriksaan
                </td>
            </tr>
        `;
        return;
    }

    let no = 1;

    selectedLabs.forEach(item => {
        tbody.insertAdjacentHTML('beforeend', `
            <tr>
                <td>${no++}</td>
                <td>${item.kelompok}</td>
                <td>${item.nama}</td>
                <td>${item.harga}</td>
                <td style="text-align:center;">
                    <button type="button"
                            onclick="removeFromSelected('${item.id}')"
                            style="border:none;background:none;cursor:pointer;">
                        🗑️
                    </button>
                </td>
            </tr>
        `);
    });
    hitungTotalBiaya();
}

function hitungTotalBiaya() {
    let total = 0;

    selectedLabs.forEach(item => {
        // ambil angka dari "Rp 15.000"
        const angka = Number(
            item.harga
                .replace(/[^0-9]/g, '')
        );

        total += angka;
    });

    // update UI
    const totalEl = document.getElementById('totalBiaya');
    if (totalEl) {
        totalEl.innerText = 'Rp ' + total.toLocaleString('id-ID');
    }
}


function setTanggalVerifikasiNow() {
    const input = document.getElementById('tgl_verifikasi');
    if (!input) return;

    const now = new Date();

    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mi = String(now.getMinutes()).padStart(2, '0');

    input.value = `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function formatTanggalPermintaan(datetime) {
    if (!datetime) return '-';

    const d = new Date(datetime);

    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');

    return `${dd}-${mm}-${yyyy} ${hh}:${mi}`;
}

function simpanVerifikasiLab() {

    // =========================
    // VALIDASI ITEM
    // =========================
    if (selectedLabs.size === 0) {
        Swal.fire({
            icon: 'warning',
            title: 'Perhatian',
            text: 'Pilih minimal satu pemeriksaan lab',
            zIndex: 99999
        });
        return;
    }

    const btn = document.getElementById("btnSimpanVerifikasi");
    const loading = document.getElementById("loadingVerifikasi");

    if (btn) btn.disabled = true;
    if (loading) loading.style.display = "inline";

    // =========================
    // AMBIL DATA HEADER (DATASET)
    // =========================
    const labOrderEl  = document.getElementById("v_no_order_lab");
    const kunjunganEl = document.getElementById("v_no_kunjungan");
    const pasienEl    = document.getElementById("v_no_rm");

    const labOrderId  = labOrderEl?.dataset?.labOrderId;
    const kunjunganId = kunjunganEl?.dataset?.kunjunganId;
    const pasienId    = pasienEl?.dataset?.pasienId;

    if (!labOrderId || !kunjunganId || !pasienId) {
        Swal.fire({
            icon: 'error',
            title: 'Gagal',
            text: 'Data header tidak lengkap',
            zIndex: 99999
        });
        if (btn) btn.disabled = false;
        if (loading) loading.style.display = "none";
        return;
    }

    // =========================
    // 🔥 AMBIL TANGGAL VERIFIKASI (INI YANG KEMARIN HILANG)
    // =========================
    const tglVerifikasiEl = document.getElementById("tgl_verifikasi");
    const tanggalVerifikasi = tglVerifikasiEl?.value;

    if (!tanggalVerifikasi) {
        Swal.fire({
            icon: 'warning',
            title: 'Perhatian',
            text: 'Tanggal verifikasi wajib diisi',
            zIndex: 99999
        });
        if (btn) btn.disabled = false;
        if (loading) loading.style.display = "none";
        return;
    }

    // =========================
    // SUSUN ITEM PEMERIKSAAN
    // =========================
    const items = [];

    selectedLabs.forEach(item => {
        const checkbox = document.querySelector(
            `.lab-checkbox[data-pemeriksaan-id="${item.id}"]`
        );

        const tindakanId = checkbox?.dataset?.tindakanId;

        if (!tindakanId) {
            Swal.fire({
                icon: 'error',
                title: 'Gagal',
                text: 'Tindakan ID tidak ditemukan',
                zIndex: 99999
            });
            throw new Error("Tindakan ID kosong");
        }

        items.push({
            lab_pemeriksaan_id: Number(item.id),
            tindakan_id: Number(tindakanId),
            harga: Number(item.harga.replace(/[^0-9]/g, ""))
        });
    });

    // =========================
    // PAYLOAD (🔥 FIX LENGKAP)
    // =========================
    const payload = {
        lab_order_id: Number(labOrderId),
        kunjungan_id: Number(kunjunganId),
        pasien_id: Number(pasienId),
        tanggal_verifikasi: tanggalVerifikasi, // 🔥 KUNCI UTAMA
        items: items
    };

    // =========================
    // REQUEST API
    // =========================
    fetch("/api/laboratorium/verifikasi_lab", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    })
    .then(res => res.json())
    .then(res => {
        if (!res.success) {
            throw res.message || "Gagal menyimpan verifikasi lab";
        }

        Swal.fire({
            icon: 'success',
            title: 'Berhasil',
            text: 'Verifikasi lab berhasil disimpan',
            timer: 1500,
            showConfirmButton: false,
            zIndex: 99999
        });

        closeVerifikasiLab();
        loadData();
    })
    .catch(err => {
        console.error(err);
        Swal.fire({
            icon: 'error',
            title: 'Error',
            text: err.toString(),
            zIndex: 99999
        });
    })
    .finally(() => {
        if (btn) btn.disabled = false;
        if (loading) loading.style.display = "none";
    });
}

function toDatetimeLocal(val) {
    if (!val) return "";

    // val contoh: "2026-02-02 13:13:01.119617"
    // datetime-local butuh: "YYYY-MM-DDTHH:MM"

    return val.substring(0, 16).replace(" ", "T");
}


function openDetail(lab_order_id) {

    // =========================
    // RESET HEADER (VIEW)
    // =========================
    document.getElementById("lab_no_rm").innerText            = "-";
    document.getElementById("lab_nama").innerText             = "-";
    document.getElementById("lab_jenis_kelamin").innerText    = "-";
    document.getElementById("lab_tgl_lahir").innerText        = "-";
    document.getElementById("lab_umur").innerText             = "-";
    document.getElementById("lab_tgl_kunjungan").innerText    = "-";
    document.getElementById("lab_nokunjungan").innerText      = "-";
    document.getElementById("lab_dokter").innerText           = "-";
    document.getElementById("lab_nomor").innerText            = "-";
    document.getElementById("lab_ruangan").innerText          = "-";

    document.getElementById("tglPermintaan").value  = "";
    document.getElementById("tglPemeriksaan").value = "";

    const popup = document.getElementById("popupLab");
    popup.dataset.labHasilId = ""; // reset context

    const tbody = document.getElementById("tbodyPemeriksaan");
    tbody.innerHTML = `
        <tr>
            <td colspan="5" style="text-align:center;">Memuat...</td>
        </tr>
    `;

    // =========================
    // 1️⃣ HEADER HASIL LAB
    // =========================
    fetch(`/api/laboratorium/hasil_lab/header/${lab_order_id}`)
        .then(res => res.json())
        .then(res => {

            if (!res.success) {
                Swal.fire("Info", res.message, "info");
                throw new Error("Header gagal dimuat");
            }

            const h = res.data;

            // 🔥 SIMPAN lab_hasil_id (WAJIB UNTUK UPDATE)
            popup.dataset.labHasilId = h.lab_hasil_id;

            // =========================
            // ISI HEADER VIEW (POPUP)
            // =========================
            const setView = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.innerText = val ?? "-";
            };

            setView("lab_no_rm", h.no_rm);
            setView("lab_nama", h.nama);
            setView("lab_jenis_kelamin", h.jenis_kelamin);
            setView("lab_tgl_lahir", h.tanggal_lahir);

            setView("lab_umur", h.umur);
            setView("lab_tgl_kunjungan", h.tanggal_kunjungan);
            setView("lab_nokunjungan", h.no_kunjungan);

            setView("lab_dokter", h.dokter);
            setView("lab_nomor", h.no_permintaan);
            setView("lab_ruangan", h.ruangan);

            if (h.tanggal_permintaan) {
                document.getElementById("tglPermintaan").value =
                    formatTanggalPermintaan(h.tanggal_permintaan);
            }

            if (h.tanggal_pemeriksaan) {
                document.getElementById("tglPemeriksaan").value =
                    formatTanggalPermintaan(h.tanggal_pemeriksaan);
            }

            // =========================
            // ISI HEADER PRINT
            // =========================
            const setPrint = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.innerText = val ?? "-";
            };

            setPrint("p_no_rm", h.no_rm);
            setPrint("p_nama", h.nama);
            setPrint("p_jenis_kelamin", h.jenis_kelamin);
            setPrint("p_tgl_lahir", h.tanggal_lahir);

            setPrint("p_umur", h.umur);
            setPrint("p_tgl_kunjungan", h.tanggal_kunjungan);
            setPrint("p_no_kunjungan", h.no_kunjungan);

            setPrint("p_ruangan", h.ruangan);
            setPrint("p_dokter", h.dokter);
            setPrint("p_no_permintaan", h.no_permintaan);
            setPrint("p_tgl_permintaan", h.tanggal_permintaan);
            setPrint("p_tgl_pemeriksaan", h.tanggal_pemeriksaan);

            // =========================
            // 2️⃣ DETAIL HASIL LAB
            // =========================
            return fetch(`/api/laboratorium/hasil_lab/${lab_order_id}`);
        })
        .then(res => res.json())
        .then(res => {

            tbody.innerHTML = "";

            if (!res.success || !res.data || res.data.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="5" style="text-align:center;">
                            Tidak ada data hasil lab
                        </td>
                    </tr>
                `;
                return;
            }

            let lastJenis = null;
            let lastPemeriksaan = null;

            res.data.forEach(d => {

                if (d.jenis_pemeriksaan !== lastJenis) {
                    tbody.innerHTML += `
                        <tr class="row-kelompok">
                            <td colspan="5"
                                style="font-weight:bold;
                                       background:#f1f5f9;
                                       padding:8px;">
                                ${d.jenis_pemeriksaan}
                            </td>
                        </tr>
                    `;
                    lastJenis = d.jenis_pemeriksaan;
                    lastPemeriksaan = null;
                }

                if (d.pemeriksaan !== lastPemeriksaan) {
                    tbody.innerHTML += `
                        <tr class="row-pemeriksaan">
                            <td colspan="5"
                                style="font-weight:600;
                                       padding-left:16px;
                                       background:#fafafa;">
                                ${d.pemeriksaan}
                            </td>
                        </tr>
                    `;
                    lastPemeriksaan = d.pemeriksaan;
                }

                tbody.innerHTML += `
                    <tr>
                        <td style="padding-left:36px;">
                            ${d.detail_pemeriksaan}
                        </td>

                        <td style="text-align:center;">
                            <input type="number"
                                   class="input-nilai"
                                   data-detail-id="${d.lab_pemeriksaan_detail_id}"
                                   value="${d.nilai !== null ? d.nilai : ""}"
                                   oninput="hitungFlag(this)"
                                   onblur="hitungFlag(this)"
                                   onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">
                        </td>

                        <td style="text-align:center;">
                            ${d.satuan ?? "-"}
                        </td>

                        <td style="text-align:center;">
                            ${d.rujukan ?? "-"}
                        </td>

                        <td style="text-align:center;" class="col-flag">
                            ${d.flag ?? ""}
                        </td>
                    </tr>
                `;
            });

            // =========================
            // 3️⃣ TAMPILKAN POPUP
            // =========================
            popup.classList.remove("hidden");

            // =========================
            // 🔥 HITUNG FLAG SAAT LOAD
            // =========================
            setTimeout(() => {
                document
                    .querySelectorAll("#tbodyPemeriksaan .input-nilai")
                    .forEach(input => {
                        if (input.value !== "") {
                            hitungFlag(input);
                        }
                    });
            }, 0);

        })
        .catch(err => {
            console.error(err);
            Swal.fire("Error", "Gagal memuat hasil lab", "error");
        });
}





function closePopupLab() {
    document.getElementById("popupLab").classList.add("hidden");
}

function hitungFlag(input) {
    const nilai = parseFloat(input.value);
    if (isNaN(nilai)) return;

    const row = input.closest("tr");

    // ambil teks nilai rujukan (contoh: "70.00 - 140.00")
    const rujukanText =
        row.querySelector("td:nth-child(4)")?.innerText || "";

    let min = null;
    let max = null;

    if (rujukanText.includes("-")) {
        const parts = rujukanText.split("-").map(v => parseFloat(v.trim()));
        min = parts[0];
        max = parts[1];
    }

    let flag = "";

    if (min !== null && nilai < min) {
        flag = "L";
    } else if (max !== null && nilai > max) {
        flag = "H";
    } else if (min !== null || max !== null) {
        flag = "N";
    }

    const flagCell = row.querySelector(".col-flag");
    if (!flagCell) return;

    /* =========================
       RESET WARNA & CLASS
    ========================= */
    flagCell.classList.remove("flag-H", "flag-L", "flag-N");
    row.classList.remove("row-flag-H", "row-flag-L", "row-flag-N");

    /* =========================
       SET FLAG + WARNA
    ========================= */
    if (flag) {
        flagCell.innerText = flag;
        flagCell.classList.add(`flag-${flag}`);
        row.classList.add(`row-flag-${flag}`);
    } else {
        flagCell.innerText = "";
    }
}


function simpanHasilLab() {

    const labHasilId =
        document.getElementById("popupLab").dataset.labHasilId;

    if (!labHasilId) {
        Swal.fire("Error", "lab_hasil_id tidak ditemukan", "error");
        return;
    }

    const rows = document.querySelectorAll("#tbodyPemeriksaan tr");
    const items = [];

    rows.forEach(row => {
        const input = row.querySelector(".input-nilai");
        const flagCell = row.querySelector(".col-flag");

        if (!input) return;

        if (input.value === "") return;

        items.push({
            lab_pemeriksaan_detail_id: Number(input.dataset.detailId),
            nilai_hasil: Number(input.value),
            flag: flagCell?.innerText || ""
        });
    });

    if (items.length === 0) {
        Swal.fire("Perhatian", "Tidak ada nilai yang diisi", "warning");
        return;
    }

    fetch("/api/laboratorium/hasil_lab/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            lab_hasil_id: Number(labHasilId),
            items: items
        })
    })
    .then(res => res.json())
    .then(res => {
        if (!res.success) throw res.message;

        Swal.fire("Berhasil", "Hasil lab disimpan", "success");
    })
    .catch(err => {
        Swal.fire("Gagal", err.toString(), "error");
    });
}

function printHasilLab() {

    // ambil data dari header print (SUDAH ADA)
    const tglPemeriksaan =
        document.getElementById('p_tgl_pemeriksaan')?.innerText;

    const dokterPengirim =
        document.getElementById('p_dokter')?.innerText;

    // format tanggal indo
    const tanggalIndo = formatTanggalIndo(tglPemeriksaan);

    // 🔥 INI BARIS LU TARO DI SINI
    document.getElementById('p_ttd_tanggal').innerText = tanggalIndo;
    document.getElementById('p_ttd_dokter').innerText  = dokterPengirim;

    // terakhir
    window.print();
}



function formatTanggalIndo(tgl) {
    if (!tgl) return '';
    const bulan = [
        'Januari','Februari','Maret','April','Mei','Juni',
        'Juli','Agustus','September','Oktober','November','Desember'
    ];
    const d = new Date(tgl);
    return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
}
