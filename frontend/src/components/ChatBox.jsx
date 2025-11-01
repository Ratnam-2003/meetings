import React, { useState } from "react";

export default function ChatBox({ messages = [], onSend }) {
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim()) return;
    onSend && onSend(text);
    setText("");
  };
  return (
    <div className="flex flex-col h-full border rounded">
      <div className="p-2 border-b">Chat</div>
      <div className="p-2 flex-1 overflow-auto">
        {messages.map((m,i)=>(
          <div key={i} className="mb-2"><strong>{m.user}</strong>: {m.text}</div>
        ))}
      </div>
      <div className="p-2 flex gap-2">
        <input value={text} onChange={e=>setText(e.target.value)} className="flex-1 p-2 border rounded" placeholder="Message" />
        <button onClick={send} className="bg-blue-600 text-white p-2 rounded">Send</button>
      </div>
    </div>
  );
}
