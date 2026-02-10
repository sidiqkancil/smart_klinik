/* =========================================================
   INIT
========================================================= */
document.addEventListener("DOMContentLoaded", async () => {
    await initCaraBayarKeluar();        // TUNAI / TRANSFER / QRIS
    await initCaraBayarTunaiDetail();   // DETAIL TUNAI
    
    // Tambahkan logika setting tanggal hari ini
    const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta"});

    
    const filterStart = document.getElementById("filterStart");
    const filterEnd = document.getElementById("filterEnd");

    if (filterStart) filterStart.value = today;
    if (filterEnd) filterEnd.value = today;
    // Load semua master data filter
    await Promise.all([
        loadInstalasiByRole(),
        loadPenjamin()
    ]);
    
    loadData();

    document.getElementById("filterStart").addEventListener("change", loadData);
    document.getElementById("filterEnd").addEventListener("change", loadData);
    document.getElementById("filterSearch").addEventListener("keyup", debounce(loadData, 500));
    document.getElementById("filterInstalasi").addEventListener("change", async () => {
        await loadRuanganByRole();
        loadData();
    });
    document.getElementById("filterRuangan").addEventListener("change", loadData);
    document.getElementById("filterPenjamin").addEventListener("change", loadData);
});

document.addEventListener("click", async (e) => {
    const el = e.target.closest(".link-jumlah-pembayaran");
    if (!el) return;

    const kunjunganId = el.dataset.kunjunganId;
    if (!kunjunganId) return;

    try {
        const res = await fetch(
            `/api/kasir/pembayaran_tagihan_pasien/pembayaran-detail/${kunjunganId}`
        );
        const data = await res.json();

        renderDetailPembayaran(data);
    } catch (err) {
        console.error(err);
        Swal.fire("Error", "Gagal memuat detail pembayaran", "error");
    }
});


/* =========================================================
   LOAD LIST
========================================================= */
function loadData() {
    const params = new URLSearchParams({
        start_date: document.getElementById("filterStart")?.value || "",
        end_date: document.getElementById("filterEnd")?.value || "",
        search: document.getElementById("filterSearch")?.value || "",
        instalasi: document.getElementById("filterInstalasi")?.value || "",
        ruangan: document.getElementById("filterRuangan")?.value || "",
        penjamin: document.getElementById("filterPenjamin")?.value || ""
    });

    fetch(`/api/kasir/pembayaran_tagihan_pasien/list?${params.toString()}`)
        .then(res => {
            if (!res.ok) throw new Error("Gagal load data");
            return res.json();
        })
        .then(data => {
            renderTable(data);
        })
        .catch(err => {
            console.error("❌ LOAD DATA ERROR:", err);
            Swal.fire("Error", "Gagal memuat data pembayaran", "error");
        });
}


/* =========================================================
   RENDER TABLE
========================================================= */
function renderTable(rows) {
    const tbody = document.getElementById("pembayaranTableBody");
    const emptyState = document.getElementById("emptyState");

    tbody.innerHTML = "";

    if (!rows || rows.length === 0) {
        if (emptyState) emptyState.style.display = "block";
        return;
    }

    if (emptyState) emptyState.style.display = "none";

    rows.forEach((row, index) => {
        const tr = document.createElement("tr");

        tr.innerHTML = `
            <td>${index + 1}</td>
            <td>${oneLine(row.nomor_kunjungan)}</td>
            <td>${oneLine(formatTanggal(row.tanggal_kunjungan))}</td>
            <td>${oneLine(row.no_rm)}</td>
            <td>${oneLine(row.nama_pasien)}</td>
            <td>${oneLine(row.umur)}</td>
            <td>${oneLine(row.instalasi_nama)}</td>
            <td>${oneLine(row.ruangan)}</td>
            <td>${oneLine(row.dokter)}</td>
            <td>
                <span class="badge-status ${badgeStatus(row.status_antrian)}">
                    ${row.status_antrian || "-"}
                </span>
            </td>
            <td>${oneLine(row.penjamin)}</td>
            <td class="nominal">${formatRupiah(row.total_tindakan)}</td>
            <td class="nominal">${formatRupiah(row.total_obat)}</td>
            <td class="nominal minus">${formatRupiah(row.diskon)}</td>

            <!-- ✅ JUMLAH PEMBAYARAN (CLICKABLE) -->
            <td class="nominal">
                <span
                    id="jp_${row.kunjungan_id}"
                    class="link-jumlah-pembayaran text-primary fw-bold"
                    data-kunjungan-id="${row.kunjungan_id}"
                    style="cursor:pointer"
                >
                    -
                </span>
            </td>

            <td class="nominal">${formatRupiah(row.sisa_tagihan)}</td>
            <td>${renderAction(row)}</td>
        `;

        tbody.appendChild(tr);

        // 🔹 LOAD JUMLAH PEMBAYARAN
        fetch(`/api/kasir/pembayaran_tagihan_pasien/jumlah-pembayaran/${row.kunjungan_id}`)
            .then(res => res.json())
            .then(data => {
                const el = document.getElementById(`jp_${row.kunjungan_id}`);
                if (!el) return;

                if (data.jumlah_pembayaran > 0) {
                    el.innerText = formatRupiah(data.jumlah_pembayaran);
                } else {
                    el.innerText = "-";
                }
            })
            .catch(console.error);
    });
}


