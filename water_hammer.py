import numpy as np

MATERIAL_PROPERTIES = {
    'steel': {
        'name': '钢管/铁管',
        'E': 200e9,
        'thickness_ratio': 0.02,
        'typical_wave_speed': 1300,
        'friction_range': (0.015, 0.035),
        'description': '钢铁材质，弹性模量大，波速快，水锤效应明显'
    },
    'copper': {
        'name': '铜管',
        'E': 110e9,
        'thickness_ratio': 0.015,
        'typical_wave_speed': 1350,
        'friction_range': (0.012, 0.025),
        'description': '铜材质，弹性模量较高，波速较快，表面光滑摩擦小'
    },
    'pvc': {
        'name': '塑料管(PVC)',
        'E': 3e9,
        'thickness_ratio': 0.03,
        'typical_wave_speed': 400,
        'friction_range': (0.008, 0.015),
        'description': 'PVC塑料，弹性模量小，波速慢，水锤效应相对温和'
    },
    'hdpe': {
        'name': '聚乙烯管(HDPE)',
        'E': 1e9,
        'thickness_ratio': 0.04,
        'typical_wave_speed': 300,
        'friction_range': (0.007, 0.012),
        'description': '高密度聚乙烯，弹性模量很小，波速最慢，水锤效应最温和'
    }
}

K_WATER = 2.2e9
RHO_WATER = 1000.0


def calculate_wave_speed(material, D):
    if material not in MATERIAL_PROPERTIES:
        return 1200.0

    props = MATERIAL_PROPERTIES[material]
    E = props['E']
    e = D * props['thickness_ratio']

    if E <= 0 or e <= 0 or D <= 0:
        return props['typical_wave_speed']

    numerator = K_WATER / RHO_WATER
    denominator = 1.0 + (K_WATER * D) / (E * e)

    if denominator <= 0:
        return props['typical_wave_speed']

    a = np.sqrt(numerator / denominator)
    return float(a)


def get_material_info():
    return {
        key: {
            'name': val['name'],
            'typical_wave_speed': val['typical_wave_speed'],
            'friction_range': val['friction_range'],
            'description': val['description']
        }
        for key, val in MATERIAL_PROPERTIES.items()
    }


class WaterHammerSimulator:
    def __init__(self, L=100.0, v0=2.0, Tc=0.5, D=0.5, f=0.02, a=1200.0, H0=50.0, N=100, T_total=5.0):
        self.L = L
        self.v0 = v0
        self.Tc = max(Tc, 1e-6)
        self.D = D
        self.f = f
        self.a = a
        self.H0 = H0
        self.N = N
        self.g = 9.81

        self.dx = L / N
        self.dt = self.dx / a
        self.Nt = int(np.ceil(T_total / self.dt)) + 1

        self.H = np.zeros(N + 1)
        self.v = np.zeros(N + 1)
        self.H_prev = np.zeros(N + 1)
        self.v_prev = np.zeros(N + 1)

        self.H_history = []
        self.v_history = []
        self.time_history = []

    def initialize(self):
        H_steady = self.H0
        v_steady = self.v0

        self.H[:] = H_steady
        self.v[:] = v_steady

        self.H_history.append(self.H.copy())
        self.v_history.append(self.v.copy())
        self.time_history.append(0.0)

    def valve_closure(self, t):
        if t >= self.Tc or self.Tc < 1e-10:
            return 0.0
        tau = 1.0 - t / self.Tc
        return tau * tau

    def compute_internal_points(self):
        g = self.g
        a = self.a
        f = self.f
        D = self.D
        dt = self.dt

        for i in range(1, self.N):
            vL = self.v_prev[i - 1]
            HL = self.H_prev[i - 1]
            vR = self.v_prev[i + 1]
            HR = self.H_prev[i + 1]

            B = a / g
            C_plus = vL + HL / B + g * dt * (-f * vL * abs(vL) / (2 * D))
            C_minus = vR - HR / B + g * dt * (-f * vR * abs(vR) / (2 * D))

            self.v[i] = 0.5 * (C_plus + C_minus)
            self.H[i] = 0.5 * (C_plus - C_minus) * B

    def compute_upstream_boundary(self):
        g = self.g
        a = self.a
        f = self.f
        D = self.D
        dt = self.dt

        HR = self.H_prev[1]
        vR = self.v_prev[1]

        B = a / g
        C_minus = vR - HR / B + g * dt * (-f * vR * abs(vR) / (2 * D))

        self.H[0] = self.H0
        self.v[0] = C_minus + self.H[0] / B

    def compute_downstream_boundary(self, t):
        g = self.g
        a = self.a
        f = self.f
        D = self.D
        dt = self.dt

        HL = self.H_prev[self.N - 1]
        vL = self.v_prev[self.N - 1]

        B = a / g
        C_plus = vL + HL / B + g * dt * (-f * vL * abs(vL) / (2 * D))

        tau = self.valve_closure(t)
        Q0 = self.v0 * np.pi * (self.D / 2) ** 2
        CdA0 = Q0 / np.sqrt(2 * g * self.H0)

        if tau <= 1e-10:
            self.v[self.N] = 0.0
            self.H[self.N] = C_plus * B
        else:
            A_valve = CdA0 * tau
            C_valve = (A_valve ** 2) / (2 * g * (np.pi * (self.D / 2) ** 2) ** 2)

            Cv = C_valve
            self.H[self.N] = ((C_plus * B) + np.sqrt((C_plus * B) ** 2 + 4 * Cv * B * C_plus ** 2)) / 2
            if self.H[self.N] < 0:
                self.H[self.N] = 0.0
            self.v[self.N] = C_plus - self.H[self.N] / B

    def step(self, t):
        self.H_prev[:] = self.H
        self.v_prev[:] = self.v

        self.compute_internal_points()
        self.compute_upstream_boundary()
        self.compute_downstream_boundary(t)

        self.H_history.append(self.H.copy())
        self.v_history.append(self.v.copy())
        self.time_history.append(t)

    def run(self):
        self.initialize()
        for n in range(1, self.Nt):
            t = n * self.dt
            self.step(t)
        return {
            'x': np.linspace(0, self.L, self.N + 1).tolist(),
            'time': self.time_history,
            'pressure': [h.tolist() for h in self.H_history],
            'velocity': [v.tolist() for v in self.v_history],
            'dt': self.dt,
            'dx': self.dx,
            'Nt': self.Nt,
            'Nx': self.N + 1
        }


def run_simulation(L=100.0, v0=2.0, Tc=0.5, D=0.5, f=0.02, a=None, H0=50.0, N=100, T_total=5.0, material='steel'):
    if a is None:
        a = calculate_wave_speed(material, D)
    sim = WaterHammerSimulator(L=L, v0=v0, Tc=Tc, D=D, f=f, a=a, H0=H0, N=N, T_total=T_total)
    result = sim.run()
    result['material'] = material
    result['material_name'] = MATERIAL_PROPERTIES.get(material, {}).get('name', '自定义')
    result['calculated_wave_speed'] = a
    return result
