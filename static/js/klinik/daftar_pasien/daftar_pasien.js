console.log("deleteSOAP loaded:", typeof deleteSOAP);

// ================= STORAGE =================
let sortNoAntrian = "asc";
let diagnosa10List = [];
let diagnosa9List = [];
let resepList = [];
let currentKunjunganID = null; // 🔥 penting utk SOAP
let editingSoapId = null;
let SOAP_TEMPLATE = "";
let currentPasienMeta = null; // 🔥 WAJIB UNTUK RIWAYAT & TINDAKAN
let orderLabList = [];



function startSoapLoading() {
    const loading = document.getElementById("soap-loading");
    const btnSave = document.getElementById("btnSaveSOAP");

    if (btnSave) btnSave.disabled = true;
    if (loading) {
    loading.style.display = "flex";
    loading.classList.add("show"); // 🔥 INI TAMBAHAN
    }


    // 🔥 KUNCI SCROLL
    document.body.style.overflow = "hidden";
}

function isEmpty(val) {
  return val === null || val === undefined || val === "" || val === 0;
}


function stopSoapLoading() {
    const loading = document.getElementById("soap-loading");
    const btnSave = document.getElementById("btnSaveSOAP");

    if (btnSave) btnSave.disabled = false;
    if (loading) loading.style.display = "none";

    // 🔓 BUKA SCROLL LAGI
    document.body.style.overflow = "auto";
}



function formatDateSOAP() {
    const d = new Date();
    const pad = n => n.toString().padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T`
         + `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}



// ================= DOM READY =================
document.addEventListener("DOMContentLoaded", () => {
    setDefaultTanggal();
    loadFilters();
    loadPasien();
    initSOAPPopup();


    document.getElementById("filterSearch").addEventListener("keyup", () => {
        clearTimeout(window.typingTimer);
        window.typingTimer = setTimeout(loadPasien, 300);
    });

    ["filterStart", "filterEnd"].forEach(id => {
        document.getElementById(id).addEventListener("change", loadPasien);
    });

    document.getElementById("closePanelBtn").addEventListener("click", closePanelPeriksa);
});

document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("btnCloseViewSOAP");
    if (btn) {
        btn.onclick = () => {
            document.getElementById("viewSOAPPopup")?.classList.add("hidden");
        };
    }
});


document.addEventListener("click", (e) => {
  const btn = e.target.closest("#btnRiwayat");
  if (!btn) return;

  if (!currentPasienMeta?.pasien_id || !currentKunjunganID) {
    console.warn("Pasien / kunjungan belum siap");
    return;
  }

  openRiwayatPopup(currentPasienMeta.pasien_id, true);
});

function openPanelPeriksa(d) {

    const status = (d.status || "").toUpperCase();

    // =========================
    // CEK STATUS LUNAS
    // =========================
    if (status === "LUNAS") {
        return Swal.fire({
            icon: "info",
            title: "Transaksi Ditutup",
            text: "Pasien sudah LUNAS dan tidak dapat diperiksa kembali.",
            didOpen: () => {
                document.querySelector('.swal2-container').style.zIndex = '99999';
            }
        });
    }

    // =========================
    // MASUK PEMERIKSAAN (SATUSEHAT)
    // =========================
    kirimMasukPemeriksaan(d.kunjunganid);

    // =========================
    // STATE GLOBAL
    // =========================
    currentKunjunganID = d.kunjunganid;

    currentPasienMeta = {
        pasien_id: d.pasienid,
        nama: d.nama,
        no_rm: d.rm,

        // 🔥 METADATA WAJIB UNTUK TINDAKAN
        ruanganid: d.ruanganid,
        instalasiid: d.instalasiid,
        dokterid: d.dokterid,
        carabayarid: d.carabayarid,
        penjaminid: d.penjaminid,
        kelasid: d.kelasid
    };

    console.log("STATE:", currentPasienMeta, currentKunjunganID);

    // =========================
    // RESET TINDAKAN
    // =========================
    const tbody = document.getElementById("tbodyTindakan");
    if (tbody) tbody.innerHTML = "";

    const totalEl = document.getElementById("totalBiayaTindakan");
    if (totalEl) totalEl.innerText = "0";

    // =========================
    // PINDAH KE TAB CATATAN
    // =========================
    const tabCatatan = document.querySelector('[data-tab="tabCatatan"]');
    if (tabCatatan) tabCatatan.click();

    // =========================
    // ISI PANEL HEADER
    // =========================
    panelPasienNama.innerText = d.nama;
    panelPasienRM.innerText = d.rm;
    panelPasienRuangan.innerText = d.ruangan;
    panelPasienDokter.innerText = d.dokter;
    panelPasienCaraBayar.innerText = d.carabayar;
    panelPasienPenjamin.innerText = d.penjamin;
    panelPasienKunjungan.innerText = d.kunjungan;
    panelPasienTanggal.innerText = d.tanggal;

    // =========================
    // TAMPILKAN PANEL
    // =========================
    panelPeriksa.classList.remove("hidden");
    setTimeout(() => panelPeriksa.classList.add("show"), 10);

    // =========================
    // LOAD DATA
    // =========================
    loadTindakan(currentKunjunganID);
    loadSOAPHistory(currentKunjunganID);
}
// ================= FILTER =================
function setDefaultTanggal() {
    const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta"});
    filterStart.value = today;
    filterEnd.value = today;
}

async function loadFilters() {
    try {
        const res = await fetch("/api/klinik/filter");
        const data = await res.json();

        filterRuangan.innerHTML = `<option value="">Semua Ruangan</option>`;
        filterDokter.innerHTML = `<option value="">Semua Dokter</option>`;

        data.ruangan.forEach(r => filterRuangan.innerHTML += `<option value="${r.id}">${r.nama}</option>`);
        data.dokter.forEach(d => filterDokter.innerHTML += `<option value="${d.id}">${d.nama}</option>`);

    } catch (err) { console.error(err); }
}

// ================= LOAD PASIEN =================
async function loadPasien() {
    const url = `/api/klinik/pasien?search=${encodeURIComponent(filterSearch.value)}
        &ruangan=${filterRuangan.value}
        &dokter=${filterDokter.value}
        &start_date=${filterStart.value}
        &end_date=${filterEnd.value}
        &sort_antrian=${sortNoAntrian}`; // 🔥 TAMBAHAN SAJA

    try {
        const res = await fetch(url);
        const data = await res.json();
        const tbody = pasienKlinikTableBody;

        tbody.innerHTML = data.length
            ? ""
            : `<tr><td colspan="10" style="text-align:center;">Tidak ada pasien ditemukan</td></tr>`;

        data.forEach(row => {
            const status = row.status_antrian?.toUpperCase() || "-";
            const isLunas = status === "LUNAS";

            const badgeClass = {
                "ANTRIAN": "status-antrian",
                "DIPANGGIL": "status-dipanggil",
                "SUDAH DIPERIKSA": "status-selesai",
                "BATAL": "status-batal",
                "LUNAS": "status-lunas"
            }[status] || "status-antrian";

            const btnPeriksa = isLunas
                ? `
                    <button class="btn-periksa disabled"
                        title="Transaksi sudah LUNAS"
                        disabled>
                        🩺
                    </button>
                  `
                : `
                    <button class="btn-periksa"
                        data-pasienid="${row.pasien_id}"
                        data-status="${row.status_antrian}"
                        data-nama="${row.nama_lengkap}"
                        data-rm="${row.no_rm}"
                        data-ruangan="${row.ruangan}"
                        data-ruanganid="${row.ruangan_id}"
                        data-dokter="${row.dokter}"
                        data-dokterid="${row.dokter_id}"
                        data-carabayar="${row.carabayar}"
                        data-carabayarid="${row.cara_bayar_id}"
                        data-penjamin="${row.penjamin}"
                        data-penjaminid="${row.penjamin_id}"
                        data-kelasid="${row.kelas_pelayanan_id}"
                        data-instalasid="${row.instalasi_id}"
                        data-kunjungan="${row.nomor_kunjungan}"
                        data-tanggal="${row.tanggal}"
                        data-kunjunganid="${row.kunjungan_id}"
                        data-instalasiid="${row.instalasi_id}">
                        🩺
                    </button>
                  `;

            tbody.innerHTML += `
                <tr>
                    <td style="text-align:center;">
                        <button class="btn-call"
                        data-id="${row.kunjungan_id}"
                        data-nomor="${row.nomor_antrian}"
                        data-nama="${row.nama_lengkap}"
                        data-ruang="${row.ruangan}"
                        data-status="${row.status_antrian}">
                        🔊
                        </button>

                    </td>
                    <td>${row.nomor_antrian}</td>
                    <td>${row.nomor_kunjungan}</td>
                    <td>${row.ruangan}</td>
                    <td>
                    <a href="#" class="link-riwayat-rm" data-pasienid="${row.pasien_id}"
                    title="Lihat seluruh riwayat SOAP pasien">${row.no_rm}</a>
                    </td>
                    <td>${row.nama_lengkap}</td>
                    <td>${row.dokter}</td>
                    <td>${row.penjamin}</td>
                    <td>
                        <span class="status-badge ${badgeClass}">
                            ${status}
                        </span>
                    </td>
                    <td style="text-align:center;">
                        ${btnPeriksa}
                    </td>
                </tr>
            `;
        });

    } catch (err) {
        console.error("❌ loadPasien error:", err);
    }
}



// ================= PANEL =================
document.addEventListener("click", e => {
    if (!e.target.classList.contains("btn-periksa")) return;

    const d = e.target.dataset;

    if ((d.status || "").toUpperCase() === "LUNAS") {
        return Swal.fire("Info", "Transaksi sudah ditutup", "info");
    }

    openPanelPeriksa(d);
});


// ================= LOAD SOAP HISTORY =================
async function loadSOAPHistory(kunjungan_id) {
    const container = document.getElementById("soapListContainer");
    const emptyNote = document.querySelector(".placeholder-note");

    container.innerHTML = "Loading...";

    function formatTanggalIndo(tanggal) {
        if (!tanggal) return "-";

        const parts = String(tanggal).split(" ");
        if (parts.length < 5) return tanggal;

        const day = parts[1];
        const monthEng = parts[2].replace(",", "");
        const year = parts[3];
        const time = parts[4];

        const bulanMap = {
            Jan: "Januari", Feb: "Februari", Mar: "Maret", Apr: "April",
            May: "Mei", Jun: "Juni", Jul: "Juli", Aug: "Agustus",
            Sep: "September", Oct: "Oktober", Nov: "November", Dec: "Desember"
        };

        return `${day} ${bulanMap[monthEng] || monthEng} ${year} pukul ${time}`;
    }

    try {
        const res = await fetch(`/api/klinik/soap/list/${kunjungan_id}`);
        const data = await res.json();

        if (!data.length) {
            container.innerHTML = "";
            emptyNote.style.display = "block";
            document.getElementById("iconViewSOAP")?.classList.add("hidden");
            return;
        }

        emptyNote.style.display = "none";

        // =========================
        // RENDER SOAP CARD
        // =========================
        container.innerHTML = data.map(item => `
            <div class="soap-card">

                <div class="soap-header">
                    <strong>SOAP - ${item.ruangan} - ${formatTanggalIndo(item.tanggal)}</strong>

                    <div class="soap-actions">
                        ${CAN_EDIT ? `
                            <img src="${ICON_PENCIL}" class="soap-icon"
                                 title="Edit SOAP"
                                 onclick="editSOAP(${item.soap_id})">
                        ` : ""}

                        ${CAN_DELETE ? `
                            <img src="${ICON_HAPUS}" class="soap-icon"
                                 title="Hapus SOAP"
                                 onclick="deleteSOAP(${item.soap_id})">
                        ` : ""}
                    </div>
                </div>

                ${item.anamnesa?.trim() ? `
                    <div class="soap-text">
                        <strong>Anamnesa:</strong><br>${item.anamnesa}
                    </div>
                ` : ""}

                ${item.alergi_obat || item.alergi_makanan ? `
                    <div class="soap-section">
                        <strong>Alergi:</strong><br>
                        ${item.alergi_obat ? `• Obat: ${item.alergi_obat}` : ""}
                        ${item.alergi_makanan ? `<br>• Makanan: ${item.alergi_makanan}` : ""}
                    </div>
                ` : ""}

                ${item.fisik ? `
                    <div>
                        <strong>Pemeriksaan Fisik:</strong>
                        ${item.fisik.td_sistolik || item.fisik.td_diastolik ? ` TD: ${item.fisik.td_sistolik || 0}/${item.fisik.td_diastolik || 0}` : ""}
                        ${item.fisik.nadi ? ` Nadi: ${item.fisik.nadi}` : ""}
                        ${item.fisik.rr ? ` RR: ${item.fisik.rr}` : ""}
                        ${item.fisik.suhu ? ` Suhu: ${Number(item.fisik.suhu).toFixed(2).replace(".", ",")}` : ""}
                        ${item.fisik.bb || item.fisik.tb ? ` BB/TB: ${item.fisik.bb || 0}/${item.fisik.tb || 0}` : ""}
                    </div>
                    ${item.fisik.catatan_fisik?.trim() ? `
                        <div class="soap-text">
                            <em>Keterangan Fisik:</em><br>${item.fisik.catatan_fisik}
                        </div>
                    ` : ""}
                ` : ""}

                ${item.diagnosa10?.length ? `
                    <div class="soap-section">
                        <strong>ICD-10:</strong><br>
                        ${item.diagnosa10.map(d => `• ${d.kode} - ${d.nama} (${d.kelompok})`).join("<br>")}
                    </div>
                ` : ""}

                ${item.diagnosa9?.length ? `
                    <div class="soap-section">
                        <strong>ICD-9:</strong><br>
                        ${item.diagnosa9.map(d => `• ${d.kode} - ${d.nama}`).join("<br>")}
                    </div>
                ` : ""}

                ${item.resep?.length ? `
                    <div class="soap-section">
                        <strong>Resep:</strong><br>
                        ${item.resep.map(r => `• ${r.nama} ${r.qty} (${r.signa})`).join("<br>")}
                    </div>
                ` : ""}

                <!-- 🔥 LAB -->
                <div class="soap-section soap-lab" data-soap-id="${item.soap_id}"></div>

            </div>
        `).join("");

        // =========================
        // 🔥 LOAD LAB PER SOAP (STEP 2)
        // =========================
        container.querySelectorAll(".soap-lab").forEach(el => {
            loadLabBySOAP(el, el.dataset.soapId);
        });

        // ===========================
        // ICON VIEW SOAP
        // ===========================
        const iconView = document.getElementById("iconViewSOAP");
        if (iconView) {
            iconView.onclick = () => openSOAPViewer(currentKunjunganID);
            iconView.classList.remove("hidden");
        }

    } catch (err) {
        console.error(err);
        container.innerHTML = "Gagal mengambil riwayat SOAP!";
    }
}