function renderAction(row) {
    let html = `<div class="actions-cell">`;
    if (window.PERMISSIONS.can_view || window.PERMISSIONS.can_edit) {
        html += `<button class="btn-action" title="Detail" onclick="cetakRincian(${row.kunjungan_id})"><img src="/static/icons/view.png"></button>`;
    }
    if (window.PERMISSIONS.can_add) {

    // 🚫 BLOCK JIKA ADA E-RESEP BELUM DITEBUS
    if (row.resep_pending > 0) {
        html += `
            <button class="btn-action"
                title="Resep belum ditebus"
                onclick="warningResepPending(
                    '${row.nomor_eresep}',
                    '${row.tanggal_eresep}',
                    '${row.ruangan}'
                )">
                <img src="/static/icons/warning.png">
            </button>
        `;
    } else {
        html += `
            <button class="btn-action"
                title="Bayar"
                onclick="prosesBayar(${row.kunjungan_id})">
                <img src="/static/icons/bayar.png">
            </button>
        `;
    }
}

    if (window.PERMISSIONS.can_delete) {
        html += `<button class="btn-action" title="Void" onclick="voidPembayaran(${row.kunjungan_id})"><img src="/static/icons/hapus.png"></button>`;
    }
    return html + `</div>`;
}

/* =========================================================
   MODAL & HEADER
========================================================= */
function prosesBayar(kunjungan_id) {
    // 🔑 SIMPAN KUNJUNGAN ID UNTUK EVENT BAYAR
    window.currentKunjunganId = kunjungan_id;

    fetch(`/api/kasir/pembayaran_tagihan_pasien/detail/${kunjungan_id}`)
        .then(res => res.json())
        .then(data => {
            isiHeaderModal(data.header);
            renderTindakan(data.tindakan);
            renderObat(data.obat);
            initCheckAll();
            openModal();

            const cbNonTunai = document.getElementById('cbNonTunai');
            if (cbNonTunai) {
                cbNonTunai.checked = false;
                toggleAreaDinamis();
            }

            autoOpenAllDetailObat();
        })
        .catch(console.error);
}


function openModal() {
    document.getElementById("modalPembayaran").style.display = "flex";
    hitungTotalAkhir();
}

function closeModal() {
    document.getElementById("modalPembayaran").style.display = "none";
    document.getElementById("tindakanBody").innerHTML = "";
    document.getElementById("obatBody").innerHTML = "";
}

function isiHeaderModal(h) {
    document.getElementById("mNoKunjungan").innerText = h.nomor_kunjungan ?? "-";
    document.getElementById("mTglMasuk").innerText = h.tanggal_kunjungan ?? "-";
    document.getElementById("mNoRM").innerText = h.no_rm ?? "-";
    document.getElementById("mNamaPasien").innerText = h.nama_pasien ?? "-";
    document.getElementById("mInstalasi").innerText = h.instalasi ?? "-";
    document.getElementById("mRuangan").innerText = h.ruangan ?? "-";
    document.getElementById("mDokter").innerText = h.dokter ?? "-";
    document.getElementById("mCaraBayar").innerText = h.cara_bayar ?? "-";
    document.getElementById("mPenjamin").innerText = h.penjamin ?? "-";
    
    if(document.getElementById("diskonTindakan")) document.getElementById("diskonTindakan").value = "0,00";
    if(document.getElementById("klaimBPJS")) document.getElementById("klaimBPJS").value = "0,00";
    if(document.getElementById("klaimAsuransi")) document.getElementById("klaimAsuransi").value = "0,00";
    if(document.getElementById("pembulatan")) document.getElementById("pembulatan").value = "0,00";
    if(document.getElementById("deposit")) document.getElementById("deposit").value = "0,00";
    window.isManualTyping = false;
}

