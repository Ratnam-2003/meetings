import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";

function getAuthHeader(){
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

export default function Dashboard(){
  const [meetings, setMeetings] = useState([]);
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState("");
  const nav = useNavigate();

  useEffect(()=>{
    fetchMeetings();
  },[]);

  async function fetchMeetings(){
    try{
      const res = await axios.get(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/meetings/`, {
        headers: getAuthHeader()
      });
      setMeetings(res.data.meetings || []);
    }catch(err){
      // if unauthorized, redirect to login
      if (err.response?.status === 401) nav("/login");
      else console.error(err);
    }
  }

  async function create(){
    try{
      const res = await axios.post(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/meetings/`, { title }, {
        headers: getAuthHeader()
      });
      setMsg("Meeting created!");
      setTitle("");
      fetchMeetings();
    }catch(err){
      setMsg(err.response?.data?.error || "Error creating meeting");
    }
  }

  return (
    <div>
      <h2 className="text-2xl font-bold mb-4">Dashboard</h2>
      <div className="bg-white p-4 rounded shadow mb-4">
        <h3 className="font-semibold">Create Meeting</h3>
        {msg && <div className="text-sm text-red-600">{msg}</div>}
        <div className="flex gap-2 mt-2">
          <input className="flex-1 p-2 border rounded" value={title} onChange={(e)=>setTitle(e.target.value)} placeholder="Meeting title" />
          <button onClick={create} className="bg-blue-600 text-white p-2 rounded">Create</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {meetings.map(m => (
          <div key={m.id} className="bg-white p-4 rounded shadow">
            <h4 className="font-semibold">{m.title}</h4>
            <p className="text-sm">Code: {m.code}</p>
            <p className="text-sm">Started: {m.started_at ? new Date(m.started_at).toLocaleString() : "-"}</p>
            <div className="mt-2 flex gap-2">
              <Link to={`/meeting/${m.id}`} className="bg-green-600 text-white p-2 rounded">Join</Link>
              <button onClick={()=>{ /* call end meeting if host */ }} className="bg-red-500 text-white p-2 rounded">End</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
