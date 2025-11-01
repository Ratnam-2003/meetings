import React from "react";
import { Routes, Route, Link } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import MeetingRoom from "./pages/MeetingRoom";

export default function App() {
  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="p-4 bg-white shadow-sm">
        <div className="container mx-auto flex justify-between">
          <Link to="/" className="text-blue-700 text-4xl font-bold mt-6 p-4">ConnectHub</Link>
          <div className="space-x-4">
            <Link to="/login" ><button className='btn mx-[10px] px-[25px] text-lg mt-6 p-4'>Login </button></Link>
            <Link to="/register"><button className='btn mx-[10px] text-lg mt-6 p-4'>Register</button></Link>
          </div>
        </div>
      </nav>

      <main className="container mx-auto p-6">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/meeting/:id" element={<MeetingRoom />} />
        </Routes>
      </main>
    </div>
  );
}