/* =========================================================
   CORE CALCULATION (SUDAH DIPERBAIKI)
========================================================= */
function hitungTotalAkhir() {
    let subtotalTindakan = 0;
    let subtotalObat = 0;
    let totalObatBruto = 0;
    let totalDiskonObat = 0;
    let totalPpnObat = 0;

    // 1. Hitung Item Terchecklist
    document.querySelectorAll(".chk-item:checked").forEach(c => {
        const val = parseFloat(c.dataset.value || 0);
        if (c.classList.contains("chk-obat")) {
            subtotalObat += val;
            totalObatBruto += parseFloat(c.dataset.bruto || 0);
            totalDiskonObat += parseFloat(c.dataset.diskon || 0);
            totalPpnObat += parseFloat(c.dataset.ppn || 0);
        } else {
            subtotalTindakan += val;
        }
    });

    // 2. Update Tampilan Subtotal Kiri & Summary Obat
    const safeSetText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.innerText = formatRupiah(val);
    };

    safeSetText("sumTindakan", subtotalTindakan);
    safeSetText("sumObat", subtotalObat);
    safeSetText("totalObat", totalObatBruto);
    safeSetText("totalDiskonObat", totalDiskonObat);
    safeSetText("totalPpnObat", totalPpnObat);

    // 3. Ambil Nilai Potongan
    const bersihkanKeFloat = (id) => {
        let el = document.getElementById(id);
        if (!el || el.value === "") return 0;
        let val = el.value.toString().replace(/\./g, "").replace(",", ".");
        return parseFloat(val) || 0;
    };

    const diskonPely = bersihkanKeFloat("diskonTindakan");
    const klaimBPJS = bersihkanKeFloat("klaimBPJS");
    const klaimAsuransi = bersihkanKeFloat("klaimAsuransi");
    const deposit = bersihkanKeFloat("deposit");

    // --- TAMBAHAN LOGIKA NON-TUNAI TANPA MERUSAK ---
    // Kita ambil total non-tunai dari container (yang dihitung di hitungTotalDinamis)
    const totalNonTunai = parseFloat(document.getElementById('containerMultiBayar').dataset.totalNonTunai || 0);

    // 4. Hitung Total Murni
    // totalNonTunai ditambahkan sebagai pengurang di sini, sama posisinya dengan diskon/klaim
    let totalMurni = (subtotalTindakan + subtotalObat) - deposit - diskonPely - klaimBPJS - klaimAsuransi - totalNonTunai;
    
    if (totalMurni < 0) totalMurni = 0;

    // 5. Auto Isi "Di Bayar Pasien"
    const inputBayar = document.getElementById("diskonObat");
    if (inputBayar && !window.isManualTyping) {
        inputBayar.value = formatRupiah(totalMurni).replace(/Rp\s?/g, "");
    }

    // 6. Pembulatan ke Atas (1000)
    let nilaiBayarSekarang = bersihkanKeFloat("diskonObat");
    let totalDibulatkan = Math.ceil(nilaiBayarSekarang / 1000) * 1000;
    let nilaiPembulatan = totalDibulatkan - nilaiBayarSekarang;

    const elPembulatan = document.getElementById("pembulatan");
    if (elPembulatan) elPembulatan.value = formatRupiah(nilaiPembulatan).replace(/Rp\s?/g, "");
    
    const elTotalBayar = document.getElementById("totalBayar");
    if (elTotalBayar) elTotalBayar.innerText = formatRupiah(totalDibulatkan);
}
    

/* =========================================================
   TINDAKAN & OBAT RENDER
========================================================= */
function renderTindakan(rows) {
    const tbody = document.getElementById("tindakanBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    rows.forEach(r => {
        const subtotal = Number(r.subtotal || 0);
        tbody.innerHTML += `
            <tr data-kunjungan-detail-id="${r.kunjungan_detail_id}">
                <td><input type="checkbox" class="chk-item chk-tindakan" data-value="${subtotal}" checked onchange="hitungTotalAkhir()"></td>
                <td>${r.nama}</td>
                <td>${r.dokter}</td>
                <td>${r.tgl_tindakan}</td>
                <td class="text-center">${r.jumlah}</td>
                <td class="nominal">${formatRupiah(subtotal / (r.jumlah || 1))}</td>
                <td class="nominal">${formatRupiah(subtotal)}</td>
            </tr>`;
    });
    hitungTotalAkhir();
}

function renderObat(rows) {
    const tbody = document.getElementById("obatBody");
    if (!tbody) return;
    tbody.innerHTML = "";
    rows.forEach(r => {
        const subtotal = Number(r.subtotal || 0);
        tbody.innerHTML += `
            <tr data-obat-penjualan-id="${r.obat_penjualan_id}">
                <td style="text-align:center;"><input type="checkbox" class="chk-item chk-obat" data-value="${subtotal}" data-bruto="${subtotal}" checked onchange="hitungTotalAkhir()"></td>
                <td>${r.no_penjualan} <img src="/static/icons/view.png" class="icon-view" onclick="toggleDetailObat(this, ${r.obat_penjualan_id})"></td>
                <td>${r.dokter ?? "-"}</td>
                <td>${r.tgl_transaksi}</td>
                <td class="text-center">1</td>
                <td class="nominal">${formatRupiah(subtotal)}</td>
            </tr>
            <tr class="obat-detail-row" style="display:none;"><td colspan="6"><div class="obat-detail-box">Memuat...</div></td></tr>`;
    });
    hitungTotalAkhir();
}