function closePanelPeriksa() {
    panelPeriksa.classList.remove("show");
    setTimeout(() => panelPeriksa.classList.add("hidden"), 200);
}

// ================= ALERGI =================
function initAlergiToggle(scope) {
    ["alergiObat", "alergiMakanan"].forEach(group => {
        const radios = scope.querySelectorAll(`input[name="${group}"]`);
        const txt = scope.querySelector(`#input${group.charAt(0).toUpperCase() + group.slice(1)}`);
        if (!txt) return;

        radios.forEach(r => r.addEventListener("change", () => {
            txt.classList.toggle("hidden", r.value !== "ya");
            if (r.value !== "ya") txt.value = "";
        }));
    });
}

// ================= PEMERIKSAAN FISIK ENTER NAV =================
// ================= PEMERIKSAAN FISIK ENTER NAV =================
function setupPemeriksaanFisikNavigation(scope) {
    const fields = [
        "#inputTD_Sistolik",
        "#inputTD_Diastolik",
        "#inputNadi",
        "#inputRR",
        "#inputSuhu",
        "#inputBB",
        "#inputTB",
        "#inputCatatanFisik"
    ];

    fields.forEach((sel, i) => {
        const field = scope.querySelector(sel);
        const next = scope.querySelector(fields[i + 1]);
        if (!field) return;

        field.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                if (e.target.tagName === "TEXTAREA") return;

                e.preventDefault();

                // 🔥 Delay kecil agar formatter selesai dulu
                setTimeout(() => {
                    if (next) {
                        next.focus();
                        next.select && next.select();
                    }
                }, 30);
            }
        });
    });
}


// ================= AUTOCOMPLETE ICD =================
function setupSOAPAutocomplete(scope) {

    const configs = [
        {
            input: "#diagnosaXInput",
            dropdown: "#diagnosaXDropdown",
            url: "/api/diagnosa_x/search",
            list: () => diagnosa10List
        },
        {
            input: "#diagnosaIXInput",
            dropdown: "#diagnosaIXDropdown",
            url: "/api/diagnosa_ix/search",
            list: () => diagnosa9List
        }
    ];

    configs.forEach(cfg => {

        const input = scope.querySelector(cfg.input);
        const dropdown = scope.querySelector(cfg.dropdown);
        if (!input || !dropdown) return;

        let controller = null;
        let items = [];
        let currentIndex = -1;

        async function search() {
            const keyword = input.value.trim();

            if (keyword.length < 2) {
                dropdown.style.display = "none";
                dropdown.innerHTML = "";
                items = [];
                currentIndex = -1;
                return;
            }

            if (controller) controller.abort();
            controller = new AbortController();

            try {
                const res = await fetch(
                    `${cfg.url}?q=${encodeURIComponent(keyword)}`,
                    { signal: controller.signal }
                );

                if (!res.ok) return;

                items = await res.json();
                dropdown.innerHTML = "";
                currentIndex = -1;

                if (!items.length) {
                    dropdown.style.display = "none";
                    return;
                }

                items.forEach((item, i) => {
                    const div = document.createElement("div");
                    div.className = "diag-item";
                    div.textContent = `${item.kode} - ${item.nama}`;
                    div.onclick = () => select(i);
                    dropdown.appendChild(div);
                });

                dropdown.style.display = "block";

            } catch (err) {
                if (err.name !== "AbortError") console.error(err);
            }
        }

        function select(i) {
            if (!items[i]) return;

            cfg.list().push({
                ...items[i],
                kelompok: "utama"
            });

            renderDiagnosaTables();
            input.value = "";
            dropdown.style.display = "none";
            items = [];
            currentIndex = -1;
        }

        function highlight() {
            const opts = dropdown.querySelectorAll(".diag-item");
            opts.forEach(o => o.classList.remove("active"));

            if (opts[currentIndex]) {
                opts[currentIndex].classList.add("active");
                opts[currentIndex].scrollIntoView({ block: "nearest" });
            }
        }

        // 🔍 INPUT
        input.addEventListener("input", search);

        // ⌨️ KEYBOARD NAVIGATION
        input.addEventListener("keydown", e => {
            if (dropdown.style.display !== "block") return;

            if (e.key === "ArrowDown") {
                currentIndex = Math.min(currentIndex + 1, items.length - 1);
                highlight();
                e.preventDefault();
            }

            if (e.key === "ArrowUp") {
                currentIndex = Math.max(currentIndex - 1, 0);
                highlight();
                e.preventDefault();
            }

            if (e.key === "Enter") {
                if (currentIndex >= 0) select(currentIndex);
                else if (items.length) select(0);
                e.preventDefault();
            }
        });

        // klik luar → tutup
        document.addEventListener("click", e => {
            if (!input.contains(e.target) && !dropdown.contains(e.target)) {
                dropdown.style.display = "none";
            }
        });
    });
}



function renderDiagnosaTables() {
    renderTable("#diagnosa10TableBody", diagnosa10List, true);
    renderTable("#diagnosa9TableBody", diagnosa9List, true);
}

