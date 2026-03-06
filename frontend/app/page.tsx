"use client";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";

interface TerminalHistoryItem {
  id: number;
  command: string;
  response: string;
  wallet: string;
  createdAt: string;
}
export default function Home() {
  const [userInput, setUserInput] = useState("");
  //const [history, setHistory] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>(() => {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("terminal-history");
    return saved ? JSON.parse(saved) : [];
  }
  return [];
});
  const [solPrice, setSolPrice] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const {publicKey, disconnect} = useWallet();
  const {setVisible} = useWalletModal();
  useEffect(()=> {
    if(history.length===0) return ;
    const lastMessage = history[history.length-1];
    if(!lastMessage.startsWith("SYSTEM:")){
      const timer = setTimeout(() => {
      setHistory(prev => [...prev, "SYSTEM: COMMAND_RECEIVED_OK"]);
      }, 1000);
      return ()=> clearTimeout(timer);
    } 
  }, [history]);
  useEffect(()=> {
      const fetchData = async()=>{
       try{const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true");
       const data  = await response.json();
       setSolPrice(data.solana.usd);
      }catch(e){
        setHistory(p=>[...p, "Error fetching live price"]);
        console.error(e);
      } 
      }
      fetchData();
      const interval = setInterval(fetchData, 60000);
      return ()=> clearInterval(interval);
  }, [])
  useEffect(()=> {
    bottomRef.current?.scrollIntoView({behavior: "smooth"})
  }, [history])

  useEffect(()=> {
    if(history.length>0){
      localStorage.setItem("terminal-history", JSON.stringify(history));
    }
  }, [history])

  useEffect(()=> {
    const fetchPersistentHistory = async ()=> {
      if(publicKey){
        try{
          const walletAddress = publicKey.toBase58();
          const response = await fetch(`http://localhost:3001/history/${walletAddress}`);
          if(response.ok){
            const data = await response.json();
            const formattedHistory = data.flatMap((item: TerminalHistoryItem) => [
            `user: ${item.command}`,
            item.response 
          ]);
          setHistory(formattedHistory);
          }
        }catch(e){
          console.error(e);
        }
      }
    }
    fetchPersistentHistory();
  }, [publicKey])

  const syncToDb = async(newHistory: string[])=> {
    try{
      await fetch('http://localhost:3001/save-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        history: newHistory,
        walletAddress: publicKey?.toBase58() || null 
      }),
    });
    }catch(e){
      console.error(e)}
  }

  return (
    <main className="min-h-screen bg-black flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <h1 className="text-green-500 font-mono text-xl font-bold tracking-widest uppercase mb-2">
          Terminal_System_v1.0
        </h1>

        <div className="relative group">
          {/* Terminal prompt symbol */}
          <span className="absolute left-3 top-3 text-green-500 font-mono">$</span>
          
          <input
            type="text"
            value={userInput}
            onChange={(e)=>setUserInput(e.target.value)}
            onKeyDown={(e) => {
            if (e.key === "Enter") {
              const command = userInput.trim().toLowerCase();
              if (command === "price") {
                const newLines = [`user: ${userInput}`, `SYSTEM: Current SOL Price is $${solPrice}`];
                const updatedHistory = [...history, ...newLines];
                setHistory(updatedHistory);
                syncToDb(updatedHistory);
              } 
              else if (command === "clear") {
                setHistory([]);
              } 
              else if (command === "connect") {
                try {
                  setVisible(true); 
                  setHistory(prev => [...prev, `user: ${userInput}`, "SYSTEM: Opening Wallet Selector..."]);
                } catch (err) {
                  setHistory(prev => [...prev, "SYSTEM: Failed to open wallet adapter."]);
                  console.error(err);
                }
              }
              else if (command === "wallet") {
                const status = publicKey 
                  ? `Connected: ${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}` 
                  : "No wallet connected. Type 'connect' to begin.";
                setHistory(prev => [...prev, `user: ${userInput}`, `SYSTEM: ${status}`]);
              }
              else {
                setHistory(prev => [...prev, `user: ${userInput}`]);
              }
              
              setUserInput("");
            }
          }}
            className="w-full bg-zinc-900 border border-green-900 text-green-400 font-mono p-3 pl-8 rounded 
                       focus:outline-none focus:border-green-500 focus:ring-1 focus:ring-green-500 
                       placeholder:text-green-900 transition-all duration-200"
            placeholder="Enter command..."
            autoFocus
          />
        </div>

        {/* Real-time display area */}
        <div className="mt-6 p-4 bg-zinc-950 border-l-2 border-green-500 min-h-[100px] font-mono">
          {history.map((msg, i) => (
            <p key={i} className={msg.startsWith("SYSTEM:") ? "text-blue-400" : "text-green-600"}>
              {`> ${msg}`}
            </p>
          ))}
          <p className="text-green-400">
            {`> ${userInput}`}
            <span className="animate-pulse ml-1 inline-block w-2 h-4 bg-green-500"></span>
          </p>
          <div ref={bottomRef}/>
        </div>
      </div>
    </main>
  );
}