function toggleDetailObat(icon, id) {
    const tr = icon.closest("tr");
    const detailRow = tr.nextElementSibling;
    const box = detailRow.querySelector(".obat-detail-box");

    if (detailRow.style.display === "table-row") {
        detailRow.style.display = "none";
        return;
    }
    detailRow.style.display = "table-row";
    if (box.dataset.loaded === "1") return;

    fetch(`/api/kasir/pembayaran_tagihan_pasien/obat-detail/${id}`)
        .then(res => res.json())
        .then(items => {
            let tBruto = 0, tDisk = 0, tPpn = 0, tSub = 0;
            let html = `<table class="modal-table"><thead><tr><th>Nama Obat</th><th>Qty</th><th>Total</th><th>Disc</th><th>PPN</th><th>Subtotal</th></tr></thead><tbody>`;
            items.forEach(i => {
                tBruto += Number(i.harga); tDisk += Number(i.diskon); tPpn += Number(i.ppn); tSub += Number(i.subtotal);
                html += `<tr><td>${i.nama_obat}</td><td>${i.qty}</td><td>${formatRupiah(i.harga)}</td><td>${formatRupiah(i.diskon)}</td><td>${formatRupiah(i.ppn)}</td><td>${formatRupiah(i.subtotal)}</td></tr>`;
            });
            box.innerHTML = html + `</tbody></table>`;
            box.dataset.loaded = "1";

            const cb = tr.querySelector(".chk-obat");
            if (cb) {
                cb.dataset.bruto = tBruto; cb.dataset.diskon = tDisk; cb.dataset.ppn = tPpn; cb.dataset.value = tSub;
            }
            hitungTotalAkhir();
        });
}

/* =========================================================
   HELPER & UI
========================================================= */
function formatInputIni(el) {
    let val = el.value.replace(/\./g, "").replace(",", ".");
    let angka = parseFloat(val);
    if (!isNaN(angka)) el.value = formatRupiah(angka).replace(/Rp\s?/g, "");
    hitungTotalAkhir();
}

function formatRupiah(v) {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR" }).format(Number(v || 0));
}

function oneLine(v) { return v ? String(v).replace(/\s+/g, " ").trim() : "-"; }
function formatTanggal(v) { return v ? v.replace("T", " ").substring(0, 16) : "-"; }
function badgeStatus(s) {
    switch (s) {
        case "ANTRIAN": return "badge-belum";
        case "DIPANGGIL": return "badge-proses";
        case "SUDAH DIPERIKSA": return "badge-selesai";
        case "LUNAS": return "badge-lunas";
        case "BATAL": return "badge-batal";
        default: return "";
    }
}

function debounce(fn, delay) {
    let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), delay); };
}

function initCheckAll() {
    ['Tindakan', 'Obat'].forEach(type => {
        const master = document.getElementById('checkAll' + type);
        const items = document.querySelectorAll('.chk-' + type.toLowerCase());
        if (master) {
            master.checked = true;
            master.onchange = () => { items.forEach(i => i.checked = master.checked); hitungTotalAkhir(); };
        }
    });
}

function autoOpenAllDetailObat() {
    document.querySelectorAll(".icon-view").forEach(icon => icon.click());
}

/* =========================================================
   DINAMIS MULTI BAYAR (TRANSFER/QRIS)
========================================================= */
function toggleAreaDinamis() {
    const cb = document.getElementById('cbNonTunai');
    const area = document.getElementById('detailTransferQRIS');
    
    if (!cb || !area) return;

    if (cb.checked) {
        // Jika dicentang: munculkan area dan tambah baris jika kosong
        area.style.display = 'flex'; 
        area.classList.remove('hidden-force');
        
        if (document.getElementById('containerMultiBayar').children.length === 0) {
            tambahBarisBayar();
        }
    } else {
        // Jika tidak dicentang: sembunyikan dan kosongkan baris
        area.style.display = 'none';
        area.classList.add('hidden-force');
        document.getElementById('containerMultiBayar').innerHTML = '';
        
        // Reset total non-tunai ke nol
        const elTotal = document.getElementById('totalNonTunai');
        if (elTotal) elTotal.innerText = formatRupiah(0);
    }
    
    // Hitung ulang total akhir setelah area muncul/hilang
    hitungTotalAkhir();
}


