import os
import re
import werkzeug.security as security
from flask import Flask, render_template, request, jsonify, session

from config import Config
from database.db import (
    init_db, create_user, get_user_by_email, get_user_by_id, save_prediction
)
from ml.model import clickbait_model_pipeline
from ml.preprocessor import extract_linguistic_features

app = Flask(__name__)
app.config.from_object(Config)

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Initialize Database on app startup
with app.app_context():
    init_db()


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        "success": True,
        "status": "running",
        "phase": "Phase 1 - Core Auth & Headline Detection Prototype",
        "model_loaded": clickbait_model_pipeline.model is not None
    })


# ---------------------------------------------------------
# PHASE 1: AUTHENTICATION ENDPOINTS
# ---------------------------------------------------------
@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    name = data.get('name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    confirm_password = data.get('confirm_password', '')

    if not name or not email or not password:
        return jsonify({"success": False, "message": "Please fill in all required fields."}), 400

    if not re.match(r'^[A-Za-z\s]+$', name):
        return jsonify({"success": False, "message": "Name can only contain alphabetic letters and spaces."}), 400

    if not re.match(r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$', email):
        return jsonify({"success": False, "message": "Please enter a valid email address (e.g. user@example.com)."}), 400

    if password != confirm_password:
        return jsonify({"success": False, "message": "Passwords do not match."}), 400

    if len(password) < 6:
        return jsonify({"success": False, "message": "Password must be at least 6 characters long."}), 400

    if not re.search(r'[A-Za-z]', password) or not re.search(r'[0-9!@#$%^&*]', password):
        return jsonify({"success": False, "message": "Password must contain both letters and numbers/symbols."}), 400

    password_hash = security.generate_password_hash(password)
    user_id = create_user(name, email, password_hash)

    if not user_id:
        return jsonify({"success": False, "message": "Email already registered."}), 400

    session['user_id'] = user_id
    session['user_name'] = name
    session['user_email'] = email

    return jsonify({
        "success": True,
        "message": "Registration successful!",
        "user": {"id": user_id, "name": name, "email": email}
    })


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({"success": False, "message": "Please fill all fields."}), 400

    user = get_user_by_email(email)
    if not user or not security.check_password_hash(user['password_hash'], password):
        return jsonify({"success": False, "message": "Invalid email or password."}), 401

    session['user_id'] = user['id']
    session['user_name'] = user['name']
    session['user_email'] = user['email']

    return jsonify({
        "success": True,
        "message": "Login successful!",
        "user": {
            "id": user['id'],
            "name": user['name'],
            "email": user['email']
        }
    })


@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({"success": True, "message": "Logged out successfully."})


@app.route('/api/auth/me', methods=['GET'])
def get_current_user():
    if 'user_id' in session:
        user = get_user_by_id(session['user_id'])
        if user:
            return jsonify({
                "authenticated": True,
                "user": {
                    "id": user['id'],
                    "name": user['name'],
                    "email": user['email']
                }
            })
    return jsonify({"authenticated": False})


# ---------------------------------------------------------
# PHASE 1: CORE HEADLINE CLICKBAIT DETECTION
# ---------------------------------------------------------
@app.route('/api/predict', methods=['POST'])
def predict():
    data = request.get_json() or {}
    headline = data.get('headline', '').strip()

    if not headline:
        return jsonify({"success": False, "message": "Text field cannot be empty. Please enter headline text."}), 400

    if len(headline) < 3 or headline.replace('@', '').replace('#', '').strip() == '':
        return jsonify({"success": False, "message": "Please enter valid headline or news text."}), 400

    try:
        res = clickbait_model_pipeline.predict(headline, top_n=10)
        res['prob_clickbait'] = round(res['prob_clickbait'] * 100, 2)
        res['prob_non_clickbait'] = round(res['prob_non_clickbait'] * 100, 2)

        linguistic_info = extract_linguistic_features(headline)
        res['linguistic_features'] = linguistic_info

        reasons = []
        is_cb = res['prediction'] == 'Clickbait'
        sensational = linguistic_info.get('sensational_words', [])
        hyperbolic = linguistic_info.get('hyperbolic_expressions', [])
        has_excl = linguistic_info.get('has_exclamation', False)
        has_q = linguistic_info.get('has_question', False)

        if is_cb:
            if res['confidence'] > 75.0:
                reasons.append(f"Headline contains strong sensational phrasing ({round(res['confidence'], 1)}% clickbait confidence).")
            if sensational:
                reasons.append(f"Sensational trigger terms detected: {', '.join(sensational[:4])}.")
            if hyperbolic:
                reasons.append(f"Hyperbolic curiosity gaps identified: {', '.join(hyperbolic[:3])}.")
            if has_excl:
                reasons.append("Exclamatory punctuation used to provoke emotional curiosity.")
        else:
            if res['confidence'] > 75.0:
                reasons.append(f"Headline uses objective, factual news syntax ({round(res['confidence'], 1)}% factual rating).")
            if not sensational and not hyperbolic:
                reasons.append("Zero sensational trigger words or hyperbolic curiosity traps found.")
            if has_q:
                reasons.append("Interrogative structure formatted as standard informational inquiry.")

        res['reasons'] = reasons

        user_id = session.get('user_id')
        rec_id = save_prediction(
            user_id=user_id,
            headline=res['headline'],
            prediction=res['prediction'],
            confidence=res['confidence'],
            top_words=res['top_words'],
            source_type='text',
            source_url=None
        )
        res['record_id'] = rec_id

        return jsonify({"success": True, "result": res})
    except Exception as e:
        return jsonify({"success": False, "message": f"Prediction model error: {str(e)}"}), 500


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
