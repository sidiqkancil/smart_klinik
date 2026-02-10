document.addEventListener("DOMContentLoaded", () => {

    const tableBody = document.getElementById("kunjunganTableBody");
    const filterStart = document.getElementById("filterStart");
    const filterEnd = document.getElementById("filterEnd");
    const filterSearch = document.getElementById("filterSearch");

    const filterInstalasi = document.getElementById("filterInstalasi");
    const filterRuangan = document.getElementById("filterRuangan");
    const filterDokter = document.getElementById("filterDokter");
    const filterPenjamin = document.getElementById("filterPenjamin");

    const permissions = window.KUNJUNGAN_PERMISSIONS;
    const today = new Date().toISOString().slice(0, 10);
    filterStart.value = today;
    filterEnd.value = today;

    function updateSelect(el, data, label) {
        el.innerHTML = `<option value="">${label}</option>`;
        data.forEach(i => {
            el.innerHTML += `<option value="${i.id}">${i.nama}</option>`;
        });
    }

    // LOAD FILTERS
    function loadFilters() {
        fetch("/api/pendaftaran/kunjungan_pasien/filters")
            .then(r => r.json())
            .then(res => {
                updateSelect(filterInstalasi, res.instalasi, "Semua Instalasi");
                updateSelect(filterRuangan, res.ruangan, "Semua Ruangan");
                updateSelect(filterDokter, res.dokter, "Semua Dokter");
                updateSelect(filterPenjamin, res.penjamin, "Semua Penjamin");
            })
            .catch(err => console.error("Error Load Filters:", err));
    }

    // LOAD DATA
    function loadData() {
        tableBody.innerHTML = `<tr><td colspan="9" style="text-align:center">Loading...</td></tr>`;

        const params = new URLSearchParams({
            start_date: filterStart.value,
            end_date: filterEnd.value,
            search: filterSearch.value.trim(),
            instalasi: filterInstalasi.value,
            ruangan: filterRuangan.value,
            dokter: filterDokter.value,
            penjamin: filterPenjamin.value
        });

        fetch(`/api/pendaftaran/kunjungan_pasien/list?${params}`)
            .then(res => res.json())
            .then(data => renderTable(data))
            .catch(err => {
                console.error("ERR:", err);
                tableBody.innerHTML =
                    `<tr><td colspan="9" style="text-align:center;color:red;">Error load data</td></tr>`;
            });
    }

    function renderTable(data) {
        tableBody.innerHTML = "";

        if (!data.length) {
            tableBody.innerHTML =
                `<tr><td colspan="9" style="text-align:center;">Tidak ada data</td></tr>`;
            return;
        }

        let no = 1;
        data.forEach(item => {
            const statusBadge = item.status_kunjungan === "DIBATALKAN"
                ? `<span class="badge-status badge-cancel">Dibatalkan</span>`
                : `<span class="badge-status badge-new">${item.status_kunjungan}</span>`;

            let actions = `
                ${permissions.can_delete ? `
                <button class="btn-action" onclick="hapusKunjungan(${item.kunjungan_id})" title="Batalkan">❌</button>
                ` : ""}
                
                <button class="btn-action" title="Cetak Bukti Kunjungan"
                    onclick="printKunjungan(${item.kunjungan_id}, ${item.pasien_id})">🧾</button>
                <button class="btn-action" title="Cetak Kartu Pasien"
                    onclick="printPasien(${item.pasien_id})">🆔</button>
            `;

            const tr = document.createElement("tr");
            tr.innerHTML = `
    <td>${no++}</td>
    <td>${item.nomor_kunjungan || '-'}</td>
    <td>${item.no_rm}</td>
    <td>${item.nama_pasien}</td>
    <td>${item.ruangan}</td>
    <td>${item.dokter}</td>
    <td>${item.penjamin}</td>
    <td>${item.tanggal_kunjungan}</td>
    <td>${item.status_pengunjung}</td>
    <td>${item.status_antrian}</td>
    <td class="actions-cell">${actions}</td>
`;

            tableBody.appendChild(tr);
        });
    }

    // DELETE
    window.hapusKunjungan = (id) => {
        Swal.fire({
            icon: 'warning',
            title: 'Batalkan kunjungan?',
            showCancelButton: true,
            confirmButtonText: 'Ya!',
        }).then(result => {
            if (!result.isConfirmed) return;

            fetch(`/api/pendaftaran/kunjungan_pasien/batal`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ kunjungan_id: id })
            })
                .then(r => r.json())
                .then(res => {
                    Swal.fire("Sukses", "", "success");
                    loadData();
                });
        });
    };

    window.printKunjungan = (kid, pid) =>
        window.open(`/api/pendaftaran/pasien/print/kartu_kunjungan?pasien_id=${pid}&kunjungan_id=${kid}`, "_blank");

    window.printPasien = (pid) =>
        window.open(`/api/pendaftaran/pasien/print/kartu_pasien?pasien_id=${pid}`, "_blank");

    // EVENT LISTENERS
    [filterStart, filterEnd, filterSearch, filterInstalasi, filterRuangan, filterDokter, filterPenjamin]
        .forEach(el => {
            el.addEventListener("change", loadData);
            el.addEventListener("keyup", loadData);
        });

    loadFilters();
    loadData();
});

function exportExcel() {
    const params = new URLSearchParams({
        start_date: filterStart.value,
        end_date: filterEnd.value,
        search: filterSearch.value.trim(),
        instalasi: filterInstalasi.value,
        ruangan: filterRuangan.value,
        dokter: filterDokter.value,
        penjamin: filterPenjamin.value
    });

    window.open(`/api/pendaftaran/kunjungan_pasien/export_excel?${params}`, "_blank");
}

document.getElementById("btnExportExcel")
    .addEventListener("click", exportExcel);