/* =========================================================
   HITUNG TOTAL NON-TUNAI (Hanya Kalkulasi Tanpa Isi Kolom)
========================================================= */
function hitungTotalDinamis() {
    let totalNonTunai = 0;
    
    // 1. Ambil semua input nominal dari baris-baris (QRIS, Transfer, dll)
    // Gunakan querySelectorAll untuk menjumlahkan semuanya
    document.querySelectorAll('.nominal-item-bayar').forEach(input => {
        let val = input.value.replace(/\./g, "").replace(",", ".");
        totalNonTunai += parseFloat(val) || 0;
    });

    // 2. Simpan nilai total ke dataset agar bisa dibaca oleh hitungTotalAkhir
    const container = document.getElementById('containerMultiBayar');
    if (container) {
        container.dataset.totalNonTunai = totalNonTunai;
    }

    // 3. Update Label Tampilan di Ringkasan (Sum)
    // Pastikan ID 'totalNonTunai' ada di HTML Anda (biasanya di samping label Total Non-Tunai)
    const elDisplay = document.getElementById('totalNonTunai');
    if (elDisplay) {
        // Jika elDisplay adalah span/div gunakan innerText, jika input gunakan value
        if (elDisplay.tagName === 'INPUT') {
            elDisplay.value = formatRupiah(totalNonTunai).replace(/Rp\s?/g, "");
        } else {
            elDisplay.innerText = formatRupiah(totalNonTunai);
        }
    }

    // 4. Jalankan perhitungan utama untuk memotong nilai "Di Bayar Pasien"
    hitungTotalAkhir();
}



/* =========================================================
   FUNGSI KHUSUS COMBO BOX NON-TUNAI
========================================================= */

/**
 * Mengambil data channel (Nama Bank/Provider QRIS) dari API 
 * berdasarkan jenis yang dipilih (TRANSFER atau QRIS)
 */
async function updateDropdownChannel(rowId) {
    const row = document.getElementById(`row_${rowId}`);
    if (!row) return;

    const metodeSelect = row.querySelector(".jenis-bayar");
    const kode = metodeSelect.value; // 🔥 PAKAI VALUE

    if (!kode) return;

    // mapping ID metode bayar
    const MAP = {
        TRANSFER: window.CARA_BAYAR_MAP["TRANSFER"],
        QRIS: window.CARA_BAYAR_MAP["QRIS"]
    };
    row.dataset.caraBayarKeluarId = MAP[kode];

    const dropdown = document.getElementById(`channel_${rowId}`);
    dropdown.innerHTML = `<option value="">Memuat...</option>`;

    const res = await fetch(
        `/api/kasir/pembayaran_tagihan_pasien/cara-bayar-keluar/${kode}/detail`
    );
    const data = await res.json();

    dropdown.innerHTML =
        `<option value="">-- Pilih --</option>` +
        data.map(i => `<option value="${i.id}">${i.nama}</option>`).join("");
}


/**
 * Fungsi untuk menambah baris pembayaran baru
 * Dipanggil saat tombol "+ Tambah Baris" diklik atau otomatis saat centang Non-Tunai
 */
function tambahBarisBayar() {
    const id = Date.now();
    const container = document.getElementById("containerMultiBayar");

    const html = `
        <div class="row-bayar-item" id="row_${id}" style="display:flex; gap:5px;">
            <select class="jenis-bayar"
                onchange="updateDropdownChannel(${id})">
                <option value="">-- Pilih --</option>
                <option value="TRANSFER">Transfer Bank</option>
                <option value="QRIS">QRIS</option>
            </select>

            <select class="channel-bayar" id="channel_${id}">
                <option value="">-- Pilih --</option>
            </select>

            <input class="nominal-item-bayar" value="0,00"
                   oninput="hitungTotalDinamis()">

            <button onclick="document.getElementById('row_${id}').remove(); hitungTotalDinamis()">✕</button>
        </div>
    `;

    container.insertAdjacentHTML("beforeend", html);
}


/**
 * Fungsi menghapus baris dan hitung ulang
 */
function hapusBarisBayar(id) {
    const row = document.getElementById(`row_${id}`);
    if (row) {
        row.remove();
        hitungTotalDinamis();
    }
}

/* =========================================================
   LOAD MASTER DATA (INSTALASI)
========================================================= */
async function loadInstalasiByRole() {
    try {
        // Panggil endpoint yang sudah menggunakan session role_id
        const response = await fetch('/api/kasir/pembayaran_tagihan_pasien/instalasi_by_role');
        const data = await response.json();
        
        if (data.status === "error") {
            console.error(data.message);
            return;
        }

        const selectIns = document.getElementById("filterInstalasi");
        if (selectIns) {
            let html = '<option value="">Semua Instalasi</option>';
            data.forEach(ins => {
                html += `<option value="${ins.id}">${ins.nama}</option>`;
            });
            selectIns.innerHTML = html;
        }
    } catch (error) {
        console.error("Gagal memuat data instalasi:", error);
    }
}

