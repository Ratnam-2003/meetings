# backend/meeting.py
from flask import Blueprint, request, jsonify, current_app
from bson import ObjectId
import datetime
import random
import string

meeting_bp = Blueprint("meeting", __name__)
mongo = None

@meeting_bp.before_app_first_request
def _init():
    global mongo
    mongo = current_app.extensions['pymongo']

def gen_room_id(n=10):
    return ''.join(random.choice(string.ascii_letters + string.digits) for _ in range(n))

@meeting_bp.route("/", methods=["POST"])
def create_meeting():
    data = request.json
    title = data.get("title", "Untitled Meeting")
    host_id = data.get("host_id")
    if not host_id:
        return jsonify({"error":"host_id required"}), 400
    meeting = {
        "title": title,
        "host_id": host_id,
        "room_id": gen_room_id(12),
        "created_at": datetime.datetime.utcnow(),
        "active": True,
        "participants": []
    }
    res = mongo.db.meetings.insert_one(meeting)
    meeting["_id"] = str(res.inserted_id)
    return jsonify({"meeting": meeting}), 201

@meeting_bp.route("/", methods=["GET"])
def list_meetings():
    meetings = []
    for m in mongo.db.meetings.find({}):
        meetings.append({
            "id": str(m["_id"]),
            "title": m["title"],
            "room_id": m["room_id"],
            "active": m.get("active", True),
            "host_id": m.get("host_id"),
            "created_at": m.get("created_at")
        })
    return jsonify({"meetings": meetings})

@meeting_bp.route("/<room_id>/join", methods=["POST"])
def join_meeting(room_id):
    data = request.json
    user_id = data.get("user_id")
    if not user_id:
        return jsonify({"error":"user_id required"}), 400
    meeting = mongo.db.meetings.find_one({"room_id": room_id})
    if not meeting:
        return jsonify({"error":"meeting not found"}), 404
    # add participant (avoid duplicates)
    mongo.db.meetings.update_one({"room_id": room_id}, {"$addToSet": {"participants": user_id}})
    return jsonify({"message":"joined", "room_id": room_id})

@meeting_bp.route("/<room_id>/end", methods=["POST"])
def end_meeting(room_id):
    data = request.json
    user_id = data.get("user_id")
    meeting = mongo.db.meetings.find_one({"room_id": room_id})
    if not meeting:
        return jsonify({"error":"meeting not found"}), 404
    # Only host can end -> simple check
    if meeting.get("host_id") != user_id:
        return jsonify({"error":"only host can end meeting"}), 403
    mongo.db.meetings.update_one({"room_id": room_id}, {"$set": {"active": False, "ended_at": datetime.datetime.utcnow()}})
    return jsonify({"message":"meeting ended"})
