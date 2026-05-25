let pressureChart = null;
let velocityChart = null;
let simulationData = null;
let animationId = null;
let currentFrame = 0;
let isPlaying = false;
let playbackSpeed = 1;
let H0 = 50;

document.addEventListener('DOMContentLoaded', () => {
    initCharts();
    setupEventListeners();
});

function initCharts() {
    const pressureCtx = document.getElementById('pressureChart').getContext('2d');
    const velocityCtx = document.getElementById('velocityChart').getContext('2d');

    const commonOptions = {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: {
            mode: 'index',
            intersect: false,
        },
        plugins: {
            legend: {
                display: true,
                position: 'top',
            },
            tooltip: {
                enabled: true,
            },
        },
        scales: {
            x: {
                type: 'linear',
                title: {
                    display: true,
                    text: '管道位置 (m)',
                },
                min: 0,
                max: 100,
            },
            y: {
                title: {
                    display: true,
                },
            },
        },
    };

    pressureChart = new Chart(pressureCtx, {
        type: 'line',
        data: {
            datasets: [{
                label: '压力水头 (m)',
                data: [],
                borderColor: '#e74c3c',
                backgroundColor: 'rgba(231, 76, 60, 0.1)',
                borderWidth: 2,
                fill: true,
                pointRadius: 0,
                tension: 0.1,
            }],
        },
        options: {
            ...commonOptions,
            scales: {
                ...commonOptions.scales,
                y: {
                    ...commonOptions.scales.y,
                    title: {
                        display: true,
                        text: '压力水头 (m)',
                    },
                },
            },
        },
    });

    velocityChart = new Chart(velocityCtx, {
        type: 'line',
        data: {
            datasets: [{
                label: '流速 (m/s)',
                data: [],
                borderColor: '#3498db',
                backgroundColor: 'rgba(52, 152, 219, 0.1)',
                borderWidth: 2,
                fill: true,
                pointRadius: 0,
                tension: 0.1,
            }],
        },
        options: {
            ...commonOptions,
            scales: {
                ...commonOptions.scales,
                y: {
                    ...commonOptions.scales.y,
                    title: {
                        display: true,
                        text: '流速 (m/s)',
                    },
                },
            },
        },
    });
}

function setupEventListeners() {
    document.getElementById('startBtn').addEventListener('click', startSimulation);
    document.getElementById('pauseBtn').addEventListener('click', togglePause);
    document.getElementById('resetBtn').addEventListener('click', resetSimulation);
    document.getElementById('timeline').addEventListener('input', handleTimelineChange);
    document.getElementById('speedControl').addEventListener('change', (e) => {
        playbackSpeed = parseFloat(e.target.value);
    });
    document.getElementById('material').addEventListener('change', handleMaterialChange);
    document.getElementById('D').addEventListener('change', handleDiameterChange);
}

async function startSimulation() {
    const params = getParameters();

    document.getElementById('startBtn').disabled = true;
    showLoading(true);

    try {
        const response = await fetch('/api/simulate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(params),
        });

        const result = await response.json();

        if (result.success) {
            simulationData = result.data;
            H0 = params.H0;
            currentFrame = 0;
            isPlaying = true;

            updateCharts(0);
            updateInfo(0);

            document.getElementById('timeline').max = simulationData.Nt - 1;
            document.getElementById('timeline').value = 0;

            document.getElementById('pauseBtn').disabled = false;
            startAnimation();
        } else {
            alert('模拟失败: ' + result.error);
        }
    } catch (error) {
        alert('请求失败: ' + error.message);
    } finally {
        showLoading(false);
        document.getElementById('startBtn').disabled = false;
    }
}

function getParameters() {
    const material = document.getElementById('material').value;
    const params = {
        L: parseFloat(document.getElementById('L').value),
        v0: parseFloat(document.getElementById('v0').value),
        Tc: parseFloat(document.getElementById('Tc').value),
        D: parseFloat(document.getElementById('D').value),
        f: parseFloat(document.getElementById('f').value),
        H0: parseFloat(document.getElementById('H0').value),
        N: parseInt(document.getElementById('N').value),
        T_total: parseFloat(document.getElementById('T_total').value),
        material: material,
    };

    if (material === 'custom') {
        params.a = parseFloat(document.getElementById('a').value);
    }

    return params;
}

async function handleMaterialChange() {
    const material = document.getElementById('material').value;
    const D = parseFloat(document.getElementById('D').value);

    if (material === 'custom') {
        document.getElementById('a').disabled = false;
        return;
    }

    document.getElementById('a').disabled = true;

    try {
        const response = await fetch('/api/calculate_wave_speed', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ material, D }),
        });

        const result = await response.json();
        if (result.success) {
            document.getElementById('a').value = result.wave_speed.toFixed(1);
            updateMaterialInfo(material, result.wave_speed);
        }
    } catch (error) {
        console.error('Failed to calculate wave speed:', error);
    }
}

async function handleDiameterChange() {
    const material = document.getElementById('material').value;
    const D = parseFloat(document.getElementById('D').value);

    if (material === 'custom') {
        return;
    }

    try {
        const response = await fetch('/api/calculate_wave_speed', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ material, D }),
        });

        const result = await response.json();
        if (result.success) {
            document.getElementById('a').value = result.wave_speed.toFixed(1);
            updateMaterialInfo(material, result.wave_speed);
        }
    } catch (error) {
        console.error('Failed to calculate wave speed:', error);
    }
}

