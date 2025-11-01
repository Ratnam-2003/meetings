# app.py
import os
from flask import Flask, jsonify, request
from flask_pymongo import PyMongo
from dotenv import load_dotenv
from flask_cors import CORS
from flask_socketio import SocketIO, join_room, leave_room, emit
import eventlet

eventlet.monkey_patch()

load_dotenv()
from routes.user_routes import user_bp
from routes.meeting_routes import meeting_bp

def create_app():
    app = Flask(__name__)
    app.config["MONGO_URI"] = os.getenv("MONGO_URI", "mongodb://localhost:27017/meet_app")
    app.config["SECRET_KEY"] = os.getenv("JWT_SECRET", "secret")
    app.config["mongo"] = PyMongo(app)
    CORS(app, resources={r"/*": {"origins": os.getenv("FRONTEND_URL", "http://localhost:5173")}})

    app.register_blueprint(user_bp, url_prefix="/api/users")
    app.register_blueprint(meeting_bp, url_prefix="/api/meetings")

    @app.route("/")
    def index():
        return jsonify({"message": "Meet App API running"})

    return app

app = create_app()
# create socketio with cors allowed for frontend url
socketio = SocketIO(app, cors_allowed_origins=os.getenv("FRONTEND_URL", "http://localhost:5173"))

# In-memory mapping: room_id -> set of socket ids / user info
ROOMS = {}  # { room_id: { sid: user_info, ... } }

@socketio.on("join-room")
def handle_join(data):
    """
    data: { room: meetingId, userId, name }
    """
    room = data.get("room")
    userId = data.get("userId")
    name = data.get("name", "Anonymous")
    sid = request.sid

    join_room(room)
    ROOMS.setdefault(room, {})[sid] = {"userId": userId, "name": name}

    # Notify existing peers: tell them a new user joined (so they create offer)
    # send to everyone in room except sender
    emit("user-joined", {"sid": sid, "userId": userId, "name": name}, room=room, include_self=False)

    # Optionally, send list of existing participants to the joining client
    others = []
    for osid, info in ROOMS[room].items():
        if osid == sid:
            continue
        others.append({"sid": osid, "userId": info["userId"], "name": info["name"]})
    emit("existing-participants", {"participants": others})

@socketio.on("signal")
def handle_signal(data):
    """
    data: { to: targetSid, from: mySid (optional), type: 'offer'|'answer'|'ice', payload: ... }
    """
    to = data.get("to")
    payload = data.get("payload")
    typ = data.get("type")
    from_sid = request.sid
    # forward to target
    emit("signal", {"from": from_sid, "type": typ, "payload": payload}, to=to)

@socketio.on("leave-room")
def handle_leave(data):
    room = data.get("room")
    sid = request.sid
    leave_room(room)
    if room in ROOMS and sid in ROOMS[room]:
        info = ROOMS[room].pop(sid)
        # notify others
        emit("user-left", {"sid": sid, "userId": info.get("userId")}, room=room)

@socketio.on("disconnect")
def handle_disconnect():
    sid = request.sid
    # find and remove from any room
    rooms_to_clean = []
    for room, members in ROOMS.items():
        if sid in members:
            info = members.pop(sid)
            emit("user-left", {"sid": sid, "userId": info.get("userId")}, room=room)
        if not members:
            rooms_to_clean.append(room)
    for r in rooms_to_clean:
        ROOMS.pop(r, None)

if __name__ == "__main__":
    # Use socketio.run to enable websockets
    socketio.run(app, host="0.0.0.0", port=int(os.getenv("PORT", 5000)), debug=True)