// Fungsi untuk memuat Ruangan berdasarkan Instalasi & Role
async function loadRuanganByRole() {
    const selectIns = document.getElementById("filterInstalasi");
    const selectRuangan = document.getElementById("filterRuangan");
    
    if (!selectIns || !selectRuangan) return;

    const instalasiId = selectIns.value;

    // Jika Instalasi tidak dipilih (Semua), reset Ruangan jadi Semua juga
    if (!instalasiId) {
        selectRuangan.innerHTML = '<option value="">Semua Ruangan</option>';
        return;
    }

    try {
        const response = await fetch(`/api/kasir/pembayaran_tagihan_pasien/ruangan_by_role?instalasi_id=${instalasiId}`);
        const data = await response.json();
        
        let html = '<option value="">Semua Ruangan</option>';
        data.forEach(ruang => {
            html += `<option value="${ruang.id}">${ruang.nama}</option>`;
        });
        selectRuangan.innerHTML = html;
    } catch (error) {
        console.error("Gagal memuat data ruangan:", error);
    }
}


async function loadPenjamin() {
    try {
        const response = await fetch('/api/kasir/pembayaran_tagihan_pasien/penjamin_list');
        const data = await response.json();
        
        const selectPj = document.getElementById("filterPenjamin");
        if (selectPj) {
            let html = '<option value="">Semua Penjamin</option>';
            data.forEach(pj => {
                html += `<option value="${pj.id}">${pj.nama}</option>`;
            });
            selectPj.innerHTML = html;
        }
    } catch (error) {
        console.error("Gagal memuat data penjamin:", error);
    }
}


function cetakRincian(kunjungan_id) {
    // Membuka rincian tagihan di Tab Baru agar tidak menutup halaman utama
    const url = `/api/kasir/rincian_tagihan/${kunjungan_id}`;
    window.open(url, '_blank');
}

async function submitPembayaran() {
    try {
        showLoading();

        /* =========================
           AMBIL ID TINDAKAN & OBAT
        ========================= */
        const tindakan_ids = [];
        const obat_ids = [];

        document.querySelectorAll(".chk-tindakan:checked").forEach(cb => {
            const tr = cb.closest("tr");
            if (tr?.dataset?.kunjunganDetailId) {
                tindakan_ids.push(Number(tr.dataset.kunjunganDetailId));
            }
        });

        document.querySelectorAll(".chk-obat:checked").forEach(cb => {
            const tr = cb.closest("tr");
            if (tr?.dataset?.obatPenjualanId) {
                obat_ids.push(Number(tr.dataset.obatPenjualanId));
            }
        });

        /* =========================
           METODE BAYAR
        ========================= */
        const metode_bayar = [];

        /* =========
           1️⃣ TUNAI (OTOMATIS)
           Di Bayar Pasien > 0 → wajib masuk
        ========= */
        const bayarTunai = getNumber("diskonObat"); // Di Bayar Pasien

        if (bayarTunai >= 0) {
            metode_bayar.push({
                cara_bayar_keluar_id: window.CARA_BAYAR_TUNAI_ID,
                cara_bayar_keluar_detail_id: window.CARA_BAYAR_TUNAI_DETAIL_ID ?? null,
                nominal: bayarTunai,
                no_referensi: null
            });
        }

        /* =========
           2️⃣ NON TUNAI (TRANSFER / QRIS)
        ========= */
        document.querySelectorAll(".row-bayar-item").forEach(row => {
            const nominal = parseFloat(
                row.querySelector(".nominal-item-bayar")?.value
                    ?.replace(/\./g, "")
                    ?.replace(",", ".")
            ) || 0;

            if (nominal <= 0) return;

            const caraBayarId = Number(row.dataset.caraBayarKeluarId);
            if (!caraBayarId) return;

            metode_bayar.push({
                cara_bayar_keluar_id: caraBayarId,
                cara_bayar_keluar_detail_id: row.querySelector(".channel-bayar")?.value
                    ? Number(row.querySelector(".channel-bayar").value)
                    : null,
                nominal,
                no_referensi: document.getElementById("noReferensi")?.value || null
            });
        });

        if (metode_bayar.length === 0) {
            throw new Error("Metode pembayaran tidak valid");
        }

        /* =========================
           PAYLOAD
        ========================= */
        const payload = {
            kunjungan_id: window.currentKunjunganId,

            total_tindakan: getNumber("sumTindakan"),
            total_obat: getNumber("sumObat"),

            diskon_pelayanan: getInput("diskonTindakan"),
            klaim_bpjs: getInput("klaimBPJS"),
            klaim_asuransi: getInput("klaimAsuransi"),
            deposit: getInput("deposit"),

            total_dibayar: getNumber("totalBayar"),
            pembulatan: getInput("pembulatan"),
            keterangan: document.getElementById("noReferensi")?.value || null,

            tindakan_ids,
            obat_ids,
            metode_bayar
        };

        /* =========================
           SUBMIT KE BACKEND
        ========================= */
        const resp = await fetch(
            "/api/kasir/pembayaran_tagihan_pasien/save",
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            }
        );

        const res = await resp.json();
        hideLoading();

        if (!resp.ok || res.status !== "success") {
            throw new Error(res.message || "Gagal menyimpan pembayaran");
        }

        /* =========================
           SUCCESS
        ========================= */
        await Swal.fire({
            icon: "success",
            title: "Pembayaran Berhasil",
            html: `
                <div style="text-align:left;font-size:14px">
                    <b>No Pembayaran</b><br>
                    ${res.no_pembayaran}
                </div>
            `,
            confirmButtonText: "OK",
            allowOutsideClick: false
        });

        closeModal();
        loadData();

    } catch (err) {
        hideLoading();
        console.error("❌ ERROR PEMBAYARAN:", err);

        Swal.fire({
            icon: "error",
            title: "Gagal",
            text: err.message || "Terjadi kesalahan server"
        });
    }
}



