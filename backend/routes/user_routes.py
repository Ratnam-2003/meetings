# routes/user_routes.py
from flask import Blueprint, request, jsonify, current_app
from datetime import datetime
from bson.objectid import ObjectId
from auth import hash_password, check_password, create_access_token, login_required
from models import user_to_json

user_bp = Blueprint("user_bp", __name__)

@user_bp.route("/register", methods=["POST"])
def register():
    db = current_app.config["mongo"].db
    data = request.json or {}
    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    if not name or not email or not password:
        return jsonify({"error": "name, email and password are required"}), 400
    if db.users.find_one({"email": email}):
        return jsonify({"error": "Email already registered"}), 400
    hashed = hash_password(password)
    user = {
        "name": name,
        "email": email,
        "password": hashed,
        "created_at": datetime.utcnow()
    }
    res = db.users.insert_one(user)
    user["_id"] = res.inserted_id
    return jsonify({"message": "Registered", "user": user_to_json(user)}), 201

@user_bp.route("/login", methods=["POST"])
def login():
    db = current_app.config["mongo"].db
    data = request.json or {}
    email = data.get("email")
    password = data.get("password")
    if not email or not password:
        return jsonify({"error": "email and password required"}), 400
    user = db.users.find_one({"email": email})
    if not user or not check_password(password, user.get("password")):
        return jsonify({"error": "Invalid credentials"}), 401
    token = create_access_token(user_id=user["_id"])
    return jsonify({"token": token, "user": user_to_json(user)}), 200

@user_bp.route("/profile", methods=["GET"])
@login_required
def profile():
    db = current_app.config["mongo"].db
    user = db.users.find_one({"_id": ObjectId(request.user_id)})
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"user": user_to_json(user)}), 200

@user_bp.route("/profile", methods=["PUT"])
@login_required
def update_profile():
    db = current_app.config["mongo"].db
    data = request.json or {}
    update = {}
    if "name" in data:
        update["name"] = data["name"]
    if "password" in data and data["password"]:
        update["password"] = hash_password(data["password"])
    if not update:
        return jsonify({"error": "No valid fields to update"}), 400
    db.users.update_one({"_id": ObjectId(request.user_id)}, {"$set": update})
    user = db.users.find_one({"_id": ObjectId(request.user_id)})
    return jsonify({"user": user_to_json(user)}), 200