function renderTable(selector, list, showKelompok) {
    const tb = document.querySelector(selector);
    if (!tb) return;

    if (!list.length) {
        tb.innerHTML = `<tr><td colspan="${showKelompok ? 5 : 4}" style="text-align:center;">Belum ada data</td></tr>`;
        return;
    }

    tb.innerHTML = list.map((e, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${e.kode}</td>
            <td>${e.nama}</td>
            ${showKelompok ? `
            <td>
                <select class="kelompok-select" onchange="updateKelompokDiagnosa('${selector}', ${i}, this.value)">
                    <option value="utama" ${e.kelompok === "utama" ? "selected" : ""}>Diagnosa Utama</option>
                    <option value="sekunder" ${e.kelompok === "sekunder" ? "selected" : ""}>Diagnosa Sekunder</option>
                </select>
            </td>` : ""}
            <td><button class="btn-hapus-row" onclick="removeDiagnosa('${selector}', ${i})">🗑</button></td>
        </tr>
    `).join("");
}

function updateKelompokDiagnosa(selector, i, v) {
    const list = selector.includes("10") ? diagnosa10List : diagnosa9List;
    list[i].kelompok = v;
}

function removeDiagnosa(selector, i) {
    (selector.includes("10") ? diagnosa10List : diagnosa9List).splice(i, 1);
    renderDiagnosaTables();
}

// ================= AUTOCOMPLETE OBAT =================
function setupObatAutocomplete(scope) {
    const input   = scope.querySelector("#inputNamaObat");
    const dropdown = scope.querySelector("#dropdownObat");
    const qty     = scope.querySelector("#inputJumlahObat");
    const signa   = scope.querySelector("#inputDosis");

    if (!input || !dropdown || !qty || !signa) return;

    let currentIndex = -1;
    let items = [];

    // ================= SEARCH OBAT =================
    async function search() {
        const q = input.value.trim();
        if (!q) {
            dropdown.style.display = "none";
            return;
        }

        const res = await fetch(`/api/obat/search?q=${encodeURIComponent(q)}`);
        items = await res.json();

        dropdown.innerHTML = "";
        currentIndex = -1;

        items.forEach((item, i) => {
            const opt = document.createElement("div");
            opt.className = "dropdown-item";
            opt.innerHTML = `
                ${item.nama}
                <span style="float:right;font-size:11px;">Stok:${item.stok}</span>
            `;
            opt.onclick = () => select(i);
            dropdown.appendChild(opt);
        });

        dropdown.style.display = items.length ? "block" : "none";
    }

    // ================= SELECT ITEM =================
    function select(i) {
        if (!items[i]) return;
        input.value = items[i].nama;
        input.dataset.obatId = items[i].id;
        dropdown.style.display = "none";
        // 🔥 WAJIB delay + fokus ke QTY BARIS YANG BENAR
        
        setTimeout(() => {
            qty.removeAttribute("disabled"); // jaga-jaga
            qty.focus();
            qty.select();
        }, 50);
    }


    // ================= HIGHLIGHT =================
    function highlight() {
        const opts = dropdown.querySelectorAll(".dropdown-item");
        opts.forEach(o => o.classList.remove("active"));
        if (opts[currentIndex]) {
            opts[currentIndex].classList.add("active");
            opts[currentIndex].scrollIntoView({ block: "nearest" });
        }
    }

    // ================= INPUT EVENTS =================
    input.addEventListener("input", search);

    input.addEventListener("keydown", e => {
        if (dropdown.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            currentIndex = Math.min(currentIndex + 1, items.length - 1);
            highlight();
            e.preventDefault();
        }

        if (e.key === "ArrowUp") {
            currentIndex = Math.max(currentIndex - 1, 0);
            highlight();
            e.preventDefault();
        }

        if (e.key === "Enter") {
            if (currentIndex >= 0) select(currentIndex);
            else if (items.length > 0) select(0);
            e.preventDefault();
        }
    });

    // ================= ENTER FLOW =================
    // Enter di Qty → ke Signa
    qty.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();
            signa.focus();
            signa.select();
        }
    });

    // Enter di Signa → simpan obat
    signa.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();
            addObat();
        }
    });

    // ================= SIMPAN OBAT =================
    function addObat() {
        const id    = input.dataset.obatId;
        const nama  = input.value.trim();
        const q     = parseInt(qty.value);
        const s     = signa.value.trim();

        if (!id) return alert("Pilih obat dari daftar");
        if (!q || q <= 0) return alert("Qty wajib diisi");
        if (!s) return alert("Signa wajib diisi");

        resepList.push({ id, nama, qty: q, signa: s });
        renderResep();

        // reset input
        input.value = "";
        qty.value = "";
        signa.value = "";
        delete input.dataset.obatId;

        input.focus();
    }

    // ================= CLICK OUTSIDE =================
    document.addEventListener("click", e => {
        if (!scope.contains(e.target)) {
            dropdown.style.display = "none";
        }
    });
}

function setupObatAutocompleteRacikan(row) {
    const inputObat     = row.querySelector(".inputRacikanObat");
    const dropdown      = row.querySelector(".autocomplete-dropdown");
    const inputKekuatan = row.querySelector(".inputRacikanKekuatan");
    const inputQty      = row.querySelector(".inputRacikanQty");
    const inputTotal    = row.querySelector(".inputRacikanTotalKekuatan");


    if (!input || !qty || !dropdown) return;

    let items = [];
    let currentIndex = -1;

    async function search() {
        const q = input.value.trim();
        if (!q) {
            dropdown.style.display = "none";
            return;
        }

        const res = await fetch(`/api/obat/search?q=${encodeURIComponent(q)}`);
        items = await res.json();

        dropdown.innerHTML = "";
        currentIndex = -1;

        items.forEach((item, i) => {
            const div = document.createElement("div");
            div.className = "dropdown-item";
            div.innerHTML = `
                ${item.nama}
                <span style="float:right;font-size:11px;">Stok:${item.stok}</span>
            `;
            div.onclick = () => select(i);
            dropdown.appendChild(div);
        });

        dropdown.style.display = items.length ? "block" : "none";
    }

    function select(i) {
        if (!items[i]) return;

        input.value = items[i].nama;
        input.dataset.obatId = items[i].id;
        dropdown.style.display = "none";

        // 🔥 Fokus ke QTY
        setTimeout(() => {
            qty.focus();
            qty.select();
        }, 50);
    }

    input.addEventListener("input", search);

    input.addEventListener("keydown", e => {
        if (dropdown.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            currentIndex = Math.min(currentIndex + 1, items.length - 1);
            highlight();
            e.preventDefault();
        }

        if (e.key === "ArrowUp") {
            currentIndex = Math.max(currentIndex - 1, 0);
            highlight();
            e.preventDefault();
        }

        if (e.key === "Enter") {
            if (currentIndex >= 0) select(currentIndex);
            else if (items.length) select(0);
            e.preventDefault();
        }
    });

    function highlight() {
        const opts = dropdown.querySelectorAll(".dropdown-item");
        opts.forEach(o => o.classList.remove("active"));
        if (opts[currentIndex]) {
            opts[currentIndex].classList.add("active");
            opts[currentIndex].scrollIntoView({ block: "nearest" });
        }
    }
}




function bindObatAutocompleteSingle(input, dropdown, onSelect) {
    let currentIndex = -1;
    let items = [];

    async function search() {
        const q = input.value.trim();
        if (!q) {
            dropdown.style.display = "none";
            return;
        }

        const res = await fetch(`/api/obat/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();

        dropdown.innerHTML = "";
        items = data;
        currentIndex = -1;

        data.forEach((item, i) => {
            const opt = document.createElement("div");
            opt.className = "dropdown-item";
            opt.innerHTML = `
                ${item.nama}
                <span style="float:right;font-size:11px;">Stok:${item.stok}</span>
            `;
            opt.onclick = () => select(i);
            dropdown.appendChild(opt);
        });

        dropdown.style.display = data.length ? "block" : "none";
    }

    function select(i) {
        if (!items[i]) return;
        onSelect(items[i]);
        dropdown.style.display = "none";
    }

    function highlight() {
        const opts = dropdown.querySelectorAll(".dropdown-item");
        opts.forEach(o => o.classList.remove("active"));
        if (opts[currentIndex]) {
            opts[currentIndex].classList.add("active");
            opts[currentIndex].scrollIntoView({ block: "nearest" });
        }
    }

    input.addEventListener("input", search);

    input.addEventListener("keydown", e => {
        if (dropdown.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            currentIndex = Math.min(currentIndex + 1, items.length - 1);
            highlight();
            e.preventDefault();
        }
        if (e.key === "ArrowUp") {
            currentIndex = Math.max(currentIndex - 1, 0);
            highlight();
            e.preventDefault();
        }
        if (e.key === "Enter") {
            if (currentIndex >= 0) select(currentIndex);
            else if (items.length) select(0);
            e.preventDefault();
        }
    });

    document.addEventListener("click", e => {
        if (!input.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.style.display = "none";
        }
    });
}

function buildResepView() {
    const view = [];
    const racikanMap = {};

    resepList.forEach((r, index) => {
        if (!r.is_racikan) {
            view.push({
                type: "single",
                index,
                data: r
            });
        } else {
            if (!racikanMap[r.racikan_group_id]) {
                racikanMap[r.racikan_group_id] = {
                    type: "racikan",
                    group_id: r.racikan_group_id,
                    nama: r.nama_racikan,
                    signa: r.signa,
                    qty: r.qty,
                    indexes: []
                };
                view.push(racikanMap[r.racikan_group_id]);
            }
            racikanMap[r.racikan_group_id].indexes.push(index);
        }
    });

    return view;
}

function renderResep() {
    const tb = document.querySelector("#tableResepBody");
    if (!tb) return;

    if (!resepList.length) {
        tb.innerHTML = `<tr><td colspan="5" style="text-align:center;">Belum ada resep</td></tr>`;
        return;
    }

    const view = buildResepView();

    tb.innerHTML = view.map((row, i) => {
        if (row.type === "single") {
            const r = row.data;
            return `
                <tr>
                    <td>${i + 1}</td>
                    <td>${r.nama}</td>
                    <td class="editable" data-index="${row.index}" data-field="qty">${r.qty}</td>
                    <td class="editable" data-index="${row.index}" data-field="signa">${r.signa.toUpperCase()}</td>
                    <td>
                        <button class="btn-hapus-row" onclick="removeResep(${row.index})">🗑</button>
                    </td>
                </tr>
            `;
        } else {
            return `
                <tr class="row-racikan">
                    <td>${i + 1}</td>
                    <td><strong>${row.nama.toUpperCase()}</strong> <small>(Racikan)</small></td>
                    <td>${row.qty}</td>
                    <td>${row.signa.toUpperCase()}</td>
                    <td>
                        <button class="btn-hapus-row" onclick="removeRacikan(${row.group_id})">🗑</button>
                    </td>
                </tr>
            `;
        }
    }).join("");

    enableEditableCells();
}


function removeResep(i) {
    resepList.splice(i, 1);
    renderResep();
}

function enableEditableCells() {
    document.querySelectorAll("#tableResepBody td.editable").forEach(cell => {
        cell.onclick = () => {
            if (cell.querySelector("input")) return;

            const index = cell.dataset.index;
            const field = cell.dataset.field;
            const oldVal = resepList[index][field];

            const input = document.createElement("input");
            input.type = field === "qty" ? "number" : "text";
            input.value = oldVal;
            input.style.width = "90%";
            input.step = field === "qty" ? "0.01" : undefined;
            input.inputMode = field === "qty" ? "decimal" : undefined;

            cell.innerHTML = "";
            cell.appendChild(input);
            input.focus();
            input.select();

            function save() {
                const raw = input.value.trim().replace(",", ".");
                const num = Number(raw);

                if (isNaN(num)) {
                    cancel();
                    return;
                }

                if (field === "qty" && num <= 0) {
                    cancel();
                    return;
                }

                // 🔥 paksa 2 angka di belakang koma
                const fixed = field === "qty"
                    ? num.toFixed(2)
                    : raw;

                // simpan ke data
                resepList[index][field] = fixed;

                // render ke cell
                cell.innerHTML = fixed;
            }

            function cancel() {
                cell.innerHTML = oldVal;
            }

            input.addEventListener("keydown", e => {
                if (e.key === "Enter") save();
                if (e.key === "Escape") cancel();
            });

            input.addEventListener("blur", save);
        };
    });
}


// ================= POPUP SOAP =================
function initSOAPPopup() {
    const popup = popupSOAP;
    const body = popupSOAPBody;
    const addBtn = btnAddSOAP;

    // simpan template awal
    SOAP_TEMPLATE = body.innerHTML;

    addBtn.onclick = () => {
        editingSoapId = null;

        // reset tombol
        document.getElementById("btnSaveSOAP").classList.remove("hidden");
        document.getElementById("btnUpdateSOAP").classList.add("hidden");

        // inject ulang isi popup
        body.innerHTML = SOAP_TEMPLATE;
        setupLabAutocomplete(body);
        initLabListPopup(body);

        // reset data
        resetSOAPLabState();

        diagnosa10List = [];
        diagnosa9List = [];
        resepList = [];

        renderDiagnosaTables();
        renderResep();

        // set tanggal default
        const tanggalInput = body.querySelector("#inputTanggalSOAP");
        if (tanggalInput) {
            tanggalInput.value = formatDateSOAP();
        }

        /* =========================
           INIT LOGIC RESEP
        ========================== */

        // toggle non-racikan / racikan
        initResepToggle(body);

        // aktifkan tombol "+ Tambah Obat Racikan"
        initTambahObatRacikan(body);
        initHeaderRacikanNavigation();


        // pastikan minimal ada 1 baris racikan saat mode racikan
        const list = body.querySelector("#racikanKomposisiList");
        if (list && list.children.length === 0) {
            tambahBarisObatRacikan(list);
        }

        // aktifkan tombol "✓ Tambahkan Racikan ke Resep"
        const btnSimpanRacikan = body.querySelector("#btnSimpanRacikan");
        if (btnSimpanRacikan) {
            btnSimpanRacikan.onclick = simpanRacikanKeResep;
        }

        /* =========================
           INIT SECTION LAIN
        ========================== */

        popup.style.display = "flex";
        popup.classList.remove("hidden");
        document.body.style.overflow = "hidden";

        initAlergiToggle(body);
        setupSOAPAutocomplete(body);
        setupObatAutocomplete(body);
        setupPemeriksaanFisikNavigation(body);
        

        // rebind tombol simpan SOAP
        setTimeout(() => {
            const btnSave = document.querySelector("#btnSaveSOAP");
            if (btnSave) {
                btnSave.onclick = saveSOAP;
            }
        }, 100);
    };

    // tombol close popup
    const closeBtn = btnCloseSOAP;
    if (closeBtn) {
        closeBtn.onclick = () => {
            popup.classList.add("hidden");
            popup.style.display = "none";
            document.body.style.overflow = "auto";
        };
    }
}


// ================= ANTRIAN SUARA =================
async function panggilAntrian(id, nomor, nama, ruang) {
    await fetch(`/api/klinik/panggil/${id}`, { method: "POST" });
    const v = new SpeechSynthesisUtterance(
        `Nomor antrian ${nomor}, atas nama ${nama}, menuju ${ruang}`
    );
    v.lang = "id-ID";
    speechSynthesis.speak(v);
    loadPasien();
}


// ================= SAVE SOAP =================
async function saveSOAP() {
    startSoapLoading(); // 🔥 WAJIB PALING ATAS
    

    // 🔥 FORMAT ULANG SUHU / BB / TB SEBELUM VALIDASI & KIRIM
    ["inputSuhu", "inputBB", "inputTB"].forEach(id => {
        const el = document.getElementById(id);
        if (!el || !el.value) return;

        let v = el.value.replace(/\./g, ",").replace(/[^0-9,]/g, "");
        let parts = v.split(",");

        if (parts.length > 2) {
            parts = [parts[0], parts.slice(1).join("")];
        }

        if (parts[1]) {
            if (parts[1].length === 1) parts[1] += "0";
            else if (parts[1].length > 2) parts[1] = parts[1].slice(0, 2);
        }

        if (parts[1] !== undefined && parts[1].length === 0) {
            parts.pop();
        }

        el.value = parts.join(",");
    });

    // ================= VALIDASI SOAP MINIMAL 1 TERISI =================

    const anamnesaVal = document.getElementById("inputAnamnesa").value.trim();

const fisikFields = [
    "inputTD_Sistolik",
    "inputTD_Diastolik",
    "inputNadi",
    "inputRR",
    "inputSuhu",
    "inputBB",
    "inputTB",
    "inputCatatanFisik"
];

const fisikTerisi = fisikFields.some(id => {
    const el = document.getElementById(id);
    return el && el.value && el.value.toString().trim() !== "" && el.value !== "0";
});

const diagnosaTerisi =
    diagnosa10List.length > 0 || diagnosa9List.length > 0;

const resepTerisi = resepList.length > 0;

// ✅ TAMBAHAN: LAB
const labTerisi = typeof orderLabList !== "undefined" && orderLabList.length > 0;

// ================= VALIDASI AKHIR =================
if (
    !anamnesaVal &&
    !fisikTerisi &&
    !diagnosaTerisi &&
    !resepTerisi &&
    !labTerisi
) {
    stopSoapLoading();
    return Swal.fire({
        icon: "warning",
        title: "SOAP Kosong",
        text: "Minimal salah satu dari Anamnesa, Pemeriksaan Fisik, Diagnosa, Resep, atau Pemeriksaan Lab harus diisi.",
        didOpen: () => {
            document.querySelector('.swal2-container').style.zIndex = '99999';
        }
    });
}


    // ================= PAYLOAD =================

    const kunjungan_id = currentKunjunganID;

    const suhuVal = document.getElementById("inputSuhu").value;
    const bbVal   = document.getElementById("inputBB").value;
    const tbVal   = document.getElementById("inputTB").value;

    const payload = {
        kunjungan_id,
        tanggal_soap: document.getElementById("inputTanggalSOAP").value,
        anamnesa: anamnesaVal,
        alergi_obat: document.getElementById("inputAlergiObat").value,
        alergi_makanan: document.getElementById("inputAlergiMakanan").value,
        fisik: {
            td_sistolik: document.getElementById("inputTD_Sistolik").value
            ? parseInt(document.getElementById("inputTD_Sistolik").value)
            : null,
            td_diastolik: document.getElementById("inputTD_Diastolik").value
            ? parseInt(document.getElementById("inputTD_Diastolik").value)
            : null,

            nadi: document.getElementById("inputNadi").value
            ? parseInt(document.getElementById("inputNadi").value)
            : null,

            rr: document.getElementById("inputRR").value
            ? parseInt(document.getElementById("inputRR").value)
            : null,
            
            suhu: suhuVal
            ? parseFloat(suhuVal.replace(",", "."))
            : null,
            
            bb: bbVal
            ? parseFloat(bbVal.replace(",", "."))
            : null,
            
            tb: tbVal
            ? parseFloat(tbVal.replace(",", "."))
            : null,
            
            catatan_fisik:
            document.getElementById("inputCatatanFisik").value || null
        },
        diagnosa10: diagnosa10List,
        diagnosa9: diagnosa9List,
        resep: resepList,
        has_lab: orderLabList.length > 0,
        orderLabList: orderLabList
          .filter(lab => lab && lab.pemeriksaan_lab_id)
          .map(lab => ({
              pemeriksaan_lab_id: Number(lab.pemeriksaan_lab_id),
              tarif: Number(lab.tarif || 0),
              qty: Number(lab.qty || 1),
              catatan: lab.catatan || ""
          }))
    };

    try {
        console.log("DEBUG payload.resep:", payload.resep);
        const res = await fetch("/api/klinik/soap/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const json = await res.json();

        if (!json.success) {
            stopSoapLoading();
            return Swal.fire("Gagal!", json.msg || "Terjadi kesalahan!", "error");
        }

        Swal.fire({
            icon: "success",
            title: "Berhasil Menyimpan SOAP!",
            html: `
                Catatan SOAP telah berhasil disimpan.<br>
                <small>Kode SOAP: <b>${json.soap_id}</b></small>
            `,
            confirmButtonText: "OK",
            didOpen: () => {
                document.querySelector('.swal2-container').style.zIndex = '99999';
            }
        }).then(() => {

            stopSoapLoading();

            const popup = document.getElementById("popupSOAP");
            popup.classList.add("hidden");
            popup.style.display = "none";
            document.body.style.overflow = "auto";

            panelPeriksa.classList.remove("hidden");
            panelPeriksa.classList.add("show");

            loadPasien();
            loadSOAPHistory(currentKunjunganID);

            diagnosa10List = [];
            diagnosa9List = [];
            resepList = [];
        });

    } catch (err) {
        stopSoapLoading();
        console.error(err);
        Swal.fire("Error", "Gagal simpan SOAP!", "error");
    }
}


// ================= TAB NAVIGATION =================
document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {

        // Remove active class from all tab buttons
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        const target = btn.getAttribute("data-tab");

        // Hide all contents
        document.querySelectorAll(".tab-content").forEach(sec => sec.classList.remove("active"));

        // Show target tab
        document.getElementById(target).classList.add("active");
    });
});


