from flask import Flask, request, jsonify, render_template, session, redirect
from flask_cors import CORS
from pymongo import MongoClient
from bson.objectid import ObjectId

app = Flask(__name__)
CORS(app)

# 🔐 Session key (REQUIRED)
app.secret_key = "secret123"

# -------------------------------
# MongoDB Connection
# -------------------------------
client = MongoClient("mongodb://localhost:27017/")
db = client["wardrobe_db"]

items_col = db["items"]
outfits_col = db["outfits"]
users_col = db["users"]   # ✅ NEW

# -------------------------------
# Helper (convert Mongo _id)
# -------------------------------
def serialize(doc):
    doc["_id"] = str(doc["_id"])
    return doc

# -------------------------------
# AUTH PAGE
# -------------------------------
@app.route("/auth")
def auth_page():
    return render_template("auth.html")  # create this file

# -------------------------------
# ROOT (PROTECTED)
# -------------------------------
@app.route("/")
def home():
    if not session.get("user"):   # ✅ CHECK LOGIN
        return redirect("/auth")
    return render_template("index.html")

# -------------------------------
# LOGIN API
# -------------------------------
@app.route("/api/login", methods=["POST"])
def login():
    data = request.json

    username = data.get("username")
    password = data.get("password")

    user = users_col.find_one({
        "username": username,
        "password": password
    })

    if user:
        session["user"] = username   # ✅ SAVE LOGIN
        return jsonify({"message": "Login success"})
    else:
        return jsonify({"error": "Invalid credentials"}), 401

# -------------------------------
# REGISTER API
# -------------------------------
@app.route("/api/register", methods=["POST"])
def register():
    data = request.json

    username = data.get("username")
    password = data.get("password")

    # prevent duplicate users
    if users_col.find_one({"username": username}):
        return jsonify({"error": "Username already exists"}), 400

    users_col.insert_one({
        "username": username,
        "password": password
    })

    session["user"] = username   # auto login
    return jsonify({"message": "Registered"})

# -------------------------------
# LOGOUT
# -------------------------------
@app.route("/logout")
def logout():
    session.pop("user", None)
    return redirect("/auth")

# -------------------------------
# ITEMS API (UNCHANGED)
# -------------------------------
@app.route("/api/items", methods=["GET"])
def get_items():
    items = list(items_col.find())
    return jsonify([serialize(i) for i in items])

@app.route("/api/items", methods=["POST"])
def add_item():
    data = request.json

    item = {
        "name": data.get("name"),
        "category": data.get("category"),
        "color": data.get("color"),
        "weather": data.get("weather"),
        "occasion": data.get("occasion"),
        "image": data.get("image", "")
    }

    result = items_col.insert_one(item)
    item["_id"] = str(result.inserted_id)

    return jsonify(item)

@app.route("/api/items/<id>", methods=["DELETE"])
def delete_item(id):
    items_col.delete_one({"_id": ObjectId(id)})
    return jsonify({"message": "Item deleted"})

# -------------------------------
# OUTFITS API (UNCHANGED)
# -------------------------------
@app.route("/api/outfits", methods=["GET"])
def get_outfits():
    outfits = list(outfits_col.find())
    return jsonify([serialize(o) for o in outfits])

@app.route("/api/outfits", methods=["POST"])
def save_outfit():
    data = request.json

    outfit = {
        "items": data.get("items", [])
    }

    result = outfits_col.insert_one(outfit)
    outfit["_id"] = str(result.inserted_id)

    return jsonify(outfit)

# -------------------------------
# RUN SERVER
# -------------------------------
if __name__ == "__main__":
    app.run(debug=True)