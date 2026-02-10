document.addEventListener("DOMContentLoaded", function () {

    /* =========================
       FETCH DASHBOARD UTAMA
       ========================= */
    fetch("/api/dashboard/pendaftaran")
        .then(res => {
            if (!res.ok) throw new Error("Gagal mengambil data dashboard");
            return res.json();
        })
        .then(data => {

            /* SUMMARY */
            document.getElementById("totalPendaftaran").innerText = data.summary.total;
            document.getElementById("pasienBaru").innerText = data.summary.baru;
            document.getElementById("pasienLama").innerText = data.summary.lama;

            /* LINE CHART - TREND */
            const trendCanvas = document.getElementById("chartTrend");
            if (trendCanvas) {
                new Chart(trendCanvas, {
                    type: "line",
                    data: {
                        labels: data.trend.map(d => d.tanggal),
                        datasets: [{
                            data: data.trend.map(d => d.total),
                            tension: 0.45,
                            fill: true,
                            borderWidth: 2,
                            backgroundColor: "rgba(13,110,253,0.08)",
                            pointRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        layout: {
                            padding: {
                                bottom: 10   // ⬅️ JARAK KE BAWAH (atur sesuai selera)
                                }
                            },
                        plugins: { legend: { display: false } },
                        scales: {
                            y: { beginAtZero: true, ticks: { precision: 0 } }
                        }
                    }
                });
            }

            /* DONUT CHART */
            const donutCanvas = document.getElementById("chartKomposisi");
            if (donutCanvas) {
                new Chart(donutCanvas, {
                    type: "doughnut",
                    data: {
                        labels: ["Pasien Baru", "Pasien Lama"],
                        datasets: [{
                            data: [data.summary.baru, data.summary.lama],
                            backgroundColor: ["#0d6efd", "#6c757d"],
                            borderWidth: 0
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: "65%",
                        layout: {
                            padding: {
                                bottom: 10   // ⬅️ JARAK KE BAWAH (atur sesuai selera)
                                }
                            },
                        plugins: {
                            legend: {
                               display: false
                                },
                            title: {
                                display: true,
                                text: "Status Pasien",
                                align: "center",
                                padding: {
                                    bottom: 10
                                },
                                font: {
                                    size: 14,
                                    weight: "600"
                                },
                                color: "#0d3b66"
                            }
                        }
                    }
                    

                });
            }

        })
        .catch(err => console.error("Dashboard Error:", err));


    /* =========================
       FETCH CHART DAERAH
       ========================= */
    fetch("/api/dashboard/pendaftaran/daerah")
    .then(res => res.json())
    .then(data => {

        const daerahCanvas = document.getElementById("chartDaerah");
        if (!daerahCanvas) return;

        new Chart(daerahCanvas, {
            type: "doughnut",
            data: {
                labels: data.labels,
                datasets: [{
                    data: data.values,
                    backgroundColor: [
                        "#0d6efd",
                        "#20c997",
                        "#ffc107",
                        "#6f42c1",
                        "#fd7e14",
                        "#dc3545"
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "65%",
                layout: {
                    padding: {
                        bottom: 10   // ⬅️ JARAK KE BAWAH (atur sesuai selera)
                        }
                    },
                plugins: {
                    legend: {
                        display: false
                    },
                title: {
                    display: true,
                    text: "Kunjungan Per Kelurahan", // ⬅️ sesuai chart daerah
                    align: "center",
                    padding: {
                        bottom: 10
                    },
                    font: {
                        size: 14,
                        weight: "600"
                    },
                    color: "#0d3b66"
                }
            }
        }
    });
})
.catch(err => {
    console.error("Chart Daerah Error:", err);
});


    /* =========================
       FETCH CHART PENJAMIN
       ========================= */
    fetch("/api/dashboard/pendaftaran/penjamin")
    .then(res => res.json())
    .then(data => {

        const daerahCanvas = document.getElementById("chartPenjamin");
        if (!daerahCanvas) return;

        new Chart(daerahCanvas, {
            type: "doughnut",
            data: {
                labels: data.labels,
                datasets: [{
                    data: data.values,
                    backgroundColor: [
                        "#0d6efd",
                        "#20c997",
                        "#ffc107",
                        "#6f42c1",
                        "#fd7e14",
                        "#dc3545"
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: "65%",
                        layout: {
                            padding: {
                                bottom: 10   // ⬅️ JARAK KE BAWAH (atur sesuai selera)
                                }
                            },
                        plugins: {
                            legend: {
                               display: false
                                },
                            title: {
                                display: true,
                                text: "Kunjungan Pembayaran",
                                align: "center",
                                padding: {
                                    bottom: 10
                                },
                                font: {
                                    size: 14,
                                    weight: "600"
                                },
                                color: "#0d3b66"
                            }
                        }
                    }
        });

    })
    .catch(err => {
        console.error("Chart Penjamin Error:", err);
    });


});