function getNumber(id) {
    const el = document.getElementById(id);
    if (!el) return 0;
    let val = el.innerText || el.value || "0";
    return parseFloat(val.replace(/[^\d,-]/g, "").replace(",", ".")) || 0;
}

function getInput(id) {
    const el = document.getElementById(id);
    if (!el) return 0;
    let val = el.value || "0";
    return parseFloat(val.replace(/\./g, "").replace(",", ".")) || 0;
}

function showLoading() {
    const loader = document.getElementById("loadingOverlay");
    if (loader) loader.style.display = "flex";
}

function hideLoading() {
    const loader = document.getElementById("loadingOverlay");
    if (loader) loader.style.display = "none";
}



async function initCaraBayarTunaiDetail() {
    if (!window.CARA_BAYAR_TUNAI_ID) return;

    const res = await fetch(
        `/api/kasir/pembayaran_tagihan_pasien/cara-bayar-keluar/TUNAI/detail`
    );
    const list = await res.json();

    const tunaiDetail = list.find(i => i.channel_kode === "TUNAI");
    window.CARA_BAYAR_TUNAI_DETAIL_ID = tunaiDetail?.id ?? null;
}

async function initCaraBayarKeluar() {
    const res = await fetch("/api/kasir/pembayaran_tagihan_pasien/cara-bayar-keluar");
    const list = await res.json();

    // Simpan global (BUKAN hardcode)
    window.CARA_BAYAR_MAP = {};
    list.forEach(i => {
        window.CARA_BAYAR_MAP[i.kode] = i.id;
    });

    window.CARA_BAYAR_TUNAI_ID = window.CARA_BAYAR_MAP["TUNAI"];
}
function renderDetailPembayaran(data) {
    if (!data || data.length === 0) {
        Swal.fire("Info", "Belum ada detail pembayaran", "info");
        return;
    }

    let html = `<div class="detail-pembayaran">`;

    data.forEach(p => {
        html += `
            <div class="dp-card">
                <div class="dp-header">
                    <div>
                        <span class="label">No Pembayaran :</span>
                        <span class="value">${p.no_pembayaran}</span>
                    </div>
                    <div>
                        <span class="label">Tanggal :</span>
                        <span class="value">${p.tanggal}</span>
                    </div>
                    <div class="dp-header-action">
        
                    <button class="btn-icon" title="Cetak Kwitansi"
                    onclick="cetakKwitansi('${p.no_pembayaran}')">🖨️
                    </button>
                    
                    <button class="btn-icon" title="Cetak Rincian" 
                    onclick="printRincian('${p.no_pembayaran}')">📄
                    </button>
                    
                    <button class="btn-icon"title="Cetak Per Pembayaran" onclick="cetakPerPembayaran('${p.no_pembayaran}')">
                    🧾</button>
                    </div>
                </div>

                ${renderSection("Tindakan", p.tindakan, "tindakan")}
                ${renderObatSection(p.obat)}
                ${renderMetode(p.metode)}
                ${renderSummary(p)}
            </div>
        `;
    });

    html += `</div>`;

    Swal.fire({
        title: "Detail Pembayaran",
        html,
        width: 900,
        confirmButtonText: "Tutup"
    });
}


function renderSummary(p) {
    const totalTagihan =
        (p.total_tindakan || 0) + (p.total_obat || 0);

    let rows = '';

    // ✅ Total Tagihan (selalu tampil)
    rows += `
        <div class="dp-summary-row">
            <span>Total Tagihan</span>
            <span>${formatRupiah(totalTagihan)}</span>
        </div>
    `;

    // ✅ Diskon (hanya jika > 0)
    if ((p.diskon || 0) > 0) {
        rows += `
            <div class="dp-summary-row">
                <span>Diskon</span>
                <span class="nominal minus">
                    ${formatRupiah(p.diskon)}
                </span>
            </div>
        `;
    }

    // ✅ Pembulatan (hanya jika ≠ 0)
    if ((p.pembulatan || 0) !== 0) {
        rows += `
            <div class="dp-summary-row">
                <span>Pembulatan</span>
                <span>${formatRupiah(p.pembulatan)}</span>
            </div>
        `;
    }

    // ✅ Jumlah Pembayaran (selalu tampil)
    rows += `
        <div class="dp-summary-row total">
            <span><b>Jumlah Pembayaran</b></span>
            <span><b>${formatRupiah(p.total_dibayar || 0)}</b></span>
        </div>
    `;

    return `<div class="dp-summary">${rows}</div>`;
}

