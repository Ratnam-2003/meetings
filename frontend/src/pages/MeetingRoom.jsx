// client/src/pages/MeetingRoom.jsx
import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import io from "socket.io-client";

const SIGNALING_SERVER_URL = import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace(/^http/, "ws") : "ws://localhost:5000";
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

function getLocalUser() {
  return JSON.parse(localStorage.getItem("user") || "{}");
}

export default function MeetingRoom() {
  const { id } = useParams(); // meeting id
  const localVideoRef = useRef();
  const [remoteStreams, setRemoteStreams] = useState({}); // { sid: MediaStream }
  const pcMap = useRef({}); // sid -> RTCPeerConnection
  const socketRef = useRef(null);
  const localStreamRef = useRef(null);
  const mySidRef = useRef(null);

  useEffect(() => {
    start();
    return () => {
      cleanup();
    };
  }, []);

  async function start() {
    // 1) get mic/cam
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("getUserMedia error", err);
      alert("Please allow camera and microphone");
      return;
    }

    // 2) connect socket
    // Make sure to use full HTTP origin for socket.io-client: e.g. "http://localhost:5000"
    const origin = import.meta.env.VITE_API_URL || "http://localhost:5000";
    const socket = io(origin, { path: "/socket.io" });
    socketRef.current = socket;

    const user = getLocalUser();
    socket.on("connect", () => {
      mySidRef.current = socket.id;
      // Join room
      socket.emit("join-room", { room: id, userId: user?.id, name: user?.name || "Me" });
    });

    // When server tells existing participants (list)
    socket.on("existing-participants", ({ participants }) => {
      // participants: array of { sid, userId, name }
      // For each existing participant, create RTCPeerConnection and createOffer
      participants.forEach(p => {
        createPeerConnection(p.sid, socket, true);
      });
    });

    // When a new user joins: they will trigger us to create a pc and wait for their offer
    socket.on("user-joined", ({ sid, userId, name }) => {
      // The new user expects existing participants to create offer; but our server design lets existing createOffer on seeing the newcomer
      // If you prefer the newcomer to create offers, invert logic. Here we do nothing because existing participants already create offers when they received existing list.
      console.log("user joined", sid, userId, name);
    });

    // Signals forwarding
    socket.on("signal", async ({ from, type, payload }) => {
      // from = remote sid
      if (type === "offer") {
        // create pc (if not exist), set remote desc and create answer
        let pc = pcMap.current[from];
        if (!pc) pc = createPeerConnection(from, socket, false);
        await pc.setRemoteDescription(new RTCSessionDescription(payload));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("signal", { to: from, type: "answer", payload: pc.localDescription });
      } else if (type === "answer") {
        const pc = pcMap.current[from];
        if (!pc) return console.warn("No pc for answer from", from);
        await pc.setRemoteDescription(new RTCSessionDescription(payload));
      } else if (type === "ice") {
        const pc = pcMap.current[from];
        if (!pc) return;
        try {
          await pc.addIceCandidate(payload);
        } catch (e) {
          console.warn("Error adding remote ICE", e);
        }
      }
    });

    socket.on("user-left", ({ sid }) => {
      console.log("user left", sid);
      removePeer(sid);
    });

    socket.on("disconnect", () => {
      console.log("socket disconnected");
    });
  }

  function createPeerConnection(remoteSid, socket, shouldCreateOffer = false) {
    if (pcMap.current[remoteSid]) return pcMap.current[remoteSid];

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" }
        // For production add TURN server
      ]
    });

    // Add local tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));
    }

    // Handle remote tracks
    const remoteStream = new MediaStream();
    setRemoteStreams(prev => ({ ...prev, [remoteSid]: remoteStream }));
    pc.ontrack = (ev) => {
      ev.streams.forEach(s => {
        s.getTracks().forEach(t => remoteStream.addTrack(t));
      });
      setRemoteStreams(prev => ({ ...prev, [remoteSid]: remoteStream }));
    };

    // ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("signal", { to: remoteSid, type: "ice", payload: event.candidate });
      }
    };

    // connection state
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        removePeer(remoteSid);
      }
    };

    pcMap.current[remoteSid] = pc;

    // optionally create offer (if we are the existing participant and remote is newcomer)
    if (shouldCreateOffer) {
      (async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("signal", { to: remoteSid, type: "offer", payload: pc.localDescription });
        } catch (e) {
          console.error("Error creating offer", e);
        }
      })();
    }

    return pc;
  }

  function removePeer(sid) {
    // close pc and remove stream
    const pc = pcMap.current[sid];
    if (pc) {
      try { pc.close(); } catch (e) {}
      delete pcMap.current[sid];
    }
    setRemoteStreams(prev => {
      const next = { ...prev };
      delete next[sid];
      return next;
    });
  }

  function cleanup() {
    // leave room, close pcs, stop tracks
    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.emit("leave-room", { room: id });
      socket.disconnect();
    }
    Object.values(pcMap.current).forEach(pc => {
      try { pc.close(); } catch (e) {}
    });
    pcMap.current = {};
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop());
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="md:col-span-2 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-black rounded overflow-hidden">
            <div className="p-2 text-sm">You</div>
            <video ref={localVideoRef} autoPlay playsInline muted style={{ width: "100%", height: "360px", objectFit: "cover" }} />
          </div>

          {Object.keys(remoteStreams).map(sid => (
            <div key={sid} className="bg-black rounded overflow-hidden">
              <div className="p-2 text-sm">Participant</div>
              <VideoPlayer stream={remoteStreams[sid]} />
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <button onClick={() => {
            // toggle audio
            if (!localStreamRef.current) return;
            const audioTrack = localStreamRef.current.getAudioTracks()[0];
            if (audioTrack) audioTrack.enabled = !audioTrack.enabled;
          }} className="bg-gray-800 text-white p-2 rounded">Mute</button>
          <button onClick={() => {
            // toggle video
            if (!localStreamRef.current) return;
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (videoTrack) videoTrack.enabled = !videoTrack.enabled;
          }} className="bg-gray-800 text-white p-2 rounded">Video On/Off</button>
          <button onClick={() => {
            cleanup();
            window.location.href = "/";
          }} className="bg-red-600  text-white p-2 rounded">Leave</button>
        </div>
      </div>

      <div className="h-[500px]">
        <div className="border rounded p-2">
          <h3 className="font-semibold mb-2">Chat (local demo)</h3>
          <p>This demo focuses on audio/video + signaling. Add socket chat events similar to "signal".</p>
        </div>
      </div>
    </div>
  );
}

// small helper to render MediaStream into video element
function VideoPlayer({ stream }) {
  const ref = useRef();
  useEffect(() => {
    if (ref.current && stream) {
      ref.current.srcObject = stream;
    }
  }, [stream]);
  return <video ref={ref} autoPlay playsInline style={{ width: "100%", height: "360px", objectFit: "cover" }} />;
}
