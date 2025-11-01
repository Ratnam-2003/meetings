# routes/meeting_routes.py
from flask import Blueprint, request, jsonify, current_app
from datetime import datetime
from bson.objectid import ObjectId
from auth import login_required
from models import meeting_to_json
import random
import string

meeting_bp = Blueprint("meeting_bp", __name__)

def generate_code(length=6):
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=length))

@meeting_bp.route("/", methods=["POST"])
@login_required
def create_meeting():
    db = current_app.config["mongo"].db
    data = request.json or {}
    title = data.get("title", "Untitled Meeting")
    code = generate_code()
    meeting = {
        "title": title,
        "host_id": ObjectId(request.user_id),
        "code": code,
        "participants": [ObjectId(request.user_id)],
        "started_at": datetime.utcnow(),
        "ended_at": None
    }
    res = db.meetings.insert_one(meeting)
    meeting["_id"] = res.inserted_id
    return jsonify({"meeting": meeting_to_json(meeting)}), 201

@meeting_bp.route("/<meeting_id>/join", methods=["POST"])
@login_required
def join_meeting(meeting_id):
    db = current_app.config["mongo"].db
    m = db.meetings.find_one({"_id": ObjectId(meeting_id)})
    if not m:
        return jsonify({"error": "Meeting not found"}), 404
    user_oid = ObjectId(request.user_id)
    if user_oid not in m.get("participants", []):
        db.meetings.update_one({"_id": ObjectId(meeting_id)}, {"$push": {"participants": user_oid}})
    m = db.meetings.find_one({"_id": ObjectId(meeting_id)})
    return jsonify({"meeting": meeting_to_json(m)}), 200

@meeting_bp.route("/<meeting_id>/end", methods=["POST"])
@login_required
def end_meeting(meeting_id):
    db = current_app.config["mongo"].db
    m = db.meetings.find_one({"_id": ObjectId(meeting_id)})
    if not m:
        return jsonify({"error": "Meeting not found"}), 404
    # Only host can end
    if str(m.get("host_id")) != request.user_id:
        return jsonify({"error": "Only host can end the meeting"}), 403
    db.meetings.update_one({"_id": ObjectId(meeting_id)}, {"$set": {"ended_at": datetime.utcnow()}})
    m = db.meetings.find_one({"_id": ObjectId(meeting_id)})
    return jsonify({"meeting": meeting_to_json(m)}), 200

@meeting_bp.route("/", methods=["GET"])
@login_required
def list_meetings():
    db = current_app.config["mongo"].db
    # simple list: all meetings where user is participant
    user_oid = ObjectId(request.user_id)
    docs = db.meetings.find({"participants": {"$in": [user_oid]}})
    meetings = [meeting_to_json(d) for d in docs]
    return jsonify({"meetings": meetings}), 200