// ================= AUTOCOMPLETE TINDAKAN POLI =================
function setupSingleTindakanAutocomplete(input) {
    const dropdown = input.parentElement.querySelector(".autocomplete-dropdown");
    if (!dropdown) {
        console.error("Autocomplete dropdown tidak ditemukan", input);
        return;
    }

    // 🔥 PENTING: CEGAH DROPDOWN LANGSUNG TERTUTUP
    input.addEventListener("click", (e) => {
        e.stopPropagation();
    });

    dropdown.addEventListener("click", (e) => {
        e.stopPropagation();
    });

    let items = [];
    let currentIndex = -1;

    async function search() {
        const q = input.value.trim();
        if (!q) {
            dropdown.style.display = "none";
            return;
        }

        const res = await fetch(
            `/api/klinik/tarif?kunjungan_id=${currentKunjunganID}&q=${encodeURIComponent(q)}`
        );
        const data = await res.json();

        items = data;
        currentIndex = -1;
        dropdown.innerHTML = "";

        data.forEach((item, i) => {
            const opt = document.createElement("div");
            opt.classList.add("dropdown-item");
            opt.innerHTML = `
                ${item.nama}
                <span style="float:right;font-size:11px;">
                    ${item.tarif ? `Rp ${item.tarif.toLocaleString()}` : ""}
                </span>
            `;
            opt.onclick = () => select(i);
            dropdown.appendChild(opt);
        });

        dropdown.style.display = data.length ? "block" : "none";
    }

    function select(i) {
        if (!items[i]) return;

        input.value = items[i].nama;
        input.dataset.tarif = items[i].tarif;
        input.dataset.tindakanId = items[i].id;
        dropdown.style.display = "none";

        const row = input.closest("tr");
        const qtyInput = row.querySelector(".qty-input");
        const tariff = Number(items[i].tarif);
        const qty = Number(qtyInput.value || 1);

        row.children[5].innerText = `Rp ${tariff.toLocaleString()}`;
        row.children[6].innerText = `Rp ${(tariff * qty).toLocaleString()}`;
        calculateTotalBiaya();

        qtyInput.focus();
        qtyInput.select();

        // === INSERT KE DB (DEFAULT QTY = 1) ===
        insertTindakan({
            kunjungan_id: currentKunjunganID,
            tindakan_id: items[i].id,
            tarif: tariff,
            qty: 1,
            row: row
        });
    }

    input.addEventListener("input", search);

    input.addEventListener("keydown", (e) => {
        if (dropdown.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            currentIndex = Math.min(currentIndex + 1, items.length - 1);
            highlight();
            e.preventDefault();
        }

        if (e.key === "ArrowUp") {
            currentIndex = Math.max(currentIndex - 1, 0);
            highlight();
            e.preventDefault();
        }

        if (e.key === "Enter") {
            if (currentIndex >= 0) select(currentIndex);
            else if (items.length > 0) select(0);
            e.preventDefault();
        }
    });

    function highlight() {
        const opts = dropdown.querySelectorAll(".dropdown-item");
        opts.forEach(o => o.classList.remove("active"));
        if (opts[currentIndex]) {
            opts[currentIndex].classList.add("active");
            opts[currentIndex].scrollIntoView({ block: "nearest" });
        }
    }

    // klik di luar → tutup dropdown
    document.addEventListener("click", () => {
        dropdown.style.display = "none";
    });
}


async function insertTindakan(payload) {
    try {
        const row = payload.row;
        const tanggal = row.querySelector(".input-tgl")?.value;

        // 🔒 VALIDASI MINIMAL (aman, tidak ganggu API)
        if (!tanggal) {
            return Swal.fire({
                icon: "warning",
                title: "Tanggal kosong",
                text: "Tanggal tindakan wajib diisi",
                didOpen: () => {
                    document.querySelector(".swal2-container").style.zIndex = "99999";
                }
            });
        }

        const res = await fetch("/api/klinik/tindakan/insert", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                // ==================
                // DATA UTAMA
                // ==================
                kunjungan_id: payload.kunjungan_id,
                tindakan_id: payload.tindakan_id,
                qty: payload.qty,

                // ==================
                // METADATA WAJIB API
                // ==================
                ruangan_id: currentPasienMeta.ruanganid,
                instalasi_id: currentPasienMeta.instalasiid,
                dokter_id: currentPasienMeta.dokterid,
                cara_bayar_id: currentPasienMeta.carabayarid,
                penjamin_id: currentPasienMeta.penjaminid,
                kelas_pelayanan_id: currentPasienMeta.kelasid,
                tanggal: tanggal
            })
        });

        const data = await res.json();

        if (!data.success) {
            return Swal.fire({
                icon: "error",
                title: "Gagal menyimpan tindakan",
                text: data.msg || "Terjadi kesalahan",
                didOpen: () => {
                    document.querySelector(".swal2-container").style.zIndex = "99999";
                }
            });
        }

        // 🔥 SIMPAN DETAIL ID (UNTUK UPDATE QTY / DELETE)
        row.dataset.detailId = data.detail_id;

    } catch (err) {
        console.error("insertTindakan error:", err);

        Swal.fire({
            icon: "error",
            title: "Error",
            text: "Tidak bisa menyimpan tindakan",
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }
}

document.addEventListener("change", async (e) => {
    if (!e.target.classList.contains("qty-input")) return;

    const row = e.target.closest("tr");
    const detailId = row.dataset.detailId;
    const qty = Number(e.target.value);

    if (!detailId) return; // belum insert
    if (!qty || qty <= 0) return;

    const res = await fetch("/api/klinik/tindakan/update-qty", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            detail_id: detailId,
            qty: qty
        })
    });

    const json = await res.json();

    if (!json.success) {
        return Swal.fire({
            icon: "error",
            title: "Gagal Mengubah Qty",
            text: json.msg || "Perubahan tidak tersimpan",
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    // update UI total
    const tarif = Number(
        row.querySelector(".input-tindakan")?.dataset?.tarif || 0
    );

    row.children[6].innerText =
        `Rp ${(tarif * qty).toLocaleString()}`;

    calculateTotalBiaya();
});
// ================= TINDAKAN TABLE INIT =================

document.querySelector('[data-tab="tabTindakan"]').addEventListener("click", () => {
    const tbody = document.getElementById("tbodyTindakan");

    if (tbody.dataset.locked === "1") return;

    // 🔥 SETUP AUTOCOMPLETE UNTUK BARIS YANG SUDAH ADA
    tbody.querySelectorAll(".input-tindakan").forEach(input => {
        if (!input.dataset.autocompleteBound) {
            setupSingleTindakanAutocomplete(input);
            input.dataset.autocompleteBound = "1";
        }
    });

    if (tbody.children.length <= 1) {
        tbody.innerHTML = "";
        addEmptyTindakanRow();
    }
});


// ================= JAM LOKAL WIB =================
function getLocalDateTime() {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset()); 
    return now.toISOString().slice(0, 16);
}


function addEmptyTindakanRow() {
    const tbody = document.getElementById("tbodyTindakan");

    const now = getLocalDateTime();
    const dokterName = panelPasienDokter.innerText;

    const tr = document.createElement("tr");
    tr.dataset.paid = "0";
    tr.innerHTML = `
        <td style="text-align:center;">${tbody.children.length + 1}</td>
        <td><input type="datetime-local" class="input-tgl" value="${now}"></td>
        <td style="position:relative;">
            <input type="text" class="input-tindakan" placeholder="Nama tindakan...">
            <div class="autocomplete-dropdown" style="display:none;"></div>
        </td>
        <td><input type="text" class="input-dokter" value="${dokterName}"></td>
        <td><input type="number" class="input-qty qty-input" min="1" value="1"></td>
        <td class="text-right">-</td>
        <td class="text-right">-</td>
        <td style="text-align:center;"><button class="btn-del-row">🗑</button></td>
    `;

    tbody.appendChild(tr);

    setupSingleTindakanAutocomplete(tr.querySelector(".input-tindakan"));

    return tr; // ⬅ penting agar EnterQty bisa fokus ke baris baru
}





// ================= HITUNG TOTAL BIAYA =================
function calculateTotalBiaya() {
    let total = 0;
    document.querySelectorAll("#tbodyTindakan tr").forEach(tr => {
        const val = tr.children[6].innerText.replace(/\D/g, "");
        total += Number(val || 0);
    });

    document.getElementById("totalBiayaTindakan").innerText = total.toLocaleString();
}

function closePanelPeriksa() {
    panelPeriksa.classList.remove("show");
    setTimeout(() => panelPeriksa.classList.add("hidden"), 200);

    // RESET TINDAKAN & TOTAL
    document.getElementById("tbodyTindakan").innerHTML = "";
    document.getElementById("totalBiayaTindakan").innerText = "0";
}
async function loadTindakan(kunjunganId) {
    const res = await fetch(
        `/api/klinik/tindakan/list?kunjungan_id=${kunjunganId}`
    );
    const json = await res.json();

    const tbody = document.getElementById("tbodyTindakan");
    tbody.innerHTML = "";

    let total = 0;
    let kunjunganSudahDibayar = false;

    json.data.forEach((d, i) => {

        // 🔥 SATU-SATUNYA SUMBER STATUS BAYAR
        const isPaid = String(d.is_paid) === "1";

        // 🔒 GLOBAL LOCK KUNJUNGAN
        if (isPaid) {
            kunjunganSudahDibayar = true;
        }

        total += d.subtotal;

        // 🔒 QTY CELL
        const qtyCell = isPaid
            ? `
                <td class="qty-locked" title="Tindakan sudah dibayar">
                    ${d.qty}
                </td>
              `
            : `
                <td class="editable-qty"
                    data-detail-id="${d.detail_id}"
                    data-tarif="${d.harga}">
                    ${d.qty}
                </td>
              `;

        // 🗑 DELETE BUTTON
        const deleteCell = isPaid
            ? `<span title="Sudah dibayar">🔒</span>`
            : `<button class="btn-del-tindakan" data-id="${d.detail_id}">🗑</button>`;

        tbody.innerHTML += `
        <tr data-detail-id="${d.detail_id}"
            data-paid="${isPaid ? 1 : 0}">
            <td>${i + 1}</td>
            <td>${d.tanggal}</td>
            <td>${d.nama_tindakan}</td>
            <td>${d.dokter}</td>

            ${qtyCell}

            <td class="text-right">Rp ${d.harga.toLocaleString()}</td>
            <td class="text-right">Rp ${d.subtotal.toLocaleString()}</td>
            <td style="text-align:center;">
                ${deleteCell}
            </td>
        </tr>`;
    });

    document.getElementById("totalBiayaTindakan").innerText =
        total.toLocaleString();

    tbody.dataset.locked = kunjunganSudahDibayar ? "1" : "0";



    // 🔒 BARIS BARU HANYA JIKA BELUM ADA YANG PAID
    if (!kunjunganSudahDibayar) {
        addEmptyTindakanRow();
    }
}





function pad(num) {
    return num.toString().padStart(2, '0');
}

function getCurrentDateTime() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} `
         + `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}


async function deleteSOAP(id) {
    console.log("DELETE SOAP CLICKED, ID =", id);

    // STEP 1 → cek dulu ke backend: apakah SOAP boleh dihapus?
    const resCheck = await fetch(`/soap/delete/${id}`, { method: "DELETE" });
    const jsonCheck = await resCheck.json();

    // 🔥 CASE 1 → SOAP TIDAK BOLEH DIHAPUS (punya resep yg diverifikasi)
    if (jsonCheck.blocked) {
        return Swal.fire({
            icon: "error",
            title: "Tidak Bisa Dihapus",
            text: jsonCheck.msg,
            confirmButtonText: "OK",
            didOpen: () => {
                document.querySelector('.swal2-container').style.zIndex = '99999';
            }
        });
    }

    // 🔥 CASE 2 → SOAP BOLEH DIHAPUS → tampilkan konfirmasi
    const confirmDlg = await Swal.fire({
        icon: "warning",
        title: "Hapus SOAP?",
        text: "SOAP akan dihapus permanen.",
        showCancelButton: true,
        confirmButtonText: "Hapus",
        cancelButtonText: "Batal",
        reverseButtons: true,
        didOpen: () => {
            document.querySelector('.swal2-container').style.zIndex = '99999';
        }
    });

    if (!confirmDlg.isConfirmed) return;

    // STEP 2 → lakukan penghapusan (karena sudah dikonfirmasi)
    const resDelete = await fetch(`/soap/delete/${id}`, { method: "DELETE" });
    const jsonDelete = await resDelete.json();

    if (!jsonDelete.success) {
        return Swal.fire({
            icon: "error",
            title: "Gagal!",
            text: jsonDelete.msg || "Terjadi kesalahan.",
            didOpen: () => {
                document.querySelector('.swal2-container').style.zIndex = '99999';
            }
        });
    }

    // 🔥 SUCCESS
    Swal.fire({
        icon: "success",
        title: "Berhasil!",
        text: "SOAP berhasil dihapus.",
        didOpen: () => {
            document.querySelector('.swal2-container').style.zIndex = '99999';
        }
    }).then(() => {
        loadSOAPHistory(currentKunjunganID);
    });
}