function updateMaterialInfo(material, waveSpeed) {
    const materialNames = {
        'steel': '钢管/铁管',
        'copper': '铜管',
        'pvc': '塑料管(PVC)',
        'hdpe': '聚乙烯管(HDPE)',
        'custom': '自定义'
    };

    document.getElementById('materialInfo').textContent = materialNames[material] || material;
    document.getElementById('waveSpeedInfo').textContent = waveSpeed.toFixed(1) + ' m/s';
}

async function loadMaterialInfo() {
    try {
        const response = await fetch('/api/materials');
        const result = await response.json();
        if (result.success) {
            console.log('Available materials:', result.materials);
        }
    } catch (error) {
        console.error('Failed to load materials:', error);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initCharts();
    setupEventListeners();
    loadMaterialInfo();
    handleMaterialChange();
});

function updateCharts(frameIndex) {
    if (!simulationData) return;

    const x = simulationData.x;
    const pressure = simulationData.pressure[frameIndex];
    const velocity = simulationData.velocity[frameIndex];

    pressureChart.data.labels = x;
    pressureChart.data.datasets[0].data = pressure;

    velocityChart.data.labels = x;
    velocityChart.data.datasets[0].data = velocity;

    const xMax = simulationData.x[simulationData.x.length - 1];
    pressureChart.options.scales.x.max = xMax;
    velocityChart.options.scales.x.max = xMax;

    pressureChart.update('none');
    velocityChart.update('none');
}

function updateInfo(frameIndex) {
    if (!simulationData) return;

    const time = simulationData.time[frameIndex];
    const pressure = simulationData.pressure[frameIndex];
    const maxPressure = Math.max(...pressure);
    const pressureIncrease = ((maxPressure - H0) / H0 * 100).toFixed(2);

    const Tc = getParameters().Tc;
    const valveOpening = time >= Tc ? 0 : Math.pow(1 - time / Tc, 2) * 100;

    if (simulationData.material_name) {
        document.getElementById('materialInfo').textContent = simulationData.material_name;
    }
    if (simulationData.calculated_wave_speed) {
        document.getElementById('waveSpeedInfo').textContent = simulationData.calculated_wave_speed.toFixed(1) + ' m/s';
    }

    document.getElementById('currentTime').textContent = time.toFixed(3) + ' s';
    document.getElementById('maxPressure').textContent = maxPressure.toFixed(2) + ' m';
    document.getElementById('pressureIncrease').textContent = pressureIncrease + '%';
    document.getElementById('valveOpening').textContent = valveOpening.toFixed(1) + '%';
    document.getElementById('timelineLabel').textContent = time.toFixed(3) + ' s';
}

function startAnimation() {
    if (animationId) {
        cancelAnimationFrame(animationId);
    }

    let lastTime = performance.now();
    let accumulatedTime = 0;

    function animate(currentTime) {
        if (!isPlaying) return;

        const deltaTime = currentTime - lastTime;
        lastTime = currentTime;

        accumulatedTime += deltaTime * playbackSpeed;

        const frameInterval = (simulationData.dt * 1000) / playbackSpeed;
        const framesToAdvance = Math.floor(accumulatedTime / frameInterval);

        if (framesToAdvance > 0) {
            currentFrame = Math.min(currentFrame + framesToAdvance, simulationData.Nt - 1);
            accumulatedTime = 0;

            updateCharts(currentFrame);
            updateInfo(currentFrame);
            document.getElementById('timeline').value = currentFrame;

            if (currentFrame >= simulationData.Nt - 1) {
                isPlaying = false;
                return;
            }
        }

        animationId = requestAnimationFrame(animate);
    }

    animationId = requestAnimationFrame(animate);
}

function togglePause() {
    if (!simulationData) return;

    isPlaying = !isPlaying;
    const pauseBtn = document.getElementById('pauseBtn');
    pauseBtn.textContent = isPlaying ? '暂停' : '继续';

    if (isPlaying) {
        startAnimation();
    } else if (animationId) {
        cancelAnimationFrame(animationId);
    }
}

function resetSimulation() {
    isPlaying = false;
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }

    currentFrame = 0;
    simulationData = null;

    pressureChart.data.labels = [];
    pressureChart.data.datasets[0].data = [];
    pressureChart.update();

    velocityChart.data.labels = [];
    velocityChart.data.datasets[0].data = [];
    velocityChart.update();

    document.getElementById('materialInfo').textContent = '钢管/铁管';
    document.getElementById('waveSpeedInfo').textContent = '1200 m/s';
    document.getElementById('currentTime').textContent = '0.000 s';
    document.getElementById('maxPressure').textContent = '0.00 m';
    document.getElementById('pressureIncrease').textContent = '0.00%';
    document.getElementById('valveOpening').textContent = '100%';
    document.getElementById('timelineLabel').textContent = '0.000 s';
    document.getElementById('timeline').value = 0;
    document.getElementById('pauseBtn').disabled = true;
    document.getElementById('pauseBtn').textContent = '暂停';
}

function handleTimelineChange(e) {
    if (!simulationData) return;

    isPlaying = false;
    if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }

    const frameIndex = parseInt(e.target.value);
    currentFrame = frameIndex;

    updateCharts(frameIndex);
    updateInfo(frameIndex);

    document.getElementById('pauseBtn').textContent = '继续';
}

function showLoading(show) {
    let loading = document.querySelector('.loading');
    if (!loading) {
        loading = document.createElement('div');
        loading.className = 'loading';
        loading.innerHTML = '<div class="spinner"></div><p>正在计算...</p>';
        document.querySelector('.control-panel').appendChild(loading);
    }

    if (show) {
        loading.classList.add('active');
    } else {
        loading.classList.remove('active');
    }
}