function renderSection(title, rows, type) {
    if (!rows || rows.length === 0) return "";

    const total = rows.reduce(
        (sum, r) => sum + Number(r.subtotal || 0),
        0
    );

    return `
        <div class="dp-section dp-${type}">
            <div class="dp-section-title">${title}</div>

            <table class="dp-table">
                <thead>
                    <tr>
                        <th>Nama</th>
                        <th class="text-center">Qty</th>
                        <th class="text-end">Harga</th>
                        <th class="text-end">Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(r => `
                        <tr>
                            <td>${r.nama}</td>
                            <td class="text-center">${r.jumlah ?? r.qty ?? 1}</td>
                            <td class="text-end">${formatRupiah(r.harga)}</td>
                            <td class="text-end">${formatRupiah(r.subtotal)}</td>
                        </tr>
                    `).join("")}
                </tbody>

                <!-- TOTAL PER SECTION -->
                <tfoot>
                    <tr class="dp-total-row">
                        <td colspan="3" class="text-end fw-bold">
                            Total ${title}
                        </td>
                        <td class="text-end fw-bold">
                            ${formatRupiah(total)}
                        </td>
                    </tr>
                </tfoot>
            </table>
        </div>
    `;
}



function renderMetode(rows) {
    if (!rows || rows.length === 0) return "";

    return `
        <div class="dp-section dp-metode">
            <div class="dp-section-title">Metode Pembayaran</div>
            <table class="dp-table">
                <thead>
                    <tr>
                        <th>Cara Bayar</th>
                        <th>Channel</th>
                        <th class="text-end">Nominal</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(r => `
                        <tr>
                            <td>${r.nama}</td>
                            <td>${r.channel || "-"}</td>
                            <td class="text-end">${formatRupiah(r.nominal)}</td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function renderObatSection(rows) {
    if (!rows || rows.length === 0) return "";

    const total = rows.reduce(
        (sum, r) => sum + Number(r.subtotal || 0),
        0
    );

    return `
        <div class="dp-section dp-obat">
            <div class="dp-section-title">Obat</div>

            <table class="dp-table">
                <thead>
                    <tr>
                        <th>Nama Obat</th>
                        <th class="text-center">Qty</th>
                        <th class="text-end">Harga Satuan</th>
                        <th class="text-end">Harga Jual</th>
                        <th class="text-end">Diskon</th>
                        <th class="text-end">PPN</th>
                        <th class="text-end">Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(r => `
                        <tr>
                            <td>${r.nama}</td>
                            <td class="text-center">${r.qty}</td>
                            <td class="text-end">${formatRupiah(r.harga_satuan)}</td>
                            <td class="text-end">${formatRupiah(r.harga)}</td>
                            <td class="text-end">${formatRupiah(r.diskon_rp)}</td>
                            <td class="text-end">${formatRupiah(r.ppn_rp)}</td>
                            <td class="text-end">${formatRupiah(r.subtotal)}</td>
                        </tr>
                    `).join("")}
                </tbody>

                <tfoot>
                    <tr class="dp-total-row">
                        <td colspan="6" class="text-end fw-bold">
                            Total Obat
                        </td>
                        <td class="text-end fw-bold">
                            ${formatRupiah(total)}
                        </td>
                    </tr>
                </tfoot>
            </table>
        </div>
    `;
}

function cetakKwitansi(noPembayaran) {
    if (!noPembayaran) return;

    const url = `/kasir/print-kwitansi/${noPembayaran}`;
    window.open(url, "_blank");
}



function printRincian(noPembayaran) {
    if (!noPembayaran) return;

    const url = `/kasir/print-rincian/${noPembayaran}`;
    window.open(url, "_blank");
}

function warningResepPending(nomor, tanggal, ruangan) {
    Swal.fire({
        icon: "warning",
        title: "Resep Belum Selesai",
        html: `
            <div style="text-align:left">
                <b>Nomor E-Resep:</b> ${nomor ?? "-"}<br>
                <b>Tanggal:</b> ${tanggal ?? "-"}<br>
                <b>Ruangan:</b> ${ruangan ?? "-"}<br><br>
                <span style="color:#d9534f">
                    ⚠️ Resep belum verifikasi, Hubungi Bagian Farmasi Untuk Melakukan Verfikasi Resep.<br>
                    Pembayaran belum dapat dilakukan.
                </span>
            </div>
        `,
        confirmButtonText: "OK",
        didOpen: () => {
            const swal = document.querySelector('.swal2-container');
            if (swal) swal.style.zIndex = '99999';
        }
    });
}