async function openSOAPViewer(kunjungan_id) {
    const popup = document.getElementById("viewSOAPPopup");
    const body = document.getElementById("viewSOAPBody");

    popup.classList.remove("hidden");
    body.innerHTML = "Loading...";

    try {
        const res = await fetch(`/api/klinik/soap/list/${kunjungan_id}`);
        const data = await res.json();

        if (!Array.isArray(data) || data.length === 0) {
            body.innerHTML = "<p style='text-align:center;'>Belum ada data SOAP</p>";
            return;
        }

        // =====================
        // RENDER SOAP
        // =====================
        body.innerHTML = data.map(item => {

            // ---------- ANAMNESA ----------
            const anamnesaHTML =
                item.anamnesa && item.anamnesa.trim()
                ? `
                    <div class="soap-text">
                        <strong>Anamnesa:</strong><br>
                        ${item.anamnesa}
                    </div>
                  `
                : "";

            // ---------- PEMERIKSAAN FISIK ----------
            let fisikHTML = "";
            if (item.fisik) {
                const f = item.fisik;
                const fisikParts = [];

                if (f.td_sistolik && f.td_diastolik)
                    fisikParts.push(`TD ${f.td_sistolik}/${f.td_diastolik}`);
                if (f.nadi) fisikParts.push(`Nadi ${f.nadi}`);
                if (f.rr) fisikParts.push(`RR ${f.rr}`);
                if (f.suhu !== null && f.suhu !== undefined)
                    fisikParts.push(`Suhu ${f.suhu}`);
                if (f.bb !== null && f.tb !== null)
                    fisikParts.push(`BB/TB ${f.bb}/${f.tb}`);

                if (fisikParts.length) {
                    fisikHTML += `
                        <div>
                            <strong>Pemeriksaan Fisik:</strong><br>
                            ${fisikParts.join(", ")}
                        </div>
                    `;
                }

                if (f.catatan_fisik) {
                    fisikHTML += `
                        <div class="soap-text">
                            <em>Keterangan Fisik:</em><br>
                            ${f.catatan_fisik}
                        </div>
                    `;
                }
            }

            // ---------- DIAGNOSA ICD-10 ----------
            const diagnosa10HTML = item.diagnosa10?.length
                ? `
                    <p>
                        <strong>Diagnosa ICD-10:</strong><br>
                        ${item.diagnosa10
                            .map(d => `• ${d.kode} - ${d.nama} (${d.kelompok})`)
                            .join("<br>")}
                    </p>
                  `
                : "";

            // ---------- RESEP ----------
            const resepHTML = item.resep?.length
                ? `
                    <p>
                        <strong>Resep:</strong><br>
                        ${item.resep
                            .map(r => `• ${r.nama} ${r.qty} (${r.signa})`)
                            .join("<br>")}
                    </p>
                  `
                : "";

            // ---------- LAB ----------
            const labHTML = `
                <div class="soap-section soap-lab" data-soap-id="${item.soap_id}"></div>
            `;

            return `
                <div class="soap-card">
                    <h3>SOAP - ${item.ruangan || "-"} - ${formatSOAPDate(item.tanggal)}</h3>
                    ${anamnesaHTML}
                    ${fisikHTML}
                    ${diagnosa10HTML}
                    ${resepHTML}
                    ${labHTML}
                </div>
            `;
        }).join("");

        // =====================
        // LOAD LAB (SAMA PERSIS DENGAN STEP 2)
        // =====================
        body.querySelectorAll(".soap-lab").forEach(el => {
            loadLabBySOAP(el, el.dataset.soapId);
        });

    } catch (err) {
        console.error(err);
        body.innerHTML = "Gagal memuat data SOAP!";
    }
}






