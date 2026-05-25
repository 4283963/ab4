from flask import Flask, request, jsonify, send_from_directory
import os
from water_hammer import run_simulation, get_material_info, calculate_wave_speed, MATERIAL_PROPERTIES

app = Flask(__name__, static_folder='static')


@app.route('/')
def index():
    return send_from_directory('static', 'index.html')


@app.route('/api/materials', methods=['GET'])
def get_materials():
    return jsonify({'success': True, 'materials': get_material_info()})


@app.route('/api/calculate_wave_speed', methods=['POST'])
def api_calculate_wave_speed():
    data = request.get_json()
    material = data.get('material', 'steel')
    D = float(data.get('D', 0.5))
    a = calculate_wave_speed(material, D)
    return jsonify({'success': True, 'wave_speed': a})


@app.route('/api/simulate', methods=['POST'])
def simulate():
    data = request.get_json()

    L = float(data.get('L', 100.0))
    v0 = float(data.get('v0', 2.0))
    Tc = float(data.get('Tc', 0.5))
    D = float(data.get('D', 0.5))
    f = float(data.get('f', 0.02))
    a = data.get('a', None)
    H0 = float(data.get('H0', 50.0))
    N = int(data.get('N', 100))
    T_total = float(data.get('T_total', 5.0))
    material = data.get('material', 'steel')

    L = max(1.0, min(L, 5000.0))
    v0 = max(0.1, min(v0, 10.0))
    Tc = max(0.01, min(Tc, 10.0))
    D = max(0.05, min(D, 2.0))
    f = max(0.001, min(f, 0.1))
    H0 = max(1.0, min(H0, 500.0))
    N = max(20, min(N, 500))
    T_total = max(0.5, min(T_total, 30.0))

    if material not in MATERIAL_PROPERTIES:
        material = 'steel'

    if a is not None:
        a = float(a)
        a = max(100.0, min(a, 3000.0))

    try:
        result = run_simulation(L=L, v0=v0, Tc=Tc, D=D, f=f, a=a, H0=H0, N=N, T_total=T_total, material=material)
        return jsonify({'success': True, 'data': result})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/validate', methods=['POST'])
def validate():
    data = request.get_json()
    errors = []

    L = float(data.get('L', 100.0))
    v0 = float(data.get('v0', 2.0))
    Tc = float(data.get('Tc', 0.5))

    if L <= 0:
        errors.append('管道长度必须大于0')
    if v0 <= 0:
        errors.append('流速必须大于0')
    if Tc <= 0:
        errors.append('阀门关闭时间必须大于0')

    return jsonify({'valid': len(errors) == 0, 'errors': errors})


if __name__ == '__main__':
    os.makedirs('static', exist_ok=True)
    app.run(debug=True, port=5000)
