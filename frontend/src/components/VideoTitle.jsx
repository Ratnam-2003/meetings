import React from "react";

export default function VideoTile({ name, muted, children }) {
  return (
    <div className="bg-gray-900 text-white rounded overflow-hidden">
      <div className="p-2 text-sm">{name}</div>
      <div className="w-full h-56 bg-black flex items-center justify-center">
        {/* In real app, attach video element's srcObject to local/remote stream */}
        {children || <div className="text-gray-400">Video</div>}
      </div>
      <div className="p-2 text-xs">
        {muted ? "Muted" : "Unmuted"}
      </div>
    </div>
  );
}