function formatSOAPDate(tanggal) {
    const d = new Date(tanggal);
    return d.toLocaleString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function toInputDateTimeLocal(tanggal) {
    if (!tanggal) return "";
    const d = new Date(tanggal);
    return d.toISOString().slice(0, 16);
}

async function editSOAP(id) {
    console.log("EDIT SOAP =", id);
    editingSoapId = id;

    const popup = popupSOAP;
    const body = popupSOAPBody;

    // RELOAD TEMPLATE FORM
    body.innerHTML = SOAP_TEMPLATE;

    // Swap tombol: hide Save, show Update
    document.getElementById("btnSaveSOAP").classList.add("hidden");
    document.getElementById("btnUpdateSOAP").classList.remove("hidden");

    popup.classList.remove("hidden");
    popup.style.display = "flex"; // ✅ FIX
    document.body.style.overflow = "hidden";

    // Re-init semua fungsi input UI
    initAlergiToggle(body);
    setupSOAPAutocomplete(body);
    setupObatAutocomplete(body);
    setupPemeriksaanFisikNavigation(body);

    // Load data SOAP dari backend
    const res = await fetch(`/api/klinik/soap/detail/${id}`);
    const data = await res.json();

    const set = (sel, val) => {
        let el = document.querySelector(sel);
        if (el) el.value = val ?? "";
    };

    set("#inputTanggalSOAP", toInputDateTimeLocal(data.tanggal_soap));
    set("#inputAnamnesa", data.anamnesa);
    set("#inputAlergiObat", data.alergi_obat);
    set("#inputAlergiMakanan", data.alergi_makanan);

    if (data.fisik) {
        set("#inputTD_Sistolik", data.fisik.td_sistolik);
        set("#inputTD_Diastolik", data.fisik.td_diastolik);
        set("#inputNadi", data.fisik.nadi);
        set("#inputRR", data.fisik.rr);
        set("#inputSuhu", data.fisik.suhu);
        set("#inputBB", data.fisik.bb);
        set("#inputTB", data.fisik.tb);
        set("#inputCatatanFisik", data.fisik.catatan_fisik);
    }

    diagnosa10List = data.diagnosa10;
    diagnosa9List = data.diagnosa9;

    resepList = data.resep.map(r => ({
        detail_id: r.detail_id,
        id: r.id,
        nama: r.nama,
        qty: r.qty,
        signa: r.signa
    }));

    renderDiagnosaTables();
    renderResep();

    // Bind tombol Update
    document.getElementById("btnUpdateSOAP").onclick = updateSOAP;
}


function removeResep(i) {
    resepList.splice(i, 1);
    renderResep();
}

async function deleteResep(detail_id, index) {

    // 1️⃣ Jika resep baru (belum tersimpan di DB)
    if (!detail_id) {
        resepList.splice(index, 1);
        return renderResep();
    }

    // 2️⃣ Cek ke backend apakah resep boleh dihapus
    const check = await fetch(`/api/klinik/soap/resep/check/${detail_id}`);
    const js = await check.json();

    if (js.blocked) {
        return Swal.fire({
            icon: "error",
            title: "Tidak Bisa Dihapus",
            text: js.msg,
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    // 3️⃣ Konfirmasi hapus
    const ok = await Swal.fire({
        icon: "warning",
        title: "Hapus Resep?",
        text: "Resep ini akan dihapus permanen.",
        showCancelButton: true,
        confirmButtonText: "Hapus",
        cancelButtonText: "Batal",
        reverseButtons: true,
        didOpen: () => {
            document.querySelector(".swal2-container").style.zIndex = "99999";
        }
    });

    if (!ok.isConfirmed) return;

    // 4️⃣ Lanjut hapus di backend
    const res = await fetch(`/api/klinik/soap/resep/delete/${detail_id}`, {
        method: "DELETE"
    });

    const json = await res.json();

    if (!json.success) {
        return Swal.fire({
            icon: "error",
            title: "Gagal Menghapus",
            text: json.msg,
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    // 5️⃣ Notifikasi sukses
    await Swal.fire({
        icon: "success",
        title: "Berhasil",
        text: "Resep berhasil dihapus.",
        didOpen: () => {
            document.querySelector(".swal2-container").style.zIndex = "99999";
        }
    });

    // 6️⃣ Hapus dari list lokal dan render ulang
    resepList.splice(index, 1);
    renderResep();
}

async function updateSOAP() {
    if (!editingSoapId) return;

    const payload = {
        soap_id: editingSoapId,
        tanggal_soap: document.getElementById("inputTanggalSOAP").value,
        anamnesa: document.getElementById("inputAnamnesa").value,
        alergi_obat: document.getElementById("inputAlergiObat").value,
        alergi_makanan: document.getElementById("inputAlergiMakanan").value,
        fisik: {
            td_sistolik: document.getElementById("inputTD_Sistolik").value,
            td_diastolik: document.getElementById("inputTD_Diastolik").value,
            nadi: document.getElementById("inputNadi").value,
            rr: document.getElementById("inputRR").value,
            suhu: document.getElementById("inputSuhu").value,
            bb: document.getElementById("inputBB").value,
            tb: document.getElementById("inputTB").value,
            catatan_fisik: document.getElementById("inputCatatanFisik").value
        },
        diagnosa10: diagnosa10List,
        diagnosa9: diagnosa9List,
        resep: resepList,
        orderLabList: orderLabList
    };

    const res = await fetch(`/api/klinik/soap/update/${editingSoapId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });

    const json = await res.json();

    if (!json.success) {
        return Swal.fire("Gagal!", json.msg, "error");
    }

   await Swal.fire({
    icon: "success",
    title: "Berhasil",
    text: "SOAP berhasil diperbarui",
    didOpen: () => {
        document.querySelector('.swal2-container').style.zIndex = '99999';
    }
});

    // Tutup popup
    popupSOAP.classList.add("hidden");
    popupSOAP.style.display = "none";
    document.body.style.overflow = "auto";

    loadSOAPHistory(currentKunjunganID);
}

function kirimMasukPemeriksaan(kunjungan_id) {
    if (!kunjungan_id) return;

    fetch("/api/klinik/kunjungan/masuk_pemeriksaan", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            kunjungan_id: kunjungan_id
        })
    })
    .then(res => res.json())
    .then(resp => {
        if (!resp.success) {
            console.warn("SATUSEHAT masuk pemeriksaan gagal:", resp.msg);
        }
    })
    .catch(err => {
        console.error("Error kirim masuk pemeriksaan:", err);
    });
}

/*function openRiwayatPopup(pasienId) {
  const popup = document.getElementById("popupRiwayat");
  const container = document.getElementById("riwayatContainer");

  popup.classList.remove("hidden");
  container.innerHTML = "Loading...";

  fetch(`/api/klinik/soap/list/${currentKunjunganID}`)
    .then(res => res.json())
    .then(data => {
      if (!data.length) {
        container.innerHTML = "<p>Tidak ada data SOAP</p>";
        return;
      }

      container.innerHTML = data.map(renderSOAPFull).join("");
    })
    .catch(() => {
      container.innerHTML = "Gagal memuat SOAP";
    });
}*/

function renderRiwayatItem(item) {
  return `
    <div class="soap-card riwayat-card"
         onclick="openRiwayatSOAP(${item.kunjungan_id})">

      <div>
        📅 ${item.nomor_kunjungan} |
        ${item.tanggal} |
        ${item.ruangan} |
        👨‍⚕️ ${item.dokter || "-"}
      </div>

      <div>
        <strong>Diagnosa:</strong> ${item.diagnosa || "-"}
      </div>

      <div style="margin-top:6px;color:#16a34a;">
        Klik untuk lihat SOAP
      </div>
    </div>
  `;
}




function closeRiwayatPopup() {
  const popup = document.getElementById("popupRiwayat");
  popup?.classList.add("hidden");

  // kalau SOAP tidak terbuka, baru buka scroll
  if (document.getElementById("popupSOAP")?.classList.contains("hidden")) {
    document.body.style.overflow = "auto";
  }
}


document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    document.getElementById("popupRiwayat")?.classList.add("hidden");
  }
});

async function openRiwayatPopup(pasienId, excludeCurrent = true) {
  const popup = document.getElementById("popupRiwayat");
  const container = document.getElementById("riwayatContainer");

  popup.classList.remove("hidden");
  container.innerHTML = "Loading...";

  try {
    const url = excludeCurrent
      ? `/api/klinik/pasien/${pasienId}/riwayat?exclude_kunjungan_id=${currentKunjunganID}`
      : `/api/klinik/pasien/${pasienId}/riwayat`;

    const res = await fetch(url);
    const kunjunganList = await res.json();

    if (!Array.isArray(kunjunganList) || !kunjunganList.length) {
      container.innerHTML = "<p>Tidak ada riwayat kunjungan</p>";
      return;
    }

    let html = "";

    for (const k of kunjunganList) {
      const soapRes = await fetch(`/api/klinik/soap/list/${k.kunjungan_id}`);
      const soaps = await soapRes.json();

      if (!Array.isArray(soaps) || !soaps.length) continue;

      html += `
        <div class="kunjungan-group">
          <h4>
            ✍ ${k.nomor_kunjungan || `Kunjungan #${k.kunjungan_id}`} |
            📅 ${k.tanggal} |
            ${k.ruangan} |
            👨‍⚕️ ${k.dokter || "-"}
          </h4>

          ${soaps.map(renderSOAPFull).join("")}
        </div>
      `;
    }

    container.innerHTML = html || "<p>Tidak ada data SOAP</p>";

    // ============================
    // 🔥 LOAD LAB — INI YANG BENAR
    // ============================
    container.querySelectorAll(".soap-lab").forEach(el => {
      const soapId = el.dataset.soapId;
      loadLabBySOAP(el, soapId);
    });

  } catch (e) {
    console.error(e);
    container.innerHTML = "Gagal memuat riwayat";
  }
}


function renderSOAPDetail(list) {
  const body = document.getElementById("viewSOAPBody");

  body.innerHTML = list.map(item => `
    <div class="soap-card">
      <strong>
        SOAP - ${item.ruangan} -
        ${new Date(item.tanggal).toLocaleString("id-ID")}
      </strong>

      ${item.anamnesa ? `
        <div class="soap-text">
          <strong>Anamnesa:</strong><br>${item.anamnesa}
        </div>
      ` : ""}

      ${item.fisik ? `
        <p><b>Pemeriksaan Fisik:</b>
          TD ${item.fisik.td_sistolik}/${item.fisik.td_diastolik},
          Nadi ${item.fisik.nadi},
          RR ${item.fisik.rr},
          Suhu ${item.fisik.suhu}
        </p>
      ` : ""}

      ${item.resep?.length ? `
        <p><b>Resep:</b><br>
          ${item.resep.map(r =>
            `• ${r.nama} ${r.qty} (${r.signa})`
          ).join("<br>")}
        </p>
      ` : ""}

      <!-- 🔥 LAB -->
      <div class="soap-section soap-lab" data-soap-id="${item.soap_id}"></div>
    </div>
  `).join("");

  // 🔥 WAJIB: load LAB setelah HTML ter-render
  list.forEach(item => {
    loadLabBySOAP(item.soap_id);
  });
}



function formatSOAPDate(tanggal) {
  const d = new Date(tanggal);
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function showViewSOAPPopup() {
  document.getElementById("viewSOAPPopup")
    .classList.remove("hidden");
}
function renderSOAPFull(item) {
  const f = item.fisik || {};
  const fisikParts = [];

  if (f.td_sistolik && f.td_diastolik)
    fisikParts.push(`TD ${f.td_sistolik}/${f.td_diastolik}`);
  if (f.nadi) fisikParts.push(`Nadi ${f.nadi}`);
  if (f.rr) fisikParts.push(`RR ${f.rr}`);
  if (f.suhu) fisikParts.push(`Suhu ${f.suhu}`);
  if (f.bb) fisikParts.push(`BB ${f.bb}`);
  if (f.tb) fisikParts.push(`TB ${f.tb}`);

  return `
    <div class="soap-card">
      <strong>✍ SOAP - ${item.ruangan}</strong><br>
      <small>📅 ${formatSOAPDate(item.tanggal)}</small>

      ${item.anamnesa ? `
        <div class="soap-text">
          <strong>Anamnesa:</strong><br>${item.anamnesa}
        </div>
      ` : ""}

      ${(item.alergi_obat || item.alergi_makanan) ? `
        <p><strong>Alergi:</strong><br>
          ${item.alergi_obat ? `• Obat: ${item.alergi_obat}<br>` : ""}
          ${item.alergi_makanan ? `• Makanan: ${item.alergi_makanan}` : ""}
        </p>
      ` : ""}

      ${fisikParts.length ? `
        <div>
          <strong>Pemeriksaan Fisik:</strong><br>
          ${fisikParts.join(", ")}
        </div>
      ` : ""}

      ${f.catatan_fisik ? `
        <div class="soap-text">
          <em>Keterangan Fisik:</em><br>${f.catatan_fisik}
        </div>
      ` : ""}

      ${item.diagnosa10?.length ? `
        <p><strong>Diagnosa ICD-10:</strong><br>
          ${item.diagnosa10.map(d => `• ${d.kode} - ${d.nama}`).join("<br>")}
        </p>
      ` : ""}

      ${item.diagnosa9?.length ? `
        <p><strong>Tindakan ICD-9:</strong><br>
          ${item.diagnosa9.map(d => `• ${d.kode} - ${d.nama}`).join("<br>")}
        </p>
      ` : ""}

      ${item.resep?.length ? `
        <p><strong>Resep:</strong><br>
          ${item.resep.map(r =>
            `• ${r.nama} ${r.qty} (${r.signa})`
          ).join("<br>")}
        </p>
      ` : ""}

      <!-- 🔥 LAB -->
      <div class="soap-section soap-lab" data-soap-id="${item.soap_id}"></div>
    </div>
  `;
}

function renderPemeriksaanFisik(fisik) {
  if (!fisik) return "";

  const rows = [];

  if (fisik.td_sistolik != null && fisik.td_diastolik != null) {
    rows.push(`TD ${fisik.td_sistolik}/${fisik.td_diastolik}`);
  }

  if (fisik.nadi != null) rows.push(`Nadi ${fisik.nadi}`);
  if (fisik.rr != null) rows.push(`RR ${fisik.rr}`);
  if (fisik.suhu != null) rows.push(`Suhu ${fisik.suhu}`);

  if (fisik.bb != null && fisik.tb != null) {
    rows.push(`BB/TB ${fisik.bb}/${fisik.tb}`);
  }

  if (fisik.catatan_fisik) {
    rows.push(`Keterangan: ${fisik.catatan_fisik}`);
  }

  if (rows.length === 0) return "";

  return `
    <div class="soap-section">
      <strong>Pemeriksaan Fisik:</strong><br>
      ${rows.join(", ")}
    </div>
  `;
}

document.addEventListener("DOMContentLoaded", () => {
    const th = document.getElementById("thNoAntrian");
    const icon = document.getElementById("sortIcon");

    if (!th) return;

    th.addEventListener("click", () => {
        sortNoAntrian = sortNoAntrian === "asc" ? "desc" : "asc";
        icon.textContent = sortNoAntrian === "asc" ? "↑" : "↓";
        loadPasien();
    });
});

document.addEventListener("click", e => {
  const link = e.target.closest(".link-riwayat-rm");
  if (!link) return;

  e.preventDefault();

  const pasienId = link.dataset.pasienid;
  if (!pasienId) return;

  openRiwayatPopup(pasienId, false);

});

document.addEventListener("keydown", (e) => {
    if (!e.target.classList.contains("qty-input")) return;
    if (e.key !== "Enter") return;

    const row = e.target.closest("tr");

    // 🔴 SUDAH DIBAYAR → LANGSUNG GAGAL
    const isPaid = String(row.dataset.paid) === "1";
if (isPaid) {
    e.preventDefault();
    return Swal.fire({
        icon: "error",
        title: "Tidak Bisa Melanjutkan",
        text: "Tindakan sudah dibayar.",
        didOpen: () => {
            document.querySelector(".swal2-container").style.zIndex = "99999";
        }
    });
}



    e.preventDefault();

    if (!row.dataset.detailId) {
        return Swal.fire({
            icon: "warning",
            title: "Tindakan belum tersimpan",
            text: "Pilih tindakan terlebih dahulu",
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    const newRow = addEmptyTindakanRow();
    setTimeout(() => {
        newRow.querySelector(".input-tindakan")?.focus();
    }, 50);
});

document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-del-tindakan");
    if (!btn) return;

    const row = btn.closest("tr");
    const detailId = row.dataset.detailId;
    if (!detailId) return;

    // 🔴 SUDAH DIBAYAR → LANGSUNG GAGAL
    const isPaid = String(row.dataset.paid) === "1";
    if (isPaid) {
        return Swal.fire({
            icon: "error",
            title: "Gagal Menghapus!",
            text: "Tindakan sudah dibayar, tidak dapat dihapus.",
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    // 🟢 BELUM DIBAYAR → CONFIRM
    const confirm = await Swal.fire({
        icon: "warning",
        title: "Hapus Tindakan?",
        html: `
            Apakah Anda yakin ingin menghapus data tindakan ini?<br>
            <small>Data biaya komponen juga akan terhapus otomatis.</small>
        `,
        showCancelButton: true,
        confirmButtonText: "Ya, Hapus",
        cancelButtonText: "Batal",
        reverseButtons: true,
        didOpen: () => {
            document.querySelector(".swal2-container").style.zIndex = "99999";
        }
    });

    if (!confirm.isConfirmed) return;

    const res = await fetch("/api/klinik/tindakan/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ detail_id: detailId })
    });

    const data = await res.json();
    if (!data.success) {
        return Swal.fire({
            icon: "error",
            title: "Gagal Menghapus!",
            text: data.msg || "Tidak dapat menghapus tindakan.",
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    row.remove();
    calculateTotalBiaya();
});



document.addEventListener("click", async (e) => {
    const cell = e.target.closest(".editable-qty");
    if (!cell) return;

    const row = cell.closest("tr");
    const detailId = row.dataset.detailId;
    const isPaid = String(row.dataset.paid) === "1";

    // 🔴 SUDAH DIBAYAR
    if (isPaid) {
        return Swal.fire({
            icon: "error",
            title: "Tidak Bisa Mengubah Qty",
            text: "Tindakan sudah dibayar.",
            didOpen: () => {
                document.querySelector(".swal2-container").style.zIndex = "99999";
            }
        });
    }

    // ❌ cegah double input
    if (cell.querySelector("input")) return;

    const oldQty = Number(cell.innerText.trim());
    const tarif = Number(cell.dataset.tarif);

    const input = document.createElement("input");
    input.type = "number";
    input.min = 1;
    input.value = oldQty;
    input.style.width = "60px";

    cell.innerHTML = "";
    cell.appendChild(input);
    input.focus();
    input.select();

    async function save() {
        const newQty = Number(input.value);

        if (!newQty || newQty <= 0 || newQty === oldQty) {
            cell.innerText = oldQty;
            return;
        }

        try {
            const res = await fetch("/api/klinik/tindakan/update-qty", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    detail_id: detailId,
                    qty: newQty
                })
            });

            const json = await res.json();
            if (!json.success) throw new Error();

            cell.innerText = newQty;
            row.children[6].innerText =
                `Rp ${(tarif * newQty).toLocaleString()}`;

            calculateTotalBiaya();
        } catch {
            cell.innerText = oldQty;
            Swal.fire({
                icon: "error",
                title: "Gagal Mengubah Qty",
                text: "Tindakan Sudah Di Bayar",
                didOpen: () => {
                    document.querySelector(".swal2-container").style.zIndex = "99999";
                }
            });
        }
    }

    input.addEventListener("blur", save);
    input.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") save();
        if (ev.key === "Escape") cell.innerText = oldQty;
    });
});

// ================= SPEAKER ANTRIAN (FINAL LOGIC) =================
document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-call");
    if (!btn) return;

    const id     = btn.dataset.id;
    const nomor  = btn.dataset.nomor;
    const nama   = btn.dataset.nama;
    const ruang  = btn.dataset.ruang;
    const status = (btn.dataset.status || "").toUpperCase();

    // ❌ LUNAS → STOP
    if (status === "LUNAS") {
        return Swal.fire({
            icon: "info",
            title: "Tidak Bisa Dipanggil",
            text: "Pasien sudah LUNAS"
        });
    }

    // 🔁 SELAIN ANTRIAN → JANGAN UPDATE DB
    if (status !== "ANTRIAN") {
        // 🔊 RECALL (TANPA UPDATE DB)
        const v = new SpeechSynthesisUtterance(
            `Nomor antrian ${nomor}, atas nama ${nama}, menuju ${ruang}`
        );
        v.lang = "id-ID";
        speechSynthesis.speak(v);
        return;
    }


    // 🔥 HANYA ANTRIAN → UPDATE DB
    const res = await fetch(`/api/klinik/panggil/${id}`, {
        method: "POST"
    });

    const json = await res.json();

    if (!json.success) {
        return Swal.fire("Gagal", json.msg || "Status tidak valid", "warning");
    }
    // 🔊 SUARA SETELAH UPDATE DB (ANTRIAN)
    const v = new SpeechSynthesisUtterance(
        `Nomor antrian ${nomor}, atas nama ${nama}, menuju ${ruang}`
    );
    v.lang = "id-ID";
    speechSynthesis.speak(v);
    loadPasien();
    });

// ================= TOGGLE JENIS OBAT (NON RACIKAN / RACIKAN) =================
document.addEventListener("DOMContentLoaded", () => {

    const radios = document.querySelectorAll('input[name="jenis_obat"]');
    const formNon = document.getElementById("form-non-racikan");
    const formRacik = document.getElementById("form-racikan");

    if (!radios.length || !formNon || !formRacik) return;

    function switchJenisObat(val) {
        if (val === "racikan") {
            formNon.classList.add("hidden");
            formRacik.classList.remove("hidden");

            // 🔒 optional safety: clear input non-racikan
            clearNonRacikanInput();
        } else {
            formRacik.classList.add("hidden");
            formNon.classList.remove("hidden");

            // 🔒 optional safety: clear input racikan
            clearRacikanInput();
        }
    }

    radios.forEach(radio => {
        radio.addEventListener("change", (e) => {
            switchJenisObat(e.target.value);
        });
    });

    // default state (aman walau reload popup)
    switchJenisObat(
        document.querySelector('input[name="jenis_obat"]:checked')?.value || "non"
    );
});


// ================= CLEAR INPUT (OPTIONAL, AMAN) =================
function clearNonRacikanInput() {
    const nama = document.getElementById("inputNamaObat");
    const qty = document.getElementById("inputJumlahObat");
    const signa = document.getElementById("inputDosis");

    if (nama) {
        nama.value = "";
        delete nama.dataset.obatId;
    }
    if (qty) qty.value = "";
    if (signa) signa.value = "";
}

function clearRacikanInput() {
    const nama = document.getElementById("inputNamaRacikan");
    const qty = document.getElementById("inputJumlahRacikan");
    const signa = document.getElementById("inputSignaRacikan");
    const list = document.getElementById("racikanKomposisiList");

    if (nama) nama.value = "";
    if (qty) qty.value = "";
    if (signa) signa.value = "";
    if (list) list.innerHTML = "";
}

// ================= INIT E-RESEP TOGGLE =================
function initResepToggle(scope = document) {
    const radios = scope.querySelectorAll('input[name="jenis_obat"]');
    const formNon = scope.querySelector("#form-non-racikan");
    const formRacik = scope.querySelector("#form-racikan");

    if (!radios.length || !formNon || !formRacik) {
        console.warn("⚠️ E-Resep toggle belum siap");
        return;
    }

    function switchJenis(val) {
        if (val === "racikan") {
            formNon.classList.add("hidden");
            formRacik.classList.remove("hidden");
        } else {
            formRacik.classList.add("hidden");
            formNon.classList.remove("hidden");
        }
        // ❗ PENTING: TIDAK ADA RESET DATA RESEP DI SINI
    }

    radios.forEach(radio => {
        radio.addEventListener("change", e => {
            switchJenis(e.target.value);
        });
    });

    // 🔥 SET DEFAULT SESUAI RADIO TERPILIH
    const checked = scope.querySelector('input[name="jenis_obat"]:checked');
    switchJenis(checked ? checked.value : "non");
}


// ================= TAMBAH BARIS OBAT RACIKAN =================
function initTambahObatRacikan(scope = document) {
    const btnTambah = scope.querySelector("#btnTambahKomposisi");
    const list = scope.querySelector("#racikanKomposisiList");

    if (!btnTambah || !list) {
        console.warn("⚠️ tombol / list racikan belum ada");
        return;
    }

    btnTambah.onclick = () => {
        tambahBarisObatRacikan(list);
    };
}
function tambahBarisObatRacikan(container) {
    const row = document.createElement("div");
    row.className = "tindakan-row-inline racikan-row";
    row.style.marginTop = "6px";

    row.innerHTML = `
        <label>Nama Obat</label>

        <div class="diagnosa-input-wrapper" style="flex:2; position:relative;">
            <input
                type="text"
                class="inputRacikanObat"
                placeholder="Cari nama obat..."
                autocomplete="off"
            >
            <div class="autocomplete-dropdown"></div>
        </div>

        <input type="text" class="inputRacikanKekuatan" placeholder="Kekuatan" style="flex:0.6;" disabled>
        <input type="text" class="inputRacikanSatuan" placeholder="Satuan" style="flex:0.6;" disabled>

        <input type="number" class="inputRacikanQty" placeholder="Qty" style="flex:0.5;">
        <input type="text" class="inputRacikanJumlahKekuatan" placeholder="Total" style="flex:0.7;" disabled>

        <button type="button" class="btn-del-row">🗑</button>
    `;

    const inputObat   = row.querySelector(".inputRacikanObat");
    const inputQty    = row.querySelector(".inputRacikanQty");
    const dropdown    = row.querySelector(".autocomplete-dropdown");
    const inputKek    = row.querySelector(".inputRacikanKekuatan");
    const inputSat    = row.querySelector(".inputRacikanSatuan");
    const inputTotal  = row.querySelector(".inputRacikanJumlahKekuatan");

    let items = [];
    let currentIndex = -1;

    // ================= AUTOCOMPLETE =================
    bindObatAutocompleteSingle(
        inputObat,
        dropdown,
        (item) => {
            inputObat.value = item.nama;
            inputObat.dataset.obatId = item.id;

            inputKek.value = item.kekuatan ?? 0;
            inputSat.value = item.satuan_kekuatan ?? "";

            inputQty.value = "";
            inputTotal.value = "";

            dropdown.style.display = "none";
            inputQty.focus();
        },
        (list) => {
            items = list;
            currentIndex = -1;
        }
    );

    // ================= KEYBOARD NAV DROPDOWN =================
    inputObat.addEventListener("keydown", (e) => {
        if (dropdown.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            currentIndex = Math.min(currentIndex + 1, items.length - 1);
            highlight();
            e.preventDefault();
        }

        if (e.key === "ArrowUp") {
            currentIndex = Math.max(currentIndex - 1, 0);
            highlight();
            e.preventDefault();
        }

        if (e.key === "Enter") {
            e.preventDefault();
            const item = items[currentIndex >= 0 ? currentIndex : 0];
            if (!item) return;

            inputObat.value = item.nama;
            inputObat.dataset.obatId = item.id;
            inputKek.value = item.kekuatan ?? 0;
            inputSat.value = item.satuan_kekuatan ?? "";

            dropdown.style.display = "none";
            inputQty.focus();
        }
    });

    function highlight() {
        const opts = dropdown.querySelectorAll(".autocomplete-item");
        opts.forEach(o => o.classList.remove("active"));
        if (opts[currentIndex]) {
            opts[currentIndex].classList.add("active");
            opts[currentIndex].scrollIntoView({ block: "nearest" });
        }
    }

    // ================= HITUNG JUMLAH KEKUATAN =================
    inputQty.addEventListener("input", () => {
        const qty = parseFloat(inputQty.value.replace(",", "."));
        const kek = parseFloat(inputKek.value);

        if (!isNaN(qty) && !isNaN(kek)) {
            inputTotal.value = qty * kek;
        } else {
            inputTotal.value = "";
        }
    });


    // ================= ENTER QTY → TAMBAH BARIS BARU =================
    inputQty.addEventListener("keyup", (e) => {
        if (e.key !== "Enter") return;

        e.preventDefault();

        const qty = parseFloat(inputQty.value.replace(",", "."));
        if (isNaN(qty) || qty <= 0) return;

        tambahBarisObatRacikan(list);

        const nextRow = container.lastElementChild;
        const nextInput = nextRow?.querySelector(".inputRacikanObat");

        if (nextInput) {
            setTimeout(() => nextInput.focus(), 50);
        }
    });

    // ================= DELETE =================
    row.querySelector(".btn-del-row").onclick = () => row.remove();

    container.appendChild(row);
}






// ================= AUTOCOMPLETE OBAT RACIKAN =================
function setupAutocompleteRacikan(input, dropdown) {
    let debounceTimer;

    input.addEventListener("input", () => {
        const keyword = input.value.trim();
        dropdown.innerHTML = "";
        dropdown.style.display = "none";

        if (keyword.length < 2) return;

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            fetch(`/api/obat/search?q=${encodeURIComponent(keyword)}`)
                .then(res => res.json())
                .then(res => {
                    if (!res.success || !res.data.length) return;

                    dropdown.innerHTML = "";
                    dropdown.style.display = "block";

                    res.data.forEach(obat => {
                        const item = document.createElement("div");
                        item.className = "autocomplete-item";
                        item.textContent = obat.nama_obat;

                        item.onclick = () => {
                            input.value = obat.nama_obat;
                            input.dataset.obatId = obat.obat_id;
                            dropdown.innerHTML = "";
                            dropdown.style.display = "none";
                        };

                        dropdown.appendChild(item);
                    });
                });
        }, 300);
    });

    document.addEventListener("click", (e) => {
        if (!dropdown.contains(e.target) && e.target !== input) {
            dropdown.style.display = "none";
        }
    });
}

function tambahBarisObatRacikan(container) {
    const row = document.createElement("div");
    row.className = "tindakan-row-inline racikan-row";
    row.style.marginTop = "6px";

    row.innerHTML = `
        <label>Nama Obat</label>

        <div class="diagnosa-input-wrapper" style="flex:3; position:relative;">
            <input type="text"
                   class="inputRacikanObat"
                   placeholder="Cari nama obat..."
                   autocomplete="off">
            <div class="autocomplete-dropdown"></div>
        </div>

        <input type="text"
               class="inputRacikanKekuatan"
               placeholder="Kekuatan"
               style="flex:1;"
               readonly>

        <input type="number"
               class="inputRacikanQty"
               placeholder="Qty"
               style="flex:0.8;"
               min="1">

        <span style="padding:0 6px; font-weight:bold;">=</span>

        <input type="text"
               class="inputRacikanTotalKekuatan"
               placeholder="Total"
               style="flex:1;"
               readonly>

        <button type="button" class="btn-del-row">🗑</button>
    `;

    const inputObat  = row.querySelector(".inputRacikanObat");
    const dropdown   = row.querySelector(".autocomplete-dropdown");
    const inputKek   = row.querySelector(".inputRacikanKekuatan");
    const inputQty   = row.querySelector(".inputRacikanQty");
    const inputTotal = row.querySelector(".inputRacikanTotalKekuatan");

    // ================= AUTOCOMPLETE =================
    bindObatAutocompleteSingle(inputObat, dropdown, (item) => {
        inputObat.value = item.nama;
        inputObat.dataset.obatId = item.id;

        inputKek.value = `${item.kekuatan || ""} ${item.satuan_kekuatan || ""}`.trim();

        inputQty.value = "";
        inputTotal.value = "";

        setTimeout(() => {
            inputQty.focus();
            inputQty.select();
        }, 30);
    });

    // ================= HITUNG TOTAL =================
    inputQty.addEventListener("input", () => {
        const qty = parseFloat(inputQty.value);
        const kek = parseFloat(inputKek.value);

        if (!isNaN(qty) && !isNaN(kek)) {
            inputTotal.value = qty * kek;
        } else {
            inputTotal.value = "";
        }
    });

    // ================= ENTER QTY → BARIS BARU =================
    inputQty.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();

            // jangan tambah baris kalau qty kosong
            if (!inputQty.value) return;

            tambahBarisObatRacikan(container);

            // fokus ke nama obat baris baru
            setTimeout(() => {
                const next = container.querySelector(
                    ".racikan-row:last-child .inputRacikanObat"
                );
                if (next) next.focus();
            }, 30);
        }
    });

    // ================= DELETE =================
    row.querySelector(".btn-del-row").onclick = () => row.remove();

    container.appendChild(row);
}


function simpanRacikanKeResep() {
    const namaRacikan = document.getElementById("inputNamaRacikan").value.trim();
    const jumlahInput = document.getElementById("inputJumlahRacikan").value;
    const signa = document.getElementById("inputSignaRacikan").value.trim() || "-";
    const racikanGroupId = Date.now();

    if (!namaRacikan || !jumlahInput) {
        alert("Nama racikan & jumlah wajib diisi");
        return;
    }

    const qtyRacikanNum = Number(parseFloat(jumlahInput.replace(",", ".")).toFixed(2));

    if (isNaN(qtyRacikanNum) || qtyRacikanNum <= 0) {
        alert("Jumlah racikan tidak valid");
        return;
    }

    const rows = document.querySelectorAll(".racikan-row");
    if (rows.length === 0) {
        alert("Komposisi racikan belum ada");
        return;
    }

    // ===============================
    // AMBIL KOMPOSISI RACIKAN
    // ===============================
    const komposisi = [];

    rows.forEach(row => {
        const inputObat  = row.querySelector(".inputRacikanObat");
        const inputQty   = row.querySelector(".inputRacikanQty");
        const inputKek   = row.querySelector(".inputRacikanKekuatan");
        const inputTotal = row.querySelector(".inputRacikanTotalKekuatan");

        const obatId = inputObat?.dataset.obatId;
        const nama   = inputObat?.value;
        const qtyRaw = inputQty?.value;
        const kekRaw = inputKek?.value;
        const totalRaw = inputTotal?.value;

        if (!obatId || !qtyRaw) return;

        const qty = Number(parseFloat(qtyRaw.replace(",", ".")).toFixed(2));
        if (isNaN(qty) || qty <= 0) return;

        let satuan = null;
        if (kekRaw) {
            satuan = kekRaw.replace(/[0-9.,\s]/g, "").toUpperCase() || null;
        }

        komposisi.push({
            obatId,
            nama,
            qty,
            total_kekuatan: totalRaw
                ? Number(parseFloat(totalRaw.replace(",", ".")).toFixed(2))
                : null,
            satuan_kekuatan: satuan
        });
    });

    if (komposisi.length === 0) {
        alert("Komposisi racikan tidak valid");
        return;
    }

    // ===============================
    // PUSH KE RESEP LIST (INI YANG KE API)
    // ===============================
    komposisi.forEach(item => {
        resepList.push({
            id: item.obatId,
            nama: item.nama,

            qty: item.qty,

            // 🔥 PASTI MASUK DB
            qty_racikan: qtyRacikanNum,

            signa: signa,

            is_racikan: true,
            racikan_group_id: racikanGroupId,
            nama_racikan: namaRacikan,

            kekuatan_total: item.total_kekuatan,
            satuan_kekuatan: item.satuan_kekuatan
        });
    });

    // ===============================
    // TAMPILKAN DI TABLE RESEP
    // ===============================
    const tbody = document.getElementById("tableResepBody");

    if (tbody.querySelector("td[colspan]")) {
        tbody.innerHTML = "";
    }

    const no = tbody.children.length + 1;

    const tr = document.createElement("tr");
    tr.classList.add("row-racikan");
    tr.dataset.racikanGroupId = racikanGroupId;

    tr.dataset.racikan = JSON.stringify({
        nama: namaRacikan,
        jumlah: qtyRacikanNum,
        signa,
        items: komposisi
    });

    tr.innerHTML = `
        <td>${no}</td>
        <td class="racikan-link" style="cursor:pointer;">
            <strong>${namaRacikan.toUpperCase()}</strong>
            <small>(Racikan)</small>
        </td>
        <td>${qtyRacikanNum}</td>
        <td class="col-signa">${signa.toUpperCase()}</td>
        <td><button class="btn-del-row">🗑</button></td>
    `;

    tr.querySelector(".btn-del-row").onclick = () => {
        const groupId = Number(tr.dataset.racikanGroupId);
        
        // 🔥 HAPUS SEMUA ITEM RACIKAN DARI DATA
        resepList = resepList.filter(
            r => r.racikan_group_id !== groupId
        );
    
        // 🔥 HAPUS BARIS TABEL
        tr.remove();
    
        console.log("SETELAH DELETE RACIKAN:", resepList);
    };

    tr.querySelector(".racikan-link").onclick = () => {
        bukaPopupDetailRacikan(tr.dataset.racikan);
    };

    tbody.appendChild(tr);

    // ===============================
    // RESET FORM
    // ===============================
    document.getElementById("inputNamaRacikan").value = "";
    document.getElementById("inputJumlahRacikan").value = "";
    document.getElementById("inputSignaRacikan").value = "";
    document.getElementById("racikanKomposisiList").innerHTML = "";
    tambahBarisObatRacikan(document.getElementById("racikanKomposisiList"));

    console.log("SETELAH SIMPAN RACIKAN:", JSON.stringify(resepList, null, 2));
}


function bukaPopupDetailRacikan(dataJson) {
    let data;

    // 🔐 parse data racikan
    try {
        data = JSON.parse(dataJson);
    } catch (e) {
        console.error("❌ Data racikan rusak:", e);
        return;
    }

    const {
        nama,
        jumlah,
        signa,
        items = []
    } = data;

    // 🧾 render baris komposisi
    let rowsHtml = "";
    items.forEach((item, index) => {
        rowsHtml += `
            <tr>
                <td style="text-align:center;">${index + 1}</td>
                <td style="word-break:break-word;">${item.nama}</td>
                <td style="text-align:center;">${item.kekuatan || "-"}</td>
                <td style="text-align:center;">${item.qty}</td>
                <td style="text-align:center;">${item.total_kekuatan || "-"}</td>
            </tr>
        `;

    });

    // 🔔 popup detail
    Swal.fire({
        title: "Detail Racikan",
        html: `
            <div class="racikan-detail-box" style="text-align:left;">
                <div class="racikan-info" style="margin-bottom:12px; line-height:1.6;">
                    <div><strong>Nama Racikan:</strong> ${nama.toUpperCase()}</div>
                    <div><strong>Jumlah:</strong> ${jumlah}</div>
                    <div><strong>Signa:</strong> ${signa.toUpperCase()}</div>
                </div>

                <table class="racikan-detail-table"
                       style="width:100%; border-collapse:collapse; table-layout:fixed;"
                       border="1">
                    <thead style="background:#f3f4f6;">
                        <tr>
                            <th style="width:40px;">No</th>
                            <th>Nama Obat</th>
                            <th style="width:100px;">Kekuatan</th>
                            <th style="width:70px;">Qty</th>
                            <th style="width:100px;">Total</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${rowsHtml || `
                            <tr>
                                <td colspan="4" style="text-align:center;">Tidak ada komposisi</td>
                            </tr>
                        `}
                    </tbody>
                </table>
            </div>
        `,
        width: 720,
        confirmButtonText: "Tutup",
        backdrop: true,
        allowOutsideClick: true,

        // 🔥 pastikan popup PALING DEPAN
        didOpen: () => {
            const swalContainer = document.querySelector(".swal2-container");
            if (swalContainer) {
                swalContainer.style.zIndex = "30000";
            }
        }
    });
}

function initHeaderRacikanNavigation() {
    const nama = document.getElementById("inputNamaRacikan");
    const jumlah = document.getElementById("inputJumlahRacikan");
    const signa = document.getElementById("inputSignaRacikan");

    if (!nama || !jumlah || !signa) return;
    if (nama.dataset.navInit) return; // 🔒 guard

    nama.dataset.navInit = "1";

    nama.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();
            jumlah.focus();
        }
    });

    jumlah.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();
            signa.focus();
        }
    });

    signa.addEventListener("keydown", e => {
        if (e.key === "Enter") {
            e.preventDefault();

            const firstObat = document.querySelector(
                "#racikanKomposisiList .inputRacikanObat"
            );
            if (firstObat) firstObat.focus();
        }
    });
}

function removeRacikan(groupId) {
    resepList = resepList.filter(r => r.racikan_group_id !== groupId);
    renderResep();
}

function setupLabAutocomplete(scope) {
    const input    = scope.querySelector("#inputLab");
    const dropdown = scope.querySelector("#dropdownLab");

    if (!input || !dropdown) return;

    let currentIndex = -1;
    let items = [];

    // ================= SEARCH LAB =================
    async function search() {
        const q = input.value.trim();
        if (!q) {
            dropdown.style.display = "none";
            return;
        }

        const res = await fetch(
            `/api/klinik/tarif/lab?kunjungan_id=${currentKunjunganID}&q=${encodeURIComponent(q)}`
        );
        items = await res.json();

        dropdown.innerHTML = "";
        currentIndex = -1;

        items.forEach((item, i) => {
            const opt = document.createElement("div");
            opt.className = "dropdown-item";

            const kelompok =
                item.kelompok_lab ||
                item.nama_kelompok_lab ||
                item.kelompok ||
                "";

            opt.innerHTML = `
                ${kelompok} - ${item.kode} - ${item.nama}
                <span style="float:right;font-size:11px;">
                    Rp ${Number(item.tarif || 0).toLocaleString("id-ID")}
                </span>
            `;

            opt.onclick = () => select(i);
            dropdown.appendChild(opt);
        });

        dropdown.style.display = items.length ? "block" : "none";
    }

    // ================= SELECT LAB (INTI) =================
    function select(i) {
        if (!items[i]) return;

        const item = items[i];

        // 🔥 VALIDASI DUPLIKAT
        // 🔥 VALIDASI DUPLIKAT BERDASARKAN TINDAKAN LAB
        // 🔥 VALIDASI DUPLIKAT BERDASARKAN TINDAKAN LAB
        // 🔥 VALIDASI DUPLIKAT BERDASARKAN TINDAKAN LAB
       // 🔥 VALIDASI DUPLIKAT BERDASARKAN TINDAKAN LAB
        if (
            orderLabList.some(
                l => String(l.tindakan_id) === String(item.tindakan_id)
            )
        ) {
            Swal.fire({
                icon: "warning",
                title: "Pemeriksaan lab sudah ada",
                text: "Silakan pilih pemeriksaan lain",
                confirmButtonText: "OK",
            
                // 🔥 KUNCI BIAR MUNCUL DI ATAS POPUP SOAP
                target: document.body,
                backdrop: true,
            
                didOpen: () => {
                    const c = document.querySelector(".swal2-container");
                    if (c) c.style.zIndex = "999999";
                }
            });
            return;
        }



        // 🔥 TAMBAH KE STATE
        orderLabList.push({
            pemeriksaan_lab_id: item.pemeriksaan_lab_id, // 🔥 INI KUNCI
            kelompok:
                item.kelompok_lab ||
                item.nama_kelompok_lab ||
                item.kelompok ||
                "",
            nama: item.nama,
            tarif: Number(item.tarif || 0),
            tindakan_id: item.tindakan_id,
            tarif_tindakan_id: item.tarif_tindakan_id,
            komponen: item.komponen || []
        });

        // 🔥 RENDER KE GRID
        renderOrderLab();

        // 🔥 SINKRON CHECKBOX DI POPUP LAB
        const chk = document.querySelector(
            `.lab-checkbox[data-id="${item.pemeriksaan_lab_id}"]`
        );
        if (chk) chk.checked = true;

        // 🔥 RESET INPUT
        input.value = "";
        dropdown.style.display = "none";
        currentIndex = -1;
        input.focus();

        console.log("LAB DITAMBAHKAN VIA AUTOCOMPLETE:", item);
    }

    // ================= HIGHLIGHT =================
    function highlight() {
        const opts = dropdown.querySelectorAll(".dropdown-item");
        opts.forEach(o => o.classList.remove("active"));
        if (opts[currentIndex]) {
            opts[currentIndex].classList.add("active");
            opts[currentIndex].scrollIntoView({ block: "nearest" });
        }
    }

    // ================= INPUT EVENTS =================
    input.addEventListener("input", search);

    input.addEventListener("keydown", e => {
        if (dropdown.style.display !== "block") return;

        if (e.key === "ArrowDown") {
            currentIndex = Math.min(currentIndex + 1, items.length - 1);
            highlight();
            e.preventDefault();
        }

        if (e.key === "ArrowUp") {
            currentIndex = Math.max(currentIndex - 1, 0);
            highlight();
            e.preventDefault();
        }

        if (e.key === "Enter") {
            if (currentIndex >= 0) select(currentIndex);
            else if (items.length > 0) select(0);
            e.preventDefault();
        }
    });

    // ================= CLICK OUTSIDE =================
    document.addEventListener("click", e => {
        if (!scope.contains(e.target)) {
            dropdown.style.display = "none";
        }
    });
}


function initLabListPopup(scope) {
    if (!scope) return;

    const btnOpen  = scope.querySelector("#btnOpenLabList");
    const modal    = document.getElementById("modalLabList");

    if (!btnOpen || !modal) {
        console.warn("initLabListPopup: element belum lengkap");
        return;
    }

    const closeBtn  = modal.querySelector("#btnCloseLabList");
    const container = modal.querySelector("#labListContainer");

    btnOpen.onclick = async () => {
        modal.classList.remove("hidden");
        container.innerHTML = "Loading...";

        const res = await fetch(
            `/api/klinik/tarif/lab?kunjungan_id=${currentKunjunganID}&q=`
        );
        const data = await res.json();

        // ================= GROUPING =================
        const groups = {};
        data.forEach(item => {
            const g = item.kelompok_lab || "Lainnya";
            if (!groups[g]) groups[g] = [];
            groups[g].push(item);
        });

        container.innerHTML = "";

        // ================= RENDER =================
        Object.entries(groups).forEach(([groupName, items]) => {
            const groupDiv = document.createElement("div");
            groupDiv.className = "lab-group";

            groupDiv.innerHTML = `<h4>${groupName}</h4>`;

            items.forEach(item => {
                const row = document.createElement("label");
                row.className = "lab-item";

                row.innerHTML = `
                    <input
                        type="checkbox"
                        class="lab-checkbox"
                        data-id="${item.pemeriksaan_lab_id}"
                        data-kode="${item.kode}"
                        data-nama="${item.nama}"
                        data-tindakan-id="${item.tindakan_id}"
                        data-tarif="${item.tarif}"
                        data-tarif-tindakan-id="${item.tarif_tindakan_id}"
                        data-komponen='${JSON.stringify(item.komponen || [])}'
                    />

                    <span class="lab-text">
                        ${item.kode} - ${item.nama}
                    </span>

                    <span class="lab-tarif">
                        Rp ${item.tarif.toLocaleString("id-ID")}
                    </span>
                `;

                groupDiv.appendChild(row);
            });

            container.appendChild(groupDiv);
        });

        // ================= 🔥 SINKRON CHECKBOX =================
        // (agar lab yang sudah masuk grid tetap tercentang)
        setTimeout(() => {
            document.querySelectorAll(".lab-checkbox").forEach(chk => {
                chk.checked = orderLabList.some(l => l.id === chk.dataset.id);
            });
        }, 50);
    };

    closeBtn.onclick = () => {
        modal.classList.add("hidden");
    };
}







async function openLabListPopup() {
    const res = await fetch(
        `/api/klinik/tarif/lab?kunjungan_id=${currentKunjunganID}`
    );
    const data = await res.json();

    const html = data.map(item => `
        <div class="lab-item"
             onclick="selectLabFromPopup(${item.pemeriksaan_lab_id}, '${item.nama}', ${item.tarif})">
            <b>${item.kelompok}</b> - ${item.kode} - ${item.nama}
            <span style="float:right">Rp ${item.tarif.toLocaleString()}</span>
        </div>
    `).join("");

    Swal.fire({
        title: "Daftar Pemeriksaan Laboratorium",
        html,
        width: 700,
        showConfirmButton: false
    });
}

document.addEventListener("change", e => {
    const chk = e.target;
    if (!chk.classList.contains("lab-checkbox")) return;

    const data = {
        pemeriksaan_lab_id: Number(chk.dataset.id),   // 🔥 FIX
        tindakan_id: chk.dataset.tindakanId,
        tarif_tindakan_id: chk.dataset.tarifTindakanId,
        kelompok: chk.closest(".lab-group")?.querySelector("h4")?.innerText || "",
        nama: chk.dataset.nama,
        tarif: Number(chk.dataset.tarif),
        qty: 1,
        catatan: "",
        komponen: JSON.parse(chk.dataset.komponen || "[]")
    };

    if (chk.checked) {
        if (
            !orderLabList.some(
                l => String(l.pemeriksaan_lab_id) === String(data.pemeriksaan_lab_id)
            )
        ) {
            orderLabList.push(data);
        }
    } else {
        orderLabList = orderLabList.filter(
            l => String(l.pemeriksaan_lab_id) !== String(data.pemeriksaan_lab_id)
        );
    }

    renderOrderLab();
});

function renderOrderLab() {
    const tbody = document.getElementById("tableLabBody");
    if (!tbody) return;

    if (!orderLabList.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align:center;">
                    Belum ada order lab
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = orderLabList.map((l, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${l.kelompok}</td>
            <td>${l.nama}</td>
            <td>
                <button class="btn-hapus-row"
                    onclick="hapusOrderLab('${l.id}')">🗑</button>
            </td>
        </tr>
    `).join("");
}
function hapusOrderLab(id) {
    orderLabList = orderLabList.filter(l => l.id !== id);

    const chk = document.querySelector(`.lab-checkbox[data-id="${id}"]`);
    if (chk) chk.checked = false;

    renderOrderLab();
}
function resetSOAPLabState() {
    // 🔥 kosongkan state
    orderLabList = [];

    // 🔥 render ulang grid lab (jadi "Belum ada order lab")
    renderOrderLab();

    // 🔥 clear input autocomplete lab
    const inputLab = document.querySelector("#inputLab");
    if (inputLab) inputLab.value = "";

    // 🔥 uncheck semua checkbox lab (popup)
    document.querySelectorAll(".lab-checkbox").forEach(chk => {
        chk.checked = false;
    });
}

async function loadLabBySOAP(container, soapId) {
    if (!container || !soapId) {
        container?.remove();
        return;
    }

    try {
        const res = await fetch(`/api/klinik/soap/lab/${soapId}`);
        if (!res.ok) {
            container.remove();
            return;
        }

        const data = await res.json();

        if (!Array.isArray(data) || data.length === 0) {
            container.remove();
            return;
        }

        container.innerHTML = `
            <strong>Laboratorium:</strong><br>
            ${data.map(lab =>
                `• ${lab.kelompok} - ${lab.nama}`
            ).join("<br>")}
        `;
    } catch (err) {
        console.error("LOAD LAB ERROR:", soapId, err);
        container.remove();
    }
}






