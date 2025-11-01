# models.py
from flask_pymongo import PyMongo
from bson.objectid import ObjectId
from datetime import datetime

# This file only holds helper functions for converting Mongo documents to JSON-friendly dicts.

def user_to_json(user_doc):
    return {
        "id": str(user_doc.get("_id")),
        "name": user_doc.get("name"),
        "email": user_doc.get("email"),
        "created_at": user_doc.get("created_at").isoformat() if user_doc.get("created_at") else None
    }

def meeting_to_json(meeting_doc):
    return {
        "id": str(meeting_doc.get("_id")),
        "title": meeting_doc.get("title"),
        "host_id": str(meeting_doc.get("host_id")),
        "code": meeting_doc.get("code"),
        "participants": [str(p) for p in meeting_doc.get("participants", [])],
        "started_at": meeting_doc.get("started_at").isoformat() if meeting_doc.get("started_at") else None,
        "ended_at": meeting_doc.get("ended_at").isoformat() if meeting_doc.get("ended_at") else None
    }